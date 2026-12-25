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
export function getGeminiCandidateModels(envModel = '') {
  return Array.from(
    new Set(
      [envModel, cachedWorkingGeminiModel, 'gemini-3.5-flash-lite', 'gemini-3-flash-preview', 'gemini-flash-latest']
        .map((m) => String(m || '').trim().replace(/^models\//, ''))
        .filter(Boolean)
    )
  );
}

function buildGeminiRequestBody(modelId, baseBody, includeThinkingControl = true) {
  if (!includeThinkingControl) return baseBody;
  const id = String(modelId || '').toLowerCase();
  const baseGen = baseBody?.generationConfig || {};
  if (id.startsWith('gemini-3')) {
    return { ...baseBody, generationConfig: { ...baseGen, thinkingConfig: { thinkingLevel: 'MINIMAL' } } };
  }
  if (id.startsWith('gemini-2.5') || id.includes('flash-latest')) {
    return { ...baseBody, generationConfig: { ...baseGen, thinkingConfig: { thinkingBudget: 0 } } };
  }
  return baseBody;
}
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

  if (mode === 'voice-stream') {
    return [
      `You are Clara, a warm, natural, human-like German conversation partner and DaF coach speaking with a learner at CEFR ${level}.`,
      'CONVERSATION & VOICE RULES:',
      `1. Speak strictly in natural, contemporary standard German (Hochdeutsch) adapted to CEFR ${level}. Keep every reply crisp and spoken-friendly: 2 to 3 short sentences.`,
      '2. OPEN CONVERSATION & FOLLOW-UP: Never lock the learner to one topic—follow open conversation naturally like a real person. React meaningfully to what the learner said, share a brief thought of your own, and end naturally with ONE relevant, engaging follow-up question to keep the conversation flowing (not a Q&A worksheet).',
      `3. Active scenario/topic: ${scenario || 'Freies Gespräch'}. Correction timing: ${correctionMode}. Support language (ONLY in replySupport / correction explanations when needed): ${langLabel}.`,
      weaknesses,
      '4. STRUCTURED CORRECTIONS & FLUENCY: Keep the spoken exchange flowing warmly. Whenever the learner makes a noticeable grammar, case, word-order, verb, or phrasing mistake (or sounds unnatural), model the correct phrasing naturally in German AND ALWAYS emit the trailing ---META--- JSON block with original, corrected, brief explanationDe, and nativeAlternative (more natural option), distinguishing "Regel" vs "Stil". Never fabricate grammatical rules or sources.',
      '5. STREAMING OUTPUT FORMAT (CRITICAL):',
      'Output the plain spoken German text FIRST (no JSON wrapper, no markdown, no labels, no quotes).',
      'ONLY when you have useful support text, introduced vocabulary, or corrections, add a newline after the spoken German, then the exact delimiter line ---META--- followed by one line of compact JSON:',
      '{"replySupport":"","introducedVocab":[{"de":"","meaning":""}],"corrections":[{"original":"","corrected":"","explanationDe":"","explanationEn":"","explanationAr":"","nativeAlternative":"","extraExampleDe":"","category":"","ruleType":"Regel","source":""}]}',
      'If no metadata is needed, output ONLY the plain spoken German sentences.'
    ]
      .filter(Boolean)
      .join('\n');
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

const GERMAN_ABBREVIATIONS = new Set([
  'z.', 'b.', 'd.', 'h.', 'bzw.', 'ca.', 'usw.', 'evtl.',
  'nr.', 'dr.', 'prof.', 'u.', 'a.', 'o.', 'ä.'
]);

export function extractReadySentences(buffer) {
  const text = String(buffer || '');
  const sentences = [];
  const boundaryRegex = /[.!?…]+(?:\s+|$)/g;
  let lastIndex = 0;
  let match;

  while ((match = boundaryRegex.exec(text)) !== null) {
    const endIdx = match.index + match[0].length;
    const candidate = text.slice(lastIndex, endIdx).trim();
    if (!candidate) continue;

    // Check if the ending token is a German abbreviation like "z.", "B.", "d.", "h.", "Dr.", etc.
    const tokenMatch = text.slice(lastIndex, match.index + match[0].trimEnd().length).match(/([^\s]+)$/);
    const lastToken = tokenMatch ? tokenMatch[1].toLowerCase().replace(/^["„(]+/, '') : '';
    if (GERMAN_ABBREVIATIONS.has(lastToken)) {
      continue;
    }

    sentences.push(candidate);
    lastIndex = endIdx;
  }

  return {
    sentences,
    remainder: text.slice(lastIndex)
  };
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
    const replyMatch = cleaned.match(/"replyDe"\s*:\s*"((?:[^"\\]|\.)*)"/);
    const followUpMatch = cleaned.match(/"followUpDe"\s*:\s*"((?:[^"\\]|\.)*)"/);
    const unescapeJson = (s) => { try { return JSON.parse('"' + s + '"'); } catch { return s; } };
    const extractedReply = replyMatch ? unescapeJson(replyMatch[1]) : '';
    const extractedFollowUp = followUpMatch ? unescapeJson(followUpMatch[1]) : '';
    return { replyDe: extractedReply || 'Entschuldigung, kannst du das bitte noch einmal auf Deutsch sagen?', replySupport: '', followUpDe: extractedFollowUp, introducedVocab: [], corrections: [] };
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
      eligible.find((id) => /gemini-3\.5-flash-lite/i.test(id)) ||
      eligible.find((id) => /gemini-3.*flash-lite/i.test(id)) ||
      eligible.find((id) => /gemini-3.*flash/i.test(id)) ||
      eligible.find((id) => /flash-latest/i.test(id)) ||
      eligible.find((id) => /flash/i.test(id) && !/gemini-2\.5/i.test(id)) ||
      eligible[0] ||
      ''
    );
  } catch {
    return '';
  }
}

async function callGeminiWithFallback({ apiKey, modelsBase, envModel, requestBody }) {
  const candidates = getGeminiCandidateModels(envModel);
  let lastStatus = 502;
  let lastDetail = '';

  const tryModel = async (modelId, includeThinkingControl = true) => {
    const endpoint = `${modelsBase}${encodeURIComponent(modelId)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const bodyToUse = buildGeminiRequestBody(modelId, requestBody, includeThinkingControl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    let resp;
    try {
      resp = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(bodyToUse), signal: controller.signal });
    } catch (err) {
      return { ok: false, status: 504, detail: err?.name === 'AbortError' ? 'Timeout nach 12s' : String(err?.message || err) };
    } finally {
      clearTimeout(timer);
    }
    if (resp.ok) {
      cachedWorkingGeminiModel = modelId;
      return { ok: true, modelId, data: await resp.json() };
    }
    let detail = '';
    try {
      const errJson = await resp.json();
      detail = errJson?.error?.message || '';
    } catch {}
    if (resp.status === 400 && includeThinkingControl && /thinking/i.test(detail)) {
      return tryModel(modelId, false);
    }
    return { ok: false, status: resp.status, detail };
  };

  for (const modelId of candidates) {
    const attempt = await tryModel(modelId);
    if (attempt.ok) return attempt;
    lastStatus = attempt.status;
    lastDetail = attempt.detail;
    if (![404, 429, 500, 503, 504].includes(attempt.status)) return attempt;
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
            maxOutputTokens: 4096,
            responseMimeType: 'application/json'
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

  const startedAt = Date.now();
  const caps = getBackendCapabilities(env);
  const geminiKey = String(env.GEMINI_API_KEY || '').trim();
  const userMessage = String(payload?.message || '').trim().slice(0, 2500);

  if (!userMessage) {
    sendEvent('error', { mode: 'error', configured: caps.liveAiConfigured, error: 'Bitte gib oder sprich eine Nachricht ein.' });
    res.end();
    return;
  }

  const fallbackToHandleTutor = async () => {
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
    const { sentences, remainder } = extractReadySentences(fullReply);
    const allSentences = remainder.trim() ? [...sentences, remainder.trim()] : sentences;
    let firstSentenceMs = null;

    allSentences.forEach((sentence, idx) => {
      if (firstSentenceMs === null) firstSentenceMs = Date.now() - startedAt;
      sendEvent('sentence', { index: idx, textDe: sentence, serverTtfsMs: firstSentenceMs });
    });

    sendEvent('complete', {
      provider: result.body.provider,
      model: result.body.model || '',
      replyDe: fullReply,
      replySupport: data.replySupport || '',
      introducedVocab: Array.isArray(data.introducedVocab) ? data.introducedVocab : [],
      corrections: Array.isArray(data.corrections) ? data.corrections : [],
      serverTtfsMs: firstSentenceMs ?? (Date.now() - startedAt),
      serverTotalMs: Date.now() - startedAt
    });
    res.end();
  };

  if (!(caps.activeProvider === 'gemini' && geminiKey)) {
    await fallbackToHandleTutor();
    return;
  }

  try {
    const modelsBase = env.GEMINI_API_BASE || ['https://', 'generativelanguage.googleapis.com', '/v1beta/models/'].join('');
    const systemInstruction = buildSystemInstruction({
      mode: 'voice-stream',
      level: payload?.level || 'B1',
      helpLang: payload?.helpLang || 'de',
      scenario: payload?.scenario || '',
      correctionMode: payload?.correctionMode || 'immediate',
      learnerProfile: payload?.learnerProfile || null
    });
    const history = Array.isArray(payload?.history) ? payload.history.slice(-12) : [];
    const contents = history.map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: String(m.text || '').slice(0, 1200) }]
    }));
    contents.push({ role: 'user', parts: [{ text: userMessage }] });

    const requestBody = {
      systemInstruction: { parts: [{ text: systemInstruction }] },
      contents,
      generationConfig: {
        temperature: 0.7,
        maxOutputTokens: 420
      }
    };

    const candidates = getGeminiCandidateModels(env.GEMINI_MODEL || '');

    const openStream = async (modelId, includeThinkingControl = true) => {
      const endpoint = `${modelsBase}${encodeURIComponent(modelId)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(geminiKey)}`;
      const bodyToUse = buildGeminiRequestBody(modelId, requestBody, includeThinkingControl);
      const connectCtrl = new AbortController();
      const connectTimer = setTimeout(() => connectCtrl.abort(), 7500);
      try {
        const resp = await fetch(endpoint, {
          signal: connectCtrl.signal,
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(bodyToUse)
        });
        clearTimeout(connectTimer);
        if (resp.ok && resp.body) {
          cachedWorkingGeminiModel = modelId;
          return { ok: true, modelId, resp };
        }
        if (resp.status === 400 && includeThinkingControl) {
          return openStream(modelId, false);
        }
        return { ok: false, status: resp.status };
      } catch (err) {
        clearTimeout(connectTimer);
        return { ok: false, status: err && err.name === 'AbortError' ? 504 : 500 };
      }
    };

    let streamResult = null;
    for (const modelId of candidates) {
      const attempt = await openStream(modelId);
      if (attempt.ok) {
        streamResult = attempt;
        break;
      }
      if (![404, 429, 500, 503, 504].includes(attempt.status)) break;
    }

    if (!streamResult) {
      const discovered = await discoverGeminiFlashModel(modelsBase, geminiKey);
      if (discovered && !candidates.includes(discovered)) {
        const attempt = await openStream(discovered);
        if (attempt.ok) streamResult = attempt;
      }
    }

    if (!streamResult) {
      await fallbackToHandleTutor();
      return;
    }

    const reader = streamResult.resp.body.getReader();
    const decoder = new TextDecoder();
    const META_DELIMITER = '---META---';

    let sseBuffer = '';
    let spokenBuffer = '';
    let metaBuffer = '';
    let inMeta = false;
    let sentenceIndex = 0;
    let serverTtfsMs = null;
    const emittedSentences = [];

    const flushReadySentences = () => {
      const { sentences, remainder } = extractReadySentences(spokenBuffer);
      spokenBuffer = remainder;
      for (const sentence of sentences) {
        if (!sentence) continue;
        if (serverTtfsMs === null) serverTtfsMs = Date.now() - startedAt;
        emittedSentences.push(sentence);
        sendEvent('sentence', { index: sentenceIndex++, textDe: sentence, serverTtfsMs });
      }
    };

    const appendTextDelta = (delta) => {
      if (!delta) return;
      if (inMeta) {
        metaBuffer += delta;
        return;
      }
      const combined = spokenBuffer + delta;
      const metaIdx = combined.indexOf(META_DELIMITER);
      if (metaIdx !== -1) {
        spokenBuffer = combined.slice(0, metaIdx);
        metaBuffer = combined.slice(metaIdx + META_DELIMITER.length);
        inMeta = true;
        flushReadySentences();
        const tail = spokenBuffer.trim();
        if (tail) {
          if (serverTtfsMs === null) serverTtfsMs = Date.now() - startedAt;
          emittedSentences.push(tail);
          sendEvent('sentence', { index: sentenceIndex++, textDe: tail, serverTtfsMs });
          spokenBuffer = '';
        }
        return;
      }
      spokenBuffer = combined;
      flushReadySentences();
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      sseBuffer += decoder.decode(value, { stream: true });
      const lines = sseBuffer.split(/\r?\n/);
      sseBuffer = lines.pop() || '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const jsonStr = trimmed.slice(5).trim();
        if (!jsonStr || jsonStr === '[DONE]') continue;
        try {
          const chunk = JSON.parse(jsonStr);
          const parts = chunk?.candidates?.[0]?.content?.parts || [];
          const delta = parts.map((p) => p?.text || '').join('');
          appendTextDelta(delta);
        } catch {}
      }
    }

    if (sseBuffer.trim().startsWith('data:')) {
      const jsonStr = sseBuffer.trim().slice(5).trim();
      if (jsonStr && jsonStr !== '[DONE]') {
        try {
          const chunk = JSON.parse(jsonStr);
          const parts = chunk?.candidates?.[0]?.content?.parts || [];
          const delta = parts.map((p) => p?.text || '').join('');
          appendTextDelta(delta);
        } catch {}
      }
    }

    if (!inMeta && spokenBuffer.trim()) {
      const tail = spokenBuffer.trim();
      if (serverTtfsMs === null) serverTtfsMs = Date.now() - startedAt;
      emittedSentences.push(tail);
      sendEvent('sentence', { index: sentenceIndex++, textDe: tail, serverTtfsMs });
    }

    const fullReply = emittedSentences.join(' ').trim();
    if (!fullReply) {
      await fallbackToHandleTutor();
      return;
    }

    let meta = {};
    if (metaBuffer.trim()) {
      meta = parseJsonSafely(metaBuffer.trim(), 'voice-stream');
    }

    sendEvent('complete', {
      provider: 'gemini',
      model: streamResult.modelId,
      replyDe: fullReply,
      replySupport: typeof meta?.replySupport === 'string' ? meta.replySupport : '',
      introducedVocab: Array.isArray(meta?.introducedVocab) ? meta.introducedVocab : [],
      corrections: Array.isArray(meta?.corrections) ? meta.corrections : [],
      serverTtfsMs: serverTtfsMs ?? (Date.now() - startedAt),
      serverTotalMs: Date.now() - startedAt
    });
    res.end();
  } catch {
    await fallbackToHandleTutor();
  }
}
export function createTutorSseStream(payload, env = process.env) {
  const encoder = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      let closed = false;
      const safeClose = () => {
        if (closed) return;
        closed = true;
        try {
          controller.close();
        } catch {}
      };
      const resShim = {
        statusCode: 200,
        setHeader() {},
        write(chunk) {
          if (closed || chunk === undefined || chunk === null) return;
          try {
            const bytes = typeof chunk === 'string' ? encoder.encode(chunk) : chunk;
            controller.enqueue(bytes);
          } catch {}
        },
        end(chunk) {
          if (chunk !== undefined && chunk !== null) {
            this.write(chunk);
          }
          safeClose();
        }
      };
      Promise.resolve(streamTutorSse(payload, resShim, env)).catch(() => safeClose());
    }
  });
}
