/**
 * DeutschMeister AI 2.0 — Authentication, RBAC & Session Management
 * Zero hardcoded credentials · scrypt password hashing · timingSafeEqual · HttpOnly session cookies
 */
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  ensureStorageInitialized,
  ensureUserDirs,
  getAllSessions,
  getAllUsers,
  getPolicies,
  getResetTokens,
  getStoragePaths,
  logSystemEvent,
  saveAllSessions,
  saveAllUsers,
  saveResetTokens,
  writeUserRecord
} from './storage.js';

const SESSION_COOKIE = 'dm_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const RESET_TOKEN_TTL_MS = 30 * 60 * 1000; // 30 minutes
const VALID_LEVELS = new Set(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']);

export const ALL_APP_TABS = [
  'dashboard',
  'tutor',
  'modules',
  'srs',
  'translator',
  'assessment',
  'settings'
];

export const TAB_METADATA = [
  { id: 'dashboard', label: 'Dashboard', group: 'Lernen', description: 'Lernübersicht, Ziele & Empfehlungen' },
  { id: 'tutor', label: 'Live-Sprachtutor', group: 'Lernen', description: 'Echtzeit-Sprachgespräch & Chat mit Clara' },
  { id: 'modules', label: 'Lernmodule', group: 'Lernen', description: '10 interaktive DaF-Module (A1–C2)' },
  { id: 'srs', label: 'Wortschatz (SRS)', group: 'Lernen', description: 'SM-2 Karteikarten & eigene Vokabelliste' },
  { id: 'translator', label: 'Übersetzer & Hilfe', group: 'Praxis & Prüfung', description: 'DE/AR/EN Kontext-Übersetzer & Sprachhilfe' },
  { id: 'assessment', label: 'Prüfung & Statistik', group: 'Praxis & Prüfung', description: 'Goethe/telc/ÖSD-Tests, Analytik & Berichte' },
  { id: 'settings', label: 'Profil & Einstellungen', group: 'Konto & System', description: 'Persönliche Einstellungen, Design & Gedächtnis' }
];

export const DEFAULT_USER_TABS = [...ALL_APP_TABS];

export const TAB_PRESETS = {
  full: [...ALL_APP_TABS],
  core_study: ['dashboard', 'modules', 'srs', 'settings'],
  exam_focus: ['dashboard', 'modules', 'srs', 'assessment', 'settings'],
  live_tutor: ['dashboard', 'tutor', 'translator', 'srs', 'settings']
};

export const DEFAULT_USER_PREFERENCES = {
  theme: 'light',
  fontScale: 'normal',
  reducedMotion: false,
  speechRate: 0.95,
  dailyGoalMinutes: 15,
  correctionMode: 'immediate'
};

export function normalizeAllowedTabs(rawTabs, role = 'learner') {
  if (role === 'admin') return [...ALL_APP_TABS];
  if (!Array.isArray(rawTabs)) return [...DEFAULT_USER_TABS];
  const validSet = new Set(ALL_APP_TABS);
  const filtered = [];
  for (const t of rawTabs) {
    const clean = String(t || '').trim().toLowerCase();
    if (validSet.has(clean) && !filtered.includes(clean)) filtered.push(clean);
  }
  return filtered;
}

export function userHasTabAccess(user, tabId) {
  if (!user) return false;
  if (user.role === 'admin') return true;
  const allowed = normalizeAllowedTabs(user.allowedTabs, user.role);
  return allowed.includes(String(tabId || '').trim().toLowerCase());
}

export function normalizePreferences(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    theme: src.theme === 'dark' ? 'dark' : 'light',
    fontScale: ['normal', 'large', 'xlarge'].includes(src.fontScale) ? src.fontScale : 'normal',
    reducedMotion: Boolean(src.reducedMotion),
    speechRate: Number.isFinite(Number(src.speechRate))
      ? Math.max(0.7, Math.min(1.25, Number(Number(src.speechRate).toFixed(2))))
      : 0.95,
    dailyGoalMinutes: Number.isFinite(Number(src.dailyGoalMinutes))
      ? Math.max(5, Math.min(120, Math.round(Number(src.dailyGoalMinutes))))
      : 15,
    correctionMode: src.correctionMode === 'end' ? 'end' : 'immediate'
  };
}

let cachedSigningSecret = '';

async function getSigningSecret(env = process.env) {
  if (env.SESSION_SECRET && String(env.SESSION_SECRET).trim().length >= 16) {
    return String(env.SESSION_SECRET).trim();
  }
  if (cachedSigningSecret) return cachedSigningSecret;
  const { dbRoot } = getStoragePaths();
  const keyFile = path.join(dbRoot, '.session-key');
  try {
    const existing = (await fs.readFile(keyFile, 'utf8')).trim();
    if (existing.length >= 32) {
      cachedSigningSecret = existing;
      return existing;
    }
  } catch {
    // generate once
  }
  cachedSigningSecret = crypto.randomBytes(32).toString('hex');
  try {
    await fs.mkdir(dbRoot, { recursive: true });
    await fs.writeFile(keyFile, cachedSigningSecret, { encoding: 'utf8', mode: 0o600 });
  } catch {
    // read-only fallback
  }
  return cachedSigningSecret;
}

export function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const pwd = String(password || '');
  if (pwd.length < 8) {
    throw new Error('Passwort muss mindestens 8 Zeichen lang sein.');
  }
  const derived = crypto.scryptSync(pwd, salt, 64).toString('hex');
  return { hash: derived, salt };
}

export function verifyPassword(password, salt, expectedHash) {
  try {
    const derived = crypto.scryptSync(String(password || ''), String(salt || ''), 64);
    const expected = Buffer.from(String(expectedHash || ''), 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function sha256(str) {
  return crypto.createHash('sha256').update(String(str)).digest('hex');
}

export function sanitizeUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    email: user.email,
    username: user.username,
    preferredName: user.preferredName || '',
    role: user.role,
    active: Boolean(user.active),
    cefrLevel: user.cefrLevel || 'B1',
    helpLang: user.helpLang || 'de',
    learningGoal: user.learningGoal || '',
    allowedTabs: normalizeAllowedTabs(user.allowedTabs, user.role),
    preferences: normalizePreferences(user.preferences),
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
    lastLoginAt: user.lastLoginAt || null
  };
}

export function parseCookies(cookieHeader = '') {
  const out = {};
  for (const part of String(cookieHeader || '').split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

export function buildSessionCookieHeader(token, { secure = false, clear = false } = {}) {
  const attrs = [
    `${SESSION_COOKIE}=${clear ? '' : encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    clear ? 'Max-Age=0' : `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`
  ];
  if (secure) attrs.push('Secure');
  return attrs.join('; ');
}

export async function getAuthStatus() {
  await ensureStorageInitialized();
  const users = await getAllUsers();
  const policies = await getPolicies();
  return {
    needsAdminSetup: users.length === 0,
    registrationMode: policies.registrationMode || 'admin_only',
    totalUsers: users.length
  };
}

export async function setupInitialAdmin({ email, username, name = '', preferredName = '', password, bootstrapToken = '' }, env = process.env) {
  await ensureStorageInitialized();
  const users = await getAllUsers();
  if (users.length > 0) {
    return { status: 409, error: 'Administrator wurde bereits eingerichtet. Bitte melde dich an.' };
  }
  const requiredToken = String(env.ADMIN_BOOTSTRAP_TOKEN || '').trim();
  if (requiredToken && String(bootstrapToken || '').trim() !== requiredToken) {
    return { status: 403, error: 'Ungültiger ADMIN_BOOTSTRAP_TOKEN für die Ersteinrichtung.' };
  }
  const effectiveUser = String(username || name || '').trim();
  return createUserRecord({
    email,
    username: effectiveUser,
    preferredName: preferredName || effectiveUser,
    password,
    role: 'admin',
    cefrLevel: 'B2',
    actorUserId: 'system_bootstrap'
  });
}

export async function createUserRecord({
  email,
  username,
  name = '',
  preferredName = '',
  password,
  role = 'learner',
  cefrLevel = 'B1',
  helpLang = 'de',
  learningGoal = 'Flüssig im Alltag und Beruf auf Deutsch kommunizieren',
  actorUserId = null
}) {
  await ensureStorageInitialized();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanUser = String(username || name || '').trim();
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { status: 400, error: 'Bitte gib eine gültige E-Mail-Adresse an.' };
  }
  if (!cleanUser || cleanUser.length < 2) {
    return { status: 400, error: 'Benutzername muss mindestens 2 Zeichen lang sein.' };
  }
  if (!password || String(password).length < 8) {
    return { status: 400, error: 'Passwort muss mindestens 8 Zeichen lang sein.' };
  }

  const users = await getAllUsers();
  if (users.some((u) => u.email === cleanEmail || u.username.toLowerCase() === cleanUser.toLowerCase())) {
    return { status: 409, error: 'E-Mail oder Benutzername existiert bereits.' };
  }

  const { hash, salt } = hashPassword(password);
  const now = new Date().toISOString();
  const id = `usr_${crypto.randomBytes(6).toString('hex')}`;
  const normalizedRole = role === 'admin' ? 'admin' : 'learner';
  const user = {
    id,
    email: cleanEmail,
    username: cleanUser,
    preferredName: String(preferredName || '').trim(),
    passwordHash: hash,
    passwordSalt: salt,
    role: normalizedRole,
    active: true,
    cefrLevel: VALID_LEVELS.has(cefrLevel) ? cefrLevel : 'B1',
    helpLang: ['de', 'en', 'ar'].includes(helpLang) ? helpLang : 'de',
    learningGoal: String(learningGoal || '').trim(),
    allowedTabs: normalizeAllowedTabs(undefined, normalizedRole),
    preferences: { ...DEFAULT_USER_PREFERENCES },
    createdAt: now,
    updatedAt: now,
    lastLoginAt: null
  };

  users.push(user);
  await saveAllUsers(users);
  await ensureUserDirs(id);
  await writeUserRecord(id, 'profile', 'profile.json', sanitizeUser(user));
  await logSystemEvent({
    actorUserId: actorUserId || id,
    action: 'user_created',
    targetType: 'user',
    targetId: id,
    metadata: { role: user.role, cefrLevel: user.cefrLevel }
  });

  return { status: 201, user: sanitizeUser(user) };
}

export async function createSessionForUser(userId, { userAgent = '', ipAddress = '' } = {}, env = process.env) {
  const secret = await getSigningSecret(env);
  const rawToken = crypto.randomBytes(24).toString('hex');
  const sig = crypto.createHmac('sha256', secret).update(rawToken).digest('hex');
  const signedToken = `${rawToken}.${sig}`;
  const tokenHash = sha256(signedToken);
  const now = Date.now();

  const sessions = await getAllSessions();
  const activeSessions = sessions.filter((s) => !s.revokedAt && new Date(s.expiresAt).getTime() > now);
  activeSessions.push({
    id: `ses_${crypto.randomBytes(6).toString('hex')}`,
    userId,
    tokenHash,
    userAgent: String(userAgent || '').slice(0, 200),
    ipAddress: String(ipAddress || '').slice(0, 64),
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + SESSION_TTL_MS).toISOString(),
    revokedAt: null
  });
  await saveAllSessions(activeSessions);
  return signedToken;
}

export async function loginUser({ identifier, password, userAgent = '', ipAddress = '' }, env = process.env) {
  await ensureStorageInitialized();
  const idClean = String(identifier || '').trim().toLowerCase();
  if (!idClean || !password) {
    return { status: 400, error: 'E-Mail/Benutzername und Passwort sind erforderlich.' };
  }

  const users = await getAllUsers();
  const idx = users.findIndex((u) => u.email === idClean || u.username.toLowerCase() === idClean);
  if (idx === -1) {
    await logSystemEvent({ action: 'login_failed', metadata: { reason: 'unknown_user' } });
    return { status: 401, error: 'Ungültige Anmeldedaten.' };
  }

  const user = users[idx];
  if (!user.active) {
    await logSystemEvent({ actorUserId: user.id, action: 'login_blocked_inactive' });
    return { status: 403, error: 'Dieses Konto wurde vom Administrator deaktiviert.' };
  }

  if (!verifyPassword(password, user.passwordSalt, user.passwordHash)) {
    await logSystemEvent({ actorUserId: user.id, action: 'login_failed', metadata: { reason: 'bad_password' } });
    return { status: 401, error: 'Ungültige Anmeldedaten.' };
  }

  user.lastLoginAt = new Date().toISOString();
  user.updatedAt = user.lastLoginAt;
  users[idx] = user;
  await saveAllUsers(users);
  await writeUserRecord(user.id, 'profile', 'profile.json', sanitizeUser(user));

  const token = await createSessionForUser(user.id, { userAgent, ipAddress }, env);
  await logSystemEvent({ actorUserId: user.id, action: 'login_success' });
  return { status: 200, user: sanitizeUser(user), token };
}

export async function authenticateRequest(req, env = process.env) {
  await ensureStorageInitialized();
  const cookies = parseCookies(req.headers?.cookie || '');
  const authHeader = String(req.headers?.authorization || '');
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const signedToken = bearer || cookies[SESSION_COOKIE] || '';
  if (!signedToken || !signedToken.includes('.')) return null;

  const [rawToken, providedSig] = signedToken.split('.');
  const secret = await getSigningSecret(env);
  const expectedSig = crypto.createHmac('sha256', secret).update(rawToken).digest('hex');
  try {
    if (!crypto.timingSafeEqual(Buffer.from(providedSig, 'hex'), Buffer.from(expectedSig, 'hex'))) {
      return null;
    }
  } catch {
    return null;
  }

  const tokenHash = sha256(signedToken);
  const sessions = await getAllSessions();
  const session = sessions.find(
    (s) => s.tokenHash === tokenHash && !s.revokedAt && new Date(s.expiresAt).getTime() > Date.now()
  );
  if (!session) return null;

  const users = await getAllUsers();
  const user = users.find((u) => u.id === session.userId && u.active);
  if (!user) return null;

  return { user: sanitizeUser(user), sessionId: session.id, tokenHash };
}

export async function logoutSession(req) {
  const cookies = parseCookies(req.headers?.cookie || '');
  const authHeader = String(req.headers?.authorization || '');
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const signedToken = bearer || cookies[SESSION_COOKIE] || '';
  if (!signedToken) return;
  const tokenHash = sha256(signedToken);
  const sessions = await getAllSessions();
  let actorUserId = null;
  const updated = sessions.map((s) => {
    if (s.tokenHash === tokenHash) {
      actorUserId = s.userId;
      return { ...s, revokedAt: new Date().toISOString() };
    }
    return s;
  });
  await saveAllSessions(updated);
  if (actorUserId) {
    await logSystemEvent({ actorUserId, action: 'logout' });
  }
}

export async function updateUserByAdminOrSelf({ targetUserId, patch, actorUser }) {
  const isAdmin = actorUser.role === 'admin';
  if (!isAdmin && actorUser.id !== targetUserId) {
    return { status: 403, error: 'Zugriff verweigert: Keine Berechtigung für fremde Benutzerdaten.' };
  }

  const users = await getAllUsers();
  const idx = users.findIndex((u) => u.id === targetUserId);
  if (idx === -1) return { status: 404, error: 'Benutzer nicht gefunden.' };

  const u = users[idx];
  if (typeof patch.preferredName === 'string') u.preferredName = patch.preferredName.trim().slice(0, 80);
  if (typeof patch.learningGoal === 'string') u.learningGoal = patch.learningGoal.trim().slice(0, 240);
  if (['de', 'en', 'ar'].includes(patch.helpLang)) u.helpLang = patch.helpLang;
  if (VALID_LEVELS.has(patch.cefrLevel)) u.cefrLevel = patch.cefrLevel;
  if (patch.preferences && typeof patch.preferences === 'object') {
    u.preferences = normalizePreferences({ ...(u.preferences || {}), ...patch.preferences });
  }

  if (isAdmin) {
    if (typeof patch.active === 'boolean' && u.id !== actorUser.id) {
      u.active = patch.active;
      if (!patch.active) {
        // Immediately revoke active sessions of deactivated user
        const sessions = await getAllSessions();
        const revokedAt = new Date().toISOString();
        await saveAllSessions(
          sessions.map((s) => (s.userId === targetUserId && !s.revokedAt ? { ...s, revokedAt } : s))
        );
      }
    }
    if (patch.role === 'admin' || patch.role === 'learner') {
      if (u.id !== actorUser.id) u.role = patch.role;
    }
    if (typeof patch.username === 'string' && patch.username.trim().length >= 2) {
      u.username = patch.username.trim();
    }
    if (patch.resetDefaultTabs === true) {
      u.allowedTabs = normalizeAllowedTabs(DEFAULT_USER_TABS, u.role);
    } else if (typeof patch.tabPreset === 'string' && TAB_PRESETS[patch.tabPreset]) {
      u.allowedTabs = normalizeAllowedTabs(TAB_PRESETS[patch.tabPreset], u.role);
    } else if (Array.isArray(patch.allowedTabs)) {
      u.allowedTabs = normalizeAllowedTabs(patch.allowedTabs, u.role);
    }
  }

  if (patch.newPassword) {
    const { hash, salt } = hashPassword(patch.newPassword);
    u.passwordHash = hash;
    u.passwordSalt = salt;
  }

  u.updatedAt = new Date().toISOString();
  users[idx] = u;
  await saveAllUsers(users);
  await writeUserRecord(u.id, 'profile', 'profile.json', sanitizeUser(u));
  await logSystemEvent({
    actorUserId: actorUser.id,
    action: 'user_updated',
    targetType: 'user',
    targetId: targetUserId,
    metadata: { fields: Object.keys(patch).filter((k) => k !== 'newPassword') }
  });

  return { status: 200, user: sanitizeUser(u) };
}

async function deliverResetEmailViaResend({ to, code, env }) {
  const apiKey = env?.RESEND_API_KEY;
  if (!apiKey) return { sent: false };
  const from = env.MAIL_FROM || 'DeutschMeister AI <onboarding@resend.dev>';
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject: 'DeutschMeister AI — Passwort-Wiederherstellungscode',
      text: `Dein einmaliger Wiederherstellungscode (30 Minuten gültig): ${code}\n\nFalls du dies nicht angefordert hast, ignoriere diese Nachricht.`
    })
  });
  return { sent: res.ok, status: res.status };
}

export async function requestPasswordReset(email, env = process.env) {
  await ensureStorageInitialized();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const users = await getAllUsers();
  const user = users.find((u) => u.email === cleanEmail && u.active);
  const isProd = Boolean(env?.VERCEL || env?.NODE_ENV === 'production');

  if (!user) {
    // Do not leak whether email exists in public response
    return { status: 200, message: 'Falls ein aktives Konto existiert, wurde eine Passwort-Wiederherstellung eingeleitet.' };
  }

  const rawCode = crypto.randomBytes(16).toString('hex');
  const tokens = await getResetTokens();
  const now = Date.now();
  const fresh = tokens.filter((t) => !t.usedAt && new Date(t.expiresAt).getTime() > now);
  fresh.push({
    id: `rst_${crypto.randomBytes(4).toString('hex')}`,
    userId: user.id,
    tokenHash: sha256(rawCode),
    expiresAt: new Date(now + RESET_TOKEN_TTL_MS).toISOString(),
    usedAt: null,
    createdAt: new Date(now).toISOString()
  });
  await saveResetTokens(fresh);
  await logSystemEvent({ actorUserId: user.id, action: 'password_reset_requested' });

  let emailDelivered = false;
  if (env?.RESEND_API_KEY) {
    try {
      const delivery = await deliverResetEmailViaResend({ to: user.email, code: rawCode, env });
      emailDelivered = delivery.sent;
    } catch {
      emailDelivered = false;
    }
  }

  // Never expose raw recovery codes in public production responses
  if (isProd) {
    return {
      status: 200,
      message: emailDelivered
        ? 'Falls ein aktives Konto existiert, wurde ein Wiederherstellungscode per E-Mail gesendet (30 Minuten gültig).'
        : 'Wiederherstellungsanfrage gespeichert. Bitte fordere deinen einmaligen Reset-Code beim Administrator an.'
    };
  }

  return {
    status: 200,
    message: 'Wiederherstellungscode wurde erstellt (30 Minuten gültig).',
    recoveryTokenForLocalDelivery: env?.SMTP_HOST || env?.RESEND_API_KEY ? undefined : rawCode
  };
}

export async function issueAdminPasswordResetCode(actorUser, targetUserId) {
  await ensureStorageInitialized();
  if (!actorUser || actorUser.role !== 'admin') {
    return { status: 403, error: 'Nur Administratoren dürfen Reset-Codes ausstellen.' };
  }
  const users = await getAllUsers();
  const user = users.find((u) => u.id === targetUserId);
  if (!user) return { status: 404, error: 'Benutzer nicht gefunden.' };

  const rawCode = crypto.randomBytes(16).toString('hex');
  const tokens = await getResetTokens();
  const now = Date.now();
  const expiresAt = new Date(now + RESET_TOKEN_TTL_MS).toISOString();
  const fresh = tokens.filter((t) => !t.usedAt && new Date(t.expiresAt).getTime() > now);
  fresh.push({
    id: `rst_${crypto.randomBytes(4).toString('hex')}`,
    userId: user.id,
    tokenHash: sha256(rawCode),
    expiresAt,
    usedAt: null,
    issuedByAdminId: actorUser.id,
    createdAt: new Date(now).toISOString()
  });
  await saveResetTokens(fresh);
  await logSystemEvent({ actorUserId: actorUser.id, action: 'admin_password_reset_issued', targetId: user.id });

  return {
    status: 200,
    ok: true,
    email: user.email,
    code: rawCode,
    expiresAt
  };
}

export async function resetPasswordWithToken({ token, newPassword }) {
  await ensureStorageInitialized();
  if (!token || !newPassword || String(newPassword).length < 8) {
    return { status: 400, error: 'Gültiger Code und neues Passwort (min. 8 Zeichen) erforderlich.' };
  }
  const tokenHash = sha256(String(token).trim());
  const tokens = await getResetTokens();
  const now = Date.now();
  const idx = tokens.findIndex((t) => t.tokenHash === tokenHash && !t.usedAt && new Date(t.expiresAt).getTime() > now);
  if (idx === -1) {
    return { status: 400, error: 'Wiederherstellungscode ist ungültig oder abgelaufen.' };
  }

  const targetUserId = tokens[idx].userId;
  const users = await getAllUsers();
  const uIdx = users.findIndex((u) => u.id === targetUserId);
  if (uIdx === -1) return { status: 404, error: 'Benutzer nicht gefunden.' };

  const { hash, salt } = hashPassword(newPassword);
  users[uIdx].passwordHash = hash;
  users[uIdx].passwordSalt = salt;
  users[uIdx].updatedAt = new Date().toISOString();
  await saveAllUsers(users);

  tokens[idx].usedAt = new Date().toISOString();
  await saveResetTokens(tokens);
  await logSystemEvent({ actorUserId: targetUserId, action: 'password_reset_completed' });
  return { status: 200, message: 'Passwort erfolgreich zurückgesetzt. Du kannst dich jetzt anmelden.' };
}
