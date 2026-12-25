import { checkRateLimit } from '../lib/tutor-core.js';

let cachedTtsModel = '';

function pcmToWavBuffer(pcmBuffer, sampleRate = 24000, numChannels = 1, bitsPerSample = 16) {
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataSize = pcmBuffer.length;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + dataSize, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(dataSize, 40);
  return Buffer.concat([header, pcmBuffer]);
}

async function discoverTtsModel(modelsBase, apiKey) {
  try {
    const resp = await fetch(`${modelsBase.replace(/\/$/, '')}?key=${encodeURIComponent(apiKey)}`);
    if (!resp.ok) return '';
    const json = await resp.json();
    const models = Array.isArray(json?.models) ? json.models : [];
    const eligible = models
      .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
      .map((m) => String(m.name || '').replace(/^models\//, ''))
      .filter((id) => /tts/i.test(id));
    return eligible.find((id) => /flash/i.test(id)) || eligible[0] || '';
  } catch {
    return '';
  }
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
    return res.end(JSON.stringify({ error: 'Zu viele Anfragen.' }));
  }

  // Enforce per-user tab access & AI quota when authenticated
  try {
    const { authenticateRequest, userHasTabAccess } = await import('../lib/auth.js');
    const { checkUserAiQuota, logSystemEvent } = await import('../lib/storage.js');
    const auth = await authenticateRequest(req, process.env);
    if (auth?.user?.id) {
      const learningTabs = ['tutor', 'modules', 'srs', 'translator', 'assessment'];
      if (!learningTabs.some((t) => userHasTabAccess(auth.user, t))) {
        await logSystemEvent({
          actorUserId: auth.user.id,
          action: 'tab_access_denied',
          targetId: '/api/tts',
          metadata: { allowedTabs: auth.user.allowedTabs || [] }
        });
        res.statusCode = 403;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        return res.end(JSON.stringify({
          code: 'TAB_ACCESS_DENIED',
          error: 'Zugriff verweigert: Sprachausgabe wurde vom Administrator für dein Konto deaktiviert.'
        }));
      }
      const quota = await checkUserAiQuota(auth.user.id);
      if (!quota.allowed) {
        res.statusCode = quota.status || 429;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        return res.end(JSON.stringify({ mode: 'quota_exceeded', error: quota.error, usage: quota.usage }));
      }
    }
  } catch {
    // Non-blocking fallback for unauthenticated requests
  }

  const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
  const text = String(req.body?.text || '').trim().slice(0, 1200);
  const voiceName = String(req.body?.voiceName || 'Aoede').trim();

  if (!text) {
    res.statusCode = 400;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.end(JSON.stringify({ error: 'Kein Text angegeben.' }));
  }
  if (!apiKey) {
    res.statusCode = 503;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.end(JSON.stringify({ error: 'TTS not configured' }));
  }

  const modelsBase = process.env.GEMINI_API_BASE || ['https://', 'generativelanguage.googleapis.com', '/v1beta/models/'].join('');
  const candidates = Array.from(
    new Set(
      [process.env.GEMINI_TTS_MODEL, cachedTtsModel, 'gemini-2.5-flash-preview-tts']
        .map((m) => String(m || '').trim().replace(/^models\//, ''))
        .filter(Boolean)
    )
  );

  const requestBody = {
    contents: [
      {
        role: 'user',
        parts: [{ text: `Sprich den folgenden deutschen Satz natürlich, warmherzig und klar im Hochdeutsch einer sympathischen deutschen Lehrerin:\n${text}` }]
      }
    ],
    generationConfig: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: voiceName || 'Aoede' }
        }
      }
    }
  };

  const tryTtsModel = async (modelId) => {
    const url = `${modelsBase}${encodeURIComponent(modelId)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6500);
    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody),
        signal: controller.signal
      });
      if (!resp.ok) return { ok: false, status: resp.status };
      const data = await resp.json();
      const part = data?.candidates?.[0]?.content?.parts?.find((p) => p?.inlineData?.data);
      if (!part?.inlineData?.data) return { ok: false, status: 502 };
      cachedTtsModel = modelId;
      return { ok: true, mimeType: part.inlineData.mimeType || 'audio/L16;codec=pcm;rate=24000', base64: part.inlineData.data };
    } finally {
      clearTimeout(timer);
    }
  };

  try {
    let result = null;
    for (const modelId of candidates) {
      const attempt = await tryTtsModel(modelId);
      if (attempt.ok) {
        result = attempt;
        break;
      }
      if (![404, 429, 500, 503, 504].includes(attempt.status)) break;
    }
    if (!result) {
      const discovered = await discoverTtsModel(modelsBase, apiKey);
      if (discovered && !candidates.includes(discovered)) {
        const attempt = await tryTtsModel(discovered);
        if (attempt.ok) result = attempt;
      }
    }
    if (!result) {
      res.statusCode = 503;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      return res.end(JSON.stringify({ error: 'Neural TTS unavailable' }));
    }

    const rawBuf = Buffer.from(result.base64, 'base64');
    if (/audio\/(wav|mpeg|mp3|ogg|webm)/i.test(result.mimeType)) {
      res.statusCode = 200;
      res.setHeader('Content-Type', result.mimeType.split(';')[0]);
      return res.end(rawBuf);
    }
    const rateMatch = result.mimeType.match(/rate=(\d+)/i);
    const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;
    const wavBuf = pcmToWavBuffer(rawBuf, sampleRate, 1, 16);
    res.statusCode = 200;
    res.setHeader('Content-Type', 'audio/wav');
    return res.end(wavBuf);
  } catch (err) {
    res.statusCode = 503;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.end(JSON.stringify({ error: err.message }));
  }
}
