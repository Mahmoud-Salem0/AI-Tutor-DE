/**
 * German Speech Synthesis (TTS) & Speech Recognition (STT) Engine
 * Handles German voice selection (de-DE / de-AT / de-CH), adjustable speed,
 * iframe permission detection (Google Sites compatibility), and clear error handling.
 */

export function isEmbeddedIframe() {
  try {
    return window.self !== window.top || new URLSearchParams(window.location.search).get('embed') === '1';
  } catch {
    return true;
  }
}

export function getGermanVoices() {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  const voices = (window.speechSynthesis.getVoices() || []).filter((v) => v.lang && v.lang.toLowerCase().startsWith('de'));
  const rank = (v) => {
    const n = String(v.name || '');
    if (/google deutsch/i.test(n)) return 0;
    if (/google/i.test(n)) return 1;
    if (/katja|amala|vicki|clara|anna|petra|marlene|hedda|gisela/i.test(n) && /natural|online|neural/i.test(n)) return 2;
    if (/natural|online|neural/i.test(n)) return 3;
    return 4;
  };
  return voices.sort((a, b) => rank(a) - rank(b));
}

export function pickFemaleGermanVoice(preferredName = '') {
  const deVoices = getGermanVoices();
  if (deVoices.length === 0) return null;
  if (preferredName) {
    const exact = deVoices.find((v) => v.name === preferredName);
    if (exact) return exact;
  }
  // Prefer Google Deutsch first, then other Google & natural German voices
  const tiers = [
    (v) => /google deutsch/i.test(v.name),
    (v) => /google/i.test(v.name),
    (v) => /katja|amala|vicki|clara|anna|petra|marlene|hedda|gisela/i.test(v.name) && /natural|online|neural/i.test(v.name),
    (v) => /katja|amala|vicki|clara|anna|petra|marlene|hedda|gisela|female|weiblich/i.test(v.name),
    (v) => /natural|online/i.test(v.name) && !/conrad|stefan|killian|florian|klaus|hans|markus|male/i.test(v.name),
    (v) => !/conrad|stefan|killian|florian|klaus|hans|markus|male/i.test(v.name)
  ];
  for (const matcher of tiers) {
    const found = deVoices.find(matcher);
    if (found) return found;
  }
  return deVoices[0];
}

export const GOOGLE_CLOUD_VOICE_ID = 'google-neural-de';

let activeCloudAudio = null;
let activeCloudAudioUrl = '';

function cleanupCloudAudio() {
  if (activeCloudAudio) {
    try {
      activeCloudAudio.pause();
      activeCloudAudio.src = '';
    } catch {
      // Ignore cleanup errors
    }
    activeCloudAudio = null;
  }
  if (activeCloudAudioUrl) {
    try {
      URL.revokeObjectURL(activeCloudAudioUrl);
    } catch {
      // Ignore
    }
    activeCloudAudioUrl = '';
  }
}

function speakWithBrowserTts(cleanText, safeRate, voiceName, onStart, onEnd, onError) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onError?.('Sprachausgabe (Text-to-Speech) wird von diesem Browser leider nicht unterstützt.');
    return false;
  }

  try {
    window.speechSynthesis.cancel();
    window.speechSynthesis.resume();
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = 'de-DE';
    utterance.rate = safeRate;
    utterance.pitch = 1.02;

    const chosen = pickFemaleGermanVoice(voiceName === GOOGLE_CLOUD_VOICE_ID ? '' : voiceName);
    if (chosen) utterance.voice = chosen;

    utterance.onstart = () => onStart?.();
    utterance.onend = () => onEnd?.();
    utterance.onerror = (ev) => {
      onError?.(`Audio-Fehler: ${ev?.error || 'Wiedergabe nicht möglich'}`);
    };

    window.speechSynthesis.speak(utterance);
    return true;
  } catch (err) {
    onError?.(`Sprachausgabe fehlgeschlagen: ${err.message}`);
    return false;
  }
}

export function speakGerman(text, rate = 0.98, voiceName = '', onStart, onEnd, onError) {
  const cleanText = String(text || '').trim();
  if (!cleanText) return false;
  const safeRate = Math.max(0.65, Math.min(1.4, Number(rate) || 0.98));

  stopSpeaking();

  const hasLocalGoogleVoice = getGermanVoices().some((v) => /google/i.test(v.name));
  const useGoogleCloud =
    voiceName === GOOGLE_CLOUD_VOICE_ID || (!voiceName && !hasLocalGoogleVoice);

  if (useGoogleCloud && typeof fetch === 'function' && typeof Audio !== 'undefined') {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5000);
    fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: ctrl.signal,
      body: JSON.stringify({ text: cleanText.slice(0, 800), voiceName: 'Aoede', speechRate: safeRate })
    })
      .then((resp) => {
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        return resp.blob();
      })
      .then((blob) => {
        if (!blob || blob.size < 200) throw new Error('Empty audio');
        cleanupCloudAudio();
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        audio.playbackRate = safeRate;
        activeCloudAudio = audio;
        activeCloudAudioUrl = url;
        audio.onplay = () => onStart?.();
        audio.onended = () => {
          cleanupCloudAudio();
          onEnd?.();
        };
        audio.onerror = () => {
          cleanupCloudAudio();
          speakWithBrowserTts(cleanText, safeRate, '', onStart, onEnd, onError);
        };
        const p = audio.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {
            cleanupCloudAudio();
            speakWithBrowserTts(cleanText, safeRate, '', onStart, onEnd, onError);
          });
        }
      })
      .catch(() => {
        speakWithBrowserTts(cleanText, safeRate, '', onStart, onEnd, onError);
      })
      .finally(() => clearTimeout(timer));
    return true;
  }

  return speakWithBrowserTts(cleanText, safeRate, voiceName, onStart, onEnd, onError);
}

export function stopSpeaking() {
  cleanupCloudAudio();
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

export function isSpeechRecognitionSupported() {
  if (typeof window === 'undefined') return false;
  return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
}

export function createGermanRecognizer({ onInterim, onFinal, onStart, onEnd, onError }) {
  if (!isSpeechRecognitionSupported()) {
    onError?.(
      'Spracherkennung (Mikrofon) wird in diesem Browser nicht unterstützt. Bitte verwende Chrome oder Edge oder tippe deine Antwort ein.'
    );
    return null;
  }

  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const recognition = new SR();
  recognition.lang = 'de-DE';
  recognition.interimResults = true;
  recognition.continuous = false;
  recognition.maxAlternatives = 1;

  let finalTranscript = '';

  recognition.onstart = () => {
    finalTranscript = '';
    onStart?.();
  };

  recognition.onresult = (event) => {
    let interim = '';
    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      const res = event.results[i];
      if (res.isFinal) {
        finalTranscript += res[0].transcript;
      } else {
        interim += res[0].transcript;
      }
    }
    if (interim) onInterim?.(finalTranscript + interim);
    if (finalTranscript) onFinal?.(finalTranscript.trim());
  };

  recognition.onerror = (event) => {
    const code = event?.error || 'unknown';
    let msg = 'Mikrofon-Fehler aufgetreten.';
    if (code === 'not-allowed' || code === 'service-not-allowed') {
      msg = isEmbeddedIframe()
        ? 'Mikrofonzugriff wurde im eingebetteten Google-Sites-Frame blockiert. Klicke oben auf „In neuem Tab für Sprachmodus öffnen“, um frei zu sprechen.'
        : 'Mikrofonzugriff verweigert. Bitte erlaube das Mikrofon in den Browser-Einstellungen.';
    } else if (code === 'no-speech') {
      msg = 'Keine Sprache erkannt. Bitte sprich deutlich ins Mikrofon und versuche es erneut.';
    } else if (code === 'network') {
      msg = 'Netzwerkfehler bei der Spracherkennung. Bitte überprüfe deine Internetverbindung.';
    }
    onError?.(msg, code);
  };

  recognition.onend = () => {
    onEnd?.(finalTranscript.trim());
  };

  return recognition;
}
