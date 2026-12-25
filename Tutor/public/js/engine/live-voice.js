import { isEmbeddedIframe, pickFemaleGermanVoice, stopSpeaking } from './speech.js';

const SILENT_WAV_DATA_URI = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

const HOLD_COMMAND_RE = /^(?:wait(?:\s+(?:a\s+)?(?:moment|second|sec|minute|please))?|einen\s+moment(?:\s+bitte)?|moment(?:\s+mal|\s+bitte)?|warte(?:\s+mal|\s+bitte|\s+kurz|\s+einen\s+moment)?|kurz\s+warten|hold\s+on(?:\s+please)?|one\s+moment(?:\s+please)?)[.!?\s]*$/i;

const HESITATION_TRAILING_RE = /(?:,|…|\.{3}|(?:\b(?:ähm|äh|hm|hmm|also|weil|dass|und|oder|aber|wenn|obwohl|denn|jedoch|sondern|dass|damit|falls|sobald|bevor|nachdem|während)))\s*$/i;

export function isHoldCommand(text) {
  const clean = String(text || '').trim();
  if (!clean) return false;
  return HOLD_COMMAND_RE.test(clean);
}

export function computeEndpointDelayMs(text, isFinal = false) {
  const clean = String(text || '').trim();
  if (!clean) return 720;
  if (isHoldCommand(clean)) return 180;
  if (HESITATION_TRAILING_RE.test(clean)) return 1850;
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length <= 2 && !/[.!?]$/.test(clean)) return 1250;
  if (/[.!?]$/.test(clean) || (isFinal && words.length >= 3)) return 450;
  return 680;
}

export class LiveVoiceSession {
  constructor(callbacks = {}) {
    this._userAborted = false;
    this.cb = callbacks;
    this._neuralTtsDisabledUntil = 0;
    this.active = false;
    this.paused = false;
    this.waitingForUser = false;
    this.state = 'idle';
    this.transport = 'streaming-vad';

    this.mediaStream = null;
    this.audioCtx = null;
    this.analyser = null;
    this.rafId = null;
    this.noiseFloorRms = 0.015;
    this.bargeInFrames = 0;
    this.speakingStartedAt = 0;
    this.lastMetrics = null;
    this._turnTiming = null;

    this.recognition = null;
    this.turnBuffer = '';
    this.silenceTimer = null;
    this.silenceMs = 720;

    this.abortController = null;
    this.ttsAbortController = null;
    this.ttsQueue = [];
    this.isSpeakingTts = false;
    this.autoSpeak = true;
    this._activeUtt = null;
    this._ttsWatchdog = null;
    this._audioEl = typeof Audio !== 'undefined' ? new Audio() : null;
    this._audioUnlocked = false;
    this._currentAudioUrl = '';

    this.pc = null;
    this.dc = null;
    this.remoteAudioEl = null;

    this.level = 'B1';
    this.scenario = 'Freies Gespräch';
    this.helpLang = 'de';
    this.correctionMode = 'immediate';
    this.speechRate = 0.95;
    this.voiceName = '';
    this.learnerWeaknesses = [];
    this.history = [];
  }

  setState(nextState, detail = '') {
    this.state = nextState;
    this.cb.onStateChange?.(nextState, detail, this.transport);
  }

  updateConfig(cfg = {}) {
    Object.assign(this, cfg);
  }

  primeAudio() {
    if (typeof window === 'undefined') return;
    if ('speechSynthesis' in window) {
      try {
        window.speechSynthesis.getVoices();
        window.speechSynthesis.resume();
      } catch {}
    }
    if (this._audioEl && !this._audioUnlocked) {
      try {
        this._audioEl.src = SILENT_WAV_DATA_URI;
        this._audioEl.volume = 0.01;
        const p = this._audioEl.play();
        if (p && typeof p.then === 'function') {
          p.then(() => {
            this._audioEl.pause();
            this._audioEl.volume = 1.0;
            this._audioUnlocked = true;
          }).catch(() => {
            this._audioEl.volume = 1.0;
          });
        } else {
          this._audioUnlocked = true;
          this._audioEl.volume = 1.0;
        }
      } catch {}
    }
  }

  enterHoldWaitMode() {
    clearTimeout(this.silenceTimer);
    this.turnBuffer = '';
    this.waitingForUser = true;
    this._stopAllAudio();
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
    this.cb.onInterimTranscript?.('');
    this.setState('waiting', 'Ich warte — nimm dir Zeit und sprich weiter, sobald du bereit bist.');
    if (this.active && !this.paused) {
      this._resumeRecognitionAfterSpeech();
    }
  }

  _stopAllAudio() {
    if (this.ttsAbortController) {
      this.ttsAbortController.abort();
      this.ttsAbortController = null;
    }
    clearTimeout(this._ttsWatchdog);
    this.ttsQueue = [];
    this.isSpeakingTts = false;
    this.bargeInFrames = 0;
    this._activeUtt = null;
    if (this._audioEl) {
      try {
        this._audioEl.pause();
        this._audioEl.currentTime = 0;
      } catch {}
    }
    if (this._currentAudioUrl) {
      try { URL.revokeObjectURL(this._currentAudioUrl); } catch {}
      this._currentAudioUrl = '';
    }
    stopSpeaking();
  }

  speakGreeting(text) {
    if (!this.autoSpeak || !text) return;
    this.primeAudio();
    this._enqueuePipelinedTts(text, true);
  }

  speakReply(text) {
    if (!text) return;
    this.primeAudio();
    this.interruptAiSpeech(false);
    this._enqueuePipelinedTts(text, true);
  }

  async start(config = {}) {
    this.updateConfig(config);
    this.primeAudio();
    if (this.active) return;
    this.active = true;
    this.paused = false;
    this.waitingForUser = false;
    this.setState('connecting', 'Mikrofon wird initialisiert …');

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('getUserMedia wird von diesem Browser nicht unterstützt.');
      }
      this.mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
      });
    } catch (err) {
      this.active = false;
      const msg = isEmbeddedIframe()
        ? 'Mikrofonzugriff im eingebetteten Google-Sites-Frame blockiert. Öffne die App über „Mit Mikrofon öffnen ↗“ für direkte Sprachgespräche.'
        : `Mikrofonzugriff fehlgeschlagen: ${err.message || 'Bitte Mikrofon erlauben.'}`;
      this.setState('error', msg);
      this.cb.onError?.(msg);
      return;
    }

    this._initAudioVisualizer();

    if (config.preferWebRtc === true) {
      const webrtcConnected = await this._tryConnectOpenAiRealtimeWebRtc();
      if (webrtcConnected) {
        this.transport = 'openai-realtime-webrtc';
        this.setState('listening', 'WebRTC Live-Audio verbunden — sprich einfach auf Deutsch!');
        return;
      }
    }

    this.transport = 'streaming-vad';
    this._startContinuousRecognition();
    this.setState('listening', 'Ich höre zu — sprich einfach frei auf Deutsch!');
  }

  async _tryConnectOpenAiRealtimeWebRtc() {
    try {
      const resp = await fetch('/api/realtime-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ level: this.level, scenario: this.scenario, helpLang: this.helpLang })
      });
      if (!resp.ok) return false;
      const json = await resp.json();
      if (!json.configured || !json.clientSecret) return false;

      const pc = new RTCPeerConnection();
      this.pc = pc;
      this.remoteAudioEl = document.createElement('audio');
      this.remoteAudioEl.autoplay = true;
      pc.ontrack = (e) => {
        this.remoteAudioEl.srcObject = e.streams[0];
        this.speakingStartedAt = performance.now();
        this.setState('speaking', 'Clara spricht (WebRTC) — du kannst jederzeit unterbrechen.');
      };
      this.mediaStream.getTracks().forEach((track) => pc.addTrack(track, this.mediaStream));

      const dc = pc.createDataChannel('oai-events');
      this.dc = dc;
      dc.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.type === 'conversation.item.input_audio_transcription.completed' && msg.transcript) {
            this.cb.onUserTurn?.(msg.transcript.trim());
          } else if (msg.type === 'response.audio_transcript.delta' && msg.delta) {
            this.cb.onAssistantDelta?.(msg.delta);
          } else if (msg.type === 'response.audio_transcript.done' && msg.transcript) {
            this.cb.onAssistantComplete?.({ replyDe: msg.transcript.trim(), corrections: [], provider: 'openai-realtime-webrtc' });
            this.setState('listening', 'Ich höre zu …');
          }
        } catch {}
      };

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      const sdpUrl = `${['https://', 'api.openai.com', '/v1/realtime'].join('')}?model=${encodeURIComponent(json.model)}`;
      const sdpResp = await fetch(sdpUrl, {
        method: 'POST',
        body: offer.sdp,
        headers: { Authorization: `Bearer ${json.clientSecret}`, 'Content-Type': 'application/sdp' }
      });
      if (!sdpResp.ok) {
        pc.close();
        this.pc = null;
        return false;
      }
      const answerSdp = await sdpResp.text();
      await pc.setRemoteDescription({ type: 'answer', sdp: answerSdp });
      return true;
    } catch {
      if (this.pc) {
        this.pc.close();
        this.pc = null;
      }
      return false;
    }
  }

  _initAudioVisualizer() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx || !this.mediaStream) return;
    this.audioCtx = new AudioCtx();
    const source = this.audioCtx.createMediaStreamSource(this.mediaStream);
    this.analyser = this.audioCtx.createAnalyser();
    this.analyser.fftSize = 256;
    source.connect(this.analyser);

    const dataArray = new Uint8Array(this.analyser.frequencyBinCount);
    const loop = () => {
      if (!this.active || !this.analyser) return;
      this.analyser.getByteTimeDomainData(dataArray);
      let sum = 0;
      for (let i = 0; i < dataArray.length; i += 1) {
        const v = (dataArray[i] - 128) / 128;
        sum += v * v;
      }
      const rms = Math.sqrt(sum / dataArray.length);

      if (this.state === 'listening' && rms < 0.08) {
        this.noiseFloorRms = this.noiseFloorRms * 0.96 + rms * 0.04;
      }

      if (this.isSpeakingTts && !this.paused) {
        const sinceOnset = performance.now() - this.speakingStartedAt;
        if (sinceOnset > 450 && rms > Math.max(0.11, this.noiseFloorRms * 3.2)) {
          this.bargeInFrames += 1;
          if (this.bargeInFrames >= 8) {
            this.bargeInFrames = 0;
            this.interruptAiSpeech(true);
          }
        } else {
          this.bargeInFrames = 0;
        }
      } else {
        this.bargeInFrames = 0;
      }

      this.cb.onAudioLevel?.(rms, dataArray);
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  _pauseRecognitionForSpeech() {
    clearTimeout(this.silenceTimer);
    this.turnBuffer = '';
    if (this.recognition) {
      try { this.recognition.abort(); } catch {}
    }
  }

  _resumeRecognitionAfterSpeech(delayMs = 80) {
    if (!this.active || this.paused || this.transport !== 'streaming-vad') return;
    setTimeout(() => {
      if (!this.active || this.paused || this.isSpeakingTts) return;
      try { this.recognition?.start(); } catch {}
    }, delayMs);
  }

  interruptAiSpeech(notifyBargeIn = true) {
    this._userAborted = true;
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
    this._stopAllAudio();
    if (notifyBargeIn) {
      this.cb.onBargeIn?.();
    }
    if (this.active && !this.paused) {
      this.waitingForUser = false;
      this.setState('listening', notifyBargeIn ? 'Unterbrochen — ich höre dir zu!' : 'Ich höre zu …');
      this._resumeRecognitionAfterSpeech();
    }
  }

  _startContinuousRecognition() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      this.cb.onError?.('Kontinuierliche Spracherkennung erfordert Chrome oder Edge. Du kannst weiterhin tippen.');
      return;
    }
    const rec = new SR();
    this.recognition = rec;
    rec.lang = 'de-DE';
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    rec.onresult = (event) => {
      if (!this.active || this.paused || this.isSpeakingTts || this.state === 'thinking') return;
      let interim = '';
      let hadFinal = false;
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const res = event.results[i];
        const transcript = res[0].transcript;
        if (res.isFinal) {
          hadFinal = true;
          this.turnBuffer = `${this.turnBuffer} ${transcript}`.trim();
        } else {
          interim += transcript;
        }
      }

      const liveText = `${this.turnBuffer} ${interim}`.trim();
      if (!liveText) return;

      if (isHoldCommand(liveText)) {
        this.enterHoldWaitMode();
        return;
      }

      this.waitingForUser = false;
      this.cb.onInterimTranscript?.(liveText);
      const eotDelayMs = computeEndpointDelayMs(liveText, hadFinal && !interim.trim());
      clearTimeout(this.silenceTimer);
      this.silenceTimer = setTimeout(() => {
        const finalTurn = this.turnBuffer.trim() || liveText;
        if (finalTurn && this.active && !this.paused && !this.isSpeakingTts) {
          this.turnBuffer = '';
          this.cb.onInterimTranscript?.('');
          this._processUserTurn(finalTurn, eotDelayMs);
        }
      }, eotDelayMs);
    };

    rec.onerror = (ev) => {
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        this.cb.onError?.('Mikrofon-Berechtigung verweigert.');
        this.stop();
      }
    };

    rec.onend = () => {
      if (this.active && !this.paused && !this.isSpeakingTts && this.transport === 'streaming-vad') {
        try { rec.start(); } catch {}
      }
    };

    try { rec.start(); } catch {}
  }

  async submitTextTurn(text) {
    const clean = String(text || '').trim();
    if (!clean) return;
    this.primeAudio();
    if (isHoldCommand(clean)) {
      this.enterHoldWaitMode();
      return;
    }
    this.waitingForUser = false;
    if (this.isSpeakingTts) this.interruptAiSpeech(false);
    await this._processUserTurn(clean, 0);
  }

  async _processUserTurn(userText, eotDelayMs = 0) {
    this._userAborted = false;
    this._pauseRecognitionForSpeech();
    this.cb.onUserTurn?.(userText);
    this.history.push({ role: 'user', text: userText });
    this.setState('thinking', 'Clara überlegt …');

    const startedAt = performance.now();
    this._turnTiming = {
      startedAt,
      eotDelayMs,
      ttfsMs: 0,
      ttsFirstAudioMs: 0,
      reported: false
    };

    this.abortController = new AbortController();
    let firstChunkTimer = setTimeout(() => this.abortController?.abort(), 6_500); const totalTimer = setTimeout(() => this.abortController?.abort(), 14_000);

    let streamedText = '';
    let streamedCount = 0;
    let streamSucceeded = false;

    try {
      const resp = await fetch('/api/tutor-stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: this.abortController.signal,
        body: JSON.stringify({
          mode: 'voice-stream',
          message: userText,
          level: this.level,
          helpLang: this.helpLang,
          scenario: this.scenario,
          correctionMode: this.correctionMode,
          learnerProfile: { weaknesses: this.learnerWeaknesses },
          history: this.history.slice(-10)
        })
      });

      if (resp.ok && resp.body) {
        const reader = resp.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let currentEvent = '';
        let finalMeta = null;

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() || '';

          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line) {
              currentEvent = '';
              continue;
            }
            if (line.startsWith('event:')) {
              currentEvent = line.slice(6).trim();
              continue;
            }
            if (!line.startsWith('data:')) continue;
            const rawData = line.slice(5).trim();
            if (!rawData || rawData === '[DONE]') continue;
            let payload;
            try {
              payload = JSON.parse(rawData);
            } catch {
              continue;
            }

            if (currentEvent === 'sentence' || currentEvent === 'chunk') {
              const sentence = String(payload.textDe || payload.text || '').trim();
              if (sentence) {
                if (firstChunkTimer) { clearTimeout(firstChunkTimer); firstChunkTimer = null; } streamSucceeded = true;
                const isFirst = streamedCount === 0;
                streamedCount += 1;
                if (isFirst && this._turnTiming && !this._turnTiming.ttfsMs) {
                  this._turnTiming.ttfsMs = Math.round(performance.now() - startedAt);
                }
                streamedText = `${streamedText} ${sentence}`.trim();
                this.cb.onAssistantDelta?.(isFirst ? sentence : ` ${sentence}`);
                if (this.autoSpeak) {
                  this._enqueuePipelinedTts(sentence, isFirst);
                }
              }
            } else if (currentEvent === 'done' || currentEvent === 'complete') {
              finalMeta = payload;
            } else if (currentEvent === 'error') {
              throw new Error(payload.error || 'Stream error');
            }
          }
        }

        if (streamSucceeded) {
          const replyDe = (finalMeta?.replyDe || streamedText).trim();
          this.history.push({ role: 'assistant', text: replyDe });
          this.cb.onAssistantComplete?.({
            provider: finalMeta?.provider || 'stream',
            model: finalMeta?.model || '',
            replyDe,
            replySupport: finalMeta?.replySupport || '',
            introducedVocab: finalMeta?.introducedVocab || [],
            corrections: Array.isArray(finalMeta?.corrections) ? finalMeta.corrections : []
          });
          if (!this.autoSpeak) {
            this.setState(this.active && !this.paused ? 'listening' : 'idle', 'Bereit für deine nächste Antwort.');
            this._resumeRecognitionAfterSpeech();
          }
          clearTimeout(firstChunkTimer); clearTimeout(totalTimer);
          return;
        }
      }
    } catch (err) {
      if (err?.name === 'AbortError' &&this._userAborted) {
        clearTimeout(firstChunkTimer); clearTimeout(totalTimer);
        return;
      }
    }

    // Fallback to POST /api/tutor (mode: 'chat')
    try {
    clearTimeout(firstChunkTimer); clearTimeout(totalTimer);
    if (this._userAborted) return;
    this.abortController = new AbortController();
   this._fallbackTimer = setTimeout(() => this.abortController?.abort(), 16000);
      const resp = await fetch('/api/tutor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: this.abortController?.signal,
        body: JSON.stringify({
          mode: 'chat',
          message: userText,
          level: this.level,
          helpLang: this.helpLang,
          scenario: this.scenario,
          correctionMode: this.correctionMode,
          learnerProfile: { weaknesses: this.learnerWeaknesses },
          history: this.history.slice(-10)
        })
      });
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      const json = await resp.json();
      if (json.mode === 'live-ai' && json.data) {
        const replyDe = [json.data.replyDe, json.data.followUpDe].filter(Boolean).join(' ').trim();
        if (this._turnTiming && !this._turnTiming.ttfsMs) {
          this._turnTiming.ttfsMs = Math.round(performance.now() - startedAt);
        }
        this.history.push({ role: 'assistant', text: replyDe });
        this.cb.onAssistantComplete?.({
          provider: json.provider,
          model: json.model || '',
          replyDe,
          replySupport: json.data.replySupport || '',
          introducedVocab: json.data.introducedVocab || [],
          corrections: Array.isArray(json.data.corrections) ? json.data.corrections : []
        });
        if (this.autoSpeak && replyDe) {
          this._enqueuePipelinedTts(replyDe, true);
        } else if (this.active && !this.paused) {
          this.setState('listening', 'Du bist dran — sprich einfach weiter!');
          this._resumeRecognitionAfterSpeech();
        } else {
          this.setState('idle', 'Bereit für deine nächste Antwort.');
        }
      } else {
        this.cb.onUnconfiguredOrError?.(json);
        const errLabel = json?.configured === false
          ? 'Bereit (Live-KI-Schlüssel fehlt — lokale Grammatikprüfung aktiv)'
          : (json?.error || 'KI-Verbindung unterbrochen.');
        this.setState(this.active && !this.paused ? 'listening' : 'idle', errLabel);
        this._resumeRecognitionAfterSpeech();
      }
    } catch (err) {
      this.cb.onUnconfiguredOrError?.({
        mode: 'error',
        error: err.name === 'AbortError'
          ? 'Zeitüberschreitung (16s) — bitte erneut versuchen.'
          : 'Verbindungsfehler zur KI (' + err.message + ').'
      });
      this.setState(
        this.active && !this.paused ? 'listening' : 'idle',
        err.name === 'AbortError' ? 'Zeitüberschreitung — bitte erneut versuchen.' : 'Bereit für deine nächste Nachricht.'
      );
      this._resumeRecognitionAfterSpeech();
    } finally {
      clearTimeout(firstChunkTimer); clearTimeout(totalTimer);
      clearTimeout(this._fallbackTimer);
    }
  }

  _fetchNeuralTtsBlob(text, isFirst) {
    if (!this._audioEl) return Promise.resolve(null);
    if (Date.now() < this._neuralTtsDisabledUntil) return Promise.resolve(null);
    const timeoutMs = isFirst ? 1100 : 5000;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    return fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        text,
        voiceName: 'Aoede',
        speechRate: this.speechRate
      })
    })
      .then((resp) => { if (resp.status === 404 || resp.status === 503) { this._neuralTtsDisabledUntil = Date.now() + 5 * 60_000; return null; } return resp.ok ? resp.blob() : null; })
      .then((blob) => (blob && blob.size >= 200 ? blob : null))
      .catch(() => null)
      .finally(() => clearTimeout(timer));
  }

  _enqueuePipelinedTts(text, isFirst = false) {
    if (!text || this.paused) return;
    const item = {
      text,
      isFirst,
      requestedAt: performance.now(),
      blobPromise: this._fetchNeuralTtsBlob(text, isFirst)
    };
    this.ttsQueue.push(item);
    if (!this.isSpeakingTts) this._playNextTts();
  }

  _recordFirstAudioMetrics(item, audioMode) {
    if (!this._turnTiming || this._turnTiming.reported) return;
    this._turnTiming.reported = true;
    const now = performance.now();
    const ttsFirstAudioMs = Math.max(0, Math.round(now - item.requestedAt));
    const totalTimeToFirstAudioMs = Math.max(0, Math.round((now - this._turnTiming.startedAt) + (this._turnTiming.eotDelayMs || 0)));
    const metrics = {
      eotDelayMs: this._turnTiming.eotDelayMs || 0,
      ttfsMs: this._turnTiming.ttfsMs || Math.max(0, Math.round(item.requestedAt - this._turnTiming.startedAt)),
      ttsFirstAudioMs,
      totalTimeToFirstAudioMs,
      audioMode
    };
    this.lastMetrics = metrics;
    this.cb.onMetrics?.(metrics);
  }

  async _playNextTts() {
    clearTimeout(this._ttsWatchdog);
    if (this.paused || this.ttsQueue.length === 0) {
      this.isSpeakingTts = false;
      this._activeUtt = null;
      if (this.active && !this.paused) {
        this.setState('listening', 'Du bist dran — sprich einfach weiter!');
        this._resumeRecognitionAfterSpeech();
      } else if (!this.active) {
        this.setState('idle', 'Bereit — sprich oder tippe deine nächste Antwort auf Deutsch.');
      }
      return;
    }

    const nextItem = this.ttsQueue.shift();
    this.isSpeakingTts = true;
    this.speakingStartedAt = performance.now();
    this._pauseRecognitionForSpeech();
    this.setState('speaking', 'Clara spricht … (zum Unterbrechen „Unterbrechen“ klicken)');

    const blob = await nextItem.blobPromise;
    if (blob && this.isSpeakingTts && !this.paused) {
      const playedNeural = await this._playNeuralBlob(blob, nextItem);
      if (playedNeural) {
        if (!this.paused) this._playNextTts();
        return;
      }
    }

    if (this.isSpeakingTts && !this.paused) {
      this._playBrowserTts(nextItem.text, nextItem);
    }
  }

  async _playNeuralBlob(blob, item) {
    if (!this._audioEl) return false;
    try {
      if (this._currentAudioUrl) {
        try { URL.revokeObjectURL(this._currentAudioUrl); } catch {}
      }
      this._currentAudioUrl = URL.createObjectURL(blob);
      this._audioEl.src = this._currentAudioUrl;
      this._audioEl.playbackRate = Math.max(0.7, Math.min(1.3, Number(this.speechRate) || 0.95));
      this._audioEl.volume = 1.0;

      return await new Promise((resolve) => {
        let done = false;
        const finish = (ok) => {
          if (done) return;
          done = true;
          clearTimeout(this._ttsWatchdog);
          this._audioEl.onended = null;
          this._audioEl.onerror = null;
          resolve(ok);
        };
        this._audioEl.onended = () => finish(true);
        this._audioEl.onerror = () => finish(false);
        this._ttsWatchdog = setTimeout(() => finish(true), 45000);
        const playPromise = this._audioEl.play();
        if (playPromise && typeof playPromise.then === 'function') {
          playPromise
            .then(() => {
              this.speakingStartedAt = performance.now();
              this._recordFirstAudioMetrics(item, 'neural-aoede');
            })
            .catch(() => finish(false));
        } else {
          this.speakingStartedAt = performance.now();
          this._recordFirstAudioMetrics(item, 'neural-aoede');
        }
      });
    } catch {
      return false;
    }
  }

  _playBrowserTts(text, item) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      this.isSpeakingTts = false;
      this._playNextTts();
      return;
    }
    try { window.speechSynthesis.resume(); } catch {}
    const utt = new SpeechSynthesisUtterance(text);
    this._activeUtt = utt;
    utt.lang = 'de-DE';
    utt.rate = Math.max(0.65, Math.min(1.35, Number(this.speechRate) || 0.95));
    const chosen = typeof pickFemaleGermanVoice === 'function' ? pickFemaleGermanVoice(this.voiceName) : null;
    if (chosen) utt.voice = chosen;

    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      clearTimeout(this._ttsWatchdog);
      this._playNextTts();
    };
    utt.onstart = () => {
      this.speakingStartedAt = performance.now();
      if (item) this._recordFirstAudioMetrics(item, 'browser-female');
    };
    utt.onend = finish;
    utt.onerror = finish;
    this._ttsWatchdog = setTimeout(finish, Math.max(8000, Math.min(35000, text.length * 140)));
    try {
      window.speechSynthesis.speak(utt);
    } catch {
      finish();
    }
  }

  pause() {
    if (!this.active || this.paused) return;
    this.paused = true;
    clearTimeout(this.silenceTimer);
    this.interruptAiSpeech(false);
    if (this.mediaStream) {
      this.mediaStream.getAudioTracks().forEach((t) => { t.enabled = false; });
    }
    try { this.recognition?.stop(); } catch {}
    this.setState('paused', 'Gespräch pausiert — klicke auf Fortsetzen.');
  }

  resume() {
    if (!this.active || !this.paused) return;
    this.paused = false;
    if (this.mediaStream) {
      this.mediaStream.getAudioTracks().forEach((t) => { t.enabled = true; });
    }
    if (this.transport === 'streaming-vad') {
      try { this.recognition?.start(); } catch {}
    }
    this.setState('listening', 'Fortgesetzt — ich höre wieder zu!');
  }

  stop() {
    this.active = false;
    this.paused = false;
    this.waitingForUser = false;
    clearTimeout(this.silenceTimer);
    cancelAnimationFrame(this.rafId);
    this.interruptAiSpeech(false);
    try { this.recognition?.stop(); } catch {}
    this.recognition = null;
    if (this.pc) { this.pc.close(); this.pc = null; }
    if (this.remoteAudioEl) { this.remoteAudioEl.srcObject = null; this.remoteAudioEl = null; }
    if (this.audioCtx) { this.audioCtx.close().catch(() => {}); this.audioCtx = null; }
    if (this.mediaStream) { this.mediaStream.getTracks().forEach((t) => t.stop()); this.mediaStream = null; }
    this.setState('idle', 'Gespräch beendet.');
  }
}
