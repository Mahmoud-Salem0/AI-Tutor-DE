/**
 * DeutschMeister AI 2.0 — Multi-LLM Intelligent Routing Engine
 *
 * Supports 12 modular providers across American, Chinese, European, Open-Source & Self-Hosted ecosystems:
 * - American: Google Gemini, OpenAI, Anthropic, Meta Llama (Groq)
 * - Chinese: DeepSeek, Qwen (Alibaba DashScope), GLM (Zhipu AI)
 * - European & Open-Source / Inference: Mistral, OpenRouter, Together AI, Hugging Face Router, Self-Hosted OpenAI-Compatible
 *
 * Routing priority (never picks a weaker model just because it is free):
 * 1. German-language conversational quality
 * 2. Response latency (measured EMA)
 * 3. Contextual accuracy
 * 4. Availability & circuit-breaker reliability
 * 5. Cost efficiency
 */
import {
  getProviderConfigsRaw,
  getProviderUsageMap,
  logErrorEvent,
  logProviderEvent,
  recordPersistentProviderUsage,
  saveProviderConfigsRaw
} from './storage.js';
import { getAdaptiveOverlaySync } from './adaptive-intelligence.js';
import { recordLearningObservation } from './learning-engine.js';

export const DEFAULT_PROVIDERS = [
  {
    id: 'gemini',
    name: 'Google Gemini',
    region: 'US',
    model: 'gemini-3.5-flash-lite',
    envKey: 'GEMINI_API_KEY',
    apiStyle: 'gemini',
    endpoint: 'https://generativelanguage.googleapis.com/v1beta/models/',
    enabled: true,
    priority: 100,
    germanQualityScore: 95,
    contextWindow: 1000000,
    estCostPer1kUsd: 0,
    commercialUse: 'Allowed (paid/API terms)',
    taskRoles: ['live_voice', 'grammar_analysis', 'translation', 'session_report', 'summarization', 'recommendations']
  },
  {
    id: 'openai',
    name: 'OpenAI',
    region: 'US',
    model: 'gpt-4o-mini',
    envKey: 'OPENAI_API_KEY',
    apiStyle: 'openai',
    endpoint: 'https://api.openai.com/v1/chat/completions',
    enabled: true,
    priority: 95,
    germanQualityScore: 94,
    contextWindow: 128000,
    estCostPer1kUsd: 0.0004,
    commercialUse: 'Allowed (API terms)',
    taskRoles: ['live_voice', 'grammar_analysis', 'translation', 'session_report', 'summarization', 'recommendations']
  },
// Disabled in V4.0.0 (strict $0 free-tier routing)
/*   {
    id: 'anthropic',
    name: 'Anthropic Claude',
    region: 'US',
    model: 'claude-3-5-haiku-latest',
    envKey: 'ANTHROPIC_API_KEY',
    apiStyle: 'anthropic',
    endpoint: 'https://api.anthropic.com/v1/messages',
    enabled: true,
    priority: 92,
    germanQualityScore: 95,
    contextWindow: 200000,
    estCostPer1kUsd: 0.001,
    commercialUse: 'Allowed (API terms)',
    taskRoles: ['grammar_analysis', 'translation', 'session_report', 'summarization', 'recommendations']
  }, */
  {
    id: 'mistral',
    name: 'Mistral AI',
    region: 'EU',
    model: 'mistral-small-latest',
    envKey: 'MISTRAL_API_KEY',
    apiStyle: 'openai',
    endpoint: 'https://api.mistral.ai/v1/chat/completions',
    enabled: true,
    priority: 88,
    germanQualityScore: 91,
    contextWindow: 128000,
    estCostPer1kUsd: 0.0003,
    commercialUse: 'Allowed (EU GDPR-friendly)',
    taskRoles: ['live_voice', 'grammar_analysis', 'translation', 'session_report', 'summarization']
  },
// Disabled in V4.0.0 (strict $0 free-tier routing)
/* {
    id: 'deepseek',
    name: 'DeepSeek',
    region: 'CN',
    model: 'deepseek-chat',
    envKey: 'DEEPSEEK_API_KEY',
    apiStyle: 'openai',
    endpoint: 'https://api.deepseek.com/chat/completions',
    enabled: true,
    priority: 85,
    germanQualityScore: 89,
    contextWindow: 64000,
    estCostPer1kUsd: 0.00028,
    commercialUse: 'Allowed (check data residency)',
    taskRoles: ['grammar_analysis', 'translation', 'session_report', 'summarization', 'recommendations']
  }, */
  {
    id: 'qwen',
    name: 'Qwen (Alibaba DashScope)',
    region: 'CN',
    model: 'qwen-plus',
    envKey: 'DASHSCOPE_API_KEY',
    apiStyle: 'openai',
    endpoint: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions',
    enabled: true,
    priority: 83,
    germanQualityScore: 88,
    contextWindow: 131072,
    estCostPer1kUsd: 0.0004,
    commercialUse: 'Allowed (API terms)',
    taskRoles: ['live_voice', 'translation', 'session_report', 'summarization']
  },
  {
    id: 'glm',
    name: 'GLM / Zhipu AI',
    region: 'CN',
    model: 'glm-4-plus',
    envKey: 'ZHIPU_API_KEY',
    apiStyle: 'openai',
    endpoint: 'https://open.bigmodel.cn/api/paas/v4/chat/completions',
    enabled: true,
    priority: 78,
    germanQualityScore: 84,
    contextWindow: 128000,
    estCostPer1kUsd: 0.0005,
    commercialUse: 'Allowed (API terms)',
    taskRoles: ['translation', 'summarization', 'recommendations']
  },
  {
    id: 'groq',
    name: 'Groq (GPT-OSS 120B)',
    region: 'US / Open-Weight',
    model: 'openai/gpt-oss-120b',
    fallbackModels: ['llama-3.1-8b-instant'],
    envKey: 'GROQ_API_KEY',
    apiStyle: 'openai',
    endpoint: 'https://api.groq.com/openai/v1/chat/completions',
    enabled: true,
    priority: 92,
    germanQualityScore: 89,
    contextWindow: 131072,
    estCostPer1kUsd: 0,
    commercialUse: 'Apache 2.0 (GPT-OSS / Llama)',
    taskRoles: ['live_voice', 'grammar_analysis', 'translation', 'session_report', 'summarization', 'recommendations']
  },
  {
    id: 'cerebras',
    name: 'Cerebras (Llama 3.3 70B)',
    region: 'US / Open-Weight',
    model: 'llama-3.3-70b',
    fallbackModels: ['llama3.1-8b'],
    envKey: 'CEREBRAS_API_KEY',
    apiStyle: 'openai',
    endpoint: 'https://api.cerebras.ai/v1/chat/completions',
    enabled: true,
    priority: 93,
    germanQualityScore: 90,
    contextWindow: 131072,
    estCostPer1kUsd: 0,
    commercialUse: 'Llama 3.3 Community License',
    taskRoles: ['live_voice', 'grammar_analysis', 'translation', 'session_report', 'summarization', 'recommendations']
  },
  {
    id: 'sambanova',
    name: 'SambaNova (Llama 3.3 70B)',
    region: 'US / Open-Weight',
    model: 'Meta-Llama-3.3-70B-Instruct',
    fallbackModels: ['Meta-Llama-3.1-8B-Instruct'],
    envKey: 'SAMBANOVA_API_KEY',
    apiStyle: 'openai',
    endpoint: 'https://api.sambanova.ai/v1/chat/completions',
    enabled: true,
    priority: 90,
    germanQualityScore: 89,
    contextWindow: 131072,
    estCostPer1kUsd: 0,
    commercialUse: 'Llama 3.3 Community License',
    taskRoles: ['live_voice', 'grammar_analysis', 'translation', 'session_report', 'summarization', 'recommendations']
  },
  {
    id: 'openrouter',
    name: 'OpenRouter (Multi-Model Gateway)',
    region: 'US / Global',
    model: 'openrouter/free',
    fallbackModels: ['google/gemma-4-31b-it:free', 'nvidia/nemotron-3-ultra-550b-a55b:free'],
    envKey: 'OPENROUTER_API_KEY',
    apiStyle: 'openai',
    endpoint: 'https://openrouter.ai/api/v1/chat/completions',
    enabled: true,
    priority: 89,
    germanQualityScore: 88,
    contextWindow: 200000,
    estCostPer1kUsd: 0,
    commercialUse: 'OpenRouter Free Models Router ($0)',
    taskRoles: ['live_voice', 'grammar_analysis', 'translation', 'session_report', 'summarization', 'recommendations']
  },
  {
    id: 'nvidia',
    name: 'NVIDIA NIM (Free API)',
    region: 'US / Global',
    model: 'moonshotai/kimi-k3.1-pro',
    fallbackModels: ['thinkingmachines/inkling-2-mini', 'nvidia/nemotron-3.5-super-vl-120b-a12b', 'poolside/laguna-xs-2.1'],
    envKey: 'NVIDIA_API_KEY',
    apiStyle: 'openai',
    endpoint: 'https://integrate.api.nvidia.com/v1/chat/completions',
    enabled: true,
    priority: 91,
    germanQualityScore: 90,
    contextWindow: 128000,
    estCostPer1kUsd: 0,
    commercialUse: 'NVIDIA Build Free Tier ($0)',
    taskRoles: ['live_voice', 'grammar_analysis', 'translation', 'session_report', 'summarization', 'recommendations']
  },
  {
    id: 'zai',
    name: 'Z.AI (GLM-4.5-Flash Free)',
    region: 'Global',
    model: 'glm-4.5-flash',
    fallbackModels: ['glm-4.7-flash'],
    envKey: 'ZAI_API_KEY',
    apiStyle: 'openai',
    endpoint: 'https://api.z.ai/api/paas/v4/chat/completions',
    enabled: true,
    priority: 88,
    germanQualityScore: 88,
    contextWindow: 128000,
    estCostPer1kUsd: 0
  },
  {
    id: 'cohere',
    name: 'Cohere (Command A)',
    region: 'CA / Global',
    model: 'command-a-03-2025',
    fallbackModels: ['command-r-08-2024'],
    envKey: 'COHERE_API_KEY',
    apiStyle: 'openai',
    endpoint: 'https://api.cohere.ai/compatibility/v1/chat/completions',
    enabled: true,
    priority: 87,
    germanQualityScore: 89,
    contextWindow: 128000,
    estCostPer1kUsd: 0,
    commercialUse: 'Cohere Free Trial API ($0)',
    taskRoles: ['live_voice', 'grammar_analysis', 'translation', 'session_report', 'summarization', 'recommendations']
  },
  {
    id: 'puter',
    name: 'Puter AI (OpenAI-Compatible Gateway)',
    region: 'Global',
    model: 'gpt-5.4-nano',
    fallbackModels: ['gpt-4o-mini'],
    envKey: 'PUTER_AUTH_TOKEN',
    apiStyle: 'openai',
    endpoint: 'https://api.puter.com/puterai/openai/v1/chat/completions',
    enabled: true,
    priority: 86,
    germanQualityScore: 88,
    contextWindow: 128000,
    estCostPer1kUsd: 0
  },
  {
    id: 'together',
    name: 'Together AI (Qwen / Llama)',
    region: 'US / Open-Weight',
    model: 'Qwen/Qwen2.5-72B-Instruct-Turbo',
    envKey: 'TOGETHER_API_KEY',
    apiStyle: 'openai',
    endpoint: 'https://api.together.xyz/v1/chat/completions',
    enabled: true,
    priority: 80,
    germanQualityScore: 87,
    contextWindow: 32768,
    estCostPer1kUsd: 0.0009,
    commercialUse: 'Apache 2.0 (Qwen 2.5)',
    taskRoles: ['grammar_analysis', 'session_report', 'summarization']
  },
  {
    id: 'huggingface',
    name: 'Hugging Face Inference Router',
    region: 'US / EU Open-Source',
    model: 'Qwen/Qwen2.5-72B-Instruct',
    envKey: 'HF_API_KEY',
    apiStyle: 'openai',
    endpoint: 'https://router.huggingface.co/v1/chat/completions',
    enabled: true,
    priority: 74,
    germanQualityScore: 85,
    contextWindow: 32768,
    estCostPer1kUsd: 0.0004,
    commercialUse: 'Per-model license',
    taskRoles: ['translation', 'summarization']
  },
  {
    id: 'self_hosted',
    name: 'Self-Hosted OpenAI-Compatible (Ollama/vLLM)',
    region: 'Self-Hosted',
    model: 'qwen2.5:14b-instruct',
    envKey: 'SELF_HOSTED_LLM_URL',
    apiStyle: 'openai',
    endpoint: '',
    enabled: false,
    priority: 70,
    germanQualityScore: 82,
    contextWindow: 32768,
    estCostPer1kUsd: 0,
    commercialUse: 'Self-hosted open weights',
    taskRoles: ['live_voice', 'grammar_analysis', 'summarization']
  }
];

// In-memory circuit breaker + rolling telemetry (also flushed to Logs/AI_Providers/)
const telemetryMap = new Map();

function getTelemetry(providerId) {
  if (!telemetryMap.has(providerId)) {
    telemetryMap.set(providerId, {
      calls: 0,
      successes: 0,
      errors: 0,
      avgLatencyMs: 0,
      estimatedCostUsd: 0,
      lastStatus: 'untested',
      lastError: '',
      cooldownUntil: 0
    });
  }
  return telemetryMap.get(providerId);
}

export async function getProviderRegistry(env = process.env) {
  const [saved, persistedUsage] = await Promise.all([getProviderConfigsRaw(), getProviderUsageMap()]);
  const overrides = new Map((Array.isArray(saved) ? saved : []).map((p) => [p.id, p]));
  const today = new Date().toISOString().slice(0, 10);

  return DEFAULT_PROVIDERS.map((def) => {
    const ov = overrides.get(def.id) || {};
    const merged = { ...def, ...ov };
    if (def.id === 'openrouter' && /^meta-llama\/llama-3\.3-70b-instruct(?::free)?$/i.test(String(merged.model || '').trim())) {
        merged.model = 'openrouter/free';
    } 
    const paidProviders = new Set(['openai', 'qwen', 'glm', 'together', 'huggingface']);
    const allowPaidProviders = !env.VERCEL || String(env.ENABLE_PAID_PROVIDERS || '').toLowerCase() === 'true';
    const hasCredential =
      def.id === 'self_hosted'
        ? Boolean(String(env.SELF_HOSTED_LLM_URL || merged.endpoint || '').trim())
        : paidProviders.has(def.id) && !allowPaidProviders
          ? false
          : Boolean(String(env[def.envKey] || '').trim());
    const memT = getTelemetry(def.id);
    const dbT = persistedUsage?.[def.id] || null;
    const calls = Math.max(memT.calls, dbT?.calls || 0);
    const successes = Math.max(memT.successes, dbT?.successes || 0);
    const errors = Math.max(memT.errors, dbT?.errors || 0);
    const todayCalls = dbT && dbT.usageDate === today ? dbT.todayCalls || 0 : memT.calls;
    const totalTokens = dbT?.totalTokens || 0;
    const todayTokens = dbT && dbT.usageDate === today ? dbT.todayTokens || 0 : 0;
    const avgLatencyMs = Math.round(memT.avgLatencyMs || dbT?.avgLatencyMs || 0);
    const estimatedCostUsd = Number(Math.max(memT.estimatedCostUsd, dbT?.estimatedCostUsd || 0).toFixed(5));
    const errorRate = calls > 0 ? Number(((errors / calls) * 100).toFixed(1)) : 0;
    const inCooldown = Date.now() < memT.cooldownUntil;
    const lastStatus = memT.calls > 0 ? memT.lastStatus : dbT?.lastStatus || 'untested';
    const lastError = memT.calls > 0 ? memT.lastError : dbT?.lastError || '';

    return {
      ...merged,
      endpoint: def.id === 'self_hosted' ? String(env.SELF_HOSTED_LLM_URL || merged.endpoint || '').trim() : merged.endpoint,
      configured: hasCredential,
      available: Boolean(merged.enabled && hasCredential && !inCooldown),
      inCooldown,
      telemetry: {
        calls,
        todayCalls,
        successes,
        errors,
        totalTokens,
        todayTokens,
        errorRate,
        avgLatencyMs,
        estimatedCostUsd,
        lastUsedAt: dbT?.lastUsedAt || null,
        lastStatus: hasCredential ? (inCooldown ? 'rate_limited_or_down' : lastStatus) : 'unconfigured',
        lastError
      }
    };
  });
}

export async function updateProviderConfig(providerId, patch, env = process.env) {
  const list = await getProviderRegistry(env);
  const exists = list.find((p) => p.id === providerId);
  if (!exists) return null;

  const saved = (await getProviderConfigsRaw()) || [];
  const nextList = saved.filter((p) => p.id !== providerId);
  nextList.push({
    id: providerId,
    enabled: typeof patch.enabled === 'boolean' ? patch.enabled : exists.enabled,
    priority: typeof patch.priority === 'number' ? Math.max(1, Math.min(100, patch.priority)) : exists.priority,
    model: typeof patch.model === 'string' && patch.model.trim() ? patch.model.trim() : exists.model,
    updatedAt: new Date().toISOString()
  });
  await saveProviderConfigsRaw(nextList);
  return (await getProviderRegistry(env)).find((p) => p.id === providerId);
}

export function scoreProviderForTask(provider, taskType = 'live_voice') {
  if (!provider.available) return -1;
  const qualityWeight = provider.germanQualityScore * 0.45;
  const priorityWeight = provider.priority * 0.25;
  const roleBonus = provider.taskRoles.includes(taskType) ? 10 : 0;
  const latencyPenalty =
    taskType === 'live_voice' && provider.telemetry.avgLatencyMs > 0
      ? Math.min(20, provider.telemetry.avgLatencyMs / 250)
      : 0;
  const errorPenalty = Math.min(25, provider.telemetry.errorRate * 0.5);
  const adaptiveDelta = Number(getAdaptiveOverlaySync()?.providerScoreAdjustments?.[provider.id] || 0);
  return qualityWeight + priorityWeight + roleBonus - latencyPenalty - errorPenalty + adaptiveDelta;
}

export async function selectRankedProviders(taskType = 'live_voice', env = process.env) {
  const registry = await getProviderRegistry(env);
  return registry
    .filter((p) => p.available)
    .map((p) => ({ provider: p, score: scoreProviderForTask(p, taskType) }))
    .sort((a, b) => b.score - a.score)
    .map((x) => x.provider);
}

function recordTelemetry(provider, { ok, latencyMs, httpStatus, estTokens = 300, errorMessage = '', taskType = 'chat' }) {
  const t = getTelemetry(provider.id);
  t.calls += 1;
  recordLearningObservation({
    type: 'provider',
    providerId: provider.id,
    ok,
    latencyMs,
    summary: ok ? `${provider.id} ${taskType} OK` : `${provider.id} failed (${httpStatus || 'err'})`
  }).catch(() => {});
  if (ok) {
    t.successes += 1;
    t.lastStatus = 'healthy';
    t.lastError = '';
    t.cooldownUntil = 0;
    t.avgLatencyMs = t.avgLatencyMs === 0 ? latencyMs : t.avgLatencyMs * 0.7 + latencyMs * 0.3;
    t.estimatedCostUsd += (estTokens / 1000) * (provider.estCostPer1kUsd || 0);
  } else {
    t.errors += 1;
    const errText = String(errorMessage || `HTTP ${httpStatus}`).slice(0, 200);
    const isBillingOrQuota =
      httpStatus === 402 ||
      /billing|credit|balance|subscription|payment|3D Secure|insufficient_balance/i.test(errText);
    const isDailyLimit = httpStatus === 429 && /perday|daily|rpd|tpd|tokens per day|requests per day/i.test(errText);
    t.lastStatus = isBillingOrQuota ? 'billing_required' : httpStatus === 429 ? 'rate_limited' : 'error';
    t.lastError = errText;
    // 30-min cooldown for unfunded/billing-blocked providers; 60s cooldown for transient 429/5xx
    t.cooldownUntil = Date.now() + (isBillingOrQuota ? 30 * 60_000 : isDailyLimit ? 10 * 60_000 : 60_000);
  }

  const estCostUsd = ok ? (estTokens / 1000) * (provider.estCostPer1kUsd || 0) : 0;
  recordPersistentProviderUsage(provider.id, {
    ok,
    latencyMs,
    estTokens,
    estCostUsd,
    lastStatus: t.lastStatus,
    lastError: ok ? '' : t.lastError
  }).catch(() => {});

  logProviderEvent({
    providerId: provider.id,
    model: provider.model,
    taskType,
    ok,
    latencyMs,
    httpStatus,
    estTokens,
    errorMessage: ok ? '' : t.lastError
  }).catch(() => {});

  if (!ok) {
    logErrorEvent({
      source: 'llm-router',
      providerId: provider.id,
      httpStatus,
      message: t.lastError
    }).catch(() => {});
  }
}

const routerKeyCursors = new Map();

function parseRouterKeyPool(raw) {
  return String(raw || '')
    .split(/[,\r\n]+/)
    .map((k) => k.trim())
    .filter((k, i, arr) => k && arr.indexOf(k) === i);
}

function rotateRouterKeys(pool, providerId = 'default') {
  if (!Array.isArray(pool) || pool.length <= 1) return Array.isArray(pool) ? pool : [];
  const start = (routerKeyCursors.get(providerId) || 0) % pool.length;
  routerKeyCursors.set(providerId, (start + 1) % pool.length);
  return [...pool.slice(start), ...pool.slice(0, start)];
}

async function invokeSingleProvider(provider, { systemPrompt, messages, maxTokens = 450, temperature = 0.55 }, env = process.env, fetchImpl = fetch, apiKeyOverride = '') {
  const started = Date.now();
  const apiKey = String(apiKeyOverride || parseRouterKeyPool(env[provider.envKey])[0] || '').trim();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 14_000);

  try {
    if (provider.apiStyle === 'gemini') {
      const endpoint = `${provider.endpoint}${encodeURIComponent(provider.model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const contents = messages.map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: String(m.content || '') }]
      }));
      const resp = await fetchImpl(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: ctrl.signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents,
          generationConfig: { temperature, maxOutputTokens: maxTokens }
        })
      });
      const latencyMs = Date.now() - started;
      if (!resp.ok) {
        const txt = await resp.text().catch(() => '');
        return { ok: false, httpStatus: resp.status, latencyMs, error: txt.slice(0, 180) || `HTTP ${resp.status}` };
      }
      const data = await resp.json();
      const text = (data?.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('');
      return { ok: true, httpStatus: 200, latencyMs, text, estTokens: Math.ceil((systemPrompt.length + text.length) / 4) };
    }

    if (provider.apiStyle === 'anthropic') {
      const resp = await fetchImpl(provider.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01'
        },
        signal: ctrl.signal,
        body: JSON.stringify({
          model: provider.model,
          max_tokens: maxTokens,
          temperature,
          system: systemPrompt,
          messages: messages.map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content || '') }))
        })
      });
      const latencyMs = Date.now() - started;
      if (!resp.ok) {
        const txt = await resp.text().catch(() => '');
        return { ok: false, httpStatus: resp.status, latencyMs, error: txt.slice(0, 180) || `HTTP ${resp.status}` };
      }
      const data = await resp.json();
      const text = (data?.content || []).map((c) => c.text || '').join('');
      return { ok: true, httpStatus: 200, latencyMs, text, estTokens: Math.ceil((systemPrompt.length + text.length) / 4) };
    }

    // OpenAI-compatible (OpenAI, Mistral, DeepSeek, Qwen, GLM, Groq, OpenRouter, Together, HF, Self-Hosted)
    const headers = { 'Content-Type': 'application/json' };
    if (apiKey && provider.id !== 'self_hosted') headers.Authorization = `Bearer ${apiKey}`;
    if (provider.id === 'self_hosted' && env.SELF_HOSTED_LLM_KEY) headers.Authorization = `Bearer ${env.SELF_HOSTED_LLM_KEY}`;
      if (provider.id === 'openrouter') {
        headers['HTTP-Referer'] = 'https://ai-tutor-de.vercel.app';
        headers['X-Title'] = 'DeutschMeister AI';
      }
    const resp = await fetchImpl(provider.endpoint, {
      method: 'POST',
      headers,
      signal: ctrl.signal,
      body: JSON.stringify({
        model: provider.model,
        temperature,
        max_tokens: maxTokens,
        messages: [
          { role: 'system', content: systemPrompt },
          ...messages.map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content || '') }))
        ]
      })
    });
    const latencyMs = Date.now() - started;
    if (!resp.ok) {
      const txt = await resp.text().catch(() => '');
      return { ok: false, httpStatus: resp.status, latencyMs, error: txt.slice(0, 180) || `HTTP ${resp.status}` };
    }
    const data = await resp.json();
    const text = data?.choices?.[0]?.message?.content || '';
    return { ok: true, httpStatus: 200, latencyMs, text, estTokens: Math.ceil((systemPrompt.length + text.length) / 4) };
  } catch (err) {
    return { ok: false, httpStatus: err.name === 'AbortError' ? 504 : 502, latencyMs: Date.now() - started, error: err.message || 'Network error' };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Routes a completion request across ranked healthy providers with automatic failover
 * while preserving the complete conversation history across provider switches.
 */
function compactMessagesForTask(messages = [], taskType = 'live_voice') {
  const list = Array.isArray(messages) ? messages : [];
  if (taskType !== 'live_voice' || list.length <= 8) {
    return list.map((m, idx) => ({
      role: m.role,
      content: String(m.content || '').slice(0, idx === list.length - 1 ? 1200 : taskType === 'live_voice' ? 500 : 1200)
    }));
  }
  const recent = list.slice(-8);
  return recent.map((m, idx) => ({
    role: m.role,
    content: String(m.content || '').slice(0, idx === recent.length - 1 ? 1200 : 500)
  }));
}

export async function routeCompletion(
  { taskType = 'live_voice', systemPrompt, messages, maxTokens = 450, temperature = 0.55 },
  { env = process.env, fetchImpl = fetch, preferredProviderId = '' } = {}
) {
  let ranked = await selectRankedProviders(taskType, env);
  if (preferredProviderId) {
    ranked = [
      ...ranked.filter((p) => p.id === preferredProviderId),
      ...ranked.filter((p) => p.id !== preferredProviderId)
    ];
  }

  if (ranked.length === 0) {
    return { ok: false, status: 503, error: 'Kein konfigurierter KI-Anbieter verfügbar.', attempts: [] };
  }

  const compactMessages = compactMessagesForTask(messages, taskType);
  const attempts = [];
  for (const provider of ranked) {
    const candidateModels = [provider.model, ...(Array.isArray(provider.fallbackModels) ? provider.fallbackModels : [])]
      .filter((m, i, arr) => m && arr.indexOf(m) === i);
    const keyPool = rotateRouterKeys(parseRouterKeyPool(env[provider.envKey]), provider.id);
    const keysToTry = keyPool.length > 0 ? keyPool : [''];
    let lastRes = null;
    for (let mIdx = 0; mIdx < candidateModels.length; mIdx += 1) {
      const modelToUse = candidateModels[mIdx];
      const activeProvider = modelToUse === provider.model ? provider : { ...provider, model: modelToUse };
      for (let kIdx = 0; kIdx < keysToTry.length; kIdx += 1) {
        const res = await invokeSingleProvider(activeProvider, { systemPrompt, messages: compactMessages, maxTokens, temperature }, env, fetchImpl, keysToTry[kIdx]);
        lastRes = res;
        attempts.push({
          providerId: provider.id,
          model: modelToUse,
          ok: res.ok,
          httpStatus: res.httpStatus,
          latencyMs: res.latencyMs,
          error: res.ok ? '' : res.error
        });
        if (res.ok && res.text) {
          recordTelemetry(activeProvider, { ...res, taskType });
          return {
            ok: true,
            status: 200,
            providerId: provider.id,
            providerName: provider.name,
            model: modelToUse,
            latencyMs: res.latencyMs,
            text: res.text,
            fallbackUsed: attempts.length > 1,
            attempts
          };
        }
        if (![429, 401, 403].includes(res.httpStatus)) {
          break;
        }
      }
      if (lastRes && ![402, 404, 429, 500, 502, 503, 504].includes(lastRes.httpStatus)) {
        break;
      }
    }
    if (lastRes && !lastRes.ok) {
      recordTelemetry(provider, { ...lastRes, taskType });
    }
  }

  return {
    ok: false,
    status: 502,
    error: 'Alle verfügbaren KI-Anbieter haben einen Fehler gemeldet.',
    attempts
  };
}

export async function testProviderConnection(providerId, env = process.env) {
  const registry = await getProviderRegistry(env);
  const provider = registry.find((p) => p.id === providerId);
  if (!provider) return { ok: false, error: 'Provider nicht gefunden.' };
  if (!provider.configured) return { ok: false, error: `Umgebungsvariable ${provider.envKey} ist nicht gesetzt.` };

  const candidateModels = [provider.model, ...(Array.isArray(provider.fallbackModels) ? provider.fallbackModels : [])]
    .filter((m, i, arr) => m && arr.indexOf(m) === i);
  let lastRes = null;
  let usedModel = provider.model;
  for (const modelToUse of candidateModels) {
    usedModel = modelToUse;
    const activeProvider = modelToUse === provider.model ? provider : { ...provider, model: modelToUse };
    const res = await invokeSingleProvider(
      activeProvider,
      {
        systemPrompt: 'Antworte kurz auf Deutsch mit genau einem Wort: Bereit.',
        messages: [{ role: 'user', content: 'Test' }],
        maxTokens: 64,
        temperature: 0
      },
      env
    );
    lastRes = res;
    if (res.ok && String(res.text || '').trim()) {
      recordTelemetry(activeProvider, { ...res, taskType: 'health_check' });
      return {
        ok: true,
        providerId: provider.id,
        model: modelToUse,
        latencyMs: res.latencyMs,
        httpStatus: res.httpStatus,
        replyPreview: String(res.text || '').slice(0, 60),
        error: ''
      };
    }
    if (![402, 404, 429, 500, 502, 503, 504].includes(res.httpStatus)) break;
  }
  const failed = lastRes || { ok: false, httpStatus: 502, latencyMs: 0, error: 'Keine Antwort erhalten.' };
  recordTelemetry(provider, { ...failed, taskType: 'health_check' });
  return {
    ok: false,
    providerId: provider.id,
    model: usedModel,
    latencyMs: failed.latencyMs,
    httpStatus: failed.httpStatus,
    replyPreview: '',
    error: failed.error || 'Leere Antwort vom Modell.'
  };
}
