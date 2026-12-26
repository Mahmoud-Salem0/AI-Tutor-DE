/**
 * Zero-Cost German Speech-to-Text (STT) Fallback Endpoint — POST /api/stt
 * Enables full microphone speech recognition on browsers without Web SpeechRecognition
 * (iOS Chrome / CriOS, iOS Firefox / FxiOS, Desktop Firefox) using free-tier Groq Whisper.
 */
const MAX_AUDIO_BYTES = 4 * 1024 * 1024;
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQ = 24;
const rateBuckets = new Map();

function checkRateLimit(ip) {
  const now = Date.now();
  const bucket = rateBuckets.get(ip) || { count: 0, resetAt: now + RATE_WINDOW_MS };
  if (now > bucket.resetAt) {
    bucket.count = 0;
    bucket.resetAt = now + RATE_WINDOW_MS;
  }
  bucket.count += 1;
  rateBuckets.set(ip, bucket);
  return bucket.count <= RATE_MAX_REQ;
}

export function parseGroqKeys(env = process.env) {
  const raw = String(env.GROQ_API_KEY || '').trim();
  if (!raw) return [];
  return raw.split(',').map((k) => k.trim()).filter((k) => k.length >= 12);
}

export function resolveAudioExtension(mimeType = '') {
  const m = String(mimeType || '').toLowerCase();
  if (m.includes('mp4') || m.includes('m4a') || m.includes('aac')) return { ext: 'm4a', mime: 'audio/mp4' };
  if (m.includes('ogg')) return { ext: 'ogg', mime: 'audio/ogg' };
  if (m.includes('wav')) return { ext: 'wav', mime: 'audio/wav' };
  if (m.includes('mpeg') || m.includes('mp3')) return { ext: 'mp3', mime: 'audio/mpeg' };
  return { ext: 'webm', mime: 'audio/webm' };
}

export async function handleSttRequest(body = {}, env = process.env, fetchImpl = fetch) {
  const audioBase64 = String(body.audioBase64 || '').trim();
  if (!audioBase64) {
    return { status: 400, contentType: 'application/json; charset=utf-8', body: JSON.stringify({ error: 'Kein Audio empfangen (audioBase64 fehlt).' }) };
  }
  const cleanB64 = audioBase64.includes(',') ? audioBase64.split(',').pop() : audioBase64;
  let audioBuf;
  try {
    audioBuf = Buffer.from(cleanB64, 'base64');
  } catch {
    return { status: 400, contentType: 'application/json; charset=utf-8', body: JSON.stringify({ error: 'Ungueltiges Audio-Format.' }) };
  }
  if (!audioBuf.length || audioBuf.length < 256) {
    return { status: 400, contentType: 'application/json; charset=utf-8', body: JSON.stringify({ error: 'Aufnahme zu kurz. Bitte sprich etwas laenger.' }) };
  }
  if (audioBuf.length > MAX_AUDIO_BYTES) {
    return { status: 413, contentType: 'application/json; charset=utf-8', body: JSON.stringify({ error: 'Audio-Clip ist zu gross (max. 4 MB).' }) };
  }
  const keys = parseGroqKeys(env);
  if (!keys.length) {
    return { status: 503, contentType: 'application/json; charset=utf-8', body: JSON.stringify({ error: 'Spracherkennungs-Dienst (Groq Whisper) ist nicht konfiguriert.' }) };
  }
  const { ext, mime } = resolveAudioExtension(body.mimeType);
  const lang = String(body.language || 'de').slice(0, 5).toLowerCase() || 'de';
  let lastError = 'Transkription fehlgeschlagen.';
  for (let i = 0; i < keys.length; i += 1) {
    const apiKey = keys[i];
    const form = new FormData();
    form.append('file', new Blob([audioBuf], { type: mime }), `speech.${ext}`);
    form.append('model', 'whisper-large-v3-turbo');
    form.append('language', lang);
    form.append('response_format', 'json');
    form.append('temperature', '0');
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 14_000);
    try {
      const resp = await fetchImpl('https://api.groq.com/openai/v1/audio/transcriptions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}` },
        body: form,
        signal: ctrl.signal
      });
      clearTimeout(timer);
      if (resp.status === 429 && i < keys.length - 1) continue;
      if (!resp.ok) {
        const errText = await resp.text().catch(() => '');
        lastError = `STT HTTP ${resp.status}: ${errText.slice(0, 120)}`;
        continue;
      }
      const data = await resp.json();
      return { status: 200, contentType: 'application/json; charset=utf-8', body: JSON.stringify({ text: String(data?.text || '').trim(), provider: 'groq-whisper-free', language: lang }) };
    } catch (err) {
      clearTimeout(timer);
      lastError = err?.name === 'AbortError' ? 'Zeitueberschreitung bei der Spracherkennung.' : (err?.message || lastError);
    }
  }
  return { status: 502, contentType: 'application/json; charset=utf-8', body: JSON.stringify({ error: lastError }) };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.end(JSON.stringify({ error: 'Method not allowed' }));
  }
  const ip = req.headers['x-forwarded-for']?.split(',')[0]?.trim() || 'client';
  if (!checkRateLimit(ip)) {
    res.statusCode = 429;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.end(JSON.stringify({ error: 'Zu viele Spracherkennungs-Anfragen.' }));
  }
  try {
    const { authenticateRequest, userHasTabAccess } = await import('../lib/auth.js');
    const { checkUserAiQuota, logSystemEvent } = await import('../lib/storage.js');
    const auth = await authenticateRequest(req, process.env);
    if (auth?.user?.id) {
      const learningTabs = ['tutor', 'modules', 'srs', 'translator', 'assessment'];
      if (!learningTabs.some((t) => userHasTabAccess(auth.user, t))) {
        await logSystemEvent({ actorUserId: auth.user.id, action: 'tab_access_denied', targetId: '/api/stt', metadata: { allowedTabs: auth.user.allowedTabs || [] } });
        res.statusCode = 403;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        return res.end(JSON.stringify({ code: 'TAB_ACCESS_DENIED', error: 'Zugriff verweigert: Spracherkennung deaktiviert.' }));
      }
      const quota = await checkUserAiQuota(auth.user.id);
      if (!quota.allowed) {
        res.statusCode = quota.status || 429;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        return res.end(JSON.stringify({ mode: 'quota_exceeded', error: quota.error, usage: quota.usage }));
      }
    }
  } catch {
    // Non-blocking fallback
  }
  const out = await handleSttRequest(req.body || {}, process.env);
  res.statusCode = out.status;
  res.setHeader('Content-Type', out.contentType);
  return res.end(out.body);
}
