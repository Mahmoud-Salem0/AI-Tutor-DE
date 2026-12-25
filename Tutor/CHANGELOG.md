# Changelog — AI Deutsch Tutor (DeutschMeister AI)

All notable changes to this project are documented in this file using [Semantic Versioning](https://semver.org/).

## [3.1.0] - 2026-12-25
### Added
- **Administrator-Controlled 7-Tab Access Management:** Added per-user granular access control across all 7 actual navigation tabs (`dashboard`, `tutor`, `modules`, `srs`, `translator`, `assessment`, `settings`) with Admin UI matrix (`🔐 Tab-Zugriff (7 Tabs)`), role presets, restore defaults, frontend navigation/URL guard, and strict backend API authorization (`403 TAB_ACCESS_DENIED`) across `/api/tutor`, `/api/tutor-routed`, `/api/tutor-stream`, `/api/sessions/complete`, `/api/reports`, `/api/memory`, `/api/auth/profile`, and `/api/word-lookup`.
- **Interactive Contextual Word Lookup (DE · AR · EN):** Added `public/js/engine/word-lookup.js` and `POST /api/word-lookup` (cached client & server-side) so selecting/highlighting/tapping any German word opens a viewport-clamped contextual dictionary popup with Arabic (RTL) & English meanings, POS, full grammar (nouns: article/plural/case; verbs: infinitive/conjugation/prepositions; adj/adv: comparative/superlative/collocations), surrounding-sentence context & idioms, natural DE examples with EN/AR translations, audio pronunciation, and one-click save to personal SM-2 SRS vocabulary.

### Fixed
- **Settings Control & User Preference Persistence:** Fixed `#btn-topbar-settings` active/toggle state, removed broken `/api/profile` 404 calls, and wired user-specific preferences (`theme`, `fontScale`, `reducedMotion`, `speechRate`, `dailyGoalMinutes`, `correctionMode`, `helpLang`, `cefrLevel`, `learningGoal`) to persist and restore via `/api/auth/profile` across desktop and mobile.
- **Honest, Reorganized Learner Dashboard:** Eliminated fabricated `40–55%` initial skill percentages and fake `streakDays: 1` for new users, removed the duplicate skill-bars section, fixed `h.corrections` -> `h.correctionsCount`, added a real **Resume Last Activity** card, and made all Dashboard quick-actions permission-aware.
- Bumped Service Worker cache to `deutschmeister-shell-v9` (precaching `/js/engine/word-lookup.js`).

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
