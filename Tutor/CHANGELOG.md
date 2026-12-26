# Changelog — AI Deutsch Tutor (DeutschMeister AI)

All notable changes to this project are documented in this file using [Semantic Versioning](https://semver.org/).

## [4.3.1] - 2026-12-26 (Mobile & iOS Chrome Mic Hardening)
### Added
- **Zero-Cost Mobile & iOS Chrome STT Fallback (`api/stt.js`, `server.js`):** Added `POST /api/stt` powered by free-tier Groq Whisper (`whisper-large-v3-turbo`) with comma-separated `GROQ_API_KEY` `429` multi-key rotation, 4 MB cap, rate limiting, `403 TAB_ACCESS_DENIED`, and per-user daily quota parity.
- **Universal Phone Mic Support (`public/js/engine/speech.js`, `public/js/engine/live-voice.js`):** Added `MediaRecorder` (`audio/mp4` on iOS, `audio/webm` on Android) + `/api/stt` fallback inside `createGermanRecognizer()` (Pronunciation Practice & Translator mic) and `LiveVoiceSession._startMediaRecorderFallback()` (VAD-gated hands-free Live Voice) so **iOS Chrome (`CriOS`)**, iOS Firefox, and Desktop Firefox have full working microphone speech recognition at $0/month.
- **iOS Home Screen Icon & Mobile Verification Suite:** Added `180×180` PNG `public/icons/apple-touch-icon.png` and `tests/verify-v431-mobile.mjs` (`7/7` checks).

### Fixed
- **iOS Neural Cloud TTS Autoplay (`public/js/engine/speech.js`):** Added `primeCloudAudio()` reusing a single gesture-unlocked `<audio playsinline>` element so Reader, Modules, SRS, and Audio Sprint play Google Neural Cloud German voice on iPhone without `NotAllowedError`.
- **iOS `AudioContext` & Mobile Restart Guard (`public/js/engine/live-voice.js`):** Explicitly resumed suspended `AudioContext` after `getUserMedia` and added a `200 ms` `rec.onend` debounce to prevent Android Chrome double-beep loops and iOS Safari `InvalidStateError` races.
- **Mobile Viewport & Zoom Polish (`public/css/styles.css`, `public/sw.js`):** Enforced `font-size: 16px` on mobile `<input>`, `<textarea>`, and `<select>` (eliminating iOS focus auto-zoom), switched `.chat-box` to `50dvh`, and bumped Service Worker cache to `deutschmeister-shell-v18`.

## [4.3.0] - 2026-12-26 (commits `3675b5d`, `ea9aacb`)
### Added
- **Browser-Side German Pronunciation & Phoneme-Level Feedback (`public/js/engine/pronunciation.js`):** Wired into Speaking Practice (`#btn-mod-speak-mic`) with accuracy scoring, word-level diff chips, 7 trilingual German phoneme diagnostic rules (`ä/ö/ü`, `ch` Ich-/Ach-Laut, `sch`/`st-`/`sp-`, `ei`/`ie`, `z`/`tz`, `pf`, `ß`/`ss`), and 1-click Revision Queue saving (`#btn-pron-save-rev`).
- **Interactive Reader Vocabulary Depth & File Import (`public/js/engine/word-lookup.js`, `public/js/engine/reader.js`, `public/js/app.js`):** Added `lookupGermanWordLocal` and `fetchGermanWordDetails` inline article/plural/EN/AR dictionary panel with pre-filled FSRS card creation, plus `parseImportedReaderText` and `📁 .txt / .md importieren` (`#reader-file-input`) inside `renderInteractiveReader`.
- **V4.3.0 Verification Suite & CI Gate (`tests/verify-v43.mjs`, `.github/workflows/autonomous-ci.yml`):** Added 7-check automated suite (`8/8` suites, `67/67` checks passing locally and in GitHub Actions CI Run #74 & #75).
- **V4.4+ Future Improvements Roadmap:** Recorded queued enhancements in `IMPROVEMENT_MANIFEST.md` (Real-Learner Pilot & Telemetry Tuning; Interactive Timed Goethe/telc/ÖSD Mock Exams & Printable CEFR Certificates).

### Fixed
- **Arabic Phoneme Tip Encoding (`ea9aacb`):** Replaced all 7 Arabic `tipAr` strings in `public/js/engine/pronunciation.js` with pure ASCII `\uXXXX` Unicode escapes so Arabic coaching tips render cleanly across all editors and production builds.
- Bumped Service Worker cache to `deutschmeister-shell-v17` (precaching `pronunciation.js`) and synchronized `index.html`, `package.json`, and `IMPROVEMENT_MANIFEST.md` to `4.3.0`.

## [4.2.0] - 2026-12-26 (commits `a2993e1`, `63002a1`)
### Added
- **LingQ-Style Interactive German Reader (`public/js/engine/reader.js`):** Wired into `Lernmodule` with 6 curated A1–C2 passages, custom text paste, Unicode-safe German tokenizer (`ä/ö/ü/ß`), 3-state per-word mastery (`Neu` / `Lerne ich` / `Bekannt` persisted in `state.js` `wordStatus`), TTS read-aloud, and FSRS card saving.
- **Pimsleur-Style Hands-Free Audio Recall Sprint (`public/js/engine/commute-sprint.js`):** Wired into `Wortschatz (SRS)` with due FSRS queue playback, configurable 3–5 s silent active-recall pause, target German confirmation, and Media Session API lock-screen controls.
- **Browser-Side Adaptive Acoustic VAD & Speech Gate (`public/js/engine/vad-gate.js`):** Wired into `live-voice.js` with dynamic noise floor estimation, RMS/ZCR/spectral flatness broadband noise rejection, onset/hangover hysteresis, and optional `attachSileroOnnx` neural hook.
- Added `tests/verify-v42.mjs` (`8/8` checks) and bumped Service Worker cache to `deutschmeister-shell-v16`.

## [4.1.0] - 2026-12-26 (commit `79425ec`)
### Added
- **Official Exam Governance (`public/js/data/exam-governance.js`):** Separate specifications for Goethe-Institut, telc `Sprachbausteine`, and ÖSD D-A-CH, plus `CEFR_SEVEN_SKILL_MATRIX`, `LINGUISTIC_REGISTERS`, `CONTENT_SOURCE_REGISTRY`, and `validateEducationalItem`.
- **FSRS-5 Spaced-Repetition Scheduler:** Upgraded SRS scheduling with target exam-date interval capping and full SM-2 review rating (`1–2`) backward compatibility.
- **7-Skill CEFR Mastery & 1-Click Bookmarking:** Expanded learner proficiency tracking to 7 skills and added `📌 Merken (FSRS)` phrase bookmarking.
- **Security & Parity Hardening:** Added CSRF Origin validation (`403 CSRF_ORIGIN_MISMATCH`), authentication brute-force rate limiting (`429 AUTH_RATE_LIMITED`), HSTS parity, and `tests/verify-transformation.mjs` (`8/8` checks). Bumped Service Worker cache to `deutschmeister-shell-v15`.

## [4.0.0] - 2026-12-26 (commit `136d250`)
### Changed
- **Strict $0/Month Zero-Cost AI Architecture:** Configured 10 free-tier LLM providers (`gemini`, `groq`, `cerebras`, `sambanova`, `nvidia` dual-key, `zai`, `openrouter`, `cohere`, `puter`, `mistral`) with comma-separated `429` multi-key rotation sized for 6 active users × 1–2 hrs/day on Vercel Hobby + Neon Free Tier.
- Disabled Anthropic & DeepSeek (commented out) and gated all paid providers (`openai`, `qwen`, `glm`, `together`, `huggingface`) and `/api/realtime-session` off on Vercel unless `ENABLE_PAID_PROVIDERS=true` / `ENABLE_OPENAI=true`.

## [3.2.0] - 2026-12-25
### Added
- **Autonomous Self-Learning & Self-Improving System:**
  - **Continuous Runtime Learning Engine (`lib/learning-engine.js`):** Persistently records anonymized interaction metrics, user feedback, recurring German grammar difficulties, voice timing/barge-in telemetry, per-provider call/failure rates, endpoint errors, and navigation friction into daily JSONL logs and cumulative `learning-state.json`. Enforces PII/secret redaction, prompt-injection blocking, strict separation between personal user memory and global learning, and measurable performance baselines.
  - **Shared Adaptive Intelligence Layer (`lib/adaptive-intelligence.js`):** Operates across all 12 AI providers without modifying model weights; applies validated global prompt directives in `lib/tutor-core.js`, dynamic provider routing score adjustments in `lib/llm-router.js`, safe runtime parameters via `GET /api/autonomy/runtime-config`, and immutable pre-deployment rollback snapshots.
  - **Autonomous Improvement & Staged Deployment Pipeline (`lib/autonomous-improvement.js`):** Reads `IMPROVEMENT_MANIFEST.md` on every cycle (preventing repeat deployment of already-deployed or rejected/failed changes), classifies `LOW_RISK` vs. `HIGH_RISK` proposals, executes real automated validation tests via `child_process.spawnSync`, promotes validated `LOW_RISK` patches through staged deployment, monitors post-deployment health against pre-deployment baselines, triggers automatic rollback on regression, writes append-only `deployment-audit.jsonl`, and exports versioned Google Drive recovery packages (`Logs/Backups/drive-improvement-package.json`).
  - **Admin Autonomy Dashboard (`public/js/engine/v2-client.js`, `lib/v2-router.js`):** Added **🧠 Autonomie (L1–L5)** control panel with Autonomy Levels 1–5 (`Observe`, `Adapt`, `Develop`, `Deploy`, `Controlled Advanced Autonomy`), before/after baselines, proposal Approve/Reject controls, manual cycle trigger, rollback controls, and manifest/Drive sync status.
  - **Unattended Daily Vercel Cron (`GET/POST /api/autonomy/cron`, `vercel.json`):** Added constant-time `CRON_SECRET` Bearer-authenticated cron endpoint scheduled daily at `03:00 UTC`.
  - **GitHub Actions CI & 11-Step Acceptance Suite (`.github/workflows/autonomous-ci.yml`, `tests/verify-autonomous-system.mjs`):** Added automated CI workflow and 7-part acceptance test suite covering all 11 autonomous cycle steps plus simulated production regression automatic rollback (`43/43` total checks passing across all 5 suites).

### Fixed
- **Windows Concurrent Storage Hardening (`lib/storage.js`):** Deduplicated concurrent `ensureStorageInitialized()` calls per base directory and added Windows `EPERM`/`EBUSY`-safe atomic write fallback in `writeJsonAtomic()`.

## [3.1.0] - 2026-12-25
### Added
- **Patient Adaptive Voice Timing & Generation-Safe Real-Time Barge-In (`ca72c14`, `a94c804`, `676d945`, `0b63c05`, `eb21573`, `8475d7c`):**
  - Added configurable persisted `responseTiming` presets in `state.js`, `live-voice.js`, and **Modus & Stimme** (`Antwort-Timing (Bedenkzeit)`): **Entspannt** (5.2 s base / 6.5 s incomplete), **Normal** (default, 4.2 s base / 3.4 s complete / 5.2 s incomplete), and **Schnell** (2.0 s base).
  - Added German incomplete-clause / *Satzklammer* detection (`isIncompleteGermanUtterance`), multi-pause slow-speech adaptation (`_turnPauseCount`), and live microphone RMS vocalization deferral (`processAudioLevel` + `_scheduleEndpointCommit`) so 4-second pauses and natural hesitations never cut the learner off.
  - Added monotonic `_playbackGen` guards across SSE streaming, fallback JSON, TTS prefetch, HTML5 `<audio>`, and `speechSynthesis`, plus immediate `_activeStreamReader.cancel()` on barge-in to eliminate overlapping audio, queued leakage, and duplicate replies.
  - Enabled **✋ Stopp / Unterbrechen** (`#btn-live-interrupt`) during both `speaking` and `thinking` (Processing) with `.btn-interrupt-active` styling and `>= 44 px` mobile touch targets, while preserving partial spoken replies (`[unterbrochen]`) in conversation history and transcript.
  - Added deterministic behavioral verification suite `tests/verify-voice-timing.mjs` covering all 7 timing and interruption scenarios (`7/7` passing).
- **Google Deutsch Neural Cloud Voice for Mobile & Desktop (`e37e2c1`, `3440666`, `21f6dc3`, `975fa1a`, `25bc858`):** Defaulted **Deutsche Stimme** to `Google Deutsch — Neural Cloud (de-DE)` (`google-neural-de`) so iOS/Android mobile browsers get natural neural German audio instead of limited OS voices.
- **Administrator-Controlled 7-Tab Access Management:** Added per-user granular access control across all 7 actual navigation tabs (`dashboard`, `tutor`, `modules`, `srs`, `translator`, `assessment`, `settings`) with Admin UI matrix (`🔐 Tab-Zugriff (7 Tabs)`), role presets, restore defaults, frontend navigation/URL guard, and strict backend API authorization (`403 TAB_ACCESS_DENIED`) across `/api/tutor`, `/api/tutor-routed`, `/api/tutor-stream`, `/api/sessions/complete`, `/api/reports`, `/api/memory`, `/api/auth/profile`, and `/api/word-lookup`.
- **Interactive Contextual Word Lookup (DE · AR · EN):** Added `public/js/engine/word-lookup.js` and `POST /api/word-lookup` (cached client & server-side) so selecting/highlighting/tapping any German word opens a viewport-clamped contextual dictionary popup with Arabic (RTL) & English meanings, POS, full grammar (nouns: article/plural/case; verbs: infinitive/conjugation/prepositions; adj/adv: comparative/superlative/collocations), surrounding-sentence context & idioms, natural DE examples with EN/AR translations, audio pronunciation, and one-click save to personal SM-2 SRS vocabulary.

### Fixed
- **Security Hardening (`02c896b`, `b4658de`, `010f2bd`, `5b57e29`):** Added `X-Content-Type-Options: nosniff` and `Strict-Transport-Security` headers in `vercel.json`, and enforced rate limits, tab access guards (`403 TAB_ACCESS_DENIED`), and AI quota checks across `/api/tts`, `/api/livekit-token`, and `/api/realtime-session`.
- **Dark Mode Contrast Fix (`2010470`):** Added explicit `color: var(--text);` to `.module-tile` in `styles.css`.
- **Settings Control & User Preference Persistence:** Fixed `#btn-topbar-settings` active/toggle state, removed broken `/api/profile` 404 calls, and wired user-specific preferences (`theme`, `fontScale`, `reducedMotion`, `speechRate`, `responseTiming`, `dailyGoalMinutes`, `correctionMode`, `helpLang`, `cefrLevel`, `learningGoal`) to persist and restore via `/api/auth/profile` across desktop and mobile.
- **Honest, Reorganized Learner Dashboard:** Eliminated fabricated `40–55%` initial skill percentages and fake `streakDays: 1` for new users, removed the duplicate skill-bars section, fixed `h.corrections` -> `h.correctionsCount`, added a real **Resume Last Activity** card, and made all Dashboard quick-actions permission-aware.
- Bumped Service Worker cache to `deutschmeister-shell-v11`.

## [3.0.0] - 2026-12-25
### Added
- **Semantic Versioning Activated:** Added `VERSION`, `CHANGELOG.md`, `package.json` `3.0.0`, and visible `v3.0.0` version indicator in UI.
- **WCAG 2.2 AA "Akademie Warm" & "Nachtstudio" Design System:** Calm warm-alabaster (`#F8F7F4`) light theme and deep-midnight (`#0E141F`) dark theme with all 16 core foreground/background pairs verified `5.02:1`–`16.84:1`, `3px` `:focus-visible` outlines (`2px` offset), and `44×44px` touch targets.
- **8-State Live Voice Status Pill:** Added explicit `interrupted` state in `live-voice.js` and an accessible icon+text status pill (`Bereit`, `Hört zu`, `Verarbeitet…`, `Spricht`, `Wartet`, `Pausiert`, `Unterbrochen`, `Verbindungsfehler`) in Live Voice Studio.
- **Learner Dashboard Progress Visualization:** Added daily study goal progress bar (Zeigarnik completion cue) and 6-skill CEFR mastery bars alongside the live daily AI quota KPI.
- **Grouped Sidebar Navigation & Live Offline Banner:** Organized navigation into `Lernen`, `Praxis & Prüfung`, and `Konto` groups, loaded `Plus Jakarta Sans` + `Inter` + `Noto Sans Arabic`, and added real-time browser `online`/`offline` status banner.

### Fixed
- Added explicit `type="button"` to all interactive buttons in `public/js/app.js` (eliminating 27 implicit submit-button defects).
- Improved mobile table scrolling and modal viewport sizing (`90dvh`) across small Android/iOS screens.
- Bumped Service Worker cache to `deutschmeister-shell-v8`.

## [2.1.0] - 2026-12-25 (commit `4b49668`)
### Added
- **Versatile, Non-Repetitive Trilingual Exam Studio (`Prüfung & Statistik`):** 42 curated CEFR A1–C2 tasks (Goethe-Institut, telc, ÖSD, TestDaF, Duden, IDS grammis, DW), 6 task types (`choice`, `cloze`, `reorder`, `error_fix`, `reading`, `listening`), DE/EN/AR RTL help, unseen-first pool, and unlimited live AI fresh tests (`mode: 'exam-generate'`).
- **Persistent Per-Provider AI Usage Dashboard & Per-User Quota Controls:** Persistent `provider-usage.json` and `user-usage.json`, Admin per-user daily limits, `⚡ KI An / ⏸ KI Aus` toggle, `Reset 0`, server-side enforcement on `/api/tutor`, `/api/tutor-routed`, and Edge `/api/tutor-stream`, and live `⚡ KI heute: X / Limit` on Dashboard.

## [2.0.0] - 2026-12-25 (commit `90a8ddc`)
### Added
- Multi-user authentication (`scrypt`, HttpOnly cookies, RBAC, password recovery via Resend), 10-category persistent learner memory, Neon Postgres support, 12-provider intelligent LLM router with 30-min billing circuit-breaker, post-session A–G reports, and Admin dashboard.
