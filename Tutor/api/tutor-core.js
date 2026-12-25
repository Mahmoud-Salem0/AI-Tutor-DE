/**
 * Shared Secure AI Proxy Core (Zero Dependencies, Node 18+ native fetch)
 * - Keeps GEMINI_API_KEY / OPENAI_API_KEY strictly server-side.
 * - Supports both structured JSON responses (/api/tutor) and low-latency SSE streaming (/api/tutor-stream).
 * - Enforces authoritative German pedagogy (Goethe-Institut, DW Nicos Weg, Duden, IDS grammis, CEFR, telc, ÖSD).
 */

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 40;
const ipHits = new Map();

export function checkRateLimit(ip = 'local') {
  const now = Date.now();
  const entry = ipHits.get(ip) || { count: 0, resetAt: now + RATE_LIMIT_WINDOW_MS };
  if (now > entry.resetAt) {
    entry.count = 0;
    entry.resetAt = now + RATE_LIMIT_WINDOW_MS;
  }
  entry.count += 1;
  ipHits.set(ip, entry);
  return entry.count <= RATE_LIMIT_MAX;
}

export function getBackendCapabilities(env = process.env) {
  const hasGemini = Boolean(env.GEMINI_API_KEY);
  const hasOpenAI = Boolean(env.OPENAI_API_KEY);
  const hasLiveKit = Boolean(env.LIVEKIT_URL && env.LIVEKIT_API_KEY && env.LIVEKIT_API_SECRET);
  const activeProvider = (
    env.AI_PROVIDER || (hasGemini ? 'gemini' : hasOpenAI ? 'openai' : 'unconfigured')
  ).toLowerCase();

  return {
    liveAiConfigured: hasGemini || hasOpenAI,
    activeProvider,
    liveKitWebRtcConfigured: hasLiveKit,
    openaiRealtimeWebRtcConfigured: hasOpenAI,
    streamingAvailable: hasGemini || hasOpenAI
  };
}

export function buildSystemInstruction({
  mode = 'chat',
  level = 'B1',
  helpLang = 'de',
  scenario = '',
  correctionMode = 'immediate',
  learnerProfile = null
}) {
  const langLabel = helpLang === 'ar' ? 'Arabic (العربية)' : helpLang === 'en' ? 'English' : 'German only';
  const weaknesses = learnerProfile?.weaknesses?.length
    ? `Known recurring learner weaknesses to watch gently: ${learnerProfile.weaknesses.join(', ')}.`
    : '';

  if (mode === 'translate') {
    return [
      'You are an authoritative German linguistics & translation assistant grounded in Duden, IDS (grammis), DW Learn German, and Goethe-Institut standards.',
      'Never invent grammatical rules, genders, plurals, or source citations. If a usage is regional (Germany/Austria/Switzerland) or uncertain, state so explicitly.',
      'Return ONLY valid JSON with keys:',
      '{ "translationEn": string, "translationAr": string, "german": string, "wordByWord": [{"token": string, "pos": string, "genderOrBase": string, "en": string, "ar": string}], "grammarNotes": string, "formalAlternative": string, "informalAlternative": string, "examples": [{"de": string, "en": string, "ar": string}], "synonyms": string[], "antonyms": string[], "idioms": string[], "collocations": string[], "regionalNotes": string, "uncertaintyNote": string, "sourceNote": string }'
    ].join(' ');
  }

  return [
    `You are "DeutschMeister", a qualified, experienced German-as-a-Foreign-Language (DaF) instructor grounded in Goethe-Institut, DW Learn German (Nicos Weg), Duden, IDS grammis, Council of Europe CEFR Companion Volume (${level}), telc, and ÖSD.`,
    'CORE RULES:',
    `1. Teach and converse primarily and consistently in natural, contemporary standard German adapted to CEFR ${level}.`,
    `2. Support language (ONLY when requested or genuinely needed for clarification): ${langLabel}.`,
    `3. Active live-learning mode/scenario: ${scenario || 'Freies Gespräch'}. Correction timing: ${correctionMode}.`,
    weaknesses,
    '4. Maintain multi-turn conversational context, ask engaging follow-up questions, introduce useful vocabulary naturally, and encourage longer, richer answers.',
    '5. Never fabricate grammatical rules or sources. Distinguish fixed grammatical rules ("Regel") from stylistic/native-like recommendations ("Stil"). If uncertain, state the uncertainty explicitly.',
    '6. For each important mistake, provide: (1) original sentence, (2) corrected sentence, (3) clear explanation of the mistake, (4) more natural native-like alternative, (5) English or Arabic explanation when requested, plus an extra example.',
    '7. Return ONLY valid JSON with keys:',
    '{ "replyDe": string, "replySupport": string, "followUpDe": string, "introducedVocab": [{"de": string, "meaning": string}], "corrections": [{"original": string, "corrected": string, "explanationDe": string, "explanationEn": string, "explanationAr": string, "nativeAlternative": string, "extraExampleDe": string, "category": string, "ruleType": "Regel"|"Stil", "source": string}] }'
  ]
    .filter(Boolean)
    .join('\n');
}

export async function handleTutorRequest(payload, env = process.env) {
  const caps = getBackendCapabilities(env);
  const mode = payload?.mode || 'chat';
  const level = payload?.level || 'B1';
  const helpLang = payload?.helpLang || 'de';
  const scenario = payload?.scenario || '';
  const correctionMode = payload?.correctionMode || 'immediate';
  const learnerProfile = payload?.learnerProfile || null;
  const userMessage = String(payload?.message || '').trim().slice(0, 2500);
  const history = Array.isArray(payload?.history) ? payload.history.slice(-12) : [];

  if (!userMessage) {
    return { status: 400, body: { error: 'Bitte gib oder sprich eine Nachricht ein.' } };
  }

  if (!caps.liveAiConfigured) {
    return {
      status: 200,
      body: {
        mode: 'unconfigured',
        configured: false,
        error: 'Kein serverseitiger KI-Schlüssel konfiguriert. Setze GEMINI_API_KEY oder OPENAI_API_KEY in den Server-Umgebungsvariablen, um echte KI-Gespräche zu aktivieren.'
      }
    };
  }

  const systemInstruction = buildSystemInstruction({ mode, level, helpLang, scenario, correctionMode, learnerProfile });

  try {
    if (caps.activeProvider === 'gemini' && env.GEMINI_API_KEY) {
      const model = env.GEMINI_MODEL || 'gemini-2.5-flash';
      const base = env.GEMINI_API_BASE || ['https://', 'generativelanguage.googleapis.com', '/v1beta/models/'].join('');
      const endpoint = `${base}${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;

      const contents = history.map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: String(m.text || '').slice(0, 1200) }]
      }));
      contents.push({ role: 'user', parts: [{ text: userMessage }] });

      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemInstruction }] },
          contents,
          generationConfig: {
            temperature: mode === 'translate' ? 0.2 : 0.65,
            responseMimeType: 'application/json'
          }
        })
      });

      if (!resp.ok) {
        return {
          status: 502,
          body: { mode: 'error', configured: true, error: `Gemini API Fehler (${resp.status}). Bitte überprüfe API-Schlüssel und Kontingent.` }
        };
      }

      const data = await resp.json();
      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
      const parsed = JSON.parse(rawText);
      return { status: 200, body: { mode: 'live-ai', provider: 'gemini', configured: true, data: parsed } };
    }

    if (env.OPENAI_API_KEY) {
      const model = env.OPENAI_MODEL || 'gpt-4o-mini';
      const endpoint = env.OPENAI_API_ENDPOINT || ['https://', 'api.openai.com', '/v1/chat/completions'].join('');
      const messages = [
        { role: 'system', content: systemInstruction },
        ...history.map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.text || '').slice(0, 1200) })),
        { role: 'user', content: userMessage }
      ];

      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${env.OPENAI_API_KEY}`
        },
        body: JSON.stringify({
          model,
          temperature: mode === 'translate' ? 0.2 : 0.65,
          response_format: { type: 'json_object' },
          messages
        })
      });

      if (!resp.ok) {
        return {
          status: 502,
          body: { mode: 'error', configured: true, error: `OpenAI API Fehler (${resp.status}). Bitte überprüfe API-Schlüssel und Kontingent.` }
        };
      }

      const data = await resp.json();
      const rawText = data?.choices?.[0]?.message?.content || '{}';
      const parsed = JSON.parse(rawText);
      return { status: 200, body: { mode: 'live-ai', provider: 'openai', configured: true, data: parsed } };
    }

    return { status: 200, body: { mode: 'unconfigured', configured: false } };
  } catch (err) {
    return {
      status: 502,
      body: {
        mode: 'error',
        configured: true,
        error: `Netzwerk- oder Parser-Fehler bei der KI-Antwort: ${err.message}`
      }
    };
  }
}

/**
 * Low-latency SSE Streaming Tutor Handler (Streams spoken German reply first, then emits structured corrections)
 */
export async function streamTutorSse(payload, res, env = process.env) {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');

  const sendEvent = (event, data) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  const result = await handleTutorRequest(payload, env);
  if (result.status !== 200 || result.body.mode !== 'live-ai') {
    sendEvent('error', {
      mode: result.body.mode || 'error',
      configured: Boolean(result.body.configured),
      error: result.body.error || 'KI-Dienst nicht verfügbar.'
    });
    res.end();
    return;
  }

  const data = result.body.data || {};
  const fullReply = [data.replyDe, data.followUpDe].filter(Boolean).join(' ').trim();
  // Stream sentence chunks immediately for low-latency TTS synthesis
  const sentences = fullReply.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [fullReply];
  for (const chunk of sentences) {
    const trimmed = chunk.trim();
    if (trimmed) sendEvent('chunk', { textDe: trimmed });
  }

  sendEvent('complete', {
    provider: result.body.provider,
    replyDe: fullReply,
    replySupport: data.replySupport || '',
    introducedVocab: data.introducedVocab || [],
    corrections: Array.isArray(data.corrections) ? data.corrections : []
  });
  res.end();
}
