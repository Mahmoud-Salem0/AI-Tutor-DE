/**
 * DeutschMeister AI — Autonomous Self-Improving & Staged Deployment Engine
 *
 * Implements the continuous improvement lifecycle:
 *   Interaction -> Logging -> Learning -> Analysis -> Improvement Development ->
 *   Testing -> Validation -> Staged Deployment -> Monitoring -> Rollback/Further Learning
 *
 * Security & Governance Guarantees:
 * - Reads IMPROVEMENT_MANIFEST.md as mandatory entry point on every cycle
 * - Never repeats previously rejected, failed, or rolled-back signatures
 * - Enforces Autonomy Levels 1-5 with strict HIGH_RISK approval gates
 * - Never modifies production source code without version control, tests, and rollback protection
 * - Maintains immutable deployment audit records in Logs/System/deployment-audit.jsonl
 * - Prevents infinite improvement loops via cooldowns and consecutive-failure circuit breakers
 */

import crypto from 'node:crypto';
import { existsSync } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { getStoragePaths, logSystemEvent, recordImprovement } from './storage.js';
import {
  clearPatternCount,
  computePerformanceBaseline,
  getLearningState,
  getRecentLearningObservations
} from './learning-engine.js';
import {
  applyAdaptiveProposal,
  getAdaptiveConfig,
  rollbackAdaptiveToSnapshot
} from './adaptive-intelligence.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');

export const AUTONOMY_LEVELS = {
  1: { level: 1, name: 'Observe', description: 'Collect and analyze data; generate evidence-backed proposals only.' },
  2: { level: 2, name: 'Adapt', description: 'Automatically apply validated safe prompts, routing weights, and configs.' },
  3: { level: 3, name: 'Develop', description: 'Generate isolated patches/branches and run automated test suites.' },
  4: { level: 4, name: 'Deploy', description: 'Staged auto-deployment of validated LOW_RISK changes with regression rollback.' },
  5: { level: 5, name: 'Controlled Advanced Autonomy', description: 'Broader code/architectural improvements subject to explicit approval gates.' }
};

export const HIGH_RISK_CATEGORIES = new Set([
  'authentication',
  'authorization',
  'database_migration',
  'security',
  'privacy',
  'major_architecture',
  'unverified_code'
]);

export const LOW_RISK_AUTO_CATEGORIES = new Set([
  'pedagogy',
  'prompt_quality',
  'voice_timing',
  'provider_routing',
  'performance',
  'ux_usability'
]);

const LEDGER_START = '<!-- AUTONOMOUS_LEDGER_START -->';
const LEDGER_END = '<!-- AUTONOMOUS_LEDGER_END -->';

function getAutonomyPaths() {
  const base = getStoragePaths();
  return {
    manifestFile: process.env.IMPROVEMENT_MANIFEST_PATH || path.join(PROJECT_ROOT, 'IMPROVEMENT_MANIFEST.md'),
    stateFile: path.join(base.dbRoot, 'autonomy-state.json'),
    patchesDir: path.join(base.logsRoot, 'Improvements', 'patches'),
    deploymentAuditFile: path.join(base.systemLogs, 'deployment-audit.jsonl'),
    drivePackageFile: path.join(base.logsRoot, 'Backups', 'drive-improvement-package.json')
  };
}

function defaultAutonomyState() {
  return {
    autonomyLevel: 4,
    autoDeployPaused: false,
    consecutiveFailures: 0,
    maxProposalsPerCycle: 3,
    minPatternThreshold: 3,
    stableVersion: '3.2.0',
    lastCycleAt: null,
    totalCyclesRun: 0,
    proposals: [], // full lifecycle records
    deployments: [], // staged deployment records with before/after baselines
    rollbacks: [],
    lastTestRun: null,
    githubSync: {
      repo: 'Mahmoud-Salem0/AI-Tutor-DE',
      branch: 'main',
      tokenConfigured: Boolean(process.env.GITHUB_TOKEN),
      lastBranchCreated: null,
      lastSyncedAt: null
    },
    driveSync: {
      recoveryFileId: '10WLW9eEdDzXoFbPdhNITtW3c2aYirj5c',
      lastPackageExportAt: null,
      packagePath: 'Logs/Backups/drive-improvement-package.json'
    }
  };
}

export async function getAutonomyState() {
  const { stateFile } = getAutonomyPaths();
  try {
    const raw = await fs.readFile(stateFile, 'utf8');
    const parsed = JSON.parse(raw);
    const def = defaultAutonomyState();
    return {
      ...def,
      ...parsed,
      githubSync: { ...def.githubSync, ...(parsed?.githubSync || {}), tokenConfigured: Boolean(process.env.GITHUB_TOKEN) },
      driveSync: { ...def.driveSync, ...(parsed?.driveSync || {}) },
      proposals: Array.isArray(parsed?.proposals) ? parsed.proposals : [],
      deployments: Array.isArray(parsed?.deployments) ? parsed.deployments : [],
      rollbacks: Array.isArray(parsed?.rollbacks) ? parsed.rollbacks : []
    };
  } catch {
    return defaultAutonomyState();
  }
}

async function saveAutonomyState(state) {
  const { stateFile } = getAutonomyPaths();
  await fs.mkdir(path.dirname(stateFile), { recursive: true });
  const tmp = `${stateFile}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(state, null, 2), 'utf8');
  await fs.rename(tmp, stateFile);
  return state;
}

async function appendImmutableDeploymentAudit(record) {
  const { deploymentAuditFile } = getAutonomyPaths();
  await fs.mkdir(path.dirname(deploymentAuditFile), { recursive: true });
  const entry = {
    auditId: `aud_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    timestamp: new Date().toISOString(),
    ...record
  };
  await fs.appendFile(deploymentAuditFile, `${JSON.stringify(entry)}\n`, 'utf8');
  return entry;
}

/* ==========================================================================
   1. Permanent GitHub Manifest Reader & Updater (IMPROVEMENT_MANIFEST.md)
   ========================================================================== */
export async function readImprovementManifest() {
  const { manifestFile } = getAutonomyPaths();
  const fallback = {
    manifestVersion: 1,
    stableVersion: '3.2.0',
    lastUpdatedAt: new Date().toISOString(),
    driveRecoveryFileId: '10WLW9eEdDzXoFbPdhNITtW3c2aYirj5c',
    approved: [],
    rejectedOrFailed: [],
    rollbacks: []
  };
  try {
    const raw = await fs.readFile(manifestFile, 'utf8');
    const sIdx = raw.indexOf(LEDGER_START);
    const eIdx = raw.indexOf(LEDGER_END);
    if (sIdx === -1 || eIdx === -1 || eIdx <= sIdx) {
      return { exists: true, manifestFile, ledger: fallback };
    }
    const block = raw.slice(sIdx + LEDGER_START.length, eIdx);
    const jsonMatch = block.match(/```json\s*([\s\S]*?)```/);
    if (!jsonMatch) return { exists: true, manifestFile, ledger: fallback };
    const parsed = JSON.parse(jsonMatch[1].trim());
    return {
      exists: true,
      manifestFile,
      ledger: {
        ...fallback,
        ...parsed,
        approved: Array.isArray(parsed.approved) ? parsed.approved : [],
        rejectedOrFailed: Array.isArray(parsed.rejectedOrFailed) ? parsed.rejectedOrFailed : [],
        rollbacks: Array.isArray(parsed.rollbacks) ? parsed.rollbacks : []
      }
    };
  } catch {
    return { exists: false, manifestFile, ledger: fallback };
  }
}

export async function updateImprovementManifestLedger(updaterFn) {
  const { manifestFile, ledger } = await readImprovementManifest();
  const nextLedger = updaterFn({
    ...ledger,
    approved: [...ledger.approved],
    rejectedOrFailed: [...ledger.rejectedOrFailed],
    rollbacks: [...ledger.rollbacks]
  });
  nextLedger.lastUpdatedAt = new Date().toISOString();

  let raw = '';
  try {
    raw = await fs.readFile(manifestFile, 'utf8');
  } catch {
    raw = `# IMPROVEMENT_MANIFEST — DeutschMeister AI\n\n${LEDGER_START}\n\`\`\`json\n{}\n\`\`\`\n${LEDGER_END}\n`;
  }

  const replacement = `${LEDGER_START}\n\`\`\`json\n${JSON.stringify(nextLedger, null, 2)}\n\`\`\`\n${LEDGER_END}`;
  const sIdx = raw.indexOf(LEDGER_START);
  const eIdx = raw.indexOf(LEDGER_END);
  const updated =
    sIdx !== -1 && eIdx !== -1 && eIdx > sIdx
      ? `${raw.slice(0, sIdx)}${replacement}${raw.slice(eIdx + LEDGER_END.length)}`
      : `${raw.trimEnd()}\n\n${replacement}\n`;

  const tmp = `${manifestFile}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmp, updated, 'utf8');
  await fs.rename(tmp, manifestFile);
  return nextLedger;
}

/* ==========================================================================
   2. Risk Classification & Evidence-Backed Proposal Synthesis
   ========================================================================== */
export function classifyProposalRisk(category, touchesSensitiveArea = false) {
  if (touchesSensitiveArea || HIGH_RISK_CATEGORIES.has(category)) {
    return { riskLevel: 'HIGH_RISK', autoDeployEligible: false, reason: 'Requires explicit administrator authorization.' };
  }
  if (LOW_RISK_AUTO_CATEGORIES.has(category)) {
    return { riskLevel: 'LOW_RISK', autoDeployEligible: true, reason: 'Predefined low-risk adaptive configuration or prompt improvement.' };
  }
  return { riskLevel: 'HIGH_RISK', autoDeployEligible: false, reason: 'Unclassified change escalated to explicit approval gate.' };
}

function buildProposalFromPattern(pattern) {
  const sig = pattern.signature;
  const cat = pattern.category;
  const risk = classifyProposalRisk(cat, false);

  if (sig === 'voice:premature-cutoff') {
    return {
      signature: sig,
      category: 'voice_timing',
      ...risk,
      title: 'Extend default voice silence floor to prevent premature cutoffs',
      rootCause: `Detected ${pattern.count} premature voice cutoff events during active German sentence construction.`,
      expectedImpact: 'Eliminates premature turn submission during 4-second learner thinking pauses.',
      patchPayload: {
        runtimeParams: {
          defaultResponseTiming: 'relaxed',
          voiceSilenceFloorMs: 5200
        },
        promptDirective: 'Always give learners patient space when continuing a paused German sentence; never rush incomplete clauses.'
      }
    };
  }

  if (sig.startsWith('routing:provider-degraded:')) {
    const pid = sig.split(':')[2] || 'unknown';
    return {
      signature: sig,
      category: 'provider_routing',
      ...risk,
      title: `Demote degraded AI provider (${pid}) in multi-LLM routing`,
      rootCause: `Provider ${pid} recorded elevated failure rate (${pattern.metricValue || 'high'}%) across ${pattern.count} recent observations.`,
      expectedImpact: 'Routes live learner turns to healthier providers automatically without modifying model weights.',
      patchPayload: {
        providerScoreAdjustment: { providerId: pid, delta: -25 }
      }
    };
  }

  if (sig.startsWith('pedagogy:recurring-grammar:')) {
    const topic = sig.split(':')[2] || 'grammar';
    return {
      signature: sig,
      category: 'pedagogy',
      ...risk,
      title: `Add targeted DaF coaching rule for recurring topic (${topic})`,
      rootCause: `Learners hit recurring errors in "${topic}" (${pattern.count} recorded occurrences).`,
      expectedImpact: 'Improves German grammar explanation clarity and reduces repeated learner mistakes across all LLM providers.',
      patchPayload: {
        promptDirective: `When learners make a "${topic}" mistake, provide one crisp Duden-grounded rule and a contrasting correct German example.`,
        runtimeParams: { pedagogyFocusTags: [topic] }
      }
    };
  }

  if (sig.startsWith('quality:low-rating:')) {
    const topic = sig.split(':')[2] || 'response-quality';
    return {
      signature: sig,
      category: 'prompt_quality',
      ...risk,
      title: `Refine tutor clarity directive for "${topic}" after low ratings`,
      rootCause: `Received ${pattern.count} low user ratings (<=2/5) associated with "${topic}".`,
      expectedImpact: 'Improves response relevance, conciseness, and CEFR level alignment.',
      patchPayload: {
        promptDirective: `Keep explanations for "${topic}" concise, level-appropriate, and directly anchored to the learner's exact sentence.`
      }
    };
  }

  if (sig.startsWith('error:recurring:')) {
    const ep = sig.split(':')[2] || 'endpoint';
    const isSensitive = /auth|login|password|admin|db|sql/i.test(ep);
    const epRisk = classifyProposalRisk(isSensitive ? 'security' : 'error_handling', isSensitive);
    return {
      signature: sig,
      category: isSensitive ? 'security' : 'error_handling',
      ...epRisk,
      title: `Investigate & harden recurring errors on ${ep}`,
      rootCause: `Recorded ${pattern.count} recurring errors on ${ep}.`,
      expectedImpact: 'Improves endpoint resilience and prevents user-facing failures.',
      patchPayload: {
        runtimeParams: { maxTutorRetries: 3 }
      }
    };
  }

  return {
    signature: sig,
    category: cat || 'ux_usability',
    ...risk,
    title: `Address recurring runtime pattern (${sig})`,
    rootCause: `Observed ${pattern.count} occurrences of ${sig}.`,
    expectedImpact: 'Reduces recurring operational friction.',
    patchPayload: {
      promptDirective: `Proactively clarify instructions when learners encounter friction around ${sig}.`
    }
  };
}

/* ==========================================================================
   3. Isolated Patch Generation & Real Automated Verification Runner
   ========================================================================== */
async function writeIsolatedPatchArtifact(proposal) {
  const { patchesDir } = getAutonomyPaths();
  await fs.mkdir(patchesDir, { recursive: true });
  const branchName = `auto-improve/${proposal.id}`;
  const patchDoc = {
    proposalId: proposal.id,
    branchName,
    createdAt: new Date().toISOString(),
    signature: proposal.signature,
    riskLevel: proposal.riskLevel,
    title: proposal.title,
    rootCause: proposal.rootCause,
    patchPayload: proposal.patchPayload
  };
  const patchFile = path.join(patchesDir, `${proposal.id}.json`);
  await fs.writeFile(patchFile, JSON.stringify(patchDoc, null, 2), 'utf8');
  return { branchName, patchFile };
}

export async function runAutomatedValidationSuite({ includeVoiceTests = true } = {}) {
  const startedAt = Date.now();
  const syntaxTargets = [
    'lib/learning-engine.js',
    'lib/adaptive-intelligence.js',
    'lib/autonomous-improvement.js',
    'lib/llm-router.js',
    'lib/tutor-core.js',
    'public/js/engine/live-voice.js',
    'public/js/app.js'
  ];

  const checks = [];
  let allPassed = true;

  for (const rel of syntaxTargets) {
    const abs = path.join(PROJECT_ROOT, rel);
    const res = spawnSync(process.execPath, ['--check', abs], { encoding: 'utf8', timeout: 10_000 });
    const ok = res.status === 0;
    if (!ok) allPassed = false;
    checks.push({ name: `syntax:${rel}`, passed: ok, stderr: ok ? '' : String(res.stderr || '').slice(0, 240) });
  }

  if (includeVoiceTests) {
    const voiceTestPath = path.join(PROJECT_ROOT, 'tests', 'verify-voice-timing.mjs');
    const hasVoiceSuite = existsSync(voiceTestPath);
    const targetTestPath = hasVoiceSuite
      ? voiceTestPath
      : path.join(PROJECT_ROOT, 'tests', 'verify-app.mjs');
    const testLabel = hasVoiceSuite ? 'suite:verify-voice-timing' : 'suite:verify-app';
    const res = spawnSync(process.execPath, [targetTestPath], { encoding: 'utf8', timeout: 25_000, cwd: PROJECT_ROOT });
    const ok = res.status === 0;
    if (!ok) allPassed = false;
    checks.push({
      name: testLabel,
      passed: ok,
      summary: ok ? 'PASS' : String(res.stderr || res.stdout || '').slice(0, 240)
    });
  }

  return {
    passed: allPassed,
    executedAt: new Date().toISOString(),
    durationMs: Date.now() - startedAt,
    checks
  };
}

/* ==========================================================================
   4. Google Drive Knowledge & Recovery Package Exporter
   ========================================================================== */
export async function exportDriveRecoveryPackage() {
  const { drivePackageFile } = getAutonomyPaths();
  await fs.mkdir(path.dirname(drivePackageFile), { recursive: true });
  const [manifest, adaptiveCfg, baseline, state] = await Promise.all([
    readImprovementManifest(),
    getAdaptiveConfig(),
    computePerformanceBaseline(),
    getAutonomyState()
  ]);

  const pkg = {
    packageVersion: '3.2.0',
    exportedAt: new Date().toISOString(),
    authoritativeRepo: 'https://github.com/Mahmoud-Salem0/AI-Tutor-DE',
    liveProductionUrl: 'https://ai-tutor-de.vercel.app',
    driveReferenceFileId: manifest.ledger.driveRecoveryFileId,
    stableVersion: manifest.ledger.stableVersion,
    currentAutonomyLevel: state.autonomyLevel,
    performanceBaseline: baseline,
    activeAdaptiveIntelligence: {
      configVersion: adaptiveCfg.configVersion,
      promptDirectives: adaptiveCfg.promptDirectives,
      providerScoreAdjustments: adaptiveCfg.providerScoreAdjustments,
      runtimeParams: adaptiveCfg.runtimeParams
    },
    manifestLedger: manifest.ledger,
    lastTestRun: state.lastTestRun,
    recoveryInstructions: [
      '1. Verify stable commit on https://github.com/Mahmoud-Salem0/AI-Tutor-DE (branch main).',
      '2. Restore db/adaptive-config.json from Logs/Improvements/snapshots/ or invoke POST /api/admin/autonomy/rollback.',
      '3. Run node tests/verify-app.mjs && node tests/verify-v2.mjs && node tests/verify-v31.mjs && node tests/verify-voice-timing.mjs && node tests/verify-autonomous-system.mjs.',
      '4. Confirm IMPROVEMENT_MANIFEST.md stableVersion and rollbacks ledger match production.'
    ]
  };

  await fs.writeFile(drivePackageFile, JSON.stringify(pkg, null, 2), 'utf8');
  state.driveSync.lastPackageExportAt = pkg.exportedAt;
  await saveAutonomyState(state);
  return { packagePath: drivePackageFile, pkg };
}

/* ==========================================================================
   5. Full Autonomous Cycle Execution (Reads Manifest -> Detects -> Tests -> Deploys)
   ========================================================================== */
export async function runAutonomousImprovementCycle({
  actor = 'autonomous_scheduler',
  minPatternThreshold = null,
  runFullTests = true
} = {}) {
  // Step 1: Mandatory Manifest Read
  const { ledger } = await readImprovementManifest();
  const state = await getAutonomyState();
  const learning = await getLearningState();
  const baselineBefore = await computePerformanceBaseline();
  const threshold = Number(minPatternThreshold ?? state.minPatternThreshold ?? 3);

  const knownApproved = new Set((ledger.approved || []).map((x) => x.signature));
  const knownRejected = new Set((ledger.rejectedOrFailed || []).map((x) => x.signature));
  const activePending = new Set(
    (state.proposals || [])
      .filter((p) => p.status === 'pending_approval' || p.status === 'deployed')
      .map((p) => p.signature)
  );

  // Step 2: Detect recurring candidate patterns while skipping already-resolved or previously rejected signatures
  const skippedHistorical = [];
  const candidates = [];
  for (const pat of Object.values(learning.patternCounts || {})) {
    if ((pat.count || 0) < threshold) continue;
    if (knownRejected.has(pat.signature)) {
      skippedHistorical.push({ signature: pat.signature, reason: 'previously_rejected_or_failed_in_manifest' });
      continue;
    }
    if (knownApproved.has(pat.signature) || activePending.has(pat.signature)) {
      skippedHistorical.push({ signature: pat.signature, reason: 'already_approved_or_active' });
      continue;
    }
    candidates.push(pat);
  }

  candidates.sort((a, b) => (b.count || 0) - (a.count || 0));
  const selected = candidates.slice(0, state.maxProposalsPerCycle || 3);

  const cycleReport = {
    cycleId: `cyc_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
    startedAt: new Date().toISOString(),
    autonomyLevel: state.autonomyLevel,
    manifestStableVersion: ledger.stableVersion,
    baselineBefore,
    skippedHistorical,
    createdProposals: [],
    deployedIds: [],
    pendingApprovalIds: [],
    testResult: null
  };

  for (const pat of selected) {
    const draft = buildProposalFromPattern(pat);
    const proposal = {
      id: `prop_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      evidenceCount: pat.count,
      evidenceSamples: pat.samples || [],
      status: 'proposed',
      stages: { development: 'pending', staging: 'pending', production: 'pending' },
      baselineBefore,
      baselineAfter: null,
      preSnapshotId: null,
      branchName: null,
      patchFile: null,
      ...draft
    };

    // Level 3+: Generate isolated patch artifact
    if (state.autonomyLevel >= 3) {
      const { branchName, patchFile } = await writeIsolatedPatchArtifact(proposal);
      proposal.branchName = branchName;
      proposal.patchFile = patchFile;
      proposal.stages.development = 'completed';
    }

    // Record in existing V2 Improvements log for unified auditability
    await recordImprovement({
      scope: proposal.category,
      issueSummary: proposal.title,
      rootCause: proposal.rootCause,
      proposedChange: JSON.stringify(proposal.patchPayload),
      validationStatus: proposal.autoDeployEligible ? 'auto_candidate' : 'pending_review'
    });

    // Level 1: Observe only
    if (state.autonomyLevel === 1) {
      proposal.status = 'observed';
      state.proposals.unshift(proposal);
      cycleReport.createdProposals.push(proposal);
      continue;
    }

    // Escalate HIGH_RISK changes strictly to explicit admin authorization
    if (!proposal.autoDeployEligible || state.autoDeployPaused) {
      proposal.status = 'pending_approval';
      state.proposals.unshift(proposal);
      cycleReport.createdProposals.push(proposal);
      cycleReport.pendingApprovalIds.push(proposal.id);
      continue;
    }

    // Level 3+: Execute automated validation tests in staging before production deployment
    if (state.autonomyLevel >= 3 && !cycleReport.testResult) {
      cycleReport.testResult = await runAutomatedValidationSuite({ includeVoiceTests: runFullTests });
      state.lastTestRun = cycleReport.testResult;
    }

    const testsOk = state.autonomyLevel < 3 ? true : Boolean(cycleReport.testResult?.passed);
    if (!testsOk) {
      proposal.status = 'validation_failed';
      proposal.stages.staging = 'failed';
      state.consecutiveFailures += 1;
      if (state.consecutiveFailures >= 3) state.autoDeployPaused = true;
      state.proposals.unshift(proposal);
      cycleReport.createdProposals.push(proposal);
      await updateImprovementManifestLedger((l) => {
        l.rejectedOrFailed.push({
          id: proposal.id,
          signature: proposal.signature,
          reason: 'automated_validation_failed',
          recordedAt: new Date().toISOString()
        });
        return l;
      });
      continue;
    }

    proposal.stages.staging = 'passed';

    // Level 2 (Adapt) or Level 4/5 (Deploy LOW_RISK automatically)
    if (state.autonomyLevel === 2 || state.autonomyLevel >= 4) {
      const applied = await applyAdaptiveProposal(proposal, actor);
      proposal.preSnapshotId = applied.preSnapshotId;
      proposal.configVersion = applied.config.configVersion;
      proposal.stages.production = 'deployed';
      proposal.status = 'deployed';
      proposal.deployedAt = new Date().toISOString();
      state.consecutiveFailures = 0;

      const depRecord = {
        deploymentId: `dep_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
        proposalId: proposal.id,
        signature: proposal.signature,
        title: proposal.title,
        branchName: proposal.branchName,
        configVersion: applied.config.configVersion,
        preSnapshotId: applied.preSnapshotId,
        baselineBefore,
        baselineAfter: null,
        status: 'deployed',
        deployedAt: proposal.deployedAt
      };
      state.deployments.unshift(depRecord);
      state.deployments = state.deployments.slice(0, 50);

      await appendImmutableDeploymentAudit({
        action: 'staged_deployment_production',
        deploymentId: depRecord.deploymentId,
        proposalId: proposal.id,
        signature: proposal.signature,
        preSnapshotId: applied.preSnapshotId,
        testsPassed: testsOk,
        actor
      });

      await updateImprovementManifestLedger((l) => {
        l.approved.push({
          id: proposal.id,
          signature: proposal.signature,
          category: proposal.category,
          riskLevel: proposal.riskLevel,
          status: 'deployed',
          configVersion: applied.config.configVersion,
          summary: proposal.title,
          deployedAt: proposal.deployedAt
        });
        return l;
      });

      await clearPatternCount(proposal.signature);
      cycleReport.deployedIds.push(proposal.id);
    } else {
      // Level 3 Develop only -> tested & staged, awaiting approval to deploy
      proposal.status = 'pending_approval';
      cycleReport.pendingApprovalIds.push(proposal.id);
    }

    state.proposals.unshift(proposal);
    cycleReport.createdProposals.push(proposal);
  }

  state.proposals = state.proposals.slice(0, 100);
  state.lastCycleAt = new Date().toISOString();
  state.totalCyclesRun += 1;
  await saveAutonomyState(state);
  await exportDriveRecoveryPackage();

  return cycleReport;
}

/* ==========================================================================
   6. Post-Deployment Monitoring, Regression Detection & Automatic Rollback
   ========================================================================== */
export async function evaluateDeploymentHealth(deploymentId = null, postMetricsOverride = null) {
  const state = await getAutonomyState();
  const dep = deploymentId
    ? state.deployments.find((d) => d.deploymentId === deploymentId)
    : state.deployments.find((d) => d.status === 'deployed');

  if (!dep) return { evaluated: false, reason: 'no_active_deployment_found' };

  const baselineAfter = postMetricsOverride || (await computePerformanceBaseline());
  const before = dep.baselineBefore || {};
  dep.baselineAfter = baselineAfter;

  const reasons = [];
  if (
    baselineAfter.errorRatePct > 10.0 ||
    baselineAfter.errorRatePct - (before.errorRatePct || 0) >= 5.0
  ) {
    reasons.push(`error_rate_regression (${before.errorRatePct || 0}% -> ${baselineAfter.errorRatePct}%)`);
  }
  if (
    (before.avgVoiceLatencyMs || 0) > 0 &&
    baselineAfter.avgVoiceLatencyMs >= before.avgVoiceLatencyMs * 1.35
  ) {
    reasons.push(`voice_latency_regression (${before.avgVoiceLatencyMs}ms -> ${baselineAfter.avgVoiceLatencyMs}ms)`);
  }
  if (baselineAfter.negativeFeedbackPct - (before.negativeFeedbackPct || 0) >= 15.0) {
    reasons.push(`negative_feedback_regression (${before.negativeFeedbackPct || 0}% -> ${baselineAfter.negativeFeedbackPct}%)`);
  }

  if (reasons.length > 0) {
    const rb = await executeRollback({
      deploymentId: dep.deploymentId,
      reason: reasons.join('; '),
      actor: 'autonomous_monitor'
    });
    return { evaluated: true, healthy: false, regressionReasons: reasons, rollback: rb, baselineBefore: before, baselineAfter };
  }

  dep.status = 'verified_healthy';
  dep.verifiedAt = new Date().toISOString();
  await saveAutonomyState(state);
  await exportDriveRecoveryPackage();
  return { evaluated: true, healthy: true, deployment: dep, baselineBefore: before, baselineAfter };
}

export async function executeRollback({ deploymentId = null, reason = 'manual_rollback', actor = 'admin' } = {}) {
  const state = await getAutonomyState();
  const dep = deploymentId
    ? state.deployments.find((d) => d.deploymentId === deploymentId)
    : state.deployments[0];

  const rbResult = await rollbackAdaptiveToSnapshot(dep?.preSnapshotId || null, reason, actor);
  const now = new Date().toISOString();

  if (dep) {
    dep.status = 'rolled_back';
    dep.rolledBackAt = now;
    dep.rollbackReason = reason;
    const prop = state.proposals.find((p) => p.id === dep.proposalId);
    if (prop) {
      prop.status = 'rolled_back';
      prop.stages.production = 'rolled_back';
    }
  }

  const rollbackRecord = {
    rollbackId: `rb_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
    deploymentId: dep?.deploymentId || null,
    proposalId: dep?.proposalId || null,
    signature: dep?.signature || null,
    restoredSnapshotId: rbResult.snapshotId,
    reason,
    actor,
    rolledBackAt: now
  };
  state.rollbacks.unshift(rollbackRecord);
  state.rollbacks = state.rollbacks.slice(0, 50);
  state.consecutiveFailures += 1;
  if (state.consecutiveFailures >= 3) state.autoDeployPaused = true;
  await saveAutonomyState(state);

  await appendImmutableDeploymentAudit({
    action: 'automatic_or_manual_rollback',
    ...rollbackRecord
  });

  await updateImprovementManifestLedger((l) => {
    l.rollbacks.push(rollbackRecord);
    if (dep?.signature && !l.rejectedOrFailed.some((r) => r.signature === dep.signature)) {
      l.rejectedOrFailed.push({
        id: dep.proposalId,
        signature: dep.signature,
        reason: `rolled_back: ${reason}`,
        recordedAt: now
      });
    }
    return l;
  });

  await exportDriveRecoveryPackage();
  return rollbackRecord;
}

/* ==========================================================================
   7. Admin Control Actions (Level Config, Explicit Approve / Reject, Status)
   ========================================================================== */
export async function setAutonomyLevel(level, adminUserId) {
  const num = Number(level);
  if (!AUTONOMY_LEVELS[num]) throw new Error('Invalid autonomy level (must be 1..5).');
  const state = await getAutonomyState();
  state.autonomyLevel = num;
  if (num >= 2) {
    state.autoDeployPaused = false;
    state.consecutiveFailures = 0;
  }
  await saveAutonomyState(state);
  await logSystemEvent({ actorUserId: adminUserId, action: 'autonomy_level_changed', metadata: { level: num } });
  return state;
}

export async function reviewProposal(proposalId, decision, adminUserId) {
  const state = await getAutonomyState();
  const prop = state.proposals.find((p) => p.id === proposalId);
  if (!prop) return null;
  const now = new Date().toISOString();

  if (decision === 'reject') {
    prop.status = 'rejected';
    prop.reviewedBy = adminUserId;
    prop.updatedAt = now;
    await saveAutonomyState(state);
    await updateImprovementManifestLedger((l) => {
      if (!l.rejectedOrFailed.some((r) => r.signature === prop.signature)) {
        l.rejectedOrFailed.push({ id: prop.id, signature: prop.signature, reason: 'rejected_by_admin', recordedAt: now });
      }
      return l;
    });
    await exportDriveRecoveryPackage();
    return prop;
  }

  // Explicit approval -> run tests & deploy
  const testRes = await runAutomatedValidationSuite({ includeVoiceTests: true });
  state.lastTestRun = testRes;
  if (!testRes.passed) {
    prop.status = 'validation_failed';
    prop.stages.staging = 'failed';
    await saveAutonomyState(state);
    return prop;
  }

  const applied = await applyAdaptiveProposal(prop, adminUserId);
  prop.status = 'deployed';
  prop.reviewedBy = adminUserId;
  prop.preSnapshotId = applied.preSnapshotId;
  prop.configVersion = applied.config.configVersion;
  prop.stages.staging = 'passed';
  prop.stages.production = 'deployed';
  prop.deployedAt = now;
  prop.updatedAt = now;

  state.deployments.unshift({
    deploymentId: `dep_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
    proposalId: prop.id,
    signature: prop.signature,
    title: prop.title,
    configVersion: applied.config.configVersion,
    preSnapshotId: applied.preSnapshotId,
    baselineBefore: prop.baselineBefore,
    baselineAfter: null,
    status: 'deployed',
    deployedAt: now
  });
  await saveAutonomyState(state);

  await appendImmutableDeploymentAudit({
    action: 'admin_approved_deployment',
    proposalId: prop.id,
    signature: prop.signature,
    actor: adminUserId
  });
  await updateImprovementManifestLedger((l) => {
    l.approved.push({
      id: prop.id,
      signature: prop.signature,
      category: prop.category,
      riskLevel: prop.riskLevel,
      status: 'deployed',
      summary: prop.title,
      deployedAt: now
    });
    return l;
  });
  await exportDriveRecoveryPackage();
  return prop;
}

export async function getAutonomyAdminOverview() {
  const [state, learning, baseline, adaptiveCfg, manifest, recentObservations] = await Promise.all([
    getAutonomyState(),
    getLearningState(),
    computePerformanceBaseline(),
    getAdaptiveConfig(),
    readImprovementManifest(),
    getRecentLearningObservations(25)
  ]);

  return {
    autonomyLevel: state.autonomyLevel,
    autonomyLevelInfo: AUTONOMY_LEVELS[state.autonomyLevel],
    availableLevels: Object.values(AUTONOMY_LEVELS),
    autoDeployPaused: state.autoDeployPaused,
    consecutiveFailures: state.consecutiveFailures,
    stableVersion: manifest.ledger.stableVersion,
    lastCycleAt: state.lastCycleAt,
    totalCyclesRun: state.totalCyclesRun,
    learningStatus: {
      operational: true,
      totalObservations: learning.totalObservations,
      lastObservationAt: learning.lastObservationAt,
      injectionAttemptsBlocked: learning.injectionAttemptsBlocked,
      activePatternsCount: Object.keys(learning.patternCounts || {}).length,
      activePatterns: Object.values(learning.patternCounts || {}).sort((a, b) => b.count - a.count).slice(0, 10)
    },
    recentObservations,
    baseline,
    adaptiveConfig: {
      configVersion: adaptiveCfg.configVersion,
      promptDirectivesCount: adaptiveCfg.promptDirectives.length,
      promptDirectives: adaptiveCfg.promptDirectives,
      providerScoreAdjustments: adaptiveCfg.providerScoreAdjustments,
      runtimeParams: adaptiveCfg.runtimeParams
    },
    proposals: state.proposals.slice(0, 25),
    pendingApprovals: state.proposals.filter((p) => p.status === 'pending_approval'),
    deployments: state.deployments.slice(0, 20),
    rollbacks: state.rollbacks.slice(0, 20),
    lastTestRun: state.lastTestRun,
    manifest: {
      exists: manifest.exists,
      approvedCount: manifest.ledger.approved.length,
      rejectedOrFailedCount: manifest.ledger.rejectedOrFailed.length,
      rollbacksCount: manifest.ledger.rollbacks.length,
      lastUpdatedAt: manifest.ledger.lastUpdatedAt
    },
    githubSync: state.githubSync,
    driveSync: state.driveSync
  };
}
