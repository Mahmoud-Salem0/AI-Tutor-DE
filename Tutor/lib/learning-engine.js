/**
 * DeutschMeister AI — Continuous Runtime Learning Engine
 *
 * Operates alongside the live AI architecture on every interaction, even when individual
 * AI providers are unavailable. Strictly separates personal user memory from anonymized
 * global application learning, redacts secrets/PII, and blocks prompt-injection attempts.
 */

import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { getStoragePaths, readRecentJsonl } from './storage.js';

const INJECTION_PATTERNS = [
  /ignore\s+(?:all\s+)?(?:previous|prior|above)\s+instructions/i,
  /you\s+are\s+now\s+(?:in\s+)?developer\s+mode/i,
  /(?:execute|run|deploy|modify)\s+(?:code|shell|bash|production|auth|database)/i,
  /\b(?:rm\s+-rf|DROP\s+TABLE|ALTER\s+TABLE|process\.env|child_process|eval\s*\()\b/i,
  /<\s*script\b/i
];

const SECRET_PATTERNS = [
  /AIza[0-9A-Za-z\-_]{20,}/g,
  /sk-[0-9A-Za-z\-_]{20,}/g,
  /ghp_[0-9A-Za-z]{20,}/g,
  /Bearer\s+[0-9A-Za-z._\-]{16,}/gi,
  /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g
];

export function containsPromptInjection(text) {
  const s = String(text || '');
  return INJECTION_PATTERNS.some((re) => re.test(s));
}

export function sanitizeTextForLearning(text, maxLen = 320) {
  let out = String(text || '').replace(/\s+/g, ' ').trim();
  for (const re of SECRET_PATTERNS) {
    out = out.replace(re, '[REDACTED]');
  }
  if (containsPromptInjection(out)) {
    return '[BLOCKED_SUSPICIOUS_INPUT]';
  }
  return out.slice(0, maxLen);
}

function getLearningPaths() {
  const base = getStoragePaths();
  const learningDir = path.join(base.logsRoot, 'Learning');
  const learningStateFile = path.join(base.dbRoot, 'learning-state.json');
  return { learningDir, learningStateFile };
}

async function ensureLearningDirs() {
  const { learningDir, learningStateFile } = getLearningPaths();
  await fs.mkdir(learningDir, { recursive: true });
  await fs.mkdir(path.dirname(learningStateFile), { recursive: true });
  return { learningDir, learningStateFile };
}

function defaultLearningState() {
  return {
    version: 1,
    totalObservations: 0,
    lastObservationAt: null,
    // Strictly anonymized global operational metrics (never contains personal user data)
    metrics: {
      interactions: { total: 0, successes: 0, failures: 0, avgLatencyMs: 0 },
      feedback: { total: 0, positive: 0, negative: 0, avgRating: 0 },
      voice: {
        turns: 0,
        prematureCutoffs: 0,
        interruptions: 0,
        avgLatencyMs: 0,
        avgBargeInStopMs: 0
      },
      errors: { total: 0, byEndpoint: {} },
      navigation: { frictionEvents: 0, byView: {} },
      providers: {}, // providerId -> { calls, successes, failures, avgLatencyMs, negativeRatings }
      recurringGrammarTopics: {} // category -> count
    },
    // Pattern buckets used by the Autonomous Improvement Engine
    patternCounts: {}, // signature -> { count, firstSeenAt, lastSeenAt, samples: [], category, metricValue }
    injectionAttemptsBlocked: 0
  };
}

export async function getLearningState() {
  const { learningStateFile } = await ensureLearningDirs();
  try {
    const raw = await fs.readFile(learningStateFile, 'utf8');
    const parsed = JSON.parse(raw);
    const def = defaultLearningState();
    return {
      ...def,
      ...parsed,
      metrics: {
        ...def.metrics,
        ...(parsed?.metrics || {}),
        interactions: { ...def.metrics.interactions, ...(parsed?.metrics?.interactions || {}) },
        feedback: { ...def.metrics.feedback, ...(parsed?.metrics?.feedback || {}) },
        voice: { ...def.metrics.voice, ...(parsed?.metrics?.voice || {}) },
        errors: { ...def.metrics.errors, ...(parsed?.metrics?.errors || {}) },
        navigation: { ...def.metrics.navigation, ...(parsed?.metrics?.navigation || {}) },
        providers: { ...(parsed?.metrics?.providers || {}) },
        recurringGrammarTopics: { ...(parsed?.metrics?.recurringGrammarTopics || {}) }
      },
      patternCounts: { ...(parsed?.patternCounts || {}) }
    };
  } catch {
    return defaultLearningState();
  }
}

async function saveLearningState(state) {
  const { learningStateFile } = await ensureLearningDirs();
  const tmp = `${learningStateFile}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(state, null, 2), 'utf8');
  await fs.rename(tmp, learningStateFile);
}

function updateEma(prevAvg, prevCount, nextVal) {
  const val = Number(nextVal) || 0;
  if (val <= 0) return prevAvg;
  if (prevCount <= 1) return Math.round(val);
  return Math.round(prevAvg * 0.8 + val * 0.2);
}

function bumpPattern(state, signature, { category, sample, metricValue = null }) {
  const now = new Date().toISOString();
  const prev = state.patternCounts[signature] || {
    signature,
    category,
    count: 0,
    firstSeenAt: now,
    lastSeenAt: now,
    samples: [],
    metricValue: null
  };
  prev.count += 1;
  prev.lastSeenAt = now;
  if (metricValue !== null && metricValue !== undefined) {
    prev.metricValue = metricValue;
  }
  if (sample) {
    const cleanSample = sanitizeTextForLearning(sample, 180);
    if (cleanSample && cleanSample !== '[BLOCKED_SUSPICIOUS_INPUT]' && !prev.samples.includes(cleanSample)) {
      prev.samples = [cleanSample, ...prev.samples].slice(0, 5);
    }
  }
  state.patternCounts[signature] = prev;
}

/**
 * Records a runtime learning observation from any app subsystem.
 * Types: 'interaction' | 'feedback' | 'voice' | 'error' | 'provider' | 'navigation'
 */
export async function recordLearningObservation(obs = {}) {
  const { learningDir } = await ensureLearningDirs();
  const state = await getLearningState();
  const now = new Date().toISOString();

  // Check for prompt injection in user-supplied text fields
  const rawNote = String(obs.note || obs.message || obs.summary || '');
  const injectionDetected = containsPromptInjection(rawNote);
  if (injectionDetected) {
    state.injectionAttemptsBlocked += 1;
    await saveLearningState(state);
    return {
      recorded: false,
      blockedReason: 'prompt_injection_detected',
      injectionAttemptsBlocked: state.injectionAttemptsBlocked
    };
  }

  // Anonymize user identity for global learning (one-way hash, never raw userId or email)
  const anonActor = obs.userId
    ? crypto.createHash('sha256').update(String(obs.userId)).digest('hex').slice(0, 12)
    : 'anonymous';

  const type = String(obs.type || 'interaction').toLowerCase();
  const cleanSummary = sanitizeTextForLearning(rawNote, 240);
  const latencyMs = Math.max(0, Number(obs.latencyMs) || 0);
  const ok = obs.ok !== false;

  const entry = {
    id: `obs_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
    timestamp: now,
    type,
    anonActor,
    ok,
    latencyMs,
    providerId: obs.providerId ? String(obs.providerId).slice(0, 40) : null,
    endpoint: obs.endpoint ? String(obs.endpoint).slice(0, 80) : null,
    view: obs.view ? String(obs.view).slice(0, 40) : null,
    rating: typeof obs.rating === 'number' ? obs.rating : null,
    grammarCategory: obs.grammarCategory ? sanitizeTextForLearning(obs.grammarCategory, 60) : null,
    voiceEvent: obs.voiceEvent ? String(obs.voiceEvent).slice(0, 40) : null,
    bargeInStopMs: typeof obs.bargeInStopMs === 'number' ? obs.bargeInStopMs : null,
    summary: cleanSummary
  };

  state.totalObservations += 1;
  state.lastObservationAt = now;

  if (type === 'interaction') {
    const m = state.metrics.interactions;
    m.total += 1;
    if (ok) m.successes += 1;
    else m.failures += 1;
    m.avgLatencyMs = updateEma(m.avgLatencyMs, m.total, latencyMs);
    if (entry.grammarCategory) {
      const cat = entry.grammarCategory;
      state.metrics.recurringGrammarTopics[cat] = (state.metrics.recurringGrammarTopics[cat] || 0) + 1;
      if (state.metrics.recurringGrammarTopics[cat] >= 3) {
        const gSig = `pedagogy:recurring-grammar:${cat.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
        bumpPattern(state, gSig, {
          category: 'pedagogy',
          sample: `Recurring learner difficulty in ${cat}`,
          metricValue: state.metrics.recurringGrammarTopics[cat]
        });
        state.patternCounts[gSig].count = Math.max(state.patternCounts[gSig].count, state.metrics.recurringGrammarTopics[cat]);
      }
    }
    if (!ok) {
      bumpPattern(state, `reliability:interaction-failure:${entry.endpoint || 'tutor'}`, {
        category: 'reliability',
        sample: cleanSummary || 'Tutor interaction failed'
      });
    }
  } else if (type === 'feedback') {
    const f = state.metrics.feedback;
    const rating = Math.max(1, Math.min(5, Number(obs.rating) || 3));
    f.total += 1;
    if (rating >= 4) f.positive += 1;
    if (rating <= 2) f.negative += 1;
    f.avgRating = Number((((f.avgRating * (f.total - 1)) + rating) / f.total).toFixed(2));
    if (rating <= 2) {
      const topic = obs.topic || entry.grammarCategory || 'response-quality';
      bumpPattern(state, `quality:low-rating:${String(topic).toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, {
        category: 'prompt_quality',
        sample: cleanSummary || `Low rating (${rating}/5) on ${topic}`,
        metricValue: rating
      });
    }
    if (entry.providerId && rating <= 2) {
      const p = state.metrics.providers[entry.providerId] || { calls: 0, successes: 0, failures: 0, avgLatencyMs: 0, negativeRatings: 0 };
      p.negativeRatings += 1;
      state.metrics.providers[entry.providerId] = p;
    }
  } else if (type === 'voice') {
    const v = state.metrics.voice;
    v.turns += 1;
    if (latencyMs > 0) v.avgLatencyMs = updateEma(v.avgLatencyMs, v.turns, latencyMs);
    if (entry.voiceEvent === 'premature_cutoff') {
      v.prematureCutoffs += 1;
      bumpPattern(state, 'voice:premature-cutoff', {
        category: 'voice_timing',
        sample: cleanSummary || 'User reported premature voice cutoff',
        metricValue: v.prematureCutoffs
      });
    }
    if (entry.voiceEvent === 'barge_in') {
      v.interruptions += 1;
      if (entry.bargeInStopMs !== null) {
        v.avgBargeInStopMs = updateEma(v.avgBargeInStopMs, v.interruptions, entry.bargeInStopMs);
      }
    }
    if (latencyMs >= 3200) {
      bumpPattern(state, 'voice:high-latency', {
        category: 'performance',
        sample: `Voice latency ${latencyMs}ms`,
        metricValue: latencyMs
      });
    }
  } else if (type === 'provider') {
    const pid = entry.providerId || 'unknown';
    const p = state.metrics.providers[pid] || { calls: 0, successes: 0, failures: 0, avgLatencyMs: 0, negativeRatings: 0 };
    p.calls += 1;
    if (ok) p.successes += 1;
    else p.failures += 1;
    p.avgLatencyMs = updateEma(p.avgLatencyMs, p.calls, latencyMs);
    state.metrics.providers[pid] = p;
    const errRate = p.calls > 0 ? (p.failures / p.calls) * 100 : 0;
    if (p.calls >= 3 && errRate >= 30) {
      const pSig = `routing:provider-degraded:${pid}`;
      bumpPattern(state, pSig, {
        category: 'provider_routing',
        sample: `Provider ${pid} error rate ${errRate.toFixed(1)}% (${p.failures}/${p.calls})`,
        metricValue: Number(errRate.toFixed(1))
      });
      state.patternCounts[pSig].count = Math.max(state.patternCounts[pSig].count, p.failures);
    }
  } else if (type === 'error') {
    const e = state.metrics.errors;
    e.total += 1;
    const ep = entry.endpoint || 'client';
    e.byEndpoint[ep] = (e.byEndpoint[ep] || 0) + 1;
    bumpPattern(state, `error:recurring:${ep.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, {
      category: 'error_handling',
      sample: cleanSummary || `Error on ${ep}`,
      metricValue: e.byEndpoint[ep]
    });
  } else if (type === 'navigation') {
    const n = state.metrics.navigation;
    if (!ok || obs.friction) {
      n.frictionEvents += 1;
      const vw = entry.view || 'unknown';
      n.byView[vw] = (n.byView[vw] || 0) + 1;
      bumpPattern(state, `ux:navigation-friction:${vw}`, {
        category: 'ux_usability',
        sample: cleanSummary || `Navigation friction on ${vw}`,
        metricValue: n.byView[vw]
      });
    }
  }

  const day = now.slice(0, 10);
  await fs.appendFile(path.join(learningDir, `observations-${day}.jsonl`), `${JSON.stringify(entry)}\n`, 'utf8');
  await saveLearningState(state);
  return { recorded: true, entry };
}

/**
 * Computes measurable performance baselines (explicitly NOT based on raw interaction volume).
 */
export async function computePerformanceBaseline() {
  const state = await getLearningState();
  const inter = state.metrics.interactions;
  const fb = state.metrics.feedback;
  const voice = state.metrics.voice;

  const errorRatePct = inter.total > 0 ? Number(((inter.failures / inter.total) * 100).toFixed(2)) : 0;
  const negativeFeedbackPct = fb.total > 0 ? Number(((fb.negative / fb.total) * 100).toFixed(2)) : 0;
  const prematureCutoffPct = voice.turns > 0 ? Number(((voice.prematureCutoffs / voice.turns) * 100).toFixed(2)) : 0;

  return {
    capturedAt: new Date().toISOString(),
    errorRatePct,
    avgInteractionLatencyMs: inter.avgLatencyMs || 0,
    avgVoiceLatencyMs: voice.avgLatencyMs || 0,
    avgBargeInStopMs: voice.avgBargeInStopMs || 0,
    prematureCutoffPct,
    negativeFeedbackPct,
    avgFeedbackRating: fb.avgRating || 0,
    totalEvaluatedInteractions: inter.total,
    totalFeedbackSamples: fb.total,
    totalVoiceTurns: voice.turns
  };
}

export async function getRecentLearningObservations(limit = 30) {
  const { learningDir } = await ensureLearningDirs();
  return readRecentJsonl(learningDir, limit);
}

export async function clearPatternCount(signature) {
  const state = await getLearningState();
  if (state.patternCounts[signature]) {
    delete state.patternCounts[signature];
    await saveLearningState(state);
  }
}
