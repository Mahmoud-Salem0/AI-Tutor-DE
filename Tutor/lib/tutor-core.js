/**
 * Shared Secure AI Proxy Core (Zero Dependencies, Node 18+ native fetch)
 * Placed in lib/ (outside api/) so Vercel does not treat this helper as a standalone serverless route.
 * Keeps GEMINI_API_KEY / OPENAI_API_KEY strictly server-side.
 *
 * Optimizations for Low-Latency Live Voice:
 * - True token-level SSE streaming via Gemini :streamGenerateContent?alt=sse (emits Sentence #1 immediately)
 * - Plain spoken German streams first, followed by optional ---META--- JSON (zero JSON-blocking delay)
 * - Automatic Gemini model fallback + dynamic ListModels discovery (prevents 404 model-retirement errors)
 * - Natural, human-like female DaF tutor persona ("Clara / DeutschMeister") across all adaptive modes
 */

let adaptivePromptBlockProvider = () => '';

export function registerAdaptivePromptProvider(fn) {
  if (typeof fn === 'function') adaptivePromptBlockProvider = fn;
}

function buildAdaptivePromptBlock() {
  try {
    return String(adaptivePromptBlockProvider() || '');
  } catch {
    return '';
  }
}

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 60;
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

const keyPoolCursors = new Map();

export function parseApiKeyPool(raw) {
  return String(raw || '')
    .split(/[,\r\n]+/)
    .map((k) => k.trim())
    .filter((k, i, arr) => k && arr.indexOf(k) === i);
}

export function rotateKeyPool(pool, tag = 'default') {
  if (!Array.isArray(pool) || pool.length <= 1) return Array.isArray(pool) ? pool : [];
  const start = (keyPoolCursors.get(tag) || 0) % pool.length;
  keyPoolCursors.set(tag, (start + 1) % pool.length);
  return [...pool.slice(start), ...pool.slice(0, start)];
}

export function getBackendCapabilities(env = process.env) {
  const hasGemini = parseApiKeyPool(env.GEMINI_API_KEY).length > 0;
  const hasGroq = parseApiKeyPool(env.GROQ_API_KEY).length > 0;
  const hasCerebras = parseApiKeyPool(env.CEREBRAS_API_KEY).length > 0;
  const hasSambanova = parseApiKeyPool(env.SAMBANOVA_API_KEY).length > 0;
  const hasMistral = parseApiKeyPool(env.MISTRAL_API_KEY).length > 0;
  const hasOpenRouter = parseApiKeyPool(env.OPENROUTER_API_KEY).length > 0;
  const hasNvidia = parseApiKeyPool(env.NVIDIA_API_KEY).length > 0;
  const hasZai = parseApiKeyPool(env.ZAI_API_KEY).length > 0;
  const hasCohere = parseApiKeyPool(env.COHERE_API_KEY).length > 0;
  const hasPuter = parseApiKeyPool(env.PUTER_AUTH_TOKEN).length > 0;
  const allowOpenAi = !env.VERCEL || String(env.ENABLE_OPENAI || '').toLowerCase() === 'true';
  const hasOpenAI = allowOpenAi && parseApiKeyPool(env.OPENAI_API_KEY).length > 0;
  const hasLiveKit = Boolean(env.LIVEKIT_URL && env.LIVEKIT_API_KEY && env.LIVEKIT_API_SECRET);
  const anyAi = hasGemini || hasGroq || hasCerebras || hasSambanova || hasNvidia || hasZai || hasOpenRouter || hasCohere || hasPuter || hasMistral || hasOpenAI;
  const activeProvider = (
    env.AI_PROVIDER ||
    (hasGemini ? 'gemini' : hasGroq ? 'groq' : hasCerebras ? 'cerebras' : hasSambanova ? 'sambanova' : hasNvidia ? 'nvidia' : hasZai ? 'zai' : hasOpenRouter ? 'openrouter' : hasCohere ? 'cohere' : hasPuter ? 'puter' : hasMistral ? 'mistral' : hasOpenAI ? 'openai' : 'unconfigured')
  ).trim().toLowerCase();

  return {
    liveAiConfigured: anyAi,
    activeProvider,
    fallbackProvidersConfigured: [
      hasGemini ? 'gemini' : null,
      hasGroq ? 'groq' : null,
      hasCerebras ? 'cerebras' : null,
      hasSambanova ? 'sambanova' : null,
      hasNvidia ? 'nvidia' : null,
      hasZai ? 'zai' : null,
      hasOpenRouter ? 'openrouter' : null,
      hasCohere ? 'cohere' : null,
      hasPuter ? 'puter' : null,
      hasMistral ? 'mistral' : null,
      hasOpenAI ? 'openai' : null
    ].filter(Boolean),
    liveKitWebRtcConfigured: hasLiveKit,
    openaiRealtimeWebRtcConfigured: hasOpenAI,
    streamingAvailable: anyAi
  };
}

export function buildOpenAiCompatFallbackChain(env = process.env) {
  const chain = [];
  const pushPool = (provider, models, endpoint, rawKeys, extraHeaders = {}) => {
    const keys = rotateKeyPool(parseApiKeyPool(rawKeys), provider);
    if (!keys.length) return;
    const uniqueModels = models.filter((m, i, arr) => m && arr.indexOf(m) === i);
    for (const model of uniqueModels) {
      for (const apiKey of keys) {
        chain.push({ provider, model, endpoint, apiKey, extraHeaders });
      }
    }
  };

  const groqPrimary = String(env.GROQ_MODEL || 'openai/gpt-oss-120b').trim();
  pushPool(
    'groq',
    [groqPrimary, 'llama-3.1-8b-instant'],
    'https://api.groq.com/openai/v1/chat/completions',
    env.GROQ_API_KEY
  );

  pushPool(
    'cerebras',
    [String(env.CEREBRAS_MODEL || 'llama-3.3-70b').trim(), 'llama3.1-8b'],
    'https://api.cerebras.ai/v1/chat/completions',
    env.CEREBRAS_API_KEY
  );

  pushPool(
    'sambanova',
    [String(env.SAMBANOVA_MODEL || 'Meta-Llama-3.3-70B-Instruct').trim(), 'Meta-Llama-3.1-8B-Instruct'],
    'https://api.sambanova.ai/v1/chat/completions',
    env.SAMBANOVA_API_KEY
  );

  pushPool(
    'nvidia',
    [
      String(env.NVIDIA_MODEL || 'moonshotai/kimi-k3.1-pro').trim(),
      'thinkingmachines/inkling-2-mini',
      'nvidia/nemotron-3.5-super-vl-120b-a12b',
      'poolside/laguna-xs-2.1'
    ],
    'https://integrate.api.nvidia.com/v1/chat/completions',
    env.NVIDIA_API_KEY
  );

  pushPool(
    'zai',
    [String(env.ZAI_MODEL || 'glm-4.5-flash').trim(), 'glm-4.7-flash'],
    'https://api.z.ai/api/paas/v4/chat/completions',
    env.ZAI_API_KEY
  );

  const rawOrModel = String(env.OPENROUTER_MODEL || '').trim();
  const orPrimary =
    rawOrModel && !/^meta-llama\/llama-3\.3-70b-instruct(?::free)?$/i.test(rawOrModel)
      ? rawOrModel
      : 'openrouter/free';
  pushPool(
    'openrouter',
    [orPrimary, 'google/gemma-4-31b-it:free', 'nvidia/nemotron-3-ultra-550b-a55b:free'],
    'https://openrouter.ai/api/v1/chat/completions',
    env.OPENROUTER_API_KEY,
    { 'HTTP-Referer': 'https://ai-tutor-de.vercel.app', 'X-Title': 'DeutschMeister AI' }
  );

  pushPool(
    'cohere',
    [String(env.COHERE_MODEL || 'command-a-03-2025').trim(), 'command-r-08-2024'],
    'https://api.cohere.ai/compatibility/v1/chat/completions',
    env.COHERE_API_KEY
  );

  pushPool(
    'puter',
    [String(env.PUTER_MODEL || 'gpt-5.4-nano').trim(), 'gpt-4o-mini'],
    'https://api.puter.com/puterai/openai/v1/chat/completions',
    env.PUTER_AUTH_TOKEN
  );

  pushPool(
    'mistral',
    [String(env.MISTRAL_MODEL || 'mistral-small-latest').trim()],
    'https://api.mistral.ai/v1/chat/completions',
    env.MISTRAL_API_KEY
  );

  const allowOpenAi = !env.VERCEL || String(env.ENABLE_OPENAI || '').toLowerCase() === 'true';
  if (allowOpenAi) {
    pushPool(
      'openai',
      [String(env.OPENAI_MODEL || 'gpt-4o-mini').trim()],
      env.OPENAI_API_ENDPOINT || ['https://', 'api.openai.com', '/v1/chat/completions'].join(''),
      env.OPENAI_API_KEY
    );
  }
  return chain;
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
    ? `Known recurring learner weaknesses to coach gently when relevant: ${learnerProfile.weaknesses.join(', ')}.`
    : '';

  if (mode === 'translate') {
    return [
      'You are an authoritative German linguistics & translation assistant grounded in Duden, IDS (grammis), DW Learn German, and Goethe-Institut standards.',
      'Never invent grammatical rules, genders, plurals, or source citations. If a usage is regional (Germany/Austria/Switzerland) or uncertain, state so explicitly.',
      'Return ONLY valid JSON with keys:',
      '{ "translationEn": string, "translationAr": string, "german": string, "wordByWord": [{"token": string, "pos": string, "genderOrBase": string, "en": string, "ar": string}], "grammarNotes": string, "formalAlternative": string, "informalAlternative": string, "examples": [{"de": string, "en": string, "ar": string}], "synonyms": string[], "antonyms": string[], "idioms": string[], "collocations": string[], "regionalNotes": string, "uncertaintyNote": string, "sourceNote": string }'
    ].join(' ');
  }

  if (mode === 'word-lookup') {
    return [
      `You are an authoritative contextual German dictionary and DaF linguist (Duden, IDS grammis, Goethe-Institut, CEFR ${level}).`,
      'Analyze the selected German word IN THE CONTEXT OF ITS SURROUNDING SENTENCE (do not translate mechanically). Distinguish separable vs. inseparable verbs, context-dependent prepositions, idioms/fixed expressions, and multiple meanings.',
      'For nouns, always provide article (der/die/das), plural form, and relevant case info in this sentence. For verbs, provide infinitive, auxiliary (haben/sein), irregularity/conjugation notes, and common prepositions/cases. For adjectives/adverbs, provide comparative/superlative forms and common collocations.',
      'Always provide accurate Arabic (العربية) and English meanings, plus 1–2 natural German example sentences with BOTH English and Arabic translations, and additional meanings when context changes the translation.',
      'Return ONLY valid JSON (no markdown fences) with exact shape:',
      '{ "word": string, "lemma": string, "pos": string, "article": string, "plural": string, "caseInfo": string, "meaningAr": string, "meaningEn": string, "contextNoteDe": string, "contextNoteEn": string, "contextNoteAr": string, "grammarSummary": string, "conjugation": string, "prepositions": string[], "comparative": string, "superlative": string, "collocations": string[], "idiomExpression": string, "idiomMeaningEn": string, "idiomMeaningAr": string, "examples": [{"de": string, "en": string, "ar": string}], "additionalMeanings": [{"context": string, "en": string, "ar": string}], "cefr": string }'
    ].join(' ');
  }

  if (mode === 'exam-generate') {
    return [
      `You are a certified German DaF exam author (Goethe-Institut, telc, ÖSD, TestDaF, Duden, IDS grammis) creating fresh, non-repetitive CEFR ${level} test questions.`,
      'Produce versatile, authentic German exam items mixing these types: "choice" (4 options + correctIndex), "cloze" (fill-in-the-blank with acceptedAnswers + displayAnswer + hintDe), "reorder" (word-order builder with tokens array + acceptedSentences + displayAnswer), "error_fix" (faultySentenceDe + 4 options + correctIndex), and "reading" (passageDe + 4 options + correctIndex).',
      'Every single question MUST have accurate, idiomatic German (De), English (En), and Arabic (Ar) prompts and explanations, plus an authentic source citation (e.g., "Goethe-Institut / Duden"). Never repeat standard textbook clichés.',
      'Return ONLY valid JSON (no markdown fences) with exact shape:',
      '{ "questions": [ { "id": string, "type": "choice"|"cloze"|"reorder"|"error_fix"|"reading", "level": "A1"|"A2"|"B1"|"B2"|"C1"|"C2", "skill": "Grammatik"|"Wortschatz"|"Lesen"|"Schreiben"|"Pragmatik", "passageDe": string, "faultySentenceDe": string, "promptDe": string, "promptEn": string, "promptAr": string, "options": string[], "correctIndex": number, "hintDe": string, "acceptedAnswers": string[], "tokens": string[], "acceptedSentences": string[], "displayAnswer": string, "explanationDe": string, "explanationEn": string, "explanationAr": string, "source": string } ] }'
    ].join(' ');
  }

  const continuityBlock = learnerProfile?.continuityContext
    ? `USER MEMORY & CONTINUITY CONTEXT (use naturally, never quote mechanically or pretend to remember unstated facts):\n${learnerProfile.continuityContext}`
    : '';

  const humanPersonaRules = [
    `You are Clara ("DeutschMeister"), a warm, intelligent native German-speaking female conversation partner and experienced DaF instructor (Goethe-Institut, DW, Duden, IDS grammis, CEFR ${level}).`,
    `Suggested conversation style: ${scenario || 'Freies Gespräch'} (never restrict the learner to predefined language-learning topics — discuss business, technology & AI, science, economics, history, culture, travel, society, philosophy, or everyday life freely whenever they bring it up). Correction style: ${correctionMode}. Support language ONLY if requested: ${langLabel}.`,
    weaknesses,
    continuityBlock,
    'HUMAN-LIKE LIVE COACHING & CONVERSATION INTELLIGENCE RULES:',
    `1. Speak natural, idiomatic standard German (Hochdeutsch) adapted to CEFR ${level}. Keep spoken replies crisp, warm, and natural (2 to 4 sentences, ~25–65 words) so live voice feels fast and effortless.`,
    '2. TWO-SIDED HUMAN EXCHANGE (never a rigid Q&A worksheet): Understand the learner\'s full statement and intent, react directly and meaningfully, and contribute your own observation, relatable example, perspective, or friendly counterpoint. Mix natural remarks and topic extensions with at most ONE relevant, engaging follow-up question when it genuinely deepens the conversation — do NOT end every single reply with an artificial interview question.',
    '3. Avoid repetitive filler openings ("Das ist ein sehr interessantes Thema!", "Das ist toll!") and unnecessary textbook lectures.',
    '4. TEACH THROUGH CONVERSATION: Prioritize German coaching without breaking conversational flow. Whenever the learner makes a noticeable grammar, case, word-order, verb, or phrasing mistake (or says something unnatural), keep the conversation moving naturally in your spoken reply AND ALWAYS include a concise structured correction in ---META--- with: original, corrected, brief explanationDe (reason), and nativeAlternative (a more natural native-like option). Clearly distinguish fixed grammar rules ("Regel") from idiomatic style ("Stil") and acknowledge uncertainty if a rule is regional or stylistic.',
    '5. Stay in German unless the learner explicitly asks for an English or Arabic explanation.'
  ].filter(Boolean);

  if (mode === 'voice-stream') {
    return [
      ...humanPersonaRules,
      buildAdaptivePromptBlock(),
      'STREAMING OUTPUT FORMAT (CRITICAL FOR LOW LATENCY):',
      'First, write ONLY your natural spoken German reply as plain text (no JSON, no markdown, no bullet points, no quotes around the whole reply). Start speaking immediately on the very first token.',
      'Then, whenever the learner made ANY grammar/phrasing mistake OR you introduced 1–2 useful new German expressions, output a single newline followed by the exact delimiter ---META--- and one compact JSON object on the next line:',
      '{"replySupport":"","introducedVocab":[{"de":"...","meaning":"..."}],"corrections":[{"original":"...","corrected":"...","explanationDe":"...","explanationEn":"","explanationAr":"","nativeAlternative":"...","extraExampleDe":"...","category":"...","ruleType":"Regel","source":"Duden / IDS grammis"}]}',
      'If the learner spoke completely natural, error-free German and no vocab note is needed, omit ---META--- for maximum speed.'
    ].filter(Boolean).join('\n');
  }

  return [
    ...humanPersonaRules,
    buildAdaptivePromptBlock(),
    'Return ONLY valid JSON (no markdown fences) with keys:',
    '{ "replyDe": string, "replySupport": string, "followUpDe": string, "introducedVocab": [{"de": string, "meaning": string}], "corrections": [{"original": string, "corrected": string, "explanationDe": string, "explanationEn": string, "explanationAr": string, "nativeAlternative": string, "extraExampleDe": string, "category": string, "ruleType": "Regel"|"Stil", "source": string}] }'
  ].filter(Boolean).join('\n');
}

function unescapeJsonString(raw) {
  try {
    return JSON.parse(`"${raw}"`);
  } catch {
    return raw.replace(/\\n/g, ' ').replace(/\\"/g, '"');
  }
}

export function parseJsonSafely(rawText, mode = 'chat') {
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
      } catch {
        // Fall through to regex extraction
      }
    }
    if (mode === 'translate') {
      return {
        german: cleaned,
        translationEn: '',
        translationAr: '',
        wordByWord: [],
        grammarNotes: cleaned,
        sourceNote: 'Live-KI Antwort'
      };
    }
    const replyMatch = cleaned.match(/"replyDe"\s*:\s*"((?:[^"\\]|\\.)*)"/);
    const followMatch = cleaned.match(/"followUpDe"\s*:\s*"((?:[^"\\]|\\.)*)"/);
    if (replyMatch) {
      return {
        replyDe: unescapeJsonString(replyMatch[1]),
        replySupport: '',
        followUpDe: followMatch ? unescapeJsonString(followMatch[1]) : '',
        introducedVocab: [],
        corrections: []
      };
    }
    return {
      replyDe: cleaned || 'Entschuldigung, kannst du das bitte noch einmal auf Deutsch sagen?',
      replySupport: '',
      followUpDe: '',
      introducedVocab: [],
      corrections: []
    };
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

function getGeminiCandidateModels(envModel = '') {
  return Array.from(
    new Set(
      [
        envModel,
        cachedWorkingGeminiModel,
        'gemini-3.5-flash-lite',
        'gemini-3-flash-preview',
        'gemini-flash-latest'
      ]
        .map((m) => String(m || '').trim().replace(/^models\//, ''))
        .filter(Boolean)
    )
  );
}

function buildGeminiRequestBody(modelId, baseBody, includeThinkingControl = true) {
  if (!includeThinkingControl) return baseBody;
  const id = String(modelId || '').toLowerCase();
  const baseGen = baseBody.generationConfig || {};
  if (id.startsWith('gemini-3')) {
    return {
      ...baseBody,
      generationConfig: { ...baseGen, thinkingConfig: { thinkingLevel: 'MINIMAL' } }
    };
  }
  if (id.startsWith('gemini-2.5') || id.includes('flash-latest')) {
    return {
      ...baseBody,
      generationConfig: { ...baseGen, thinkingConfig: { thinkingBudget: 0 } }
    };
  }
  return baseBody;
}

async function callGeminiWithFallback({ apiKey, modelsBase, envModel, requestBody }) {
  const candidates = getGeminiCandidateModels(envModel);
  let lastStatus = 502;
  let lastDetail = '';

  const tryModel = async (modelId, includeThinkingControl = true) => {
    const endpoint = `${modelsBase}${encodeURIComponent(modelId)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 10_000);
    const bodyForModel = buildGeminiRequestBody(modelId, requestBody, includeThinkingControl);
    try {
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: ctrl.signal,
        body: JSON.stringify(bodyForModel)
      });
      if (resp.ok) {
        cachedWorkingGeminiModel = modelId;
        return { ok: true, modelId, data: await resp.json() };
      }
      let detail = '';
      try {
        const errJson = await resp.json();
        detail = errJson?.error?.message || '';
      } catch {
        // ignore
      }
      if (resp.status === 400 && includeThinkingControl && /thinking/i.test(detail)) {
        clearTimeout(timer);
        return tryModel(modelId, false);
      }
      return { ok: false, status: resp.status, detail };
    } catch (err) {
      return { ok: false, status: err.name === 'AbortError' ? 504 : 502, detail: err.message || 'Timeout' };
    } finally {
      clearTimeout(timer);
    }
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
  const isVoiceOrChat = mode === 'chat' || mode === 'voice' || mode === 'voice-stream';
  const maxHistItems = isVoiceOrChat ? 8 : 10;
  const maxHistChars = isVoiceOrChat ? 600 : 1200;
  const history = Array.isArray(payload?.history) ? payload.history.slice(-maxHistItems) : [];

  if (!userMessage) {
    return { status: 400, body: { error: 'Bitte gib oder sprich eine Nachricht ein.' } };
  }
  if (!caps.liveAiConfigured) {
    return {
      status: 200,
      body: {
        mode: 'unconfigured',
        configured: false,
        error: 'Kein serverseitiger KI-Schlüssel konfiguriert. Setze GEMINI_API_KEY, GROQ_API_KEY, MISTRAL_API_KEY, OPENROUTER_API_KEY oder OPENAI_API_KEY in den Server-Umgebungsvariablen.'
      }
    };
  }

  const systemInstruction = buildSystemInstruction({ mode, level, helpLang, scenario, correctionMode, learnerProfile });

  try {
    const geminiKey = rotateKeyPool(parseApiKeyPool(env.GEMINI_API_KEY), 'gemini')[0] || '';
    const fallbackChain = buildOpenAiCompatFallbackChain(env);

    const trimmedHistory = [...history];
    while (
      trimmedHistory.length > 0 &&
      trimmedHistory[trimmedHistory.length - 1]?.role !== 'assistant' &&
      String(trimmedHistory[trimmedHistory.length - 1]?.text || '').trim() === userMessage.trim()
    ) {
      trimmedHistory.pop();
    }

    let lastErrorDetail = '';
    if (caps.activeProvider === 'gemini' && geminiKey) {
      const modelsBase = env.GEMINI_API_BASE || ['https://', 'generativelanguage.googleapis.com', '/v1beta/models/'].join('');
      const contents = trimmedHistory.map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: String(m.text || '').slice(0, maxHistChars) }]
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
            temperature: mode === 'translate' || mode === 'word-lookup' ? 0.2 : 0.7,
            maxOutputTokens: isVoiceOrChat ? 900 : 4096,
            responseMimeType: 'application/json'
          }
        }
      });

      if (attempt.ok) {
        const rawText = attempt.data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
        const parsed = parseJsonSafely(rawText, mode);
        return { status: 200, body: { mode: 'live-ai', provider: 'gemini', model: attempt.modelId, configured: true, data: parsed } };
      }
      lastErrorDetail = `Gemini API Fehler (${attempt.status})${attempt.detail ? ` — ${attempt.detail.slice(0, 120)}` : ''}`;
    }

    if (fallbackChain.length > 0) {
      const messages = [
        { role: 'system', content: systemInstruction },
        ...trimmedHistory.map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.text || '').slice(0, maxHistChars) })),
        { role: 'user', content: userMessage }
      ];
      for (const target of fallbackChain) {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 14_000);
        try {
          const reqBody = {
            model: target.model,
            temperature: mode === 'translate' || mode === 'word-lookup' ? 0.2 : 0.7,
            max_tokens: isVoiceOrChat ? 600 : 2048,
            messages
          };
          if (target.provider === 'openai' || target.provider === 'mistral') {
            reqBody.response_format = { type: 'json_object' };
          }
          const resp = await fetch(target.endpoint, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${target.apiKey}`,
              ...target.extraHeaders
            },
            signal: ctrl.signal,
            body: JSON.stringify(reqBody)
          });
          clearTimeout(timer);
          if (!resp.ok) {
            lastErrorDetail = `${target.provider}/${target.model} HTTP ${resp.status}`;
            continue;
          }
          const data = await resp.json();
          const rawText = data?.choices?.[0]?.message?.content || '';
          if (!rawText.trim()) continue;
          const parsed = parseJsonSafely(rawText, mode);
          return {
            status: 200,
            body: { mode: 'live-ai', provider: target.provider, model: target.model, configured: true, fallbackUsed: Boolean(geminiKey), data: parsed }
          };
        } catch (err) {
          clearTimeout(timer);
          lastErrorDetail = `${target.provider}/${target.model}: ${err?.message || 'Timeout'}`;
        }
      }
    }

    if (lastErrorDetail) {
      return { status: 502, body: { mode: 'error', configured: true, error: lastErrorDetail } };
    }
    return { status: 200, body: { mode: 'unconfigured', configured: false } };
  } catch (err) {
    return { status: 502, body: { mode: 'error', configured: true, error: `Netzwerk- oder Parser-Fehler bei der KI-Antwort: ${err.message}` } };
  }
}

/**
 * Extracts completed German sentences from a growing plain-text stream buffer
 * without waiting for the entire LLM turn to finish.
 */
export function extractReadySentences(buffer) {
  const sentences = [];
  const remaining = buffer;
  const abbrRe = /(?:^|\s)(?:z\.|B\.|d\.|h\.|bzw\.|ca\.|usw\.|evtl\.|Nr\.|Dr\.|Prof\.|u\.|a\.|o\.|ä\.)$/i;
  const regex = /[.!?…]+(?:\s+|$)/g;
  let lastCut = 0;
  let match;
  while ((match = regex.exec(remaining)) !== null) {
    const endIdx = match.index + match[0].length;
    const candidate = remaining.slice(lastCut, endIdx).trim();
    if (abbrRe.test(candidate)) {
      continue;
    }
    if (candidate) {
      sentences.push(candidate);
      lastCut = endIdx;
    }
  }
  return { sentences, remaining: remaining.slice(lastCut) };
}

/**
 * True Token-Level Real-Time SSE Streaming Pipeline:
 * Streams spoken German sentences from Gemini (:streamGenerateContent?alt=sse) as soon as
 * Sentence #1 completes, while parsing optional ---META--- JSON at the tail without blocking audio.
 */
export async function streamTutorSse(payload, res, env = process.env) {
  const t0 = Date.now();
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  if (typeof res.flushHeaders === 'function') res.flushHeaders();

  const sendEvent = (event, data) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  const caps = getBackendCapabilities(env);
  const userMessage = String(payload?.message || '').trim().slice(0, 2500);
  if (!userMessage) {
    sendEvent('error', { mode: 'error', configured: caps.liveAiConfigured, error: 'Bitte gib oder sprich eine Nachricht ein.' });
    res.end();
    return;
  }

  if (!caps.liveAiConfigured) {
    sendEvent('error', {
      mode: 'unconfigured',
      configured: false,
      error: 'Kein serverseitiger KI-Schlüssel konfiguriert. Setze GEMINI_API_KEY oder OPENAI_API_KEY.'
    });
    res.end();
    return;
  }

  const systemInstruction = buildSystemInstruction({
    mode: 'voice-stream',
    level: payload?.level || 'B1',
    helpLang: payload?.helpLang || 'de',
    scenario: payload?.scenario || '',
    correctionMode: payload?.correctionMode || 'immediate',
    learnerProfile: payload?.learnerProfile || null
  });

  const compactHistory = Array.isArray(payload?.history) ? payload.history.slice(-6) : [];
  while (
    compactHistory.length > 0 &&
    compactHistory[compactHistory.length - 1]?.role !== 'assistant' &&
    String(compactHistory[compactHistory.length - 1]?.text || '').trim() === userMessage.trim()
  ) {
    compactHistory.pop();
  }

  const geminiKey = rotateKeyPool(parseApiKeyPool(env.GEMINI_API_KEY), 'gemini')[0] || '';
  if (caps.activeProvider === 'gemini' && geminiKey) {
    const modelsBase = env.GEMINI_API_BASE || ['https://', 'generativelanguage.googleapis.com', '/v1beta/models/'].join('');
    const contents = compactHistory.map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: String(m.text || '').slice(0, 450) }]
    }));
    contents.push({ role: 'user', parts: [{ text: userMessage.slice(0, 1200) }] });

    const candidates = getGeminiCandidateModels(env.GEMINI_MODEL || '');
    const requestBody = {
      systemInstruction: { parts: [{ text: systemInstruction }] },
      contents,
      generationConfig: {
        temperature: 0.7,
        maxOutputTokens: 420
      }
    };

    const openStreamForModel = async (modelId, includeThinkingControl = true) => {
      const url = `${modelsBase}${encodeURIComponent(modelId)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(geminiKey)}`;
      const connectCtrl = new AbortController();
      const connectTimer = setTimeout(() => connectCtrl.abort(), 6500);
      const bodyForModel = buildGeminiRequestBody(modelId, requestBody, includeThinkingControl);
      try {
        const resp = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: connectCtrl.signal,
          body: JSON.stringify(bodyForModel)
        });
        clearTimeout(connectTimer);
        if (resp.ok && resp.body) return { ok: true, resp };
        if (resp.status === 400 && includeThinkingControl) {
          return openStreamForModel(modelId, false);
        }
        return { ok: false, status: resp.status };
      } catch {
        clearTimeout(connectTimer);
        return { ok: false, status: 504 };
      }
    };

    let upstreamResp = null;
    let activeModel = '';
    for (const modelId of candidates) {
      const attempt = await openStreamForModel(modelId);
      if (attempt.ok && attempt.resp) {
        upstreamResp = attempt.resp;
        activeModel = modelId;
        cachedWorkingGeminiModel = modelId;
        break;
      }
      if (![404, 429, 500, 503, 504].includes(attempt.status)) break;
    }

    if (!upstreamResp) {
      const discovered = await discoverGeminiFlashModel(modelsBase, geminiKey);
      if (discovered && !candidates.includes(discovered)) {
        const attempt = await openStreamForModel(discovered);
        if (attempt.ok && attempt.resp) {
          upstreamResp = attempt.resp;
          activeModel = discovered;
          cachedWorkingGeminiModel = discovered;
        }
      }
    }

    if (upstreamResp && upstreamResp.body) {
      try {
        const reader = upstreamResp.body.getReader();
        const decoder = new TextDecoder();
        let sseLineBuf = '';
        let spokenAccum = '';
        let sentenceBuf = '';
        let metaBuf = '';
        let inMeta = false;
        let sentenceIdx = 0;
        let firstSentenceMs = 0;

        const flushSpokenText = (delta) => {
          if (!delta) return;
          if (inMeta) {
            metaBuf += delta;
            return;
          }
          const combined = sentenceBuf + delta;
          const metaPos = combined.indexOf('---META---');
          if (metaPos !== -1) {
            const beforeMeta = combined.slice(0, metaPos);
            metaBuf = combined.slice(metaPos + '---META---'.length);
            inMeta = true;
            sentenceBuf = '';
            const trimmedTail = beforeMeta.trim();
            if (trimmedTail) {
              spokenAccum = `${spokenAccum} ${trimmedTail}`.trim();
              if (!firstSentenceMs) firstSentenceMs = Date.now() - t0;
              sendEvent('sentence', { index: sentenceIdx++, textDe: trimmedTail, serverTtfsMs: firstSentenceMs });
            }
            return;
          }

          // Hold back potential partial delimiter like "---ME"
          let safeChunk = combined;
          let holdTail = '';
          const dashIdx = combined.lastIndexOf('---');
          if (dashIdx !== -1 && combined.length - dashIdx < 12) {
            safeChunk = combined.slice(0, dashIdx);
            holdTail = combined.slice(dashIdx);
          }

          const { sentences, remaining } = extractReadySentences(safeChunk);
          for (const s of sentences) {
            spokenAccum = `${spokenAccum} ${s}`.trim();
            if (!firstSentenceMs) firstSentenceMs = Date.now() - t0;
            sendEvent('sentence', { index: sentenceIdx++, textDe: s, serverTtfsMs: firstSentenceMs });
          }
          sentenceBuf = remaining + holdTail;
        };

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          sseLineBuf += decoder.decode(value, { stream: true });
          const lines = sseLineBuf.split('\n');
          sseLineBuf = lines.pop() || '';
          for (const line of lines) {
            if (!line.startsWith('data:')) continue;
            const rawJson = line.slice(5).trim();
            if (!rawJson || rawJson === '[DONE]') continue;
            try {
              const parsedChunk = JSON.parse(rawJson);
              const parts = parsedChunk?.candidates?.[0]?.content?.parts || [];
              for (const part of parts) {
                if (part?.text && !part?.thought) {
                  flushSpokenText(part.text);
                }
              }
            } catch {
              // Ignore partial SSE JSON
            }
          }
        }

        // Flush any remaining spoken text that did not end with punctuation
        const finalTail = sentenceBuf.trim();
        if (!inMeta && finalTail) {
          spokenAccum = `${spokenAccum} ${finalTail}`.trim();
          if (!firstSentenceMs) firstSentenceMs = Date.now() - t0;
          sendEvent('sentence', { index: sentenceIdx++, textDe: finalTail, serverTtfsMs: firstSentenceMs });
        }

        let metaObj = {};
        if (metaBuf.trim()) {
          metaObj = parseJsonSafely(metaBuf.trim(), 'chat');
        }

        sendEvent('complete', {
          provider: 'gemini',
          model: activeModel,
          replyDe: spokenAccum || 'Verstanden! Erzähl mir gern noch ein bisschen mehr dazu.',
          replySupport: metaObj.replySupport || '',
          introducedVocab: Array.isArray(metaObj.introducedVocab) ? metaObj.introducedVocab : [],
          corrections: Array.isArray(metaObj.corrections) ? metaObj.corrections : [],
          serverTtfsMs: firstSentenceMs || (Date.now() - t0),
          serverTotalMs: Date.now() - t0
        });
        res.end();
        return;
      } catch {
        // Fall through to standard request fallback if stream broke mid-flight
      }
    }
  }

  // Edge-safe OpenAI-compatible SSE streaming failover (Groq -> OpenRouter :free -> Mistral -> OpenAI)
  const compatChain = buildOpenAiCompatFallbackChain(env);
  if (compatChain.length > 0) {
    const compatMessages = [
      { role: 'system', content: systemInstruction },
      ...compactHistory.map((m) => ({
        role: m.role === 'assistant' ? 'assistant' : 'user',
        content: String(m.text || '').slice(0, 450)
      })),
      { role: 'user', content: userMessage.slice(0, 1200) }
    ];

    for (const target of compatChain) {
      const connectCtrl = new AbortController();
      const connectTimer = setTimeout(() => connectCtrl.abort(), 9000);
      let upstreamResp = null;
      try {
        const resp = await fetch(target.endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${target.apiKey}`,
            ...target.extraHeaders
          },
          signal: connectCtrl.signal,
          body: JSON.stringify({
            model: target.model,
            temperature: 0.7,
            max_tokens: 420,
            stream: true,
            messages: compatMessages
          })
        });
        clearTimeout(connectTimer);
        if (resp.ok && resp.body) {
          upstreamResp = resp;
        }
      } catch {
        clearTimeout(connectTimer);
      }

      if (!upstreamResp || !upstreamResp.body) continue;

      try {
        const reader = upstreamResp.body.getReader();
        const decoder = new TextDecoder();
        let sseLineBuf = '';
        let spokenAccum = '';
        let sentenceBuf = '';
        let metaBuf = '';
        let inMeta = false;
        let sentenceIdx = 0;
        let firstSentenceMs = 0;

        const flushSpokenText = (delta) => {
          if (!delta) return;
          if (inMeta) {
            metaBuf += delta;
            return;
          }
          const combined = sentenceBuf + delta;
          const metaPos = combined.indexOf('---META---');
          if (metaPos !== -1) {
            const beforeMeta = combined.slice(0, metaPos);
            metaBuf = combined.slice(metaPos + '---META---'.length);
            inMeta = true;
            sentenceBuf = '';
            const trimmedTail = beforeMeta.trim();
            if (trimmedTail) {
              spokenAccum = `${spokenAccum} ${trimmedTail}`.trim();
              if (!firstSentenceMs) firstSentenceMs = Date.now() - t0;
              sendEvent('sentence', { index: sentenceIdx++, textDe: trimmedTail, serverTtfsMs: firstSentenceMs });
            }
            return;
          }

          let safeChunk = combined;
          let holdTail = '';
          const dashIdx = combined.lastIndexOf('---');
          if (dashIdx !== -1 && combined.length - dashIdx < 12) {
            safeChunk = combined.slice(0, dashIdx);
            holdTail = combined.slice(dashIdx);
          }

          const { sentences, remaining } = extractReadySentences(safeChunk);
          for (const s of sentences) {
            spokenAccum = `${spokenAccum} ${s}`.trim();
            if (!firstSentenceMs) firstSentenceMs = Date.now() - t0;
            sendEvent('sentence', { index: sentenceIdx++, textDe: s, serverTtfsMs: firstSentenceMs });
          }
          sentenceBuf = remaining + holdTail;
        };

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          sseLineBuf += decoder.decode(value, { stream: true });
          const lines = sseLineBuf.split('\n');
          sseLineBuf = lines.pop() || '';
          for (const line of lines) {
            if (!line.startsWith('data:')) continue;
            const rawJson = line.slice(5).trim();
            if (!rawJson || rawJson === '[DONE]') continue;
            try {
              const parsedChunk = JSON.parse(rawJson);
              const deltaText = parsedChunk?.choices?.[0]?.delta?.content || '';
              if (deltaText) flushSpokenText(deltaText);
            } catch {
              // Ignore partial SSE JSON
            }
          }
        }

        const finalTail = sentenceBuf.trim();
        if (!inMeta && finalTail) {
          spokenAccum = `${spokenAccum} ${finalTail}`.trim();
          if (!firstSentenceMs) firstSentenceMs = Date.now() - t0;
          sendEvent('sentence', { index: sentenceIdx++, textDe: finalTail, serverTtfsMs: firstSentenceMs });
        }

        if (spokenAccum) {
          let metaObj = {};
          if (metaBuf.trim()) {
            metaObj = parseJsonSafely(metaBuf.trim(), 'chat');
          }
          sendEvent('complete', {
            provider: target.provider,
            model: target.model,
            fallbackUsed: Boolean(geminiKey),
            replyDe: spokenAccum,
            replySupport: metaObj.replySupport || '',
            introducedVocab: Array.isArray(metaObj.introducedVocab) ? metaObj.introducedVocab : [],
            corrections: Array.isArray(metaObj.corrections) ? metaObj.corrections : [],
            serverTtfsMs: firstSentenceMs || (Date.now() - t0),
            serverTotalMs: Date.now() - t0
          });
          res.end();
          return;
        }
      } catch {
        // Try next provider in fallback chain
      }
    }
  }

  // Fallback for non-streaming or if streaming upstream failed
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
  let idx = 0;
  for (const chunk of sentences) {
    const trimmed = chunk.trim();
    if (trimmed) sendEvent('sentence', { index: idx++, textDe: trimmed, serverTtfsMs: Date.now() - t0 });
  }

  sendEvent('complete', {
    provider: result.body.provider,
    model: result.body.model || '',
    replyDe: fullReply,
    replySupport: data.replySupport || '',
    introducedVocab: data.introducedVocab || [],
    corrections: Array.isArray(data.corrections) ? data.corrections : [],
    serverTtfsMs: Date.now() - t0,
    serverTotalMs: Date.now() - t0
  });
  res.end();
}

/**
 * Web Standard ReadableStream wrapper around streamTutorSse for Vercel Edge Runtime
 * so SSE chunks flush immediately (<50ms) with zero Node.js response buffering.
 */
export function createTutorSseStream(payload, env = process.env) {
  const encoder = new TextEncoder();
  return new ReadableStream({
    async start(controller) {
      let closed = false;
      const resShim = {
        setHeader() {},
        flushHeaders() {},
        write(chunk) {
          if (!closed) controller.enqueue(encoder.encode(String(chunk)));
        },
        end() {
          if (!closed) {
            closed = true;
            controller.close();
          }
        }
      };
      try {
        await streamTutorSse(payload, resShim, env);
      } catch (err) {
        if (!closed) {
          controller.enqueue(
            encoder.encode(`event: error\ndata: ${JSON.stringify({ mode: 'error', configured: true, error: err?.message || 'Stream-Fehler' })}\n\n`)
          );
          closed = true;
          controller.close();
        }
      }
    }
  });
}
