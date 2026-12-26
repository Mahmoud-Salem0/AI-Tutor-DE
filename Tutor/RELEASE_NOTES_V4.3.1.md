# DeutschMeister AI — Release Notes v4.3.1 ("What's New")

- **Release Date:** December 26, 2026
- **Version:** `4.3.1` (Previous: `4.3.0`)
- **Live Production URL:** `https://ai-tutor-de.vercel.app`
- **Service Worker Cache:** `deutschmeister-shell-v18`
- **Cost Architecture:** Strict **$0/month** (uses existing free-tier `GROQ_API_KEY` with comma-separated `429` rotation)

---

## What's New in v4.3.1 (Mobile Phone & iOS Chrome Mic Hardening)

### 1. Full Microphone Support on iOS Chrome (`CriOS`), iOS Firefox & Desktop Firefox (`api/stt.js`, `speech.js`, `live-voice.js`)
- Apple's WKWebView blocks `webkitSpeechRecognition` on Chrome for iPhone. V4.3.1 adds a zero-cost `POST /api/stt` endpoint backed by free-tier **Groq Whisper (`whisper-large-v3-turbo`)** with multi-key `429` rotation, 4 MB cap, rate limiting, and `403 TAB_ACCESS_DENIED` + quota parity.
- `createGermanRecognizer()` (`speech.js`) and `LiveVoiceSession._startMediaRecorderFallback()` (`live-voice.js`) automatically fall back to `MediaRecorder` (`audio/mp4` on iOS, `audio/webm` on Android) + `/api/stt` whenever native `SpeechRecognition` is unavailable, enabling **Live Voice**, **Pronunciation Practice**, and **Translator Mic** on iPhone Chrome.

### 2. iOS Neural Cloud TTS Autoplay Unlock (`public/js/engine/speech.js`)
- Added `primeCloudAudio()` reusing a single gesture-unlocked `<audio playsinline>` element so Reader, Modules, SRS, and Audio Sprint play **Google Deutsch Neural Cloud** voice cleanly on iPhone Safari & iPhone Chrome instead of hitting `NotAllowedError`.

### 3. iOS `AudioContext` Resume & Android/iOS Recognition Restart Debounce (`public/js/engine/live-voice.js`)
- Explicitly calls `audioCtx.resume()` if suspended after `getUserMedia` so the live waveform and adaptive VAD never freeze on iOS.
- Adds a `200 ms` debounce timer before `rec.start()` in `rec.onend` to eliminate Android Chrome double-beep loops and iOS Safari `InvalidStateError` races.

### 4. Mobile Viewport, Anti-Zoom & iOS Home Screen Icon (`styles.css`, `index.html`, `sw.js`)
- Enforces `font-size: 16px` on `<input>`, `<textarea>`, and `<select>` under `@media (max-width: 900px)` so tapping inputs on iPhone never triggers forced viewport auto-zoom.
- Updates `.chat-box` to `50dvh` for dynamic iOS/Android address bars and adds a crisp `180×180` PNG `public/icons/apple-touch-icon.png` precached in `deutschmeister-shell-v18`.
- Added automated verification suite `tests/verify-v431-mobile.mjs` (`7/7` checks).
