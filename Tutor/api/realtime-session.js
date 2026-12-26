/**
 * Secure WebRTC Realtime Voice Session Endpoint (OpenAI Realtime API)
 * Mints short-lived ephemeral WebRTC tokens server-side so OPENAI_API_KEY is never exposed.
 */

export async function handleRealtimeSessionRequest(body = {}, env = process.env) {
  const allowOpenAi = !env.VERCEL || String(env.ENABLE_OPENAI || '').toLowerCase() === 'true';
  if (!allowOpenAi || !env.OPENAI_API_KEY) {
    return {
      status: 200,
      body: {
        configured: false,
        error: 'WebRTC Realtime ist deaktiviert (Browser-Sprachmodus + kostenloser Multi-LLM-Router aktiv).'
      }
    };
  }

  const level = String(body.level || 'B1').slice(0, 4);
  const scenario = String(body.scenario || 'Freies Gespräch').slice(0, 120);
  const helpLang = body.helpLang === 'ar' ? 'Arabic' : body.helpLang === 'en' ? 'English' : 'German only';
  const model = env.OPENAI_REALTIME_MODEL || 'gpt-4o-realtime-preview';
  const endpoint = env.OPENAI_REALTIME_ENDPOINT || ['https://', 'api.openai.com', '/v1/realtime/sessions'].join('');

  const instructions = [
    `Du bist DeutschMeister, ein erfahrener DaF-Deutschlehrer (Goethe-Institut, Duden, IDS grammis, CEFR ${level}).`,
    `Aktiver Lernmodus: ${scenario}.`,
    `Sprich natürlich, klar und lebendig auf Deutsch auf Niveau ${level}.`,
    `Hilfssprache nur auf ausdrücklichen Wunsch oder bei Verständnisproblemen: ${helpLang}.`,
    'Unterbrich den Redefluss nicht unnötig, stelle relevante Rückfragen, führe nützlichen Wortschatz natürlich ein, korrigiere wichtige Fehler klar (Original -> Korrektur -> Erklärung -> natürlichere Alternative) und unterscheide feste Grammatikregeln von Stilempfehlungen.'
  ].join(' ');

  try {
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.OPENAI_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model,
        voice: env.OPENAI_REALTIME_VOICE || 'alloy',
        modalities: ['audio', 'text'],
        instructions,
        input_audio_transcription: { model: 'whisper-1', language: 'de' },
        turn_detection: {
          type: 'server_vad',
          threshold: 0.5,
          prefix_padding_ms: 300,
          silence_duration_ms: 800,
          interrupt_response: true
        }
      })
    });

    if (!resp.ok) {
      return {
        status: 502,
        body: { configured: true, error: `Realtime session creation failed (${resp.status}).` }
      };
    }

    const data = await resp.json();
    return {
      status: 200,
      body: {
        configured: true,
        provider: 'openai-realtime-webrtc',
        model,
        clientSecret: data?.client_secret?.value || '',
        expiresAt: data?.client_secret?.expires_at || null
      }
    };
  } catch (err) {
    return {
      status: 500,
      body: { configured: true, error: `Realtime session error: ${err.message}` }
    };
  }
}

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }
  try {
    const { checkRateLimit } = await import('../lib/tutor-core.js');
    const ip = req.headers['x-forwarded-for']?.split(',')[0]?.trim() || 'client';
    if (!checkRateLimit(ip)) {
      return res.status(429).json({ error: 'Zu viele Anfragen. Bitte warte einen Moment.' });
    }
    const { authenticateRequest, userHasTabAccess } = await import('../lib/auth.js');
    const { checkUserAiQuota, logSystemEvent } = await import('../lib/storage.js');
    const auth = await authenticateRequest(req, process.env);
    if (auth?.user?.id) {
      if (!userHasTabAccess(auth.user, 'tutor')) {
        await logSystemEvent({
          actorUserId: auth.user.id,
          action: 'tab_access_denied',
          targetId: '/api/realtime-session',
          metadata: { requiredTabs: ['tutor'], allowedTabs: auth.user.allowedTabs || [] }
        });
        return res.status(403).json({
          code: 'TAB_ACCESS_DENIED',
          error: 'Zugriff verweigert: Der Live-Tutor wurde vom Administrator für dein Konto deaktiviert.'
        });
      }
      const quota = await checkUserAiQuota(auth.user.id);
      if (!quota.allowed) {
        return res.status(quota.status || 429).json({ mode: 'quota_exceeded', error: quota.error, usage: quota.usage });
      }
    }
  } catch {
    // Non-blocking fallback for unauthenticated requests
  }
  const result = await handleRealtimeSessionRequest(req.body || {}, process.env);
  return res.status(result.status).json(result.body);
}
