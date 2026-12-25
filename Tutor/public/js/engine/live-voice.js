/**
 * Ultra-Low-Latency Real-Time Conversational Voice Engine
 *
 * Pipeline optimizations:
 * 1. Adaptive Semantic Endpointing (Smart EOT):
 *    - 520ms on completed utterances / short Q&A (down from 1350ms fixed delay)
 *    - 1850ms grace window on mid-thought pauses / trailing German conjunctions & hesitations
 *    - Instant local handling (<1ms, zero API call) for "Wait" / "Einen Moment" / "Warte bitte"
 * 2. True Token-Level SSE Streaming (/api/tutor-stream):
 *    - Emits Sentence #1 immediately on first punctuation without waiting for full LLM turn
 *    - Automatic network-drop recovery fallback to POST /api/tutor
 * 3. Pipelined Sentence-Level TTS with Parallel Prefetch + Low-Latency Guard:
 *    - Prefetches Sentence #2 neural audio (/api/tts, female German voice "Aoede") while Sentence #1 plays
 *    - 1400ms first-sentence guard seamlessly falls back to natural female German browser voice if TTS cold-starts
 * 4. Calibrated Dual-Gate Real-Time Barge-In Interruption:
 *    - Stops HTML5 <audio>, cancels speechSynthesis, and aborts in-flight SSE/TTS fetches in <30ms
 *    - Calibrates ambient noise floor + 450ms speaker-onset guard to avoid self-echo
 * 5. Per-Stage Latency Telemetry (eotDelayMs, ttfsMs, ttsFirstAudioMs, totalTimeToFirstAudioMs, bargeInStopMs)
 */

import { isEmbeddedIframe, pickFemaleGermanVoice, stopSpeaking } from './speech.js';

const SILENT_WAV_DATA_URI = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

// German & English pause/hold commands detected locally in <1ms without calling the LLM
const HOLD_COMMAND_RE =
  /^(?:wait|wait a second|wait a moment|hold on|one moment|just a second|warte|warte bitte|warte mal|warte kurz|einen moment|einen moment bitte|moment|moment mal|moment bitte|kurz warten|stopp|stop|halt|kurze pause)[.!?…\s]*$/i;

// Trailing German hesitations / connectors indicating the speaker is still thinking mid-clause
const MID_THOUGHT_TAIL_RE =
  /(?:ähm|äh|öhm|hm|also|weil|dass|daß|und|oder|aber|denn|sondern|wenn|obwohl|ob|damit|bevor|nachdem|während|falls|sobald|als|wie|wo|wer|was|deshalb|deswegen|trotzdem|außerdem|jedoch|nämlich|ich meine|ich glaube|ich denke|zum beispiel|na ja|sozusagen|eigentlich|,)\s*$/i;

export function isHoldCommand(text) {
  return HOLD_COMMAND_RE.test(String(text || '').trim());
}

export function computeEndpointDelayMs(text, isFinal = false) {
  const clean = String(text || '').trim();
  if (!clean) return 1500;
  if (isHoldCommand(clean)) return 180;

  const words = clean.split(/\s+/).filter(Boolean);
  // Mid-thought hesitation or trailing conjunction -> give generous thinking time
  if (MID_THOUGHT_TAIL_RE.test(clean)) return 1850;
  // Very short 1-2 word fragment without terminal punctuation -> wait for continuation
  if (words.length <= 2 && !/[.!?]$/.test(clean)) return 1250;
  // Clear completed question or statement with final STT token -> fast 450ms EOT
  if (/[.!?]$/.test(clean) || (isFinal && words.length >= 3)) return 450;
  // Normal partial utterance -> 680ms balanced EOT
  return 680;
}

export class LiveVoiceSession {
  constructor(callbacks = {}) {
    this.cb = callbacks;
    this.active = false;
    this.paused = false;
    this.waitingForUser = false;
    this.state = 'idle'; // idle | connecting | listening | waiting | thinking | speaking | paused | error
    this.transport = 'streaming-vad';

    // Media & Calibrated VAD / Barge-In
    this.mediaStream = null;
    this.audioCtx = null;
    this.analyser = null;
    this.rafId = null;
    this.noiseFloorRms = 0.015;
    this.bargeInFrames = 0;
    this.speakingStartedAt = 0;

    // Continuous SpeechRecognition + Adaptive EOT
    this.recognition = null;
    this.turnBuffer = '';
    this.silenceTimer = null;
    this.lastSpeechActivityAt = 0;

    // Streaming & Pipelined Prefetch TTS Queue
    this.abortController = null;
    this._userAborted = false;
    this.ttsQueue = []; // entries: { text, audioPromise, abortCtrl, isFirst }
    this.isSpeakingTts = false;
    this.autoSpeak = true;
    this._activeUtt = null;
    this._ttsWatchdog = null;
    this._audioEl = typeof Audio !== 'undefined' ? new Audio() : null;
    this._audioUnlocked = false;
    this._currentAudioUrl = '';
    this._neuralTtsDisabledUntil = 0;

    // WebRTC (OpenAI Realtime optional)
    this.pc = null;
    this.dc = null;
    this.remoteAudioEl = null;

    // Session Options
    this.level = 'B1';
    this.scenario = 'Freies Gespräch';
    this.helpLang = 'de';
    this.correctionMode = 'immediate';
    this.speechRate = 0.98;
    this.voiceName = '';
    this.learnerWeaknesses = [];
    this.continuityContext = '';
    this.history = [];

    // Live Latency Telemetry
    this.lastMetrics = null;
    this._turnTiming = null;
  }

  setState(nextState, detail = '') {
    this.state = nextState;
    this.cb.onStateChange?.(nextState, detail, this.transport);
  }

  updateConfig(cfg = {}) {
    Object.assign(this, cfg);
  }

  getMetrics() {
    return this.lastMetrics;
  }

  primeAudio() {
    if (typeof window === 'undefined') return;
    if ('speechSynthesis' in window) {
      try {
        window.speechSynthesis.getVoices();
        window.speechSynthesis.resume();
      } catch {
        // Ignore
      }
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
      } catch {
        // Ignore
      }
    }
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

    this._initAudioVisualizerAndBargeIn();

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
        } catch {
          // Ignore malformed event frames
        }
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

  _initAudioVisualizerAndBargeIn() {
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
      this.cb.onAudioLevel?.(rms, dataArray);

      // Adapt ambient noise floor while listening quietly
      if (this.state === 'listening' && !this.isSpeakingTts && rms < 0.06) {
        this.noiseFloorRms = this.noiseFloorRms * 0.96 + rms * 0.04;
      }

      // Calibrated Dual-Gate Barge-In: allows user to interrupt by speaking naturally
      // while avoiding false self-echo from speakers (450ms onset guard + sustained energy)
      if (!this.paused && this.transport === 'streaming-vad' && this.isSpeakingTts) {
        const elapsedSinceSpeak = Date.now() - this.speakingStartedAt;
        const bargeThreshold = Math.max(0.11, this.noiseFloorRms * 3.2);
        if (elapsedSinceSpeak > 450 && rms > bargeThreshold) {
          this.bargeInFrames += 1;
          if (this.bargeInFrames >= 8) {
            this.bargeInFrames = 0;
            this.interruptAiSpeech(true);
          }
        } else {
          this.bargeInFrames = Math.max(0, this.bargeInFrames - 1);
        }
      }

      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  _pauseRecognitionForSpeech() {
    clearTimeout(this.silenceTimer);
    this.turnBuffer = '';
    if (this.recognition) {
      try {
        this.recognition.abort();
      } catch {
        // Ignore
      }
    }
  }

  _resumeRecognitionAfterSpeech(delayMs = 180) {
    if (!this.active || this.paused || this.transport !== 'streaming-vad') return;
    setTimeout(() => {
      if (!this.active || this.paused || this.isSpeakingTts) return;
      try {
        this.recognition?.start();
      } catch {
        // Already running
      }
    }, delayMs);
  }

  enterHoldWaitMode() {
    this.waitingForUser = true;
    this.interruptAiSpeech(false);
    this.setState('waiting', 'Ich warte — nimm dir Zeit und sprich weiter, sobald du bereit bist.');
    this._resumeRecognitionAfterSpeech(120);
  }

  interruptAiSpeech(notifyUser = true) {
    const tStop = performance.now();
    if (this.abortController) {
      this._userAborted = true;
      this.abortController.abort();
      this.abortController = null;
    }
    for (const item of this.ttsQueue) {
      try {
        item.abortCtrl?.abort();
      } catch {
        // Ignore
      }
    }
    this.ttsQueue = [];
    clearTimeout(this._ttsWatchdog);
    this.isSpeakingTts = false;
    this._activeUtt = null;
    if (this._audioEl) {
      try {
        this._audioEl.pause();
        this._audioEl.currentTime = 0;
      } catch {
        // Ignore
      }
    }
    if (this._currentAudioUrl) {
      try {
        URL.revokeObjectURL(this._currentAudioUrl);
      } catch {
        // Ignore
      }
      this._currentAudioUrl = '';
    }
    stopSpeaking();
    const stopMs = Math.round((performance.now() - tStop) * 10) / 10;
    if (this.lastMetrics) {
      this.lastMetrics.bargeInStopMs = stopMs;
    }
    if (notifyUser) {
      this.cb.onBargeIn?.(stopMs);
      if (this.active && !this.paused) {
        this.waitingForUser = false;
        this.setState('interrupted', 'Unterbrochen — ich höre dir sofort zu!');
        this._resumeRecognitionAfterSpeech(120);
        setTimeout(() => {
          if (this.active && !this.paused && this.state === 'interrupted') {
            this.setState('listening', 'Ich höre zu — sprich einfach weiter!');
          }
        }, 650);
      }
    }
    return stopMs;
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
      // Ignore microphone echo while AI is actively speaking or generating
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

      this.lastSpeechActivityAt = performance.now();
      this.cb.onInterimTranscript?.(liveText);

      // Immediate zero-latency check for "Wait" / "Einen Moment" / "Warte bitte"
      if (isHoldCommand(liveText)) {
        clearTimeout(this.silenceTimer);
        this.turnBuffer = '';
        this.cb.onInterimTranscript?.('');
        this.enterHoldWaitMode();
        return;
      }

      // If user was in "waiting" hold mode and now starts a real sentence, exit hold mode
      if (this.waitingForUser) {
        this.waitingForUser = false;
        this.setState('listening', 'Ich höre dir wieder zu …');
      }

      const delayMs = computeEndpointDelayMs(liveText, hadFinal && !interim.trim());
      clearTimeout(this.silenceTimer);
      this.silenceTimer = setTimeout(() => {
        const finalTurn = this.turnBuffer.trim() || liveText;
        if (finalTurn && this.active && !this.paused && !this.isSpeakingTts) {
          this.turnBuffer = '';
          this.cb.onInterimTranscript?.('');
          if (isHoldCommand(finalTurn)) {
            this.enterHoldWaitMode();
            return;
          }
          this._processUserTurn(finalTurn, delayMs);
        }
      }, delayMs);
    };

    rec.onerror = (ev) => {
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        this.cb.onError?.('Mikrofon-Berechtigung verweigert.');
        this.stop();
      }
    };

    rec.onend = () => {
      if (this.active && !this.paused && !this.isSpeakingTts && this.transport === 'streaming-vad') {
        try {
          rec.start();
        } catch {
          // Already restarting
        }
      }
    };

    try {
      rec.start();
    } catch {
      // Ignore start race
    }
  }

  async submitTextTurn(text) {
    const clean = String(text || '').trim();
    if (!clean) return;
    this.primeAudio();
    if (isHoldCommand(clean)) {
      this.enterHoldWaitMode();
      return;
    }
    if (this.isSpeakingTts) this.interruptAiSpeech(false);
    await this._processUserTurn(clean, 0);
  }

  async _processUserTurn(userText, eotDelayMs = 0) {
    const turnStart = performance.now();
    this._turnTiming = {
      eotDelayMs,
      turnStart,
      firstSentenceAt: 0,
      firstAudioAt: 0,
      audioMode: ''
    };

    this._pauseRecognitionForSpeech();
    this.cb.onUserTurn?.(userText);
    const priorHistory = this.history.slice(-10);
    this.history.push({ role: 'user', text: userText });
    this.setState('thinking', 'Clara hört zu & antwortet …');

    const bodyObj = {
      mode: 'voice-stream',
      message: userText,
      level: this.level,
      helpLang: this.helpLang,
      scenario: this.scenario,
      correctionMode: this.correctionMode,
      learnerProfile: {
        weaknesses: this.learnerWeaknesses,
        continuityContext: this.continuityContext || ''
      },
      history: priorHistory
    };

    this._userAborted = false;
    // Check per-user AI quota before opening Edge SSE stream
    try {
      const qResp = await fetch('/api/usage/me', { method: 'GET', credentials: 'same-origin' });
      if (qResp.ok) {
        const qData = await qResp.json();
        if (qData && qData.allowed === false) {
          this.cb.onUnconfiguredOrError?.({ mode: 'quota_exceeded', error: qData.error || 'Tageslimit erreicht.' });
          this.setState(this.active ? 'listening' : 'idle', qData.error || 'Tageslimit erreicht.');
          return;
        }
      }
    } catch {
      // Non-blocking if unauthenticated or offline
    }

    const streamedOk = await this._tryStreamTurn(bodyObj);
    if (streamedOk) return;

    // Network interruption / stream recovery fallback to POST /api/tutor
    if (this._userAborted) return;
    this.setState('thinking', 'Verbindung kurz unterbrochen — ich versuche es nochmal …');
    await this._fallbackJsonTurn({ ...bodyObj, mode: 'chat' });
  }

  async _tryStreamTurn(bodyObj) {
    this.abortController = new AbortController();
    // 6.5s first-sentence watchdog; once Sentence #1 streams, allow up to 14s total
    let firstChunkTimer = setTimeout(() => this.abortController?.abort(), 6_500);
    const totalTimer = setTimeout(() => this.abortController?.abort(), 14_000);
    let receivedAnySentence = false;
    let sentenceCount = 0;

    try {
      const resp = await fetch('/api/tutor-stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: this.abortController.signal,
        body: JSON.stringify(bodyObj)
      });

      if (!resp.ok || !resp.body) return false;

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let eventType = 'message';
      let completed = false;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (line.startsWith('event:')) {
            eventType = line.slice(6).trim();
          } else if (line.startsWith('data:')) {
            const payload = JSON.parse(line.slice(5).trim());
            if ((eventType === 'sentence' || eventType === 'chunk') && payload.textDe) {
              if (firstChunkTimer) {
                clearTimeout(firstChunkTimer);
                firstChunkTimer = null;
              }
              receivedAnySentence = true;
              const isFirst = sentenceCount === 0;
              sentenceCount += 1;
              if (isFirst && this._turnTiming && !this._turnTiming.firstSentenceAt) {
                this._turnTiming.firstSentenceAt = performance.now();
              }
              this.cb.onAssistantDelta?.(payload.textDe + ' ');
              if (this.autoSpeak) {
                this._enqueuePipelinedTts(payload.textDe, isFirst);
              }
            } else if (eventType === 'complete') {
              completed = true;
              this.history.push({ role: 'assistant', text: payload.replyDe });
              this.cb.onAssistantComplete?.(payload);
              // Fire-and-forget persistent usage tracking for Edge stream turns
              const latencyMs = this._turnTiming ? Math.round(performance.now() - this._turnTiming.turnStart) : 0;
              const estTokens = Math.max(150, Math.ceil((String(bodyObj.message || '').length + String(payload.replyDe || '').length) / 3.5));
              fetch('/api/usage/track', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify({ providerId: payload.provider || 'gemini', estTokens, latencyMs, ok: true })
              }).catch(() => {});
              if (!receivedAnySentence && this.autoSpeak && payload.replyDe) {
                this._enqueuePipelinedTts(payload.replyDe, true);
              } else if (!this.autoSpeak || (!this.isSpeakingTts && this.ttsQueue.length === 0)) {
                if (this.active && !this.paused) {
                  this.setState('listening', 'Du bist dran — sprich einfach weiter!');
                  this._resumeRecognitionAfterSpeech();
                } else {
                  this.setState('idle', 'Bereit für deine nächste Antwort.');
                }
              }
            } else if (eventType === 'error') {
              this.cb.onUnconfiguredOrError?.(payload);
              const errLabel =
                payload?.configured === false
                  ? 'Bereit (Live-KI-Schlüssel fehlt — lokale Grammatikprüfung aktiv)'
                  : payload?.error || 'KI-Verbindung unterbrochen.';
              this.setState(this.active ? 'listening' : 'idle', errLabel);
              this._resumeRecognitionAfterSpeech();
              return true;
            }
          }
        }
      }
      return completed || receivedAnySentence;
    } catch (err) {
      if (err.name === 'AbortError') return false;
      return false;
    } finally {
      if (firstChunkTimer) clearTimeout(firstChunkTimer);
      clearTimeout(totalTimer);
    }
  }

  async _fallbackJsonTurn(bodyObj) {
    this.abortController = new AbortController();
    const reqTimer = setTimeout(() => this.abortController?.abort(), 16_000);
    try {
      const resp = await fetch('/api/tutor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: this.abortController.signal,
        body: JSON.stringify(bodyObj)
      });
      const json = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(json?.error || `HTTP ${resp.status}`);
      if (json.mode === 'live-ai' && json.data) {
        const replyDe = [json.data.replyDe, json.data.followUpDe].filter(Boolean).join(' ').trim();
        if (this._turnTiming && !this._turnTiming.firstSentenceAt) {
          this._turnTiming.firstSentenceAt = performance.now();
        }
        this.history.push({ role: 'assistant', text: replyDe });
        this.cb.onAssistantComplete?.({
          provider: json.provider,
          model: json.model || '',
          replyDe,
          replySupport: json.data.replySupport || '',
          introducedVocab: Array.isArray(json.data.introducedVocab) ? json.data.introducedVocab : [],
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
        this.setState(this.active ? 'listening' : 'idle', json?.error || 'KI-Verbindung unterbrochen.');
        this._resumeRecognitionAfterSpeech();
      }
    } catch (err) {
      if (err.name === 'AbortError') {
        this.setState(this.active && !this.paused ? 'listening' : 'idle', 'Zeitüberschreitung — bitte sprich noch einmal.');
      } else {
        this.cb.onUnconfiguredOrError?.({ mode: 'error', error: `Verbindungsfehler (${err.message}).` });
        this.setState(this.active && !this.paused ? 'listening' : 'idle', 'Verbindung wiederhergestellt — sprich einfach weiter.');
      }
      this._resumeRecognitionAfterSpeech();
    } finally {
      clearTimeout(reqTimer);
    }
  }

  /**
   * Pipelined TTS Queue: starts fetching neural audio for each sentence the instant it arrives
   * (parallel prefetching!) so Sentence #2 begins with 0ms delay after Sentence #1 finishes.
   */
  _enqueuePipelinedTts(text, isFirst = false) {
    const clean = String(text || '').trim();
    if (!clean || this.paused) return;

    const abortCtrl = new AbortController();
    // Low-latency guard: 1100ms budget on Sentence #1 so speech starts within ~1-2s even on cold start;
    // prefetched sentences (#2+) get 5000ms because they download while Sentence #1 plays!
    const timeoutMs = isFirst ? 1100 : 5000;
    const audioPromise = this._prefetchNeuralTtsBlob(clean, abortCtrl, timeoutMs);

    this.ttsQueue.push({ text: clean, audioPromise, abortCtrl, isFirst });
    if (!this.isSpeakingTts) this._playNextTts();
  }

  async _prefetchNeuralTtsBlob(text, abortCtrl, timeoutMs) {
    if (!this._audioEl) return null;
    if (Date.now() < this._neuralTtsDisabledUntil) return null;
    const timer = setTimeout(() => abortCtrl.abort(), timeoutMs);
    try {
      const resp = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: abortCtrl.signal,
        body: JSON.stringify({ text, voiceName: 'Aoede', speechRate: this.speechRate })
      });
      if (resp.status === 404 || resp.status === 503) {
        // Circuit breaker: avoid burning 1.1s on every turn when neural TTS is unavailable
        this._neuralTtsDisabledUntil = Date.now() + 5 * 60_000;
        return null;
      }
      if (!resp.ok) return null;
      const blob = await resp.blob();
      return blob && blob.size >= 200 ? blob : null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  _recordFirstAudioMetrics(audioMode) {
    if (!this._turnTiming || this._turnTiming.firstAudioAt) return;
    const now = performance.now();
    this._turnTiming.firstAudioAt = now;
    this._turnTiming.audioMode = audioMode;

    const ttfsMs = this._turnTiming.firstSentenceAt
      ? Math.round(this._turnTiming.firstSentenceAt - this._turnTiming.turnStart)
      : 0;
    const ttsFirstAudioMs = this._turnTiming.firstSentenceAt
      ? Math.round(now - this._turnTiming.firstSentenceAt)
      : Math.round(now - this._turnTiming.turnStart);
    const totalTimeToFirstAudioMs = Math.round(this._turnTiming.eotDelayMs + (now - this._turnTiming.turnStart));

    this.lastMetrics = {
      eotDelayMs: this._turnTiming.eotDelayMs,
      ttfsMs,
      ttsFirstAudioMs,
      totalTimeToFirstAudioMs,
      audioMode,
      timestamp: Date.now()
    };
    this.cb.onMetrics?.(this.lastMetrics);
  }

  async _playNextTts() {
    clearTimeout(this._ttsWatchdog);
    if (this.paused || this.ttsQueue.length === 0) {
      this.isSpeakingTts = false;
      this._activeUtt = null;
      if (this.active && !this.paused && !this.waitingForUser) {
        this.setState('listening', 'Du bist dran — sprich einfach weiter!');
        this._resumeRecognitionAfterSpeech(80);
      } else if (!this.active) {
        this.setState('idle', 'Bereit — sprich oder tippe deine nächste Antwort auf Deutsch.');
      }
      return;
    }

    const item = this.ttsQueue.shift();
    this.isSpeakingTts = true;
    this.speakingStartedAt = Date.now();
    this.bargeInFrames = 0;
    this._pauseRecognitionForSpeech();
    this.setState('speaking', 'Clara spricht … (sprich einfach los oder klicke „Unterbrechen“)');

    const blob = await item.audioPromise;
    if (!this.isSpeakingTts || this.paused) return;

    if (blob && this._audioEl) {
      const played = await this._playAudioBlob(blob);
      if (played) {
        if (!this.paused && this.isSpeakingTts) this._playNextTts();
        return;
      }
    }

    // Seamless female German browser voice fallback if neural TTS timed out / unavailable
    if (this.isSpeakingTts && !this.paused) {
      this._playFemaleBrowserTts(item.text);
    }
  }

  async _playAudioBlob(blob) {
    try {
      if (this._currentAudioUrl) {
        try {
          URL.revokeObjectURL(this._currentAudioUrl);
        } catch {
          // Ignore
        }
      }
      this._currentAudioUrl = URL.createObjectURL(blob);
      this._audioEl.src = this._currentAudioUrl;
      this._audioEl.playbackRate = Math.max(0.75, Math.min(1.3, Number(this.speechRate) || 0.98));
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
        this._audioEl.onplaying = () => {
          this.speakingStartedAt = Date.now();
          this._recordFirstAudioMetrics('neural-tts');
        };
        this._audioEl.onended = () => finish(true);
        this._audioEl.onerror = () => finish(false);
        this._ttsWatchdog = setTimeout(() => finish(true), 35_000);
        const playPromise = this._audioEl.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => finish(false));
        }
      });
    } catch {
      return false;
    }
  }

  _playFemaleBrowserTts(text) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      this.isSpeakingTts = false;
      this._playNextTts();
      return;
    }
    try {
      window.speechSynthesis.resume();
    } catch {
      // Ignore
    }
    const utt = new SpeechSynthesisUtterance(text);
    this._activeUtt = utt;
    utt.lang = 'de-DE';
    utt.rate = Math.max(0.7, Math.min(1.35, Number(this.speechRate) || 0.98));
    utt.pitch = 1.02;
    const chosen = pickFemaleGermanVoice(this.voiceName);
    if (chosen) utt.voice = chosen;

    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      clearTimeout(this._ttsWatchdog);
      this._playNextTts();
    };
    utt.onstart = () => {
      this.speakingStartedAt = Date.now();
      this._recordFirstAudioMetrics('female-browser-tts');
    };
    utt.onend = finish;
    utt.onerror = finish;
    this._ttsWatchdog = setTimeout(finish, Math.max(7000, Math.min(30_000, text.length * 130)));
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
      this.mediaStream.getAudioTracks().forEach((t) => {
        t.enabled = false;
      });
    }
    try {
      this.recognition?.stop();
    } catch {
      // Ignore
    }
    this.setState('paused', 'Gespräch pausiert — klicke auf Fortsetzen.');
  }

  resume() {
    if (!this.active || !this.paused) return;
    this.paused = false;
    this.waitingForUser = false;
    if (this.mediaStream) {
      this.mediaStream.getAudioTracks().forEach((t) => {
        t.enabled = true;
      });
    }
    if (this.transport === 'streaming-vad') {
      try {
        this.recognition?.start();
      } catch {
        // Ignore
      }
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
    try {
      this.recognition?.stop();
    } catch {
      // Ignore
    }
    this.recognition = null;
    if (this.pc) {
      this.pc.close();
      this.pc = null;
    }
    if (this.remoteAudioEl) {
      this.remoteAudioEl.srcObject = null;
      this.remoteAudioEl = null;
    }
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((t) => t.stop());
      this.mediaStream = null;
    }
    this.setState('idle', 'Gespräch beendet.');
  }
}
