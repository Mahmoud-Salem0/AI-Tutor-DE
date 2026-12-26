/**
 * Patient Real-Time Conversational Voice Engine (Adaptive EOT + Instant Barge-In)
 */

import { isEmbeddedIframe, pickFemaleGermanVoice, stopSpeaking } from './speech.js';
import { AdaptiveVadGate } from './vad-gate.js';

const SILENT_WAV_DATA_URI = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

export const RESPONSE_TIMING_PRESETS = {
  relaxed: { label: 'Entspannt', baseMs: 5200, completeMs: 4200, shortFragmentMs: 5800, incompleteMs: 6500, slowBonusMs: 1200, maxMs: 8500 },
  normal: { label: 'Normal', baseMs: 4200, completeMs: 3400, shortFragmentMs: 4600, incompleteMs: 5200, slowBonusMs: 1000, maxMs: 7000 },
  fast: { label: 'Schnell', baseMs: 2000, completeMs: 1400, shortFragmentMs: 2500, incompleteMs: 3000, slowBonusMs: 600, maxMs: 4200 }
};

const HOLD_COMMAND_RE =
  /^(?:wait|wait a second|wait a moment|hold on|one moment|just a second|warte|warte bitte|warte mal|warte kurz|einen moment|einen moment bitte|moment|moment mal|moment bitte|kurz warten|stopp|stop|halt|kurze pause)[.!?…\s]*$/i;

const MID_THOUGHT_TAIL_RE =
  /(?:\b(?:ähm|äh|öhm|hm|hmm|mhm|also|weil|dass|daß|und|oder|aber|denn|sondern|wenn|obwohl|ob|damit|bevor|nachdem|während|falls|sobald|als|wie|wo|wer|was|deshalb|deswegen|trotzdem|außerdem|jedoch|nämlich|trotz|ich meine|ich glaube|ich denke|zum beispiel|na ja|sozusagen|eigentlich|quasi|der|die|das|den|dem|des|ein|eine|einen|einem|einer|eines|mein|meine|meinen|dein|deine|kein|keine|keinen|dieser|diese|dieses|in|im|ins|an|am|ans|auf|aus|bei|beim|mit|nach|seit|von|vom|zu|zum|zur|für|gegen|ohne|um|über|unter|vor|hinter|neben|zwischen|durch|kann|kannst|können|könnte|will|willst|wollen|muss|musst|müssen|müsste|darf|dürfen|soll|sollen|sollte|möchte|möchten|habe|hast|hat|haben|hatte|bin|bist|ist|sind|war|werde|wirst|wird|werden|würde)|,|…|\.\.\.)\s*$/i;

export function isHoldCommand(text) {
  return HOLD_COMMAND_RE.test(String(text || '').trim());
}

export function isIncompleteGermanUtterance(text) {
  const clean = String(text || '').trim();
  if (!clean) return true;
  if (/[.!?]$/.test(clean) && !/\.\.\.$/.test(clean)) return false;
  return MID_THOUGHT_TAIL_RE.test(clean);
}

export function computeEndpointDelayMs(text, isFinal = false, options = {}) {
  const timingKey = typeof options === 'string' ? options : options?.responseTiming;
  const preset = RESPONSE_TIMING_PRESETS[timingKey] || RESPONSE_TIMING_PRESETS.normal;
  const pauseCount = typeof options === 'object' && options ? Math.max(0, Number(options.pauseCount) || 0) : 0;
  const clean = String(text || '').trim();
  if (!clean) return preset.baseMs;
  if (isHoldCommand(clean)) return 180;
  const words = clean.split(/\s+/).filter(Boolean);
  const hasTerminalPunct = /[.!?]$/.test(clean) && !/\.\.\.$/.test(clean);
  let delay = preset.baseMs;
  if (isIncompleteGermanUtterance(clean)) delay = preset.incompleteMs;
  else if (words.length <= 2 && !hasTerminalPunct) delay = preset.shortFragmentMs;
  else if (hasTerminalPunct && isFinal && words.length >= 3) delay = preset.completeMs;
  if (pauseCount >= 1) delay = Math.min(preset.maxMs, delay + Math.min(pauseCount, 2) * preset.slowBonusMs);
  return delay;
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
    this.vadGate = new AdaptiveVadGate({ initialNoiseFloor: 0.015 });

    // Continuous SpeechRecognition + Adaptive EOT
    this.recognition = null;
    this.turnBuffer = '';
    this.silenceTimer = null;
    this.lastSpeechActivityAt = 0;
    this._turnPauseCount = 0;
    this._isUserSpeakingMic = false;
    this._lastVoiceEnergyAt = 0;

    // Streaming & Pipelined Prefetch TTS Queue
    this.abortController = null;
    this._userAborted = false;
    this._playbackGen = 0;
    this._isProcessingTurn = false;
    this._currentStreamText = '';
    this._currentTurnCommitted = false;
    this._activeStreamReader = null;
    this._interruptedResetTimer = null;
    this._resumeRecTimer = null;
    this._pendingAudioResolve = null;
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
    this.responseTiming = 'normal';
    this.voiceName = '';
    this.learnerWeaknesses = [];
    this.continuityContext = '';
    this.isAuthenticated = false;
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

  getVadStats() {
    return this.vadGate ? this.vadGate.getStats() : null;
  }

  attachSileroOnnx(predictorFn) {
    if (this.vadGate) this.vadGate.attachSileroOnnx(predictorFn);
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
    this.audioCtx = new AudioCtx(); if (this.audioCtx.state === 'suspended' && typeof this.audioCtx.resume === 'function') { this.audioCtx.resume().catch(() => {}); }
    const source = this.audioCtx.createMediaStreamSource(this.mediaStream);
    this.analyser = this.audioCtx.createAnalyser();
    this.analyser.fftSize = 256;
    source.connect(this.analyser);

    const dataArray = new Uint8Array(this.analyser.frequencyBinCount);
    const freqArray = new Uint8Array(this.analyser.frequencyBinCount);
    const loop = () => {
      if (!this.active || !this.analyser) return;
      this.analyser.getByteTimeDomainData(dataArray);
      this.analyser.getByteFrequencyData(freqArray);

      const vadRes = this.vadGate.evaluateFrame(dataArray, freqArray);
      const rms = vadRes.rms;
      this.cb.onAudioLevel?.(rms, dataArray, vadRes);
      this.processAudioLevel(rms, vadRes);

      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  processAudioLevel(rms, vadRes = null) {
    if (!this.active || this.paused) return;
    const now = Date.now();
    if ((this.state === 'listening' || this.state === 'waiting') && !this.isSpeakingTts && rms < 0.06) {
      this.noiseFloorRms = vadRes ? vadRes.noiseFloorRms : this.noiseFloorRms * 0.96 + rms * 0.04;
    }
    if (!this.isSpeakingTts && (this.state === 'listening' || this.state === 'waiting' || this.state === 'interrupted')) {
      const speechThreshold = Math.max(0.035, this.noiseFloorRms * 2.2);
      const speechDetected = vadRes ? vadRes.isSpeech : rms > speechThreshold;
      if (speechDetected) {
        this._isUserSpeakingMic = true;
        this._lastVoiceEnergyAt = now;
      } else if (now - this._lastVoiceEnergyAt > 450) {
        this._isUserSpeakingMic = false;
      }
    }
    const canBargeIn = this.transport === 'streaming-vad' && (this.isSpeakingTts || this.state === 'speaking' || this.state === 'thinking');
    if (canBargeIn) {
      const elapsedSinceSpeak = this.isSpeakingTts ? now - this.speakingStartedAt : 9999;
      const bargeThreshold = Math.max(0.11, this.noiseFloorRms * 3.2);
      if (elapsedSinceSpeak > 400 && rms > bargeThreshold) {
        this.bargeInFrames += 1;
        if (this.bargeInFrames >= 6) {
          this.bargeInFrames = 0;
          this.interruptAiSpeech(true);
        }
      } else {
        this.bargeInFrames = Math.max(0, this.bargeInFrames - 1);
      }
    }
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
    this._playbackGen += 1;
    clearTimeout(this._interruptedResetTimer);
    clearTimeout(this._resumeRecTimer);
    clearTimeout(this._ttsWatchdog);
    clearTimeout(this.silenceTimer);
    this.bargeInFrames = 0;
    this._isProcessingTurn = false;
    if (this.abortController) {
      this._userAborted = true;
      this.abortController.abort();
      this.abortController = null;
    }
    if (this._activeStreamReader) {
      try {
        this._activeStreamReader.cancel().catch(() => {});
      } catch {
        // Ignore
      }
      this._activeStreamReader = null;
    }
    for (const item of this.ttsQueue) {
      try {
        item.abortCtrl?.abort();
      } catch {
        // Ignore
      }
    }
    this.ttsQueue = [];
    this.isSpeakingTts = false;
    this._activeUtt = null;
    if (this._pendingAudioResolve) {
      const res = this._pendingAudioResolve;
      this._pendingAudioResolve = null;
      res(false);
    }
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
    if (this.dc?.readyState === 'open') {
      try {
        this.dc.send(JSON.stringify({ type: 'response.cancel' }));
      } catch {
        // Ignore
      }
    }
    stopSpeaking();
    const stopMs = Math.round((performance.now() - tStop) * 10) / 10;
    if (this.lastMetrics) {
      this.lastMetrics.bargeInStopMs = stopMs;
    }
    const partialSpoken = String(this._currentStreamText || '').trim();
    if (notifyUser && partialSpoken && !this._currentTurnCommitted) {
      this._currentTurnCommitted = true;
      this.history.push({ role: 'assistant', text: `${partialSpoken} [unterbrochen]` });
      this.cb.onAssistantInterrupted?.({ partialText: partialSpoken, stopMs });
    }
    this._currentStreamText = '';
    if (notifyUser) {
      this.cb.onBargeIn?.(stopMs);
      if (this.active && !this.paused) {
        this.waitingForUser = false;
        this.setState('interrupted', 'Unterbrochen — ich höre dir sofort zu!');
        this._resumeRecognitionAfterSpeech(40);
        this._interruptedResetTimer = setTimeout(() => {
          if (this.active && !this.paused && this.state === 'interrupted') {
            this.setState('listening', 'Ich höre zu — sprich einfach weiter!');
          }
        }, 350);
      }
    }
    return stopMs;
  }

  _scheduleEndpointCommit(liveText, delayMs) {
    clearTimeout(this.silenceTimer);
    this.silenceTimer = setTimeout(() => {
      if (!this.active || this.paused || this.isSpeakingTts) return;
      if (this._isUserSpeakingMic || (this._lastVoiceEnergyAt > 0 && Date.now() - this._lastVoiceEnergyAt < 900)) {
        this._scheduleEndpointCommit(this.turnBuffer.trim() || liveText, 1200);
        return;
      }
      const finalTurn = this.turnBuffer.trim() || liveText;
      if (finalTurn) {
        this.turnBuffer = '';
        this._turnPauseCount = 0;
        this.cb.onInterimTranscript?.('');
        if (isHoldCommand(finalTurn)) {
          this.enterHoldWaitMode();
          return;
        }
        this._processUserTurn(finalTurn, delayMs);
      }
    }, delayMs);
  }

  _startContinuousRecognition() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      if (typeof MediaRecorder !== 'undefined' && this.mediaStream && typeof fetch === 'function') { this._startMediaRecorderFallback(); return; } const isIosChrome = typeof navigator !== 'undefined' && /CriOS/i.test(navigator.userAgent || ''); this.cb.onError?.(isIosChrome ? 'Kontinuierliche Spracherkennung auf iOS Chrome erfordert Mikrofonzugriff.' : 'Kontinuierliche Spracherkennung erfordert Chrome oder Edge. Du kannst weiterhin tippen.');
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

      const nowPerf = performance.now();
      if (this.lastSpeechActivityAt > 0 && this.turnBuffer && nowPerf - this.lastSpeechActivityAt > 1200) {
        this._turnPauseCount += 1;
      }
      this.lastSpeechActivityAt = nowPerf;
      this.cb.onInterimTranscript?.(liveText);

      // Immediate zero-latency check for "Wait" / "Einen Moment" / "Warte bitte"
      if (isHoldCommand(liveText)) {
        clearTimeout(this.silenceTimer);
        this.turnBuffer = '';
        this._turnPauseCount = 0;
        this.cb.onInterimTranscript?.('');
        this.enterHoldWaitMode();
        return;
      }

      // If user was in "waiting" hold mode or "interrupted" and starts speaking, enter listening
      if (this.waitingForUser || this.state === 'interrupted') {
        this.waitingForUser = false;
        clearTimeout(this._interruptedResetTimer);
        this.setState('listening', 'Ich höre dir wieder zu …');
      }

      const delayMs = computeEndpointDelayMs(liveText, hadFinal && !interim.trim(), {
        responseTiming: this.responseTiming,
        pauseCount: this._turnPauseCount
      });
      this._scheduleEndpointCommit(liveText, delayMs);
    };

    rec.onerror = (ev) => {
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        this.cb.onError?.('Mikrofon-Berechtigung verweigert.');
        this.stop();
      }
    };

    rec.onend = () => { clearTimeout(this._recRestartTimer); if (this.active && !this.paused && !this.isSpeakingTts && this.transport === 'streaming-vad') { this._recRestartTimer = setTimeout(() => { if (!this.active || this.paused || this.isSpeakingTts || this.transport !== 'streaming-vad') return; try { rec.start(); } catch { /* Already restarting */ } }, 200); } };

    try {
      rec.start();
    } catch {
      // Ignore start race
    }
  }

  _startMediaRecorderFallback() { this.transport = 'mediarecorder-stt'; this._mrChunks = []; const mimeCandidates = ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm;codecs=opus', 'audio/webm']; const mimeType = (typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function') ? (mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || '') : ''; const startChunk = () => { if (!this.active || this.paused || this.isSpeakingTts || !this.mediaStream) return; try { const mr = mimeType ? new MediaRecorder(this.mediaStream, { mimeType }) : new MediaRecorder(this.mediaStream); this._mediaRecorder = mr; this._mrChunks = []; let speechStarted = false; let silenceMs = 0; mr.ondataavailable = (ev) => { if (ev.data && ev.data.size > 0) this._mrChunks.push(ev.data); }; mr.onstop = async () => { const chunks = this._mrChunks || []; this._mrChunks = []; this._mediaRecorder = null; if (!speechStarted || !chunks.length || !this.active || this.paused) { if (this.active && !this.paused && !this.isSpeakingTts) setTimeout(startChunk, 250); return; } try { const recMime = mr.mimeType || mimeType || 'audio/webm'; const blob = new Blob(chunks, { type: recMime }); const b64 = await new Promise((resolve, reject) => { const r = new FileReader(); r.onloadend = () => { const s = String(r.result || ''); resolve(s.includes(',') ? s.slice(s.indexOf(',') + 1) : s); }; r.onerror = () => reject(new Error('read')); r.readAsDataURL(blob); }); const resp = await fetch('/api/stt', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ audioBase64: b64, mimeType: recMime, language: 'de' }) }); if (resp.ok) { const data = await resp.json(); const text = String(data?.text || '').trim(); if (text) this._processUserTurn(text, 1800); } } catch { /* ignore transient STT error */ } if (this.active && !this.paused && !this.isSpeakingTts) setTimeout(startChunk, 250); }; mr.start(250); clearInterval(this._mrPollTimer); this._mrPollTimer = setInterval(() => { if (!this.active || this.paused || this.isSpeakingTts || !this._mediaRecorder || this._mediaRecorder.state !== 'recording') { clearInterval(this._mrPollTimer); return; } const level = Number(this.lastRms || 0); if (level > 0.025) { speechStarted = true; silenceMs = 0; } else if (speechStarted) { silenceMs += 150; if (silenceMs >= 1100) { clearInterval(this._mrPollTimer); try { this._mediaRecorder.stop(); } catch { /* ignore */ } } } }, 150); } catch { const isIosChrome = typeof navigator !== 'undefined' && /CriOS/i.test(navigator.userAgent || ''); this.cb.onError?.(isIosChrome ? 'MediaRecorder-Spracherkennung auf iOS Chrome nicht verfügbar.' : 'MediaRecorder-Spracherkennung nicht verfügbar.'); } }; startChunk(); } async submitTextTurn(text) {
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
    if (this._isProcessingTurn || this.isSpeakingTts || this.abortController) {
      this.interruptAiSpeech(false);
    }
    this._isProcessingTurn = true;
    this._currentStreamText = '';
    this._currentTurnCommitted = false;
    const gen = this._playbackGen;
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
    if (this.isAuthenticated) {
    try {
      const qResp = await fetch('/api/usage/me', { method: 'GET', credentials: 'same-origin' });
      if (gen !== this._playbackGen) return;
      if (qResp.ok) {
        const qData = await qResp.json();
        if (gen !== this._playbackGen) return;
        if (qData && qData.allowed === false) {
          this._isProcessingTurn = false;
          this.cb.onUnconfiguredOrError?.({ mode: 'quota_exceeded', error: qData.error || 'Tageslimit erreicht.' });
          this.setState(this.active ? 'listening' : 'idle', qData.error || 'Tageslimit erreicht.');
          return;
        }
      }
    } catch {
      // Non-blocking if unauthenticated or offline
    }
    }

    if (gen !== this._playbackGen) return;
    const streamedOk = await this._tryStreamTurn(bodyObj, gen);
    if (gen !== this._playbackGen) return;
    if (streamedOk) {
      this._isProcessingTurn = false;
      return;
    }

    // Network interruption / stream recovery fallback to POST /api/tutor
    if (this._userAborted || gen !== this._playbackGen) {
      if (gen === this._playbackGen) this._isProcessingTurn = false;
      return;
    }
    this.setState('thinking', 'Verbindung kurz unterbrochen — ich versuche es nochmal …');
    await this._fallbackJsonTurn({ ...bodyObj, mode: 'chat' }, gen);
    if (gen === this._playbackGen) this._isProcessingTurn = false;
  }

  async _tryStreamTurn(bodyObj, gen = this._playbackGen) {
    this.abortController = new AbortController();
    // 6.5s first-sentence watchdog; once Sentence #1 streams, allow up to 14s total
    let firstChunkTimer = setTimeout(() => this.abortController?.abort(), 6_500);
    const totalTimer = setTimeout(() => this.abortController?.abort(), 14_000);
    let receivedAnySentence = false;
    let sentenceCount = 0;
    let reader = null;

    try {
      const resp = await fetch('/api/tutor-stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: this.abortController.signal,
        body: JSON.stringify(bodyObj)
      });

      if (gen !== this._playbackGen) return false;
      if (!resp.ok || !resp.body) return false;

      reader = resp.body.getReader();
      this._activeStreamReader = reader;
      const decoder = new TextDecoder();
      let buffer = '';
      let eventType = 'message';
      let completed = false;

      while (true) {
        const { done, value } = await reader.read();
        if (gen !== this._playbackGen) return false;
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (gen !== this._playbackGen) return false;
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
              this._currentStreamText = `${this._currentStreamText} ${payload.textDe}`.trim();
              if (isFirst && this._turnTiming && !this._turnTiming.firstSentenceAt) {
                this._turnTiming.firstSentenceAt = performance.now();
              }
              this.cb.onAssistantDelta?.(payload.textDe + ' ');
              if (this.autoSpeak) {
                this._enqueuePipelinedTts(payload.textDe, isFirst, gen);
              }
            } else if (eventType === 'complete') {
              completed = true;
              this._currentTurnCommitted = true;
              this._currentStreamText = '';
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
                this._enqueuePipelinedTts(payload.replyDe, true, gen);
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
      if (err.name === 'AbortError' || gen !== this._playbackGen) return false;
      return false;
    } finally {
      if (firstChunkTimer) clearTimeout(firstChunkTimer);
      clearTimeout(totalTimer);
      if (reader && this._activeStreamReader === reader) {
        this._activeStreamReader = null;
      }
    }
  }

  async _fallbackJsonTurn(bodyObj, gen = this._playbackGen) {
    this.abortController = new AbortController();
    const reqTimer = setTimeout(() => this.abortController?.abort(), 16_000);
    try {
      const resp = await fetch('/api/tutor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: this.abortController.signal,
        body: JSON.stringify(bodyObj)
      });
      if (gen !== this._playbackGen) return;
      const json = await resp.json().catch(() => ({}));
      if (gen !== this._playbackGen) return;
      if (!resp.ok) throw new Error(json?.error || `HTTP ${resp.status}`);
      if (json.mode === 'live-ai' && json.data) {
        const replyDe = [json.data.replyDe, json.data.followUpDe].filter(Boolean).join(' ').trim();
        if (this._turnTiming && !this._turnTiming.firstSentenceAt) {
          this._turnTiming.firstSentenceAt = performance.now();
        }
        this._currentTurnCommitted = true;
        this._currentStreamText = '';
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
          this._enqueuePipelinedTts(replyDe, true, gen);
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
      if (gen !== this._playbackGen) return;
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
  _enqueuePipelinedTts(text, isFirst = false, gen = this._playbackGen) {
    const clean = String(text || '').trim();
    if (!clean || this.paused || gen !== this._playbackGen) return;

    const abortCtrl = new AbortController();
    // Low-latency guard: 1100ms budget on Sentence #1 so speech starts within ~1-2s even on cold start;
    // prefetched sentences (#2+) get 5000ms because they download while Sentence #1 plays!
    const timeoutMs = isFirst ? 1100 : 5000;
    const audioPromise = this._prefetchNeuralTtsBlob(clean, abortCtrl, timeoutMs, gen);

    this.ttsQueue.push({ text: clean, audioPromise, abortCtrl, isFirst, gen });
    if (!this.isSpeakingTts) this._playNextTts(gen);
  }

  async _prefetchNeuralTtsBlob(text, abortCtrl, timeoutMs, gen = this._playbackGen) {
    if (!this._audioEl || gen !== this._playbackGen) return null;
    if (Date.now() < this._neuralTtsDisabledUntil) return null;
    const timer = setTimeout(() => abortCtrl.abort(), timeoutMs);
    try {
      const resp = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: abortCtrl.signal,
        body: JSON.stringify({ text, voiceName: 'Aoede', speechRate: this.speechRate })
      });
      if (gen !== this._playbackGen) return null;
      if (resp.status === 404 || resp.status === 503) {
        // Circuit breaker: avoid burning 1.1s on every turn when neural TTS is unavailable
        this._neuralTtsDisabledUntil = Date.now() + 5 * 60_000;
        return null;
      }
      if (!resp.ok) return null;
      const blob = await resp.blob();
      if (gen !== this._playbackGen) return null;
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

  async _playNextTts(gen = this._playbackGen) {
    clearTimeout(this._ttsWatchdog);
    if (gen !== this._playbackGen) return;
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
    if (item.gen !== undefined && item.gen !== this._playbackGen) {
      this._playNextTts(gen);
      return;
    }
    this.isSpeakingTts = true;
    this.speakingStartedAt = Date.now();
    this.bargeInFrames = 0;
    this._pauseRecognitionForSpeech();
    this.setState('speaking', 'Clara spricht … (sprich einfach los oder klicke „Unterbrechen“)');

    const blob = await item.audioPromise;
    if (gen !== this._playbackGen || !this.isSpeakingTts || this.paused) return;

    if (blob && this._audioEl) {
      const played = await this._playAudioBlob(blob, gen);
      if (gen !== this._playbackGen) return;
      if (played) {
        if (!this.paused && this.isSpeakingTts) this._playNextTts(gen);
        return;
      }
    }

    // Seamless female German browser voice fallback if neural TTS timed out / unavailable
    if (gen === this._playbackGen && this.isSpeakingTts && !this.paused) {
      this._playFemaleBrowserTts(item.text, gen);
    }
  }

  async _playAudioBlob(blob, gen = this._playbackGen) {
    if (gen !== this._playbackGen) return false;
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
          if (this._pendingAudioResolve === finish) {
            this._pendingAudioResolve = null;
          }
          resolve(ok);
        };
        this._pendingAudioResolve = finish;
        this._audioEl.onplaying = () => {
          if (gen !== this._playbackGen) {
            finish(false);
            return;
          }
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

  _playFemaleBrowserTts(text, gen = this._playbackGen) {
    if (gen !== this._playbackGen) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      this.isSpeakingTts = false;
      this._playNextTts(gen);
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
      if (gen !== this._playbackGen) return;
      this._playNextTts(gen);
    };
    utt.onstart = () => {
      if (gen !== this._playbackGen) return;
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
    this.waitingForUser = false; clearTimeout(this.silenceTimer); clearTimeout(this._recRestartTimer); this._recRestartTimer = null; clearInterval(this._mrPollTimer); this._mrPollTimer = null; if (this._mediaRecorder) { try { if (this._mediaRecorder.state !== 'inactive') this._mediaRecorder.stop(); } catch { /* ignore */ } this._mediaRecorder = null; }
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
