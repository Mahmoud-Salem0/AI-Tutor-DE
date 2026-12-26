/**
 * DeutschMeister AI 2.0 — Unified API Router for Auth, Memory, Session Reports,
 * Learning-From-Mistakes Feedback, Multi-LLM Routing & Administrator Dashboard
 *
 * Used directly by server.js (local Node.js) and api/v2.js (Vercel Serverless).
 * Enforces strict per-user isolation and role-based access control (RBAC).
 */
import crypto from 'node:crypto';
import {
  ALL_APP_TABS,
  DEFAULT_USER_TABS,
  TAB_METADATA,
  TAB_PRESETS,
  authenticateRequest,
  buildSessionCookieHeader,
  createSessionForUser,
  createUserRecord,
  getAuthStatus,
  loginUser,
  logoutSession,
  requestPasswordReset,
  resetPasswordWithToken,
  issueAdminPasswordResetCode,
  sanitizeUser,
  setupInitialAdmin,
  updateUserByAdminOrSelf,
  userHasTabAccess
} from './auth.js';
import {
  checkUserAiQuota,
  createUserBackup,
  ensureStorageInitialized,
  getAllUsers,
  getImprovements,
  getPolicies,
  getStoragePaths,
  getUserUsageMap,
  getUserUsageRecord,
  listUserRecords,
  logErrorEvent,
  logSystemEvent,
  readRecentJsonl,
  recordPersistentProviderUsage,
  recordUserAiUsage,
  resetProviderUsage,
  updateImprovementStatus,
  updatePolicies,
  updateUserUsageLimits
} from './storage.js';
import {
  buildContinuityContext,
  deleteUserMemory,
  getUserMemory,
  patchUserMemory
} from './memory-engine.js';
import { completeAndEvaluateSession, recordUserFeedback } from './session-report.js';
import {
  getProviderRegistry,
  routeCompletion,
  testProviderConnection,
  updateProviderConfig
} from './llm-router.js';
import { buildSystemInstruction, handleTutorRequest, parseJsonSafely } from './tutor-core.js';
import { recordLearningObservation } from './learning-engine.js';
import { getAdaptiveConfig, warmupAdaptiveOverlay } from './adaptive-intelligence.js';
import {
  evaluateDeploymentHealth,
  executeRollback,
  getAutonomyAdminOverview,
  reviewProposal,
  runAutonomousImprovementCycle,
  setAutonomyLevel
} from './autonomous-improvement.js';

const wordLookupCache = new Map();
const WORD_LOOKUP_CACHE_MAX = 400;

async function enforceTabAccess(user, requiredTabs, res, pathname) {
  const tabs = Array.isArray(requiredTabs) ? requiredTabs : [requiredTabs];
  const allowed = tabs.some((t) => userHasTabAccess(user, t));
  if (allowed) return true;
  await logSystemEvent({
    actorUserId: user?.id || null,
    action: 'tab_access_denied',
    targetId: pathname,
    metadata: { requiredTabs: tabs, allowedTabs: user?.allowedTabs || [] }
  });
  sendJson(res, 403, {
    error: 'Zugriff verweigert: Dieser Bereich wurde vom Administrator für dein Konto deaktiviert.',
    code: 'TAB_ACCESS_DENIED',
    requiredTabs: tabs
  });
  return false;
}

function sendJson(res, status, body, extraHeaders = {}) {
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders
  };
  if (typeof res.writeHead === 'function') {
    res.writeHead(status, headers);
    res.end(JSON.stringify(body));
  } else {
    for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
    res.status(status).json(body);
  }
}

function isHttpsRequest(req) {
  return Boolean(
    req.socket?.encrypted ||
      String(req.headers?.['x-forwarded-proto'] || '').toLowerCase() === 'https'
  );
}

const AUTH_RATE_LIMIT_MAP = new Map();
const AUTH_RATE_WINDOW_MS = 60_000;
const AUTH_RATE_MAX_REQUESTS = 20;

function checkAuthBruteForceLimit(req) {
  const fwd = String(req.headers?.['x-forwarded-for'] || '').split(',')[0].trim();
  const ip = fwd || req.socket?.remoteAddress || 'unknown';
  const now = Date.now();
  const entry = AUTH_RATE_LIMIT_MAP.get(ip);
  if (!entry || now - entry.windowStart >= AUTH_RATE_WINDOW_MS) {
    AUTH_RATE_LIMIT_MAP.set(ip, { windowStart: now, count: 1 });
    if (AUTH_RATE_LIMIT_MAP.size > 5000) {
      for (const [k, v] of AUTH_RATE_LIMIT_MAP) {
        if (now - v.windowStart >= AUTH_RATE_WINDOW_MS) AUTH_RATE_LIMIT_MAP.delete(k);
      }
    }
    return { allowed: true };
  }
  entry.count += 1;
  if (entry.count > AUTH_RATE_MAX_REQUESTS) {
    return { allowed: false, retryAfterSec: Math.ceil((AUTH_RATE_WINDOW_MS - (now - entry.windowStart)) / 1000) };
  }
  return { allowed: true };
}

function isOriginAllowedForMutation(req) {
  const origin = String(req.headers?.origin || '').trim();
  if (!origin) return true;
  let originHost = '';
  try {
    originHost = new URL(origin).host.toLowerCase();
  } catch {
    return false;
  }
  const reqHost = String(req.headers?.host || '').toLowerCase().trim();
  if (reqHost && originHost === reqHost) return true;
  if (
    originHost === 'sites.google.com' ||
    originHost.endsWith('.sites.google.com') ||
    originHost.endsWith('.googleusercontent.com') ||
    originHost.endsWith('.gstatic.com')
  ) {
    return true;
  }
  return false;
}

/**
 * Handles all /api/auth/*, /api/memory*, /api/sessions/*, /api/reports*,
 * /api/feedback*, /api/providers/*, and /api/admin/* endpoints.
 * Returns true if the pathname was handled, false otherwise.
 */
export async function handleV2ApiRequest(req, res, pathname, body = {}, env = process.env) {
  await ensureStorageInitialized();
  const method = String(req.method || 'GET').toUpperCase();
  const secureCookie = isHttpsRequest(req);

  if (
    ['POST', 'PATCH', 'PUT', 'DELETE'].includes(method) &&
    pathname !== '/api/autonomy/cron' &&
    req.headers?.cookie &&
    !isOriginAllowedForMutation(req)
  ) {
    sendJson(res, 403, { error: 'Forbidden: cross-origin mutation blocked.', code: 'CSRF_ORIGIN_MISMATCH' });
    return true;
  }

  if (
    method === 'POST' &&
    (pathname === '/api/auth/login' || pathname === '/api/auth/request-reset' || pathname === '/api/auth/reset-password')
  ) {
    const rate = checkAuthBruteForceLimit(req);
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSec));
      sendJson(res, 429, { error: 'Too many authentication requests. Please retry shortly.', code: 'AUTH_RATE_LIMITED' });
      return true;
    }
  }

  try {
    /* ======================================================================
       1. AUTHENTICATION & PROVISIONING (/api/auth/*)
       ====================================================================== */
    if (pathname === '/api/auth/status' && method === 'GET') {
      const status = await getAuthStatus();
      const auth = await authenticateRequest(req, env);
      sendJson(res, 200, {
        ...status,
        authenticated: Boolean(auth?.user),
        user: auth?.user ? sanitizeUser(auth.user) : null
      });
      return true;
    }

    if (pathname === '/api/auth/setup-admin' && method === 'POST') {
      const out = await setupInitialAdmin(body, env);
      if (out.error) {
        sendJson(res, out.status, { error: out.error });
        return true;
      }
      const token = await createSessionForUser(
        out.user.id,
        { userAgent: req.headers?.['user-agent'], ipAddress: req.socket?.remoteAddress },
        env
      );
      sendJson(
        res,
        201,
        { user: out.user, message: 'Administrator-Konto eingerichtet.' },
        { 'Set-Cookie': buildSessionCookieHeader(token, { secure: secureCookie }) }
      );
      return true;
    }

    if (pathname === '/api/auth/login' && method === 'POST') {
      const out = await loginUser(
        {
          identifier: body.identifier || body.email || body.username,
          password: body.password,
          userAgent: req.headers?.['user-agent'],
          ipAddress: req.socket?.remoteAddress
        },
        env
      );
      if (out.error) {
        sendJson(res, out.status, { error: out.error });
        return true;
      }
      const memory = await getUserMemory(out.user.id, out.user);
      const continuity = buildContinuityContext(memory, out.user);
      sendJson(
        res,
        200,
        { user: out.user, continuity },
        { 'Set-Cookie': buildSessionCookieHeader(out.token, { secure: secureCookie }) }
      );
      return true;
    }

    if (pathname === '/api/auth/register' && method === 'POST') {
      const policies = await getPolicies();
      if (policies.registrationMode !== 'open') {
        sendJson(res, 403, {
          error: 'Selbstregistrierung ist deaktiviert. Bitte wende dich an den Administrator zur Kontoerstellung.'
        });
        return true;
      }
      const out = await createUserRecord({
        email: body.email,
        username: body.username || body.name,
        preferredName: body.preferredName || body.name || '',
        password: body.password,
        role: 'learner',
        cefrLevel: body.cefrLevel || 'B1',
        helpLang: body.helpLang || 'de'
      });
      if (out.error) {
        sendJson(res, out.status, { error: out.error });
        return true;
      }
      const token = await createSessionForUser(
        out.user.id,
        { userAgent: req.headers?.['user-agent'], ipAddress: req.socket?.remoteAddress },
        env
      );
      sendJson(
        res,
        201,
        { user: out.user },
        { 'Set-Cookie': buildSessionCookieHeader(token, { secure: secureCookie }) }
      );
      return true;
    }

    if (pathname === '/api/auth/logout' && method === 'POST') {
      await logoutSession(req);
      sendJson(
        res,
        200,
        { ok: true },
        { 'Set-Cookie': buildSessionCookieHeader('', { secure: secureCookie, clear: true }) }
      );
      return true;
    }

    if (pathname === '/api/auth/request-reset' && method === 'POST') {
      const out = await requestPasswordReset(body.email, env);
      sendJson(res, out.status, out);
      return true;
    }

    if (pathname === '/api/auth/reset-password' && method === 'POST') {
      const out = await resetPasswordWithToken(body);
      sendJson(res, out.status, out);
      return true;
    }

    if (pathname === '/api/auth/me' && method === 'GET') {
      const auth = await authenticateRequest(req, env);
      const status = await getAuthStatus();
      if (!auth) {
        sendJson(res, 200, { authenticated: false, ...status });
        return true;
      }
      const memory = await getUserMemory(auth.user.id, auth.user);
      const continuity = buildContinuityContext(memory, auth.user);
      const reports = await listUserRecords(auth.user.id, 'sessionReports', 20);
      sendJson(res, 200, {
        authenticated: true,
        ...status,
        user: auth.user,
        memory,
        continuity,
        reports
      });
      return true;
    }

    /* ======================================================================
       PROTECTED USER ENDPOINTS (Strict per-user isolation via auth.user.id)
       ====================================================================== */
    if (pathname === '/api/word-lookup' && method === 'POST') {
      const auth = await authenticateRequest(req, env);
      const learningTabs = ['dashboard', 'tutor', 'modules', 'srs', 'translator', 'assessment'];
      if (auth?.user && !(await enforceTabAccess(auth.user, learningTabs, res, pathname))) {
        return true;
      }
      const word = String(body.word || '').trim().slice(0, 80);
      const sentence = String(body.sentence || '').trim().slice(0, 600);
      const level = String(body.level || auth?.user?.cefrLevel || 'B1').trim();
      if (!word) {
        sendJson(res, 400, { error: 'Bitte ein deutsches Wort zum Nachschlagen angeben.' });
        return true;
      }
      const cacheKey = `${word.toLowerCase()}|${sentence.toLowerCase().slice(0, 140)}|${level}`;
      if (wordLookupCache.has(cacheKey)) {
        sendJson(res, 200, { mode: 'cached', cached: true, data: wordLookupCache.get(cacheKey) });
        return true;
      }
      if (auth?.user?.id) {
        const quota = await checkUserAiQuota(auth.user.id);
        if (!quota.allowed) {
          sendJson(res, quota.status || 429, { mode: 'quota_exceeded', error: quota.error, usage: quota.usage });
          return true;
        }
      }
      const promptMsg = `Selected German word: "${word}"\nSurrounding sentence: "${sentence || word}"\nLearner CEFR level: ${level}\nProvide the contextual German-Arabic-English dictionary entry as JSON.`;
      const result = await handleTutorRequest({ mode: 'word-lookup', level, message: promptMsg }, env);
      if (result.status === 200 && result.body?.mode === 'live-ai' && result.body?.data) {
        if (wordLookupCache.size >= WORD_LOOKUP_CACHE_MAX) {
          const firstKey = wordLookupCache.keys().next().value;
          wordLookupCache.delete(firstKey);
        }
        wordLookupCache.set(cacheKey, result.body.data);
        if (auth?.user?.id) {
          const estTokens = Math.max(120, Math.ceil((promptMsg.length + JSON.stringify(result.body.data).length) / 4));
          await Promise.allSettled([
            recordUserAiUsage(auth.user.id, { calls: 1, tokens: estTokens, providerId: result.body.provider || 'gemini' }),
            recordPersistentProviderUsage(result.body.provider || 'gemini', {
              ok: true,
              latencyMs: 0,
              estTokens,
              estCostUsd: (estTokens / 1000) * 0.00025,
              lastStatus: 'healthy'
            })
          ]);
        }
        sendJson(res, 200, { mode: 'live-ai', cached: false, provider: result.body.provider, data: result.body.data });
        return true;
      }
      sendJson(res, result.status || 200, result.body || { mode: 'unconfigured', configured: false });
      return true;
    }

    const isProtectedUserRoute =
      pathname === '/api/auth/profile' ||
      pathname === '/api/memory' ||
      pathname === '/api/memory/export' ||
      pathname === '/api/sessions/complete' ||
      pathname === '/api/reports' ||
      pathname === '/api/feedback' ||
      pathname === '/api/tutor-routed' ||
      pathname === '/api/telemetry' ||
      pathname === '/api/autonomy/runtime-config' ||
      pathname.startsWith('/api/usage/') ||
      pathname.startsWith('/api/users/');

    if (isProtectedUserRoute) {
      const auth = await authenticateRequest(req, env);
      if (!auth) {
        sendJson(res, 401, { error: 'Anmeldung erforderlich.' });
        return true;
      }

      // Cross-user isolation guard on /api/users/:id/*
      if (pathname.startsWith('/api/users/')) {
        const targetId = pathname.split('/')[3] || '';
        if (targetId !== auth.user.id && auth.user.role !== 'admin') {
          await logSystemEvent({
            actorUserId: auth.user.id,
            action: 'cross_user_access_blocked',
            targetId
          });
          sendJson(res, 403, { error: 'Zugriff verweigert: Fremde Benutzerdaten sind streng isoliert.' });
          return true;
        }
        const memory = await getUserMemory(targetId);
        const reports = await listUserRecords(targetId, 'sessionReports', 20);
        sendJson(res, 200, { userId: targetId, memory, reports });
        return true;
      }

      if (pathname === '/api/auth/profile' && method === 'PATCH') {
        if (!(await enforceTabAccess(auth.user, ['settings', 'dashboard'], res, pathname))) return true;
        const out = await updateUserByAdminOrSelf({
          targetUserId: auth.user.id,
          patch: body,
          actorUser: auth.user
        });
        sendJson(res, out.status, out);
        return true;
      }

      if (pathname === '/api/memory') {
        if (method === 'GET') {
          const memory = await getUserMemory(auth.user.id, auth.user);
          const continuity = buildContinuityContext(memory, auth.user);
          sendJson(res, 200, { memory, continuity });
          return true;
        }
        if (method === 'PATCH') {
          if (!(await enforceTabAccess(auth.user, 'settings', res, pathname))) return true;
          const memory = await patchUserMemory(auth.user.id, body, auth.user.id);
          const continuity = buildContinuityContext(memory, auth.user);
          sendJson(res, 200, { memory, continuity });
          return true;
        }
        if (method === 'DELETE') {
          if (!(await enforceTabAccess(auth.user, 'settings', res, pathname))) return true;
          const memory = await deleteUserMemory(auth.user.id, auth.user.id, auth.user);
          const continuity = buildContinuityContext(memory, auth.user);
          sendJson(res, 200, { memory, continuity, message: 'Persönliches Gedächtnis zurückgesetzt.' });
          return true;
        }
      }

      if (pathname === '/api/memory/export' && method === 'GET') {
        if (!(await enforceTabAccess(auth.user, 'settings', res, pathname))) return true;
        const backup = await createUserBackup(auth.user.id);
        sendJson(res, 200, backup.snapshot);
        return true;
      }

      if (pathname === '/api/sessions/complete' && method === 'POST') {
        if (!(await enforceTabAccess(auth.user, 'tutor', res, pathname))) return true;
        const result = await completeAndEvaluateSession({
          userId: auth.user.id,
          user: auth.user,
          scenario: body.scenario || 'Freies Gespräch',
          cefrLevel: body.cefrLevel || auth.user.cefrLevel || 'B1',
          durationSec: body.durationSec || 0,
          providerUsed: body.providerUsed || 'gemini',
          modelUsed: body.modelUsed || 'gemini-3.5-flash-lite',
          transcript: Array.isArray(body.transcript) ? body.transcript : Array.isArray(body.messages) ? body.messages : [],
          clientCorrections: Array.isArray(body.clientCorrections) ? body.clientCorrections : Array.isArray(body.corrections) ? body.corrections : []
        });
        const continuity = buildContinuityContext(result.memory, auth.user);
        sendJson(res, 200, { ...result, continuity });
        return true;
      }

      if (pathname === '/api/reports' && method === 'GET') {
        if (!(await enforceTabAccess(auth.user, ['assessment', 'dashboard', 'tutor'], res, pathname))) return true;
        const reports = await listUserRecords(auth.user.id, 'sessionReports', 30);
        const memory = await getUserMemory(auth.user.id, auth.user);
        sendJson(res, 200, {
          reports,
          skillSnapshots: memory.progressAndAchievements?.skillSnapshots || [],
          weaknesses: memory.grammarWeaknesses || {},
          vocabularyCount: (memory.vocabularyLearned || []).length
        });
        return true;
      }

      if (pathname === '/api/feedback' && method === 'POST') {
        const entry = await recordUserFeedback({
          userId: auth.user.id,
          sessionId: body.sessionId || null,
          targetType: body.targetType || 'tutor_reply',
          rating: body.rating,
          comment: body.comment || '',
          contextSnippet: body.contextSnippet || ''
        });
        sendJson(res, 201, { feedback: entry });
        return true;
      }

      if (pathname === '/api/usage/me' && method === 'GET') {
        const quota = await checkUserAiQuota(auth.user.id);
        sendJson(res, 200, { allowed: quota.allowed, error: quota.error || '', usage: quota.usage });
        return true;
      }

      if (pathname === '/api/usage/track' && method === 'POST') {
        const providerId = String(body.providerId || 'gemini').trim().slice(0, 40);
        const estTokens = Math.max(50, Math.min(20000, Number(body.estTokens) || 280));
        const latencyMs = Math.max(0, Math.min(60000, Number(body.latencyMs) || 0));
        const ok = body.ok !== false;
        const [userUsage] = await Promise.all([
          ok ? recordUserAiUsage(auth.user.id, { calls: 1, tokens: estTokens, providerId }) : getUserUsageRecord(auth.user.id),
          recordPersistentProviderUsage(providerId, {
            ok,
            latencyMs,
            estTokens,
            estCostUsd: (estTokens / 1000) * (providerId === 'openai' ? 0.0004 : 0.00025),
            lastStatus: ok ? 'healthy' : 'error'
          })
        ]);
        sendJson(res, 200, { ok: true, usage: userUsage });
        return true;
      }

      if (pathname === '/api/tutor-routed' && method === 'POST') {
        const reqTab =
          body.mode === 'translate'
            ? 'translator'
            : body.mode === 'exam-generate'
              ? 'assessment'
              : 'tutor';
        if (!(await enforceTabAccess(auth.user, reqTab, res, pathname))) return true;
        const quota = await checkUserAiQuota(auth.user.id);
        if (!quota.allowed) {
          sendJson(res, quota.status || 429, { mode: 'quota_exceeded', error: quota.error, usage: quota.usage });
          return true;
        }
        const memory = await getUserMemory(auth.user.id, auth.user);
        const continuity = buildContinuityContext(memory, auth.user);
        const systemPrompt = buildSystemInstruction({
          mode: body.mode || 'chat',
          level: body.level || auth.user.cefrLevel || 'B1',
          helpLang: body.helpLang || auth.user.helpLang || 'de',
          scenario: body.scenario || 'Freies Gespräch',
          correctionMode: body.correctionMode || 'immediate',
          learnerProfile: {
            weaknesses: continuity.topWeaknesses,
            continuityContext: continuity.promptContextBlock
          }
        });
        const messages = [
          ...(Array.isArray(body.history) ? body.history.slice(-12) : []).map((m) => ({
            role: m.role === 'assistant' ? 'assistant' : 'user',
            content: String(m.text || m.textDe || '')
          })),
          { role: 'user', content: String(body.message || '') }
        ];
        const routed = await routeCompletion(
          {
            taskType: body.taskType || 'live_voice',
            systemPrompt,
            messages,
            maxTokens: 600,
            temperature: 0.65
          },
          { env }
        );
        if (!routed.ok) {
          sendJson(res, routed.status, { mode: 'error', error: routed.error, attempts: routed.attempts });
          return true;
        }
        const estTokens = Math.max(120, Math.ceil((systemPrompt.length + String(routed.text || '').length) / 4));
        await recordUserAiUsage(auth.user.id, { calls: 1, tokens: estTokens, providerId: routed.providerId });
        recordLearningObservation({
          type: 'interaction',
          userId: auth.user.id,
          providerId: routed.providerId,
          endpoint: '/api/tutor-routed',
          latencyMs: routed.latencyMs,
          ok: true
        }).catch(() => {});
        sendJson(res, 200, {
          mode: 'live-ai',
          provider: routed.providerId,
          providerName: routed.providerName,
          model: routed.model,
          latencyMs: routed.latencyMs,
          fallbackUsed: routed.fallbackUsed,
          data: parseJsonSafely(routed.text, body.mode || 'chat')
        });
        return true;
      }

      if (pathname === '/api/telemetry' && method === 'POST') {
        const out = await recordLearningObservation({
          ...(body && typeof body === 'object' ? body : {}),
          userId: auth.user.id
        });
        sendJson(res, 200, out);
        return true;
      }

      if (pathname === '/api/autonomy/runtime-config' && method === 'GET') {
        const cfg = await getAdaptiveConfig();
        sendJson(res, 200, {
          configVersion: cfg.configVersion,
          stableVersion: cfg.stableVersion,
          runtimeParams: cfg.runtimeParams
        });
        return true;
      }
    }

    // Token-authenticated Vercel Cron endpoint for unattended daily autonomous cycles
    if (pathname === '/api/autonomy/cron' && (method === 'GET' || method === 'POST')) {
      const expectedSecret = String(env.CRON_SECRET || '').trim();
      if (!expectedSecret) {
        sendJson(res, 503, {
          error: 'CRON_SECRET ist nicht konfiguriert. Unbeaufsichtigte Cron-Zyklen sind deaktiviert.'
        });
        return true;
      }
      const authHeader = String(req.headers?.authorization || req.headers?.Authorization || '').trim();
      const supplied = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      const a = Buffer.from(supplied, 'utf8');
      const b = Buffer.from(expectedSecret, 'utf8');
      const valid = a.length === b.length && a.length > 0 && crypto.timingSafeEqual(a, b);
      if (!valid) {
        await logSystemEvent({ actorUserId: 'cron', action: 'autonomy_cron_unauthorized', targetId: pathname });
        sendJson(res, 401, { error: 'Ungültiges Cron-Authentifizierungstoken.' });
        return true;
      }
      const report = await runAutonomousImprovementCycle({
        actor: 'vercel-cron',
        runFullTests: false
      });
      const health = await evaluateDeploymentHealth();
      sendJson(res, 200, { ok: true, trigger: 'vercel-cron', report, health });
      return true;
    }

    /* ======================================================================
       ADMINISTRATOR DASHBOARD ENDPOINTS (/api/admin/* — Admin Role Only)
       ====================================================================== */
    if (pathname.startsWith('/api/admin/')) {
      const auth = await authenticateRequest(req, env);
      if (!auth) {
        sendJson(res, 401, { error: 'Anmeldung erforderlich.' });
        return true;
      }
      if (auth.user.role !== 'admin') {
        await logSystemEvent({ actorUserId: auth.user.id, action: 'admin_route_denied', targetId: pathname });
        sendJson(res, 403, { error: 'Nur für Administratoren zugänglich.' });
        return true;
      }

      if (pathname === '/api/admin/overview' && method === 'GET') {
        const [rawUsers, userUsageMap] = await Promise.all([getAllUsers(), getUserUsageMap()]);
        const users = rawUsers.map(sanitizeUser);
        const enrichedUsers = await Promise.all(
          users.map(async (u) => {
            const mem = await getUserMemory(u.id, u);
            const reps = await listUserRecords(u.id, 'sessionReports', 5);
            return {
              ...u,
              usage: userUsageMap[u.id] || (await getUserUsageRecord(u.id)),
              sessionsCompleted: mem.progressAndAchievements?.sessionsCompleted || 0,
              lastEstimatedCefr: mem.progressAndAchievements?.lastEstimatedCefr || u.cefrLevel,
              weaknessCount: Object.keys(mem.grammarWeaknesses || {}).length,
              vocabularyCount: (mem.vocabularyLearned || []).length,
              latestScore: reps[0]?.overallScore ?? null
            };
          })
        );
        const providers = await getProviderRegistry(env);
        const aiUsageSummary = providers.reduce(
          (acc, p) => {
            acc.todayCalls += p.telemetry?.todayCalls || 0;
            acc.totalCalls += p.telemetry?.calls || 0;
            acc.todayTokens += p.telemetry?.todayTokens || 0;
            acc.totalTokens += p.telemetry?.totalTokens || 0;
            acc.totalCostUsd += p.telemetry?.estimatedCostUsd || 0;
            return acc;
          },
          { todayCalls: 0, totalCalls: 0, todayTokens: 0, totalTokens: 0, totalCostUsd: 0 }
        );
        aiUsageSummary.totalCostUsd = Number(aiUsageSummary.totalCostUsd.toFixed(5));
        const paths = getStoragePaths();
        const [errors, auditLogs, improvements, policies] = await Promise.all([
          readRecentJsonl(paths.errorLogs, 40),
          readRecentJsonl(paths.systemLogs, 40),
          getImprovements(),
          getPolicies()
        ]);
        sendJson(res, 200, {
          userCount: enrichedUsers.length,
          activeUserCount: enrichedUsers.filter((u) => u.active).length,
          aiUsageSummary,
          users: enrichedUsers,
          providers,
          recentErrors: errors,
          errors,
          auditLogs,
          improvements,
          policies
        });
        return true;
      }

      if (pathname === '/api/admin/users' && method === 'GET') {
        const [rawUsers, userUsageMap] = await Promise.all([getAllUsers(), getUserUsageMap()]);
        const users = await Promise.all(
          rawUsers.map(sanitizeUser).map(async (u) => ({
            ...u,
            usage: userUsageMap[u.id] || (await getUserUsageRecord(u.id))
          }))
        );
        sendJson(res, 200, { users });
        return true;
      }

      if (pathname === '/api/admin/users' && method === 'POST') {
        const out = await createUserRecord({
          email: body.email,
          username: body.username || body.name,
          preferredName: body.preferredName || body.name || '',
          password: body.password,
          role: body.role === 'admin' ? 'admin' : 'learner',
          cefrLevel: body.cefrLevel || 'B1',
          helpLang: body.helpLang || 'de',
          learningGoal: body.learningGoal || '',
          actorUserId: auth.user.id
        });
        sendJson(res, out.status, out);
        return true;
      }

      if (pathname === '/api/admin/tabs' && method === 'GET') {
        sendJson(res, 200, {
          tabs: TAB_METADATA,
          defaultTabs: DEFAULT_USER_TABS,
          presets: TAB_PRESETS,
          allTabIds: ALL_APP_TABS
        });
        return true;
      }

      const userMatch = pathname.match(/^\/api\/admin\/users\/([^/]+)(\/inspect|\/backup|\/reset-code|\/usage|\/permissions)?$/);
      if (userMatch) {
        const targetId = userMatch[1];
        if ((userMatch[2] === '/inspect' || !userMatch[2]) && method === 'GET') {
          const users = await getAllUsers();
          const target = users.find((u) => u.id === targetId);
          if (!target) {
            sendJson(res, 404, { error: 'Benutzer nicht gefunden.' });
            return true;
          }
          const [memory, reports, usage] = await Promise.all([
            getUserMemory(targetId, target),
            listUserRecords(targetId, 'sessionReports', 20),
            getUserUsageRecord(targetId)
          ]);
          sendJson(res, 200, { user: sanitizeUser(target), memory, reports, usage });
          return true;
        }
        if (userMatch[2] === '/backup' && method === 'POST') {
          const b = await createUserBackup(targetId);
          await logSystemEvent({
            actorUserId: auth.user.id,
            action: 'backup_created',
            targetId,
            metadata: { backupId: b.backupId, filename: b.filename }
          });
          sendJson(res, 201, { ok: true, backup: b });
          return true;
        }
        if (userMatch[2] === '/reset-code' && method === 'POST') {
          const out = await issueAdminPasswordResetCode(auth.user, targetId);
          sendJson(res, out.status, out);
          return true;
        }
        if (userMatch[2] === '/usage' && method === 'PATCH') {
          const updatedUsage = await updateUserUsageLimits(targetId, body, auth.user.id);
          sendJson(res, 200, { ok: true, usage: updatedUsage });
          return true;
        }
        if (userMatch[2] === '/permissions' && method === 'PATCH') {
          const out = await updateUserByAdminOrSelf({
            targetUserId: targetId,
            patch: {
              allowedTabs: body.allowedTabs,
              tabPreset: body.tabPreset,
              resetDefaultTabs: Boolean(body.resetDefault || body.resetDefaultTabs)
            },
            actorUser: auth.user
          });
          sendJson(res, out.status, out);
          return true;
        }
        if (!userMatch[2] && method === 'PATCH') {
          const out = await updateUserByAdminOrSelf({
            targetUserId: targetId,
            patch: body,
            actorUser: auth.user
          });
          sendJson(res, out.status, out);
          return true;
        }
      }

      if (pathname === '/api/admin/providers' && method === 'GET') {
        const providers = await getProviderRegistry(env);
        sendJson(res, 200, { providers });
        return true;
      }

      if (pathname === '/api/admin/providers/reset-usage' && method === 'POST') {
        await resetProviderUsage(auth.user.id);
        sendJson(res, 200, { ok: true });
        return true;
      }

      const provMatch = pathname.match(/^\/api\/admin\/providers\/([^/]+)(\/test)?$/);
      if (provMatch) {
        const providerId = provMatch[1];
        if (provMatch[2] === '/test' && method === 'POST') {
          const resTest = await testProviderConnection(providerId, env);
          sendJson(res, 200, resTest);
          return true;
        }
        if (!provMatch[2] && method === 'PATCH') {
          const updated = await updateProviderConfig(providerId, body, env);
          if (!updated) {
            sendJson(res, 404, { error: 'Anbieter nicht gefunden.' });
            return true;
          }
          await logSystemEvent({
            actorUserId: auth.user.id,
            action: 'provider_config_updated',
            targetId: providerId,
            metadata: { enabled: updated.enabled, priority: updated.priority, model: updated.model }
          });
          sendJson(res, 200, { provider: updated });
          return true;
        }
      }

      if (pathname === '/api/admin/improvements' && method === 'GET') {
        const improvements = await getImprovements();
        sendJson(res, 200, { improvements });
        return true;
      }

      const impMatch = pathname.match(/^\/api\/admin\/improvements\/([^/]+)$/);
      if (impMatch && method === 'PATCH') {
        const updated = await updateImprovementStatus(impMatch[1], body.status || 'approved', auth.user.id);
        if (!updated) {
          sendJson(res, 404, { error: 'Verbesserungseintrag nicht gefunden.' });
          return true;
        }
        sendJson(res, 200, { improvement: updated });
        return true;
      }

      // Autonomous Self-Learning & Self-Improving Control Endpoints (Admin RBAC)
      if (pathname === '/api/admin/autonomy/status' && method === 'GET') {
        await warmupAdaptiveOverlay();
        const overview = await getAutonomyAdminOverview();
        sendJson(res, 200, overview);
        return true;
      }

      if (pathname === '/api/admin/autonomy/level' && method === 'PATCH') {
        const updated = await setAutonomyLevel(body.level, auth.user.id);
        sendJson(res, 200, { ok: true, autonomyLevel: updated.autonomyLevel, state: updated });
        return true;
      }

      if (pathname === '/api/admin/autonomy/run-cycle' && method === 'POST') {
        const report = await runAutonomousImprovementCycle({
          actor: auth.user.id,
          minPatternThreshold: body.minPatternThreshold,
          runFullTests: body.runFullTests !== false
        });
        sendJson(res, 200, { ok: true, report });
        return true;
      }

      const autoPropMatch = pathname.match(/^\/api\/admin\/autonomy\/proposals\/([^/]+)\/(approve|reject)$/);
      if (autoPropMatch && method === 'POST') {
        const prop = await reviewProposal(autoPropMatch[1], autoPropMatch[2], auth.user.id);
        if (!prop) {
          sendJson(res, 404, { error: 'Autonomer Vorschlag nicht gefunden.' });
          return true;
        }
        sendJson(res, 200, { ok: true, proposal: prop });
        return true;
      }

      if (pathname === '/api/admin/autonomy/rollback' && method === 'POST') {
        const rb = await executeRollback({
          deploymentId: body.deploymentId || null,
          reason: body.reason || 'manual_admin_rollback',
          actor: auth.user.id
        });
        sendJson(res, 200, { ok: true, rollback: rb });
        return true;
      }

      if (pathname === '/api/admin/autonomy/evaluate' && method === 'POST') {
        const evalRes = await evaluateDeploymentHealth(body.deploymentId || null, body.postMetricsOverride || null);
        sendJson(res, 200, { ok: true, evaluation: evalRes });
        return true;
      }

      if (pathname === '/api/admin/policies' && method === 'GET') {
        const policies = await getPolicies();
        sendJson(res, 200, { policies });
        return true;
      }

      if (pathname === '/api/admin/policies' && method === 'PATCH') {
        const policies = await updatePolicies(body);
        sendJson(res, 200, { policies });
        return true;
      }

      if (pathname === '/api/admin/backup' && method === 'POST') {
        const users = await getAllUsers();
        const targets = body.userId ? users.filter((u) => u.id === body.userId) : users;
        const created = [];
        for (const u of targets) {
          const b = await createUserBackup(u.id);
          created.push({ userId: u.id, backupId: b.backupId, filename: b.filename });
        }
        await logSystemEvent({
          actorUserId: auth.user.id,
          action: 'backup_created',
          metadata: { count: created.length }
        });
        sendJson(res, 200, { ok: true, backups: created });
        return true;
      }
    }

    return false;
  } catch (err) {
    await logErrorEvent({ source: 'v2-router', pathname, method, message: err.message || 'Server error' });
    sendJson(res, 500, { error: err.message || 'Interner Serverfehler' });
    return true;
  }
}
