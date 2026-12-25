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
  const tmp = `${filePath}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(data, null, 2), 'utf8');
  await fs.rename(tmp, filePath);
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

export async function ensureStorageInitialized(options = {}) {
  if (options.baseDir) setActiveStorageDir(options.baseDir);
  const p = getStoragePaths(options.baseDir);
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
