import { getGermanVoices, isEmbeddedIframe, stopSpeaking } from './speech.js';

const SILENT_WAV_DATA_URI = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

export class LiveVoiceSession {
  constructor(callbacks = {}) {
    this.cb = callbacks;
    this.active = false;
    this.paused = false;
    this.state = 'idle';
    this.transport = 'streaming-vad';

    this.mediaStream = null;
    this.audioCtx = null;
    this.analyser = null;
    this.rafId = null;

    this.recognition = null;
    this.turnBuffer = '';
    this.silenceTimer = null;
    this.silenceMs = 1350;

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

  speakGreeting(text) {
    if (!this.autoSpeak || !text) return;
    this.primeAudio();
    this._enqueueTts(text);
  }

  speakReply(text) {
    if (!text) return;
    this.primeAudio();
    this.interruptAiSpeech();
    this._enqueueTts(text);
  }

  async start(config = {}) {
    this.updateConfig(config);
    this.primeAudio();
    if (this.active) return;
    this.active = true;
    this.paused = false;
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

    if (config.preferWebRtc !== false) {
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
        this.setState('speaking', 'KI spricht (WebRTC) — du kannst jederzeit unterbrechen.');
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

  _resumeRecognitionAfterSpeech() {
    if (!this.active || this.paused || this.transport !== 'streaming-vad') return;
    setTimeout(() => {
      if (!this.active || this.paused || this.isSpeakingTts) return;
      try { this.recognition?.start(); } catch {}
    }, 250);
  }

  interruptAiSpeech() {
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
    if (this.ttsAbortController) {
      this.ttsAbortController.abort();
      this.ttsAbortController = null;
    }
    clearTimeout(this._ttsWatchdog);
    this.ttsQueue = [];
    this.isSpeakingTts = false;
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
    this.cb.onBargeIn?.();
    if (this.active && !this.paused) {
      this.setState('listening', 'Unterbrochen — ich höre dir zu!');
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
      // Ignore microphone echo while AI is speaking or thinking
      if (!this.active || this.paused || this.isSpeakingTts || this.state === 'thinking') return;
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const res = event.results[i];
        const transcript = res[0].transcript;
        if (res.isFinal) {
          this.turnBuffer = `${this.turnBuffer} ${transcript}`.trim();
        } else {
          interim += transcript;
        }
      }

      const liveText = `${this.turnBuffer} ${interim}`.trim();
      if (liveText) {
        this.cb.onInterimTranscript?.(liveText);
        clearTimeout(this.silenceTimer);
        this.silenceTimer = setTimeout(() => {
          const finalTurn = this.turnBuffer.trim() || liveText;
          if (finalTurn && this.active && !this.paused && !this.isSpeakingTts) {
            this.turnBuffer = '';
            this.cb.onInterimTranscript?.('');
            this._processUserTurn(finalTurn);
          }
        }, this.silenceMs);
      }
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
    if (this.isSpeakingTts) this.interruptAiSpeech();
    await this._processUserTurn(clean);
  }

  async _processUserTurn(userText) {
    this._pauseRecognitionForSpeech();
    this.cb.onUserTurn?.(userText);
    this.history.push({ role: 'user', text: userText });
    this.setState('thinking', 'DeutschMeister überlegt …');

    this.abortController = new AbortController(); const reqTimer = setTimeout(() => this.abortController?.abort(), 15000);
    try {
      const resp = await fetch('/api/tutor-stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: this.abortController.signal,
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

      if (!resp.ok || !resp.body) throw new Error(`HTTP ${resp.status}`);

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let eventType = 'message';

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
            if (eventType === 'chunk' && payload.textDe) {
              this.cb.onAssistantDelta?.(payload.textDe + ' ');
            } else if (eventType === 'complete') {
              this.history.push({ role: 'assistant', text: payload.replyDe });
              this.cb.onAssistantComplete?.(payload);
              if (this.autoSpeak && payload.replyDe) {
                this._enqueueTts(payload.replyDe);
              } else if (this.active && !this.paused) {
                this.setState('listening', 'Du bist dran — sprich einfach weiter!');
                this._resumeRecognitionAfterSpeech();
              } else {
                this.setState('idle', 'Bereit für deine nächste Antwort.');
              }
            } else if (eventType === 'error') {
              this.cb.onUnconfiguredOrError?.(payload);
              const errLabel = payload?.configured === false
                ? 'Bereit (Live-KI-Schlüssel fehlt — lokale Grammatikprüfung aktiv)'
                : (payload?.error || 'KI-Verbindung unterbrochen.');
              this.setState(this.active ? 'listening' : 'idle', errLabel);
              this._resumeRecognitionAfterSpeech();
            }
          }
        }
      }
    } catch (err) {
      if (err.name !== 'AbortError') { try { const fb = await fetch('/api/tutor', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mode: 'chat', message: userText, level: this.level, helpLang: this.helpLang, scenario: this.scenario, correctionMode: this.correctionMode, learnerProfile: { weaknesses: this.learnerWeaknesses }, history: this.history.slice(-10) }) }); const fbJson = await fb.json(); if (fb.ok && fbJson?.mode === 'live-ai' && fbJson?.data) { const d = fbJson.data; const replyDe = [d.replyDe, d.followUpDe].filter(Boolean).join(' ').trim(); this.history.push({ role: 'assistant', text: replyDe }); this.cb.onAssistantComplete?.({ provider: fbJson.provider || '', model: fbJson.model || '', replyDe, replySupport: d.replySupport || '', introducedVocab: d.introducedVocab || [], corrections: Array.isArray(d.corrections) ? d.corrections : [] }); if (this.autoSpeak && replyDe) this._enqueueTts(replyDe); else if (this.active && !this.paused) { this.setState('listening', 'Du bist dran — sprich einfach weiter!'); this._resumeRecognitionAfterSpeech(); } else { this.setState('idle', 'Bereit für deine nächste Antwort.'); } return; } } catch {} } if (err.name === 'AbortError') { this.setState(this.active && !this.paused ? 'listening' : 'idle', 'Zeitüberschreitung — bitte erneut versuchen.'); this._resumeRecognitionAfterSpeech(); return; }
      this.cb.onUnconfiguredOrError?.({ mode: 'error', error: `Verbindungsfehler zum KI-Stream (${err.message}).` });
      this.setState(this.active && !this.paused ? 'listening' : 'idle', 'Bereit für deine nächste Nachricht.');
      this._resumeRecognitionAfterSpeech();
    } finally { clearTimeout(reqTimer); }
  }

  _enqueueTts(text) {
    if (!text || this.paused) return;
    this.ttsQueue.push(text);
    if (!this.isSpeakingTts) this._playNextTts();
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

    const nextText = this.ttsQueue.shift();
    this.isSpeakingTts = true;
    this._pauseRecognitionForSpeech();
    this.setState('speaking', 'DeutschMeister spricht … (zum Unterbrechen „Unterbrechen“ klicken)');

    // 1. Try human-like neural Gemini TTS via /api/tts
    const playedNeural = await this._tryPlayNeuralTts(nextText);
    if (playedNeural) {
      if (!this.paused) this._playNextTts();
      return;
    }

    // 2. Fallback to browser German SpeechSynthesis
    this._playBrowserTts(nextText);
  }

  async _tryPlayNeuralTts(text) {
    if (!this._audioEl) return false;
    try {
      this.ttsAbortController = new AbortController();
      const timeoutId = setTimeout(() => this.ttsAbortController?.abort(), 9000);
      const resp = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: this.ttsAbortController.signal,
        body: JSON.stringify({ text, speechRate: this.speechRate })
      });
      clearTimeout(timeoutId);
      if (!resp.ok) return false;
      const blob = await resp.blob();
      if (!blob || blob.size < 200 || !this.isSpeakingTts) return false;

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
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => finish(false));
        }
      });
    } catch {
      return false;
    }
  }

  _playBrowserTts(text) {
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
    const voices = getGermanVoices();
    const chosen =
      (this.voiceName && voices.find((v) => v.name === this.voiceName)) ||
      voices.find((v) => /google|natural|online|katja|conrad|anna/i.test(v.name)) ||
      voices[0];
    if (chosen) utt.voice = chosen;

    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      clearTimeout(this._ttsWatchdog);
      this._playNextTts();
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
    this.interruptAiSpeech();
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
    clearTimeout(this.silenceTimer);
    cancelAnimationFrame(this.rafId);
    this.interruptAiSpeech();
    try { this.recognition?.stop(); } catch {}
    this.recognition = null;
    if (this.pc) { this.pc.close(); this.pc = null; }
    if (this.remoteAudioEl) { this.remoteAudioEl.srcObject = null; this.remoteAudioEl = null; }
    if (this.audioCtx) { this.audioCtx.close().catch(() => {}); this.audioCtx = null; }
    if (this.mediaStream) { this.mediaStream.getTracks().forEach((t) => t.stop()); this.mediaStream = null; }
    this.setState('idle', 'Gespräch beendet.');
  }
}
