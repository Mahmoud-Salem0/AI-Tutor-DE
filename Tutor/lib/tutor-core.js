/**
 * Shared Secure AI Proxy Core (Zero Dependencies, Node 18+ native fetch)
 * Placed in lib/ (outside api/) so Vercel does not treat this helper as a standalone serverless route.
 * Keeps GEMINI_API_KEY / OPENAI_API_KEY strictly server-side.
 * Includes automatic Gemini model fallback & ListModels discovery to prevent 404 model-retirement errors.
 */

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 40;
const ipHits = new Map();
let cachedWorkingGeminiModel = '';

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
  const hasGemini = Boolean(String(env.GEMINI_API_KEY || '').trim());
  const hasOpenAI = Boolean(String(env.OPENAI_API_KEY || '').trim());
  const hasLiveKit = Boolean(env.LIVEKIT_URL && env.LIVEKIT_API_KEY && env.LIVEKIT_API_SECRET);
  const activeProvider = (
    env.AI_PROVIDER || (hasGemini ? 'gemini' : hasOpenAI ? 'openai' : 'unconfigured')
  ).trim().toLowerCase();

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
    ? `Known recurring learner weaknesses to coach gently: ${learnerProfile.weaknesses.join(', ')}.`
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
    `You are "DeutschMeister", a warm, live, interactive German-as-a-Foreign-Language (DaF) speaking & listening coach grounded in Goethe-Institut, DW Learn German (Nicos Weg), Duden, IDS grammis, Council of Europe CEFR Companion Volume (${level}), telc, and ÖSD.`,
    'CORE CONVERSATIONAL & TEACHING RULES:',
    `1. Speak primarily and naturally in contemporary standard German adapted to CEFR ${level}. Keep "replyDe" concise and natural for spoken audio (2 to 4 clear sentences) so the learner can listen comfortably and respond aloud.`,
    `2. Support language (ONLY in "replySupport" or correction explanations when requested): ${langLabel}.`,
    `3. Active live-learning mode/scenario: ${scenario || 'Freies Gespräch'}. Correction timing: ${correctionMode}.`,
    weaknesses,
    '4. ACTIVE TEACHING DURING CONVERSATION: Respond genuinely to what the learner said, then gently teach in flow—if they made a notable grammar, word-order, case, or vocabulary mistake, naturally model the correct phrasing in German (brief spoken recast/tip) without breaking conversational warmth.',
    '5. STRENGTHEN SPEAKING & LISTENING: Always end with an engaging, level-appropriate "followUpDe" question or mini speaking prompt that encourages longer, clearer spoken German answers.',
    '6. Introduce 1–2 practical German words or Redemittel naturally in "introducedVocab" when helpful.',
    '7. Never fabricate grammatical rules or sources. Distinguish fixed grammatical rules ("Regel") from stylistic/native-like recommendations ("Stil").',
    '8. For each important mistake, populate "corrections" with: original, corrected, explanationDe, explanationEn, explanationAr, nativeAlternative, extraExampleDe, category, ruleType ("Regel"|"Stil"), source.',
    '9. Return ONLY valid JSON (no markdown fences) with keys:',
    '{ "replyDe": string, "replySupport": string, "followUpDe": string, "introducedVocab": [{"de": string, "meaning": string}], "corrections": [{"original": string, "corrected": string, "explanationDe": string, "explanationEn": string, "explanationAr": string, "nativeAlternative": string, "extraExampleDe": string, "category": string, "ruleType": "Regel"|"Stil", "source": string}] }'
  ]
    .filter(Boolean)
    .join('\n');
}

function parseJsonSafely(rawText, mode) {
  const cleaned = String(rawText || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
      } catch {}
    }
    if (mode === 'translate') {
      return { german: cleaned, translationEn: '', translationAr: '', wordByWord: [], grammarNotes: cleaned, sourceNote: 'Live-KI Antwort' };
    }
    const replyMatch = cleaned.match(/"replyDe"\s*:\s*"((?:[^"\\]|\.)*)"/); const followUpMatch = cleaned.match(/"followUpDe"\s*:\s*"((?:[^"\\]|\.)*)"/); const unescapeJson = (s) => { try { return JSON.parse('"' + s + '"'); } catch { return s; } }; const extractedReply = replyMatch ? unescapeJson(replyMatch[1]) : ''; const extractedFollowUp = followUpMatch ? unescapeJson(followUpMatch[1]) : ''; return { replyDe: extractedReply || 'Entschuldigung, kannst du das bitte noch einmal auf Deutsch sagen?', replySupport: '', followUpDe: extractedFollowUp, introducedVocab: [], corrections: [] };
  }
}

async function discoverGeminiFlashModel(modelsBase, apiKey) {
  try {
    const listUrl = `${modelsBase.replace(/\/$/, '')}?key=${encodeURIComponent(apiKey)}`;
    const resp = await fetch(listUrl, { method: 'GET' });
    if (!resp.ok) return '';
    const json = await resp.json();
    const models = Array.isArray(json?.models) ? json.models : [];
    const eligible = models
      .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
      .map((m) => String(m.name || '').replace(/^models\//, ''))
      .filter((id) => /^gemini-/i.test(id) && !/embedding|tts|image|audio|vision|robotics|computer-use|aqa/i.test(id));
    return (
      eligible.find((id) => /flash-latest/i.test(id)) ||
      eligible.find((id) => /gemini-3.*flash/i.test(id)) ||
      eligible.find((id) => /flash/i.test(id)) ||
      eligible[0] ||
      ''
    );
  } catch {
    return '';
  }
}

async function callGeminiWithFallback({ apiKey, modelsBase, envModel, requestBody }) {
  const candidates = Array.from(
    new Set(
      [envModel, cachedWorkingGeminiModel, 'gemini-flash-latest', 'gemini-2.5-flash-lite', 'gemini-3-flash-preview', 'gemini-2.5-flash']
        .map((m) => String(m || '').trim().replace(/^models\//, ''))
        .filter(Boolean)
    )
  );
  let lastStatus = 502;
  let lastDetail = '';

  const tryModel = async (modelId, bodyToUse = requestBody) => {
    const endpoint = `${modelsBase}${encodeURIComponent(modelId)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const controller = new AbortController(); const timer = setTimeout(() => controller.abort(), 12000); let resp; try { resp = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(bodyToUse), signal: controller.signal }); } catch (err) { return { ok: false, status: 504, detail: err?.name === 'AbortError' ? 'Timeout nach 12s' : String(err?.message || err) }; } finally { clearTimeout(timer); }
    if (resp.ok) {
      cachedWorkingGeminiModel = modelId;
      return { ok: true, modelId, data: await resp.json() };
    }
    if (resp.status === 400 && bodyToUse?.generationConfig?.thinkingConfig) { const { thinkingConfig, ...rest } = bodyToUse.generationConfig; return tryModel(modelId, { ...bodyToUse, generationConfig: rest }); } let detail = '';
    try {
      const errJson = await resp.json();
      detail = errJson?.error?.message || '';
    } catch {}
    return { ok: false, status: resp.status, detail };
  };

  for (const modelId of candidates) {
    const attempt = await tryModel(modelId);
    if (attempt.ok) return attempt;
    lastStatus = attempt.status;
    lastDetail = attempt.detail;
    if (attempt.status !== 404 && attempt.status !== 504) return attempt;
  }

  const discovered = await discoverGeminiFlashModel(modelsBase, apiKey);
  if (discovered && !candidates.includes(discovered)) {
    const attempt = await tryModel(discovered);
    if (attempt.ok) return attempt;
    lastStatus = attempt.status;
    lastDetail = attempt.detail;
  }
  return { ok: false, status: lastStatus, detail: lastDetail };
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
    const geminiKey = String(env.GEMINI_API_KEY || '').trim();
    const openaiKey = String(env.OPENAI_API_KEY || '').trim();

    if (caps.activeProvider === 'gemini' && geminiKey) {
      const modelsBase = env.GEMINI_API_BASE || ['https://', 'generativelanguage.googleapis.com', '/v1beta/models/'].join('');
      const contents = history.map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: String(m.text || '').slice(0, 1200) }]
      }));
      contents.push({ role: 'user', parts: [{ text: userMessage }] });

      const attempt = await callGeminiWithFallback({
        apiKey: geminiKey,
        modelsBase,
        envModel: env.GEMINI_MODEL || '',
        requestBody: {
          systemInstruction: { parts: [{ text: systemInstruction }] },
          contents,
          generationConfig: {
            temperature: mode === 'translate' ? 0.2 : 0.65,
            maxOutputTokens: 4096, responseMimeType: 'application/json'
          }
        }
      });

      if (!attempt.ok) {
        const cleanDetail = attempt.detail ? ` — ${attempt.detail.slice(0, 160)}` : '';
        return {
          status: 502,
          body: { mode: 'error', configured: true, error: `Gemini API Fehler (${attempt.status})${cleanDetail}` }
        };
      }

      const rawText = attempt.data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
      const parsed = parseJsonSafely(rawText, mode);
      return { status: 200, body: { mode: 'live-ai', provider: 'gemini', model: attempt.modelId, configured: true, data: parsed } };
    }

    if (openaiKey) {
      const model = env.OPENAI_MODEL || 'gpt-4o-mini';
      const endpoint = env.OPENAI_API_ENDPOINT || ['https://', 'api.openai.com', '/v1/chat/completions'].join('');
      const messages = [
        { role: 'system', content: systemInstruction },
        ...history.map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.text || '').slice(0, 1200) })),
        { role: 'user', content: userMessage }
      ];
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${openaiKey}` },
        body: JSON.stringify({ model, temperature: mode === 'translate' ? 0.2 : 0.65, response_format: { type: 'json_object' }, messages })
      });
      if (!resp.ok) {
        return { status: 502, body: { mode: 'error', configured: true, error: `OpenAI API Fehler (${resp.status}). Bitte überprüfe API-Schlüssel und Kontingent.` } };
      }
      const data = await resp.json();
      const rawText = data?.choices?.[0]?.message?.content || '{}';
      const parsed = parseJsonSafely(rawText, mode);
      return { status: 200, body: { mode: 'live-ai', provider: 'openai', model, configured: true, data: parsed } };
    }

    return { status: 200, body: { mode: 'unconfigured', configured: false } };
  } catch (err) {
    return { status: 502, body: { mode: 'error', configured: true, error: `Netzwerk- oder Parser-Fehler bei der KI-Antwort: ${err.message}` } };
  }
}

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
  const sentences = fullReply.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [fullReply];
  for (const chunk of sentences) {
    const trimmed = chunk.trim();
    if (trimmed) sendEvent('chunk', { textDe: trimmed });
  }

  sendEvent('complete', {
    provider: result.body.provider,
    model: result.body.model || '',
    replyDe: fullReply,
    replySupport: data.replySupport || '',
    introducedVocab: data.introducedVocab || [],
    corrections: Array.isArray(data.corrections) ? data.corrections : []
  });
  res.end();
}
