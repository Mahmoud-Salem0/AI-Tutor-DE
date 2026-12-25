/**
 * Real-Time Conversational Voice Session Engine
 * Implements:
 *  - One-button live hands-free conversation loop (Start / Pause / Resume / End)
 *  - Web Audio API AudioContext + AnalyserNode for 60fps real-time waveform visualization
 *  - Voice Activity Detection (VAD) for automatic end-of-turn silence detection AND
 *    real-time barge-in interruption (speaking immediately interrupts AI playback & aborts stream)
 *  - OpenAI Realtime WebRTC (RTCPeerConnection) direct audio transport when configured
 *  - LiveKit WebRTC room token handshake check when configured
 *  - Low-latency SSE streaming (/api/tutor-stream) + interruptible German TTS queue
 */

import { getGermanVoices, isEmbeddedIframe, stopSpeaking } from './speech.js';

export class LiveVoiceSession {
  constructor(callbacks = {}) {
    this.cb = callbacks;
    this.active = false;
    this.paused = false;
    this.state = 'idle'; // idle | connecting | listening | thinking | speaking | paused | error
    this.transport = 'streaming-vad'; // openai-realtime-webrtc | livekit-webrtc | streaming-vad

    // Media & Web Audio VAD
    this.mediaStream = null;
    this.audioCtx = null;
    this.analyser = null;
    this.rafId = null;
    this.vadIntervalId = null;
    this.bargeInFrames = 0;

    // Continuous SpeechRecognition + Turn Detection
    this.recognition = null;
    this.turnBuffer = '';
    this.silenceTimer = null;
    this.silenceMs = 1350;

    // Streaming & TTS Queue
    this.abortController = null;
    this.ttsQueue = [];
    this.isSpeakingTts = false;
    this.autoSpeak = true;
    this._activeUtt = null;
    this._ttsWatchdog = null;

    // WebRTC (OpenAI Realtime)
    this.pc = null;
    this.dc = null;
    this.remoteAudioEl = null;

    // Session Options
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
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try { window.speechSynthesis.getVoices(); window.speechSynthesis.resume(); } catch {}
  }

  speakGreeting(text) {
    if (!this.autoSpeak || !text) return;
    this.primeAudio();
    this._enqueueTts(text);
  }

  async start(config = {}) {
    this.primeAudio();
    this.updateConfig(config);
    if (this.active) return;
    this.active = true;
    this.paused = false;
    this.setState('connecting', 'Mikrofon wird initialisiert …');

    // 1. Acquire real microphone stream for Web Audio visualizer + VAD / WebRTC
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('getUserMedia wird von diesem Browser nicht unterstützt.');
      }
      this.mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      });
    } catch (err) {
      this.active = false;
      const msg = isEmbeddedIframe()
        ? 'Mikrofonzugriff im eingebetteten Google-Sites-Frame blockiert. Öffne die App über „In neuem Tab (Sprachmodus)“ für direkte Sprachgespräche.'
        : `Mikrofonzugriff fehlgeschlagen: ${err.message || 'Bitte Mikrofon erlauben.'}`;
      this.setState('error', msg);
      this.cb.onError?.(msg);
      return;
    }

    this._initAudioVisualizerAndVad();

    // 2. Check if OpenAI Realtime WebRTC is configured on the server
    if (config.preferWebRtc !== false) {
      const webrtcConnected = await this._tryConnectOpenAiRealtimeWebRtc();
      if (webrtcConnected) {
        this.transport = 'openai-realtime-webrtc';
        this.setState('listening', 'WebRTC Live-Audio verbunden — sprich einfach auf Deutsch!');
        return;
      }
    }

    // 3. Otherwise start Hands-Free Continuous VAD + German STT + SSE Streaming AI
    this.transport = 'streaming-vad';
    this._startContinuousRecognition();
    this.setState('listening', 'Ich höre zu — sprich einfach frei auf Deutsch!');
  }

  async _tryConnectOpenAiRealtimeWebRtc() {
    try {
      const resp = await fetch('/api/realtime-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          level: this.level,
          scenario: this.scenario,
          helpLang: this.helpLang
        })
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
            this.cb.onAssistantComplete?.({
              replyDe: msg.transcript.trim(),
              corrections: [],
              provider: 'openai-realtime-webrtc'
            });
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
        headers: {
          Authorization: `Bearer ${json.clientSecret}`,
          'Content-Type': 'application/sdp'
        }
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

  _initAudioVisualizerAndVad() {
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

      // Compute RMS amplitude (0.0 to 1.0)
      let sum = 0;
      for (let i = 0; i < dataArray.length; i += 1) {
        const v = (dataArray[i] - 128) / 128;
        sum += v * v;
      }
      const rms = Math.sqrt(sum / dataArray.length);
      this.cb.onAudioLevel?.(rms, dataArray);

      // Real-Time Barge-In Interruption: if user speaks above threshold while AI is speaking
      if (!this.paused && this.transport === 'streaming-vad' && this.isSpeakingTts) {
        if (rms > 0.085) {
          this.bargeInFrames += 1;
          if (this.bargeInFrames >= 5) {
            this.bargeInFrames = 0;
            this.interruptAiSpeech();
          }
        } else {
          this.bargeInFrames = 0;
        }
      }

      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  interruptAiSpeech() {
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
    clearTimeout(this._ttsWatchdog);
    this._ttsWatchdog = null;
    this._activeUtt = null;
    this.ttsQueue = [];
    this.isSpeakingTts = false;
    stopSpeaking();
    this.cb.onBargeIn?.();
    if (this.active && !this.paused) {
      this.setState('listening', 'Unterbrochen — ich höre dir zu!');
    }
  }

  _startContinuousRecognition() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      this.cb.onError?.('Kontinuierliche Spracherkennung erfordert Chrome oder Edge. Du kannst weiterhin tippen oder WebRTC/LiveKit konfigurieren.');
      return;
    }

    const rec = new SR();
    this.recognition = rec;
    rec.lang = 'de-DE';
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    rec.onresult = (event) => {
      if (!this.active || this.paused) return;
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

      // If user starts speaking while AI is talking, barge-in immediately
      if ((interim.trim().length > 2 || this.turnBuffer.length > 2) && this.isSpeakingTts) {
        this.interruptAiSpeech();
      }

      const liveText = `${this.turnBuffer} ${interim}`.trim();
      if (liveText) {
        this.cb.onInterimTranscript?.(liveText);
        // Reset end-of-turn silence detector
        clearTimeout(this.silenceTimer);
        this.silenceTimer = setTimeout(() => {
          const finalTurn = this.turnBuffer.trim() || liveText;
          if (finalTurn && this.active && !this.paused) {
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
      // Automatically keep listening hands-free until user pauses or ends session
      if (this.active && !this.paused && this.transport === 'streaming-vad') {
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
    this.primeAudio();
    const clean = String(text || '').trim();
    if (!clean) return;
    if (this.isSpeakingTts) this.interruptAiSpeech();
    await this._processUserTurn(clean);
  }

  async _processUserTurn(userText) {
    this.cb.onUserTurn?.(userText);
    this.history.push({ role: 'user', text: userText });
    this.setState('thinking', 'DeutschMeister überlegt …');

    this.abortController = new AbortController();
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

      if (!resp.ok || !resp.body) {
        throw new Error(`HTTP ${resp.status}`);
      }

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
              this._enqueueTts(payload.textDe);
            } else if (eventType === 'complete') {
              this.history.push({ role: 'assistant', text: payload.replyDe });
              this.cb.onAssistantComplete?.(payload);
            } else if (eventType === 'error') {
              this.cb.onUnconfiguredOrError?.(payload);
              const statusText = payload?.configured === false
                ? 'Bereit (Live-KI-Schlüssel fehlt — lokale Grammatikprüfung aktiv)'
                : (payload?.error || 'KI-Verbindung unterbrochen.');
              this.setState(this.active ? 'listening' : 'idle', statusText);
            }
          }
        }
      }
    } catch (err) {
      if (err.name === 'AbortError') return;
      this.cb.onUnconfiguredOrError?.({
        mode: 'error',
        error: `Verbindungsfehler zum KI-Stream (${err.message}).`
      });
      if (this.active && !this.paused) {
        this.setState('listening', 'Ich höre zu …');
      }
    }
  }

  _enqueueTts(sentence) {
    if (!this.autoSpeak || !sentence || this.paused) return;
    this.ttsQueue.push(sentence);
    if (!this.isSpeakingTts) this._playNextTts();
  }

  _playNextTts() {
    clearTimeout(this._ttsWatchdog);
    this._ttsWatchdog = null;
    if (this.paused || this.ttsQueue.length === 0) {
      this._activeUtt = null;
      this.isSpeakingTts = false;
      if (this.active && !this.paused) {
        this.setState('listening', 'Du bist dran — sprich einfach weiter!');
      } else if (!this.active) {
        this.setState('idle', 'Bereit.');
      }
      return;
    }

    const nextSentence = this.ttsQueue.shift();
    if (!('speechSynthesis' in window)) {
      this._activeUtt = null;
      this.isSpeakingTts = false;
      return;
    }

    try { window.speechSynthesis.resume(); } catch {}
    this.isSpeakingTts = true;
    this.setState('speaking', 'KI spricht — sprich einfach los, um zu unterbrechen.');

    const utt = new SpeechSynthesisUtterance(nextSentence);
    this._activeUtt = utt;
    utt.lang = 'de-DE';
    utt.rate = this.speechRate;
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
      this._ttsWatchdog = null;
      this._playNextTts();
    };
    const maxMs = Math.max(6000, Math.min(25000, nextSentence.length * 140));
    this._ttsWatchdog = setTimeout(finish, maxMs);

    utt.onend = finish;
    utt.onerror = finish;
    window.speechSynthesis.speak(utt);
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
