# DeutschMeister AI 2.0 — Architecture, Security, Multi-LLM Routing & Operations Guide

## 1. System Architecture
DeutschMeister AI 2.0 extends the existing low-latency live German voice tutor (`server.js`, `public/`, `api/tutor-stream.js`, `api/tts.js`, `lib/tutor-core.js`) into a multi-user, memory-persistent, intelligently routed platform with zero external npm dependencies:

- **Runtime Split (Edge + Node):**
  - `api/tutor-stream.js` stays on **Vercel Edge Runtime** (`runtime: 'edge'`) for sub-2s live voice TTFB, importing only Edge-safe `lib/tutor-core.js`.
  - `server.js` (local Node.js) and `api/v2.js` (Vercel Serverless via `vercel.json` rewrites) execute the full Node.js V2 stack: `lib/storage.js`, `lib/auth.js`, `lib/memory-engine.js`, `lib/llm-router.js`, `lib/session-report.js`, and `lib/v2-router.js`.
- **Per-User Data Isolation:**
  - Every authenticated user has an isolated directory tree under `Tutor/Logs/Users/<User_ID>/` (`Profile`, `Conversations`, `Session_Reports`, `Learning_History`, `Mistakes`, `Vocabulary`, `Recommendations`, `Backups`).
  - Client-side `localStorage` is scoped by user ID (`deutschmeister_ai_state_v2_<userId>`), and `/api/profile` persists strictly per authenticated session.

## 2. Database Schema & Migrations
- `db/schema.sql` provides a complete PostgreSQL/SQLite-compatible relational schema (`users`, `sessions`, `password_reset_tokens`, `user_memory`, `conversation_sessions`, `session_reports`, `mistake_records`, `user_vocabulary`, `user_feedback`, `improvement_log`, `ai_provider_configs`, `ai_provider_telemetry`, `system_audit_logs`, `retention_policies`).
- `db/migrate.mjs` validates `db/schema.sql`, initializes the `Tutor/Logs/` hierarchy, and seeds default policies (`registrationMode: "admin_only"`, `retentionDays: 365`).

## 3. Multi-LLM Intelligent Routing Engine (`lib/llm-router.js`)
Routing evaluates configured, enabled providers in priority order: **(1) German language quality**, **(2) latency**, **(3) contextual accuracy**, **(4) reliability/circuit-breaker**, **(5) cost** — never choosing a weaker model solely because it is free. Automatic failover preserves the full conversation history across providers.

| Provider ID | Region | Default Model | Env Key | Access / Licensing Notes |
| --- | --- | --- | --- | --- |
| `gemini` | US | `gemini-2.5-flash` | `GEMINI_API_KEY` | Commercial API + free tier (rate-limited) |
| `openai` | US | `gpt-4o-mini` | `OPENAI_API_KEY` | Commercial pay-per-token API |
| `anthropic` | US | `claude-3-5-sonnet-latest` | `ANTHROPIC_API_KEY` | Commercial pay-per-token API |
| `mistral` | EU | `mistral-large-latest` | `MISTRAL_API_KEY` | EU commercial API (GDPR-aligned) |
| `deepseek` | CN | `deepseek-chat` | `DEEPSEEK_API_KEY` | Commercial API (MIT open-weight model) |
| `qwen` | CN | `qwen-plus` | `QWEN_API_KEY` | Alibaba DashScope OpenAI-compatible API |
| `glm` | CN | `glm-4-plus` | `GLM_API_KEY` | Zhipu AI OpenAI-compatible API |
| `groq` | US | `llama-3.3-70b-versatile` | `GROQ_API_KEY` | Ultra-low-latency LPU inference (Llama 3.3 license) |
| `openrouter` | Multi | `google/gemini-2.5-flash` | `OPENROUTER_API_KEY` | Unified multi-model gateway |
| `together` | US | `meta-llama/Llama-3.3-70B-Instruct-Turbo` | `TOGETHER_API_KEY` | Open-source model inference API |
| `huggingface` | EU/US | `Qwen/Qwen2.5-72B-Instruct` | `HF_API_KEY` | Hugging Face Inference Router |
| `self_hosted` | Local/VPC | `qwen2.5:14b` | `SELF_HOSTED_LLM_URL` | Ollama / vLLM / LM Studio OpenAI-compatible endpoint |

## 4. Security, Privacy & Governance
- **No Hardcoded Credentials:** On first boot (`needsAdminSetup: true`), the owner provisions the initial administrator via `/api/auth/setup-admin` (optionally gated by `ADMIN_BOOTSTRAP_TOKEN`).
- **Password & Session Security:** Passwords hashed with `node:crypto` `scryptSync` + 16-byte random salt and verified with `timingSafeEqual`. Sessions use HMAC-SHA256 signed `HttpOnly; SameSite=Lax; Path=/` cookies (`Secure` on HTTPS).
- **RBAC & Account Deactivation:** `/api/admin/*` strictly requires `role === 'admin'`. Deactivating a user revokes all active sessions immediately and blocks re-login (`403`).
- **Log Redaction:** `sanitizeForLog()` automatically redacts any key matching `password`, `token`, `secret`, `apikey`, or `authorization` before writing to `Tutor/Logs/`.
- **User Memory Rights:** Users can view, edit, export (JSON), or delete their 10-category personal memory at any time in **Profil & Einstellungen**.
- **Controlled Self-Improvement:** User 1–5 star ratings populate `Logs/Improvements/` as `pending_review`. Production source code is never modified autonomously; an administrator must explicitly approve or reject suggestions.

## 5. Local Logging, Backups & Recovery
- Local Node deployments write directly to `D:\Gemini Folder\Tutor\Logs\` (or `TUTOR_DATA_DIR/Logs`).
- Administrators can trigger per-user JSON snapshots via **Admin-Dashboard → Benutzer → Backup** (`Logs/Users/<User_ID>/Backups/`).
- **Honest Cloud Persistence Note:** On Vercel serverless functions, the container filesystem is ephemeral (`/tmp/deutschmeister-tutor-2`). For multi-instance cloud persistence across cold starts, connect an external PostgreSQL database (`DATABASE_URL` using `db/schema.sql`) and an SMTP provider for emailed password-reset tokens. Local Node deployments persist permanently on disk out of the box.

## 6. Deployment & Google Sites Embedding
- **Local:** Run `node db/migrate.mjs`, set keys in `.env` (based on `env.template.txt`), and run `node server.js`.
- **Vercel:** Push to GitHub `main` (root directory `Tutor`) and configure `SESSION_SECRET` + desired LLM keys in Vercel Environment Variables.
- **Google Sites:** Embed `https://ai-tutor-de.vercel.app` via **Insert → Embed → By URL** (or paste `google-sites-embed.html` for static offline embed). CSP `frame-ancestors` and `Permissions-Policy` are configured in both `server.js` and `vercel.json`.
