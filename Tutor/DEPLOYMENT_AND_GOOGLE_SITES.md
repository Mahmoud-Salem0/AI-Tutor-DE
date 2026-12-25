# DeutschMeister AI Tutor — Deployment & Google Sites Embedding Guide

## 1. Architecture & Security Overview
- **Frontend (`public/`)**: Responsive HTML/CSS/ES-Modules web application. **Zero API keys** exist anywhere in frontend code.
- **Built-in Offline Pedagogical Engine**: Works 100% out of the box without any external API key (all 10 learning modules, German grammar & style analyzer, Web Speech TTS/STT, SM-2 spaced-repetition trainer, CEFR A1–C2 placement & periodic assessments, and curated DE ↔ AR / DE ↔ EN translator).
- **Secure Live AI Backend (`/api/tutor`)**: Optional serverless proxy (`api/tutor.js` for Vercel, `netlify/functions/tutor.js` for Netlify, or `server.js` locally) that reads `GEMINI_API_KEY` or `OPENAI_API_KEY` strictly on the server side and upgrades open-ended AI conversation, free-text writing evaluation, and arbitrary paragraph translation to live LLM responses.

---

## 2. Running Locally (Windows / macOS / Linux)
1. Open PowerShell or a terminal in `D:\Gemini Folder\Tutor`.
2. *(Optional, for Live Cloud AI)* Set your environment variable in your terminal before starting (do not commit keys to source control):
   ```powershell
   $env:AI_PROVIDER="gemini"
   $env:GEMINI_API_KEY="YOUR_KEY_HERE"
   ```
3. Start the server (Node.js 18+ required, zero external npm packages needed):
   ```powershell
   npm start
   ```
4. Open the local address printed in the terminal (default port `3000`) in Chrome or Edge for full German Web Speech Recognition and German TTS voices.

---

## 3. Deploying to Production (HTTPS Required for Google Sites & Microphone)

### Option A: Vercel (Recommended)
1. Push this project folder to a Git repository and import it in Vercel (or run `vercel` from the CLI).
2. In **Project Settings → Environment Variables**, add:
   - `AI_PROVIDER` = `gemini` (or `openai`)
   - `GEMINI_API_KEY` = your server-side key
   - `GEMINI_MODEL` = `gemini-2.5-flash`
3. Deploy. Vercel uses `vercel.json` to serve `public/`, route `/api/tutor` to `api/tutor.js`, and send `Content-Security-Policy` `frame-ancestors` and `Permissions-Policy` headers compatible with Google Sites.

### Option B: Netlify
1. Connect your Git repository to Netlify. `netlify.toml` automatically publishes `public/`, deploys `netlify/functions/tutor.js`, redirects `/api/tutor`, and adds Google Sites iframe headers.
2. Add `AI_PROVIDER` and `GEMINI_API_KEY` in **Site Configuration → Environment Variables** and deploy.

---

## 4. Embedding into Google Sites

1. Open your Google Site in edit mode.
2. Click **Insert** → **Embed** → **Embed code**.
3. Paste the snippet below, replacing `YOUR_DEPLOYED_HTTPS_URL` with your deployed Vercel or Netlify URL:

```html
<div style="width:100%; max-width:1280px; margin:0 auto; border-radius:16px; overflow:hidden; box-shadow:0 8px 30px rgba(0,0,0,0.08);">
  <iframe
    src="YOUR_DEPLOYED_HTTPS_URL/?embed=1"
    title="DeutschMeister AI — Interaktiver Deutsch-Tutor"
    width="100%"
    height="860"
    style="border:0; width:100%; min-height:780px; display:block;"
    allow="microphone; autoplay; clipboard-write"
    allowfullscreen
    loading="lazy"
  ></iframe>
</div>
```

4. Click **Next** → **Insert**, resize the embed frame to full page width, and click **Publish**.

### Microphone Permissions Inside Google Sites
- Google Sites wraps custom embed code inside a nested sandboxed iframe. Some browsers restrict microphone access (`SpeechRecognition` / `getUserMedia`) inside nested iframes even when `allow="microphone"` is present.
- **Built-in Handling**: The app detects iframe embed mode (`?embed=1` or `window.self !== window.top`). If the browser blocks microphone permissions, the UI displays a clear notice and a one-click **"In neuem Tab für Sprachmodus öffnen"** button so learners can open full voice mode in a top-level tab while all other features (including spoken German TTS audio, listening exercises, modules, SRS, translator, and tests) run directly inside Google Sites.
