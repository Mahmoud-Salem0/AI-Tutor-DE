/**
 * DeutschMeister AI — Shared Multi-Provider Adaptive Intelligence Layer
 *
 * Operates across all 12 AI providers without ever modifying model weights.
 * Persists validated prompt directives, provider routing adjustments, and safe runtime
 * configuration parameters with versioned snapshots for instant rollback.
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { getStoragePaths, logSystemEvent } from './storage.js';
import { containsPromptInjection, sanitizeTextForLearning } from './learning-engine.js';
import { registerAdaptivePromptProvider } from './tutor-core.js';

function getAdaptivePaths() {
  const base = getStoragePaths();
  return {
    configFile: path.join(base.dbRoot, 'adaptive-config.json'),
    snapshotsDir: path.join(base.logsRoot, 'Improvements', 'snapshots')
  };
}

function defaultAdaptiveConfig() {
  return {
    configVersion: 1,
    stableVersion: '3.2.0',
    updatedAt: new Date().toISOString(),
    // Validated global prompt refinements shared across all LLM providers
    promptDirectives: [], // [{ id, signature, text, appliedAt }]
    // Dynamic score deltas applied in llm-router.js scoreProviderForTask()
    providerScoreAdjustments: {}, // providerId -> number (-35 to +15)
    // Safe non-destructive runtime parameters
    runtimeParams: {
      defaultResponseTiming: 'normal', // 'relaxed' | 'normal' | 'fast'
      voiceSilenceFloorMs: 4200,
      bargeInOnsetGuardMs: 400,
      maxTutorRetries: 2,
      pedagogyFocusTags: []
    },
    // History of applied config versions for rollback protection
    history: []
  };
}

let cachedOverlay = null;
let cachedAt = 0;

export async function getAdaptiveConfig() {
  const { configFile } = getAdaptivePaths();
  try {
    const raw = await fs.readFile(configFile, 'utf8');
    const parsed = JSON.parse(raw);
    const def = defaultAdaptiveConfig();
    const merged = {
      ...def,
      ...parsed,
      promptDirectives: Array.isArray(parsed?.promptDirectives) ? parsed.promptDirectives : [],
      providerScoreAdjustments: { ...(parsed?.providerScoreAdjustments || {}) },
      runtimeParams: { ...def.runtimeParams, ...(parsed?.runtimeParams || {}) },
      history: Array.isArray(parsed?.history) ? parsed.history : []
    };
    cachedOverlay = merged;
    cachedAt = Date.now();
    return merged;
  } catch {
    const def = defaultAdaptiveConfig();
    cachedOverlay = def;
    cachedAt = Date.now();
    return def;
  }
}

/**
 * Synchronous read for hot-path consumers (tutor-core.js, llm-router.js).
 * Falls back cleanly to defaults if not yet loaded.
 */
export function getAdaptiveOverlaySync() {
  return cachedOverlay || defaultAdaptiveConfig();
}

export async function warmupAdaptiveOverlay() {
  if (!cachedOverlay || Date.now() - cachedAt > 15_000) {
    return getAdaptiveConfig();
  }
  return cachedOverlay;
}

async function saveAdaptiveConfig(cfg) {
  const { configFile, snapshotsDir } = getAdaptivePaths();
  await fs.mkdir(path.dirname(configFile), { recursive: true });
  await fs.mkdir(snapshotsDir, { recursive: true });
  const tmp = `${configFile}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(cfg, null, 2), 'utf8');
  await fs.rename(tmp, configFile);
  cachedOverlay = cfg;
  cachedAt = Date.now();
  return cfg;
}

/**
 * Saves an immutable pre-deployment snapshot before applying any adaptation.
 */
export async function saveAdaptiveSnapshot(label = 'stable') {
  const cfg = await getAdaptiveConfig();
  const { snapshotsDir } = getAdaptivePaths();
  await fs.mkdir(snapshotsDir, { recursive: true });
  const snapshotId = `snap_v${cfg.configVersion}_${Date.now()}`;
  const snapshot = {
    snapshotId,
    label,
    capturedAt: new Date().toISOString(),
    config: {
      configVersion: cfg.configVersion,
      stableVersion: cfg.stableVersion,
      promptDirectives: [...cfg.promptDirectives],
      providerScoreAdjustments: { ...cfg.providerScoreAdjustments },
      runtimeParams: { ...cfg.runtimeParams }
    }
  };
  await fs.writeFile(path.join(snapshotsDir, `${snapshotId}.json`), JSON.stringify(snapshot, null, 2), 'utf8');
  return snapshot;
}

/**
 * Applies a validated LOW_RISK adaptation to the shared adaptive intelligence layer.
 * Never modifies model weights; strictly validates and sanitizes all fields.
 */
export async function applyAdaptiveProposal(proposal, actor = 'autonomous_engine') {
  const cfg = await getAdaptiveConfig();
  const preSnapshot = await saveAdaptiveSnapshot(`pre_${proposal.id}`);
  const now = new Date().toISOString();
  const patch = proposal.patchPayload || {};

  if (patch.promptDirective) {
    const rawDir = String(patch.promptDirective).trim();
    if (containsPromptInjection(rawDir)) {
      throw new Error('Blocked unsafe prompt directive containing injection pattern.');
    }
    const cleanDir = sanitizeTextForLearning(rawDir, 240);
    if (cleanDir && !cfg.promptDirectives.some((d) => d.signature === proposal.signature)) {
      cfg.promptDirectives.push({
        id: proposal.id,
        signature: proposal.signature,
        text: cleanDir,
        appliedAt: now
      });
      // Keep the most recent 12 validated directives to preserve prompt clarity
      cfg.promptDirectives = cfg.promptDirectives.slice(-12);
    }
  }

  if (patch.providerScoreAdjustment && patch.providerScoreAdjustment.providerId) {
    const pid = String(patch.providerScoreAdjustment.providerId);
    const delta = Math.max(-35, Math.min(15, Number(patch.providerScoreAdjustment.delta) || 0));
    cfg.providerScoreAdjustments[pid] = delta;
  }

  if (patch.runtimeParams && typeof patch.runtimeParams === 'object') {
    const allowed = ['defaultResponseTiming', 'voiceSilenceFloorMs', 'bargeInOnsetGuardMs', 'maxTutorRetries', 'pedagogyFocusTags'];
    for (const key of allowed) {
      if (patch.runtimeParams[key] !== undefined) {
        if (key === 'pedagogyFocusTags' && Array.isArray(patch.runtimeParams[key])) {
          const merged = new Set([...(cfg.runtimeParams.pedagogyFocusTags || []), ...patch.runtimeParams[key]]);
          cfg.runtimeParams.pedagogyFocusTags = [...merged].slice(-10);
        } else {
          cfg.runtimeParams[key] = patch.runtimeParams[key];
        }
      }
    }
  }

  cfg.configVersion += 1;
  cfg.updatedAt = now;
  cfg.history.unshift({
    configVersion: cfg.configVersion,
    proposalId: proposal.id,
    signature: proposal.signature,
    actor,
    preSnapshotId: preSnapshot.snapshotId,
    appliedAt: now,
    action: 'apply'
  });
  cfg.history = cfg.history.slice(0, 50);

  await saveAdaptiveConfig(cfg);
  await logSystemEvent({
    actorUserId: actor,
    action: 'adaptive_config_applied',
    targetId: proposal.id,
    metadata: { configVersion: cfg.configVersion, signature: proposal.signature, preSnapshotId: preSnapshot.snapshotId }
  });

  return { config: cfg, preSnapshotId: preSnapshot.snapshotId };
}

/**
 * Rolls back the adaptive intelligence layer to a previous immutable snapshot.
 */
export async function rollbackAdaptiveToSnapshot(snapshotId, reason = 'regression_detected', actor = 'autonomous_engine') {
  const { snapshotsDir } = getAdaptivePaths();
  let targetSnap = null;

  if (snapshotId) {
    try {
      const raw = await fs.readFile(path.join(snapshotsDir, `${snapshotId}.json`), 'utf8');
      targetSnap = JSON.parse(raw);
    } catch {
      targetSnap = null;
    }
  }

  // Fallback to most recent snapshot if specific ID not provided
  if (!targetSnap) {
    try {
      const files = (await fs.readdir(snapshotsDir)).filter((f) => f.endsWith('.json')).sort().reverse();
      if (files.length > 0) {
        targetSnap = JSON.parse(await fs.readFile(path.join(snapshotsDir, files[0]), 'utf8'));
      }
    } catch {
      targetSnap = null;
    }
  }

  const current = await getAdaptiveConfig();
  const now = new Date().toISOString();
  const restored = targetSnap?.config
    ? {
        ...current,
        promptDirectives: [...(targetSnap.config.promptDirectives || [])],
        providerScoreAdjustments: { ...(targetSnap.config.providerScoreAdjustments || {}) },
        runtimeParams: { ...defaultAdaptiveConfig().runtimeParams, ...(targetSnap.config.runtimeParams || {}) }
      }
    : defaultAdaptiveConfig();

  restored.configVersion = current.configVersion + 1;
  restored.updatedAt = now;
  restored.history = [
    {
      configVersion: restored.configVersion,
      actor,
      restoredFromSnapshotId: targetSnap?.snapshotId || 'default',
      reason,
      appliedAt: now,
      action: 'rollback'
    },
    ...(current.history || [])
  ].slice(0, 50);

  await saveAdaptiveConfig(restored);
  await logSystemEvent({
    actorUserId: actor,
    action: 'adaptive_config_rolled_back',
    targetId: targetSnap?.snapshotId || 'default',
    metadata: { reason, newConfigVersion: restored.configVersion }
  });

  return { rolledBack: true, snapshotId: targetSnap?.snapshotId || 'default', config: restored };
}

/**
 * Builds the sanitized prompt addendum injected into tutor-core.js across all LLM providers.
 */
export function buildAdaptivePromptBlock() {
  const cfg = getAdaptiveOverlaySync();
  const parts = [];
  if (cfg.promptDirectives?.length > 0) {
    parts.push(
      `VALIDATED ADAPTIVE COACHING RULES (learned from runtime feedback): ${cfg.promptDirectives
        .map((d) => d.text)
        .join(' ')}`
    );
  }
  if (cfg.runtimeParams?.pedagogyFocusTags?.length > 0) {
    parts.push(`Recurring global learner focus areas to explain clearly with examples: ${cfg.runtimeParams.pedagogyFocusTags.join(', ')}.`);
  }
  return parts.join(' ');
}

// Register Node-side adaptive prompt provider into Edge-safe tutor-core.js without static Node imports in Edge runtime
registerAdaptivePromptProvider(buildAdaptivePromptBlock);
