/**
 * DeutschMeister AI 2.0 — Persistent Multi-User Storage & Structured Logging Engine
 *
 * Implements:
 * - Structured Tutor/Logs/ hierarchy:
 *   Logs/
 *     System/
 *     AI_Providers/
 *     Errors/
 *     Performance/
 *     Improvements/
 *     Users/
 *       <User_ID>/
 *         Profile/
 *         Conversations/
 *         Session_Reports/
 *         Learning_History/
 *         Mistakes/
 *         Vocabulary/
 *         Recommendations/
 *         Backups/
 * - Strict per-user isolation on every read/write/export/backup
 * - Zero credential leakage in logs (redacts API keys, tokens, password hashes)
 * - Serverless-safe fallback (/tmp/deutschmeister-tutor-2) when deployed on read-only cloud FS
 * - Synchronizable backup & restore snapshots
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

let activeBaseDir = '';

const REDACT_KEYS = /api[_-]?key|secret|token|password|authorization|cookie|hash|salt/i;

export function sanitizeForLog(value) {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') {
    return value
      .replace(/(AIza[0-9A-Za-z\-_]{20,}|sk-[0-9A-Za-z\-_]{16,}|Bearer\s+[0-9A-Za-z\-_.]+)/gi, '[REDACTED]')
      .slice(0, 4000);
  }
  if (Array.isArray(value)) return value.map((item) => sanitizeForLog(item));
  if (typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = REDACT_KEYS.test(k) ? '[REDACTED]' : sanitizeForLog(v);
    }
    return out;
  }
  return value;
}

export function resolveBaseDir(customDir = '') {
  if (customDir) return path.resolve(customDir);
  if (process.env.TUTOR_DATA_DIR) return path.resolve(process.env.TUTOR_DATA_DIR);
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    return path.join(os.tmpdir(), 'deutschmeister-tutor-2');
  }
  return PROJECT_ROOT;
}

export function getStoragePaths(customDir = '') {
  const base = resolveBaseDir(customDir || activeBaseDir);
  const logsRoot = path.join(base, 'Logs');
  const dbRoot = path.join(base, 'data', 'v2');
  return {
    base,
    logsRoot,
    dbRoot,
    systemLogs: path.join(logsRoot, 'System'),
    providerLogs: path.join(logsRoot, 'AI_Providers'),
    errorLogs: path.join(logsRoot, 'Errors'),
    perfLogs: path.join(logsRoot, 'Performance'),
    improvementLogs: path.join(logsRoot, 'Improvements'),
    usersLogsRoot: path.join(logsRoot, 'Users'),
    usersDbFile: path.join(dbRoot, 'users.json'),
    sessionsDbFile: path.join(dbRoot, 'sessions.json'),
    resetTokensFile: path.join(dbRoot, 'reset-tokens.json'),
    providersFile: path.join(dbRoot, 'providers.json'),
    providerUsageFile: path.join(dbRoot, 'provider-usage.json'),
    userUsageFile: path.join(dbRoot, 'user-usage.json'),
    policiesFile: path.join(dbRoot, 'policies.json'),
    improvementsFile: path.join(dbRoot, 'improvements.json')
  };
}

export function getUserLogDirs(userId, customDir = '') {
  const safeId = String(userId || '').replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeId) throw new Error('Invalid userId for storage isolation');
  const { usersLogsRoot } = getStoragePaths(customDir);
  const root = path.join(usersLogsRoot, safeId);
  return {
    root,
    profile: path.join(root, 'Profile'),
    conversations: path.join(root, 'Conversations'),
    sessionReports: path.join(root, 'Session_Reports'),
    learningHistory: path.join(root, 'Learning_History'),
    mistakes: path.join(root, 'Mistakes'),
    vocabulary: path.join(root, 'Vocabulary'),
    recommendations: path.join(root, 'Recommendations'),
    backups: path.join(root, 'Backups')
  };
}

let pgPoolPromise = null;
let pgSchemaReady = false;

function getPostgresUrl() {
  if (activeBaseDir) return '';
  return process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.POSTGRES_PRISMA_URL || '';
}

function toStorageKey(filePath) {
  const base = resolveBaseDir(activeBaseDir);
  const rel = path.relative(base, filePath).replace(/\\/g, '/');
  return rel.startsWith('..') ? filePath.replace(/\\/g, '/') : rel;
}

async function getPgPool() {
  const url = getPostgresUrl();
  if (!url) return null;
  if (!pgPoolPromise) {
    pgPoolPromise = (async () => {
      const mod = await import('pg');
      const Pool = mod.Pool || mod.default?.Pool;
      const isLocal = /localhost|127\.0\.0\.1/i.test(url);
      const pool = new Pool({
        connectionString: url,
        max: 5,
        idleTimeoutMillis: 15000,
        connectionTimeoutMillis: 8000,
        ...(isLocal ? {} : { ssl: { rejectUnauthorized: false } })
      });
      return pool;
    })().catch((err) => {
      pgPoolPromise = null;
      throw err;
    });
  }
  const pool = await pgPoolPromise;
  if (!pgSchemaReady) {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS tutor_kv_store (
        key TEXT PRIMARY KEY,
        value JSONB NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS tutor_event_logs (
        id BIGSERIAL PRIMARY KEY,
        bucket TEXT NOT NULL,
        payload JSONB NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_tutor_event_logs_bucket_id ON tutor_event_logs (bucket, id DESC);
    `);
    pgSchemaReady = true;
  }
  return pool;
}

async function readJsonFile(filePath, fallback) {
  const pool = await getPgPool();
  if (pool) {
    const key = toStorageKey(filePath);
    const res = await pool.query('SELECT value FROM tutor_kv_store WHERE key = $1', [key]);
    if (res.rows.length > 0) return res.rows[0].value;
    return typeof fallback === 'function' ? fallback() : JSON.parse(JSON.stringify(fallback));
  }
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    return JSON.parse(raw);
  } catch {
    return typeof fallback === 'function' ? fallback() : JSON.parse(JSON.stringify(fallback));
  }
}

async function writeJsonAtomic(filePath, data) {
  const pool = await getPgPool();
  if (pool) {
    const key = toStorageKey(filePath);
    await pool.query(
      `INSERT INTO tutor_kv_store (key, value, updated_at)
       VALUES ($1, $2::jsonb, NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      [key, JSON.stringify(data)]
    );
    return;
  }
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const payload = JSON.stringify(data, null, 2);
  const tmp = `${filePath}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  await fs.writeFile(tmp, payload, 'utf8');
  try {
    await fs.rename(tmp, filePath);
  } catch (err) {
    if (err && (err.code === 'EPERM' || err.code === 'EBUSY' || err.code === 'EACCES')) {
      await fs.writeFile(filePath, payload, 'utf8');
      await fs.unlink(tmp).catch(() => {});
    } else {
      await fs.unlink(tmp).catch(() => {});
      throw err;
    }
  }
}

async function appendJsonl(filePath, record) {
  const safe = sanitizeForLog({
    timestamp: new Date().toISOString(),
    version: '2.0.0',
    ...record
  });
  const pool = await getPgPool();
  if (pool) {
    const bucket = toStorageKey(path.dirname(filePath));
    await pool.query('INSERT INTO tutor_event_logs (bucket, payload) VALUES ($1, $2::jsonb)', [bucket, JSON.stringify(safe)]);
    return;
  }
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.appendFile(filePath, `${JSON.stringify(safe)}\n`, 'utf8');
}

export function setActiveStorageDir(dir) {
  activeBaseDir = dir ? path.resolve(dir) : '';
}

const initInFlightByBase = new Map();

export async function ensureStorageInitialized(options = {}) {
  if (options.baseDir) setActiveStorageDir(options.baseDir);
  const p = getStoragePaths(options.baseDir);
  if (initInFlightByBase.has(p.base)) {
    return initInFlightByBase.get(p.base);
  }
  const job = (async () => {
    await Promise.all([
      fs.mkdir(p.systemLogs, { recursive: true }),
      fs.mkdir(p.providerLogs, { recursive: true }),
      fs.mkdir(p.errorLogs, { recursive: true }),
      fs.mkdir(p.perfLogs, { recursive: true }),
      fs.mkdir(p.improvementLogs, { recursive: true }),
      fs.mkdir(p.usersLogsRoot, { recursive: true }),
      fs.mkdir(p.dbRoot, { recursive: true })
    ]);

    const policies = await readJsonFile(p.policiesFile, null);
    if (!policies) {
      await writeJsonAtomic(p.policiesFile, {
        conversationRetentionDays: 365,
        errorLogRetentionDays: 90,
        autoBackupEnabled: true,
        registrationMode: 'admin_only', // Controlled by administrator by default
        updatedAt: new Date().toISOString()
      });
    }
  })().finally(() => {
    initInFlightByBase.delete(p.base);
  });
  initInFlightByBase.set(p.base, job);
  return job;
}

export async function ensureUserDirs(userId) {
  const dirs = getUserLogDirs(userId);
  await Promise.all(Object.values(dirs).map((d) => fs.mkdir(d, { recursive: true })));
  return dirs;
}

/* ==========================================================================
   Core Entity Persistence (Users, Sessions, Reset Tokens, Policies)
   ========================================================================== */
export async function getAllUsers() {
  const p = getStoragePaths();
  return readJsonFile(p.usersDbFile, []);
}

export async function saveAllUsers(users) {
  const p = getStoragePaths();
  await writeJsonAtomic(p.usersDbFile, users);
}

export async function getAllSessions() {
  const p = getStoragePaths();
  return readJsonFile(p.sessionsDbFile, []);
}

export async function saveAllSessions(sessions) {
  const p = getStoragePaths();
  await writeJsonAtomic(p.sessionsDbFile, sessions);
}

export async function getResetTokens() {
  const p = getStoragePaths();
  return readJsonFile(p.resetTokensFile, []);
}

export async function saveResetTokens(tokens) {
  const p = getStoragePaths();
  await writeJsonAtomic(p.resetTokensFile, tokens);
}

export async function getPolicies() {
  const p = getStoragePaths();
  return readJsonFile(p.policiesFile, {
    conversationRetentionDays: 365,
    errorLogRetentionDays: 90,
    autoBackupEnabled: true,
    registrationMode: 'admin_only',
    updatedAt: new Date().toISOString()
  });
}

export async function updatePolicies(patch) {
  const p = getStoragePaths();
  const current = await getPolicies();
  const next = {
    ...current,
    ...(typeof patch.conversationRetentionDays === 'number' ? { conversationRetentionDays: Math.max(7, Math.min(3650, patch.conversationRetentionDays)) } : {}),
    ...(typeof patch.errorLogRetentionDays === 'number' ? { errorLogRetentionDays: Math.max(7, Math.min(365, patch.errorLogRetentionDays)) } : {}),
    ...(typeof patch.autoBackupEnabled === 'boolean' ? { autoBackupEnabled: patch.autoBackupEnabled } : {}),
    ...(patch.registrationMode === 'admin_only' || patch.registrationMode === 'open' ? { registrationMode: patch.registrationMode } : {}),
    updatedAt: new Date().toISOString()
  };
  await writeJsonAtomic(p.policiesFile, next);
  await logSystemEvent({ action: 'policies_updated', metadata: next });
  return next;
}

/* ==========================================================================
   Per-User Isolated Records (Profile, Memory, Conversations, Reports, Mistakes, Vocab, Recs)
   ========================================================================== */
export async function readUserRecord(userId, folderKey, filename, fallback) {
  const dirs = getUserLogDirs(userId);
  const filePath = path.join(dirs[folderKey], filename);
  return readJsonFile(filePath, fallback);
}

export async function writeUserRecord(userId, folderKey, filename, data) {
  const dirs = await ensureUserDirs(userId);
  const filePath = path.join(dirs[folderKey], filename);
  await writeJsonAtomic(filePath, data);
  return filePath;
}

export async function listUserRecords(userId, folderKey, limit = 50) {
  const dirs = getUserLogDirs(userId);
  const dirPath = dirs[folderKey];
  const pool = await getPgPool();
  if (pool) {
    const prefix = `${toStorageKey(dirPath)}/`;
    const res = await pool.query(
      'SELECT value FROM tutor_kv_store WHERE key LIKE $1 ORDER BY key DESC LIMIT $2',
      [`${prefix}%`, Math.max(1, Math.min(200, limit))]
    );
    return res.rows.map((r) => r.value).filter(Boolean);
  }
  try {
    const entries = await fs.readdir(dirPath);
    const jsonFiles = entries.filter((f) => f.endsWith('.json')).sort().reverse().slice(0, limit);
    const items = await Promise.all(
      jsonFiles.map((f) => readJsonFile(path.join(dirPath, f), null))
    );
    return items.filter(Boolean);
  } catch {
    return [];
  }
}

export async function createUserBackup(userId) {
  const dirs = await ensureUserDirs(userId);
  const profile = await readUserRecord(userId, 'profile', 'profile.json', {});
  const memory = await readUserRecord(userId, 'profile', 'memory.json', {});
  const mistakes = await readUserRecord(userId, 'mistakes', 'mistakes.json', []);
  const vocabulary = await readUserRecord(userId, 'vocabulary', 'vocabulary.json', []);
  const recommendations = await readUserRecord(userId, 'recommendations', 'recommendations.json', []);
  const learningHistory = await readUserRecord(userId, 'learningHistory', 'history.json', []);
  const reports = await listUserRecords(userId, 'sessionReports', 100);
  const conversations = await listUserRecords(userId, 'conversations', 100);

  const snapshot = {
    schemaVersion: '2.0.0',
    backupId: `bkp_${Date.now()}`,
    userId,
    exportedAt: new Date().toISOString(),
    profile,
    memory,
    mistakes,
    vocabulary,
    recommendations,
    learningHistory,
    reports,
    conversations
  };

  const filename = `${new Date().toISOString().replace(/[:.]/g, '-')}_${snapshot.backupId}.json`;
  const savedPath = path.join(dirs.backups, filename);
  await writeJsonAtomic(savedPath, snapshot);
  return { backupId: snapshot.backupId, filename, snapshot };
}

/* ==========================================================================
   Structured System, AI Provider, Error, Performance & Improvement Logs
   ========================================================================== */
export async function logSystemEvent(event) {
  const p = getStoragePaths();
  const day = new Date().toISOString().slice(0, 10);
  await appendJsonl(path.join(p.systemLogs, `audit-${day}.jsonl`), event);
}

export async function logProviderEvent(event) {
  const p = getStoragePaths();
  const day = new Date().toISOString().slice(0, 10);
  await appendJsonl(path.join(p.providerLogs, `providers-${day}.jsonl`), event);
}

export async function logErrorEvent(event) {
  const p = getStoragePaths();
  const day = new Date().toISOString().slice(0, 10);
  await appendJsonl(path.join(p.errorLogs, `errors-${day}.jsonl`), event);
}

export async function logPerformanceEvent(event) {
  const p = getStoragePaths();
  const day = new Date().toISOString().slice(0, 10);
  await appendJsonl(path.join(p.perfLogs, `perf-${day}.jsonl`), event);
}

export async function getImprovements() {
  const p = getStoragePaths();
  return readJsonFile(p.improvementsFile, []);
}

export async function recordImprovement(item) {
  const p = getStoragePaths();
  const list = await getImprovements();
  const entry = {
    id: `imp_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
    version: list.length + 1,
    scope: item.scope || 'user_preference',
    userId: item.userId || null,
    issueSummary: String(item.issueSummary || ''),
    rootCause: String(item.rootCause || ''),
    proposedChange: String(item.proposedChange || ''),
    validationStatus: item.validationStatus || 'pending_review',
    reviewedBy: item.reviewedBy || null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  list.unshift(entry);
  await writeJsonAtomic(p.improvementsFile, list.slice(0, 200));
  const day = new Date().toISOString().slice(0, 10);
  await appendJsonl(path.join(p.improvementLogs, `improvements-${day}.jsonl`), entry);
  return entry;
}

export async function updateImprovementStatus(id, status, adminUserId) {
  const p = getStoragePaths();
  const list = await getImprovements();
  const idx = list.findIndex((i) => i.id === id);
  if (idx === -1) return null;
  list[idx] = {
    ...list[idx],
    validationStatus: status,
    reviewedBy: adminUserId,
    updatedAt: new Date().toISOString()
  };
  await writeJsonAtomic(p.improvementsFile, list);
  await logSystemEvent({ actorUserId: adminUserId, action: 'improvement_reviewed', targetId: id, metadata: { status } });
  return list[idx];
}

export async function readRecentJsonl(dirPath, limit = 50) {
  const pool = await getPgPool();
  if (pool) {
    const bucket = toStorageKey(dirPath);
    const res = await pool.query(
      'SELECT payload FROM tutor_event_logs WHERE bucket = $1 ORDER BY id DESC LIMIT $2',
      [bucket, Math.max(1, Math.min(200, limit))]
    );
    return res.rows.map((r) => r.payload).filter(Boolean);
  }
  try {
    const files = (await fs.readdir(dirPath)).filter((f) => f.endsWith('.jsonl')).sort().reverse();
    const rows = [];
    for (const f of files) {
      const text = await fs.readFile(path.join(dirPath, f), 'utf8');
      const lines = text.trim().split('\n').filter(Boolean).reverse();
      for (const line of lines) {
        try {
          rows.push(JSON.parse(line));
          if (rows.length >= limit) return rows;
        } catch {
          // skip malformed line
        }
      }
    }
    return rows;
  } catch {
    return [];
  }
}

export async function getProviderConfigsRaw() {
  const p = getStoragePaths();
  return readJsonFile(p.providersFile, null);
}

export async function saveProviderConfigsRaw(configs) {
  const p = getStoragePaths();
  await writeJsonAtomic(p.providersFile, configs);
}

/* ==========================================================================
   PERSISTENT PER-PROVIDER AI USAGE & PER-USER QUOTA CONTROLS
   ========================================================================== */
function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

export async function getProviderUsageMap() {
  const p = getStoragePaths();
  const raw = await readJsonFile(p.providerUsageFile, {});
  return raw && typeof raw === 'object' ? raw : {};
}

export async function recordPersistentProviderUsage(
  providerId,
  { ok = true, latencyMs = 0, estTokens = 300, estCostUsd = 0, lastStatus = '', lastError = '' } = {}
) {
  if (!providerId) return null;
  const p = getStoragePaths();
  const map = await getProviderUsageMap();
  const today = todayKey();
  const prev = map[providerId] || {
    calls: 0,
    todayCalls: 0,
    successes: 0,
    errors: 0,
    totalTokens: 0,
    todayTokens: 0,
    avgLatencyMs: 0,
    estimatedCostUsd: 0,
    usageDate: today,
    lastStatus: 'untested',
    lastError: '',
    lastUsedAt: null
  };
  const sameDay = prev.usageDate === today;
  const nextCalls = (prev.calls || 0) + 1;
  const nextTodayCalls = (sameDay ? prev.todayCalls || 0 : 0) + 1;
  const tokens = Math.max(0, Math.round(Number(estTokens) || 0));
  const nextTotalTokens = (prev.totalTokens || 0) + (ok ? tokens : 0);
  const nextTodayTokens = (sameDay ? prev.todayTokens || 0 : 0) + (ok ? tokens : 0);
  const nextAvgLatency =
    ok && latencyMs > 0
      ? prev.avgLatencyMs > 0
        ? Math.round(prev.avgLatencyMs * 0.7 + latencyMs * 0.3)
        : Math.round(latencyMs)
      : prev.avgLatencyMs || 0;

  map[providerId] = {
    calls: nextCalls,
    todayCalls: nextTodayCalls,
    successes: (prev.successes || 0) + (ok ? 1 : 0),
    errors: (prev.errors || 0) + (ok ? 0 : 1),
    totalTokens: nextTotalTokens,
    todayTokens: nextTodayTokens,
    avgLatencyMs: nextAvgLatency,
    estimatedCostUsd: Number(((prev.estimatedCostUsd || 0) + (ok ? Number(estCostUsd) || 0 : 0)).toFixed(6)),
    usageDate: today,
    lastStatus: lastStatus || (ok ? 'healthy' : 'error'),
    lastError: ok ? '' : String(lastError || '').slice(0, 200),
    lastUsedAt: new Date().toISOString()
  };
  await writeJsonAtomic(p.providerUsageFile, map);
  return map[providerId];
}

export async function resetProviderUsage(adminUserId = null) {
  const p = getStoragePaths();
  await writeJsonAtomic(p.providerUsageFile, {});
  if (adminUserId) {
    await logSystemEvent({ actorUserId: adminUserId, action: 'provider_usage_reset' });
  }
}

function defaultUserUsage(today) {
  return {
    aiEnabled: true,
    dailyAiCallsLimit: 100,
    dailyTokensLimit: 150000,
    todayCalls: 0,
    todayTokens: 0,
    totalCalls: 0,
    totalTokens: 0,
    usageDate: today,
    byProvider: {},
    lastAiCallAt: null
  };
}

function normalizeUserUsage(entry) {
  const today = todayKey();
  const base = defaultUserUsage(today);
  const merged = { ...base, ...(entry || {}) };
  if (merged.usageDate !== today) {
    merged.todayCalls = 0;
    merged.todayTokens = 0;
    merged.usageDate = today;
  }
  return merged;
}

export async function getUserUsageMap() {
  const p = getStoragePaths();
  const raw = await readJsonFile(p.userUsageFile, {});
  const out = {};
  if (raw && typeof raw === 'object') {
    for (const [uid, entry] of Object.entries(raw)) {
      out[uid] = normalizeUserUsage(entry);
    }
  }
  return out;
}

export async function getUserUsageRecord(userId) {
  const map = await getUserUsageMap();
  return normalizeUserUsage(map[userId]);
}

export async function checkUserAiQuota(userId) {
  if (!userId) return { allowed: true, usage: defaultUserUsage(todayKey()) };
  const u = await getUserUsageRecord(userId);
  if (u.aiEnabled === false) {
    return {
      allowed: false,
      status: 403,
      error: 'Die KI-Nutzung für dein Konto wurde vom Administrator pausiert.',
      usage: u
    };
  }
  if (u.dailyAiCallsLimit > 0 && u.todayCalls >= u.dailyAiCallsLimit) {
    return {
      allowed: false,
      status: 429,
      error: `Tageslimit erreicht (${u.todayCalls} / ${u.dailyAiCallsLimit} KI-Anfragen heute). Bitte morgen erneut versuchen oder den Administrator kontaktieren.`,
      usage: u
    };
  }
  if (u.dailyTokensLimit > 0 && u.todayTokens >= u.dailyTokensLimit) {
    return {
      allowed: false,
      status: 429,
      error: `Tägliches Token-Kontingent erreicht (${u.todayTokens} / ${u.dailyTokensLimit} Tokens heute).`,
      usage: u
    };
  }
  return { allowed: true, usage: u };
}

export async function recordUserAiUsage(userId, { calls = 1, tokens = 300, providerId = '' } = {}) {
  if (!userId) return null;
  const p = getStoragePaths();
  const map = await getUserUsageMap();
  const cur = normalizeUserUsage(map[userId]);
  const addCalls = Math.max(0, Math.round(Number(calls) || 1));
  const addTokens = Math.max(0, Math.round(Number(tokens) || 0));
  const byProvider = { ...(cur.byProvider || {}) };
  if (providerId) {
    byProvider[providerId] = (byProvider[providerId] || 0) + addCalls;
  }
  map[userId] = {
    ...cur,
    todayCalls: cur.todayCalls + addCalls,
    todayTokens: cur.todayTokens + addTokens,
    totalCalls: cur.totalCalls + addCalls,
    totalTokens: cur.totalTokens + addTokens,
    byProvider,
    lastAiCallAt: new Date().toISOString()
  };
  await writeJsonAtomic(p.userUsageFile, map);
  return map[userId];
}

export async function updateUserUsageLimits(userId, patch = {}, adminUserId = null) {
  if (!userId) return null;
  const p = getStoragePaths();
  const map = await getUserUsageMap();
  const cur = normalizeUserUsage(map[userId]);
  const next = {
    ...cur,
    ...(typeof patch.aiEnabled === 'boolean' ? { aiEnabled: patch.aiEnabled } : {}),
    ...(patch.dailyAiCallsLimit !== undefined
      ? { dailyAiCallsLimit: Math.max(0, Math.min(100000, Number(patch.dailyAiCallsLimit) || 0)) }
      : {}),
    ...(patch.dailyTokensLimit !== undefined
      ? { dailyTokensLimit: Math.max(0, Math.min(50000000, Number(patch.dailyTokensLimit) || 0)) }
      : {}),
    ...(patch.resetToday ? { todayCalls: 0, todayTokens: 0, usageDate: todayKey() } : {})
  };
  map[userId] = next;
  await writeJsonAtomic(p.userUsageFile, map);
  if (adminUserId) {
    await logSystemEvent({
      actorUserId: adminUserId,
      action: 'user_usage_limits_updated',
      targetId: userId,
      metadata: {
        aiEnabled: next.aiEnabled,
        dailyAiCallsLimit: next.dailyAiCallsLimit,
        dailyTokensLimit: next.dailyTokensLimit,
        resetToday: Boolean(patch.resetToday)
      }
    });
  }
  return next;
}
