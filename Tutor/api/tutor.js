import { authenticateRequest, userHasTabAccess } from '../lib/auth.js';
import { checkUserAiQuota, logSystemEvent, recordPersistentProviderUsage, recordUserAiUsage } from '../lib/storage.js';
import { checkRateLimit, getBackendCapabilities, handleTutorRequest } from '../lib/tutor-core.js';

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'GET') {
    return res.status(200).json({ status: 'ok', ...getBackendCapabilities(process.env) });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const ip = req.headers['x-forwarded-for']?.split(',')[0]?.trim() || 'client';
  if (!checkRateLimit(ip)) {
    return res.status(429).json({ error: 'Zu viele Anfragen. Bitte warte einen Moment.' });
  }

  // Enforce per-user tab authorization & AI quota when authenticated
  let authUserId = null;
  try {
    const auth = await authenticateRequest(req, process.env);
    if (auth?.user?.id) {
      authUserId = auth.user.id;
      const reqMode = String(req.body?.mode || 'chat');
      const reqTabs =
        reqMode === 'translate'
          ? ['translator']
          : reqMode === 'exam-generate'
            ? ['assessment']
            : reqMode === 'word-lookup'
              ? ['dashboard', 'tutor', 'modules', 'srs', 'translator', 'assessment']
              : ['tutor'];
      if (!reqTabs.some((t) => userHasTabAccess(auth.user, t))) {
        await logSystemEvent({
          actorUserId: authUserId,
          action: 'tab_access_denied',
          targetId: `/api/tutor:${reqMode}`,
          metadata: { requiredTabs: reqTabs, allowedTabs: auth.user.allowedTabs || [] }
        });
        return res.status(403).json({
          mode: 'forbidden',
          code: 'TAB_ACCESS_DENIED',
          error: 'Zugriff verweigert: Dieser Bereich wurde vom Administrator für dein Konto deaktiviert.'
        });
      }
      const quota = await checkUserAiQuota(authUserId);
      if (!quota.allowed) {
        return res.status(quota.status || 429).json({
          mode: 'quota_exceeded',
          error: quota.error,
          usage: quota.usage
        });
      }
    }
  } catch {
    // Non-blocking fallback for unauthenticated requests
  }

  const started = Date.now();
  const result = await handleTutorRequest(req.body, process.env);
  const latencyMs = Date.now() - started;

  // Persist provider & user usage telemetry
  if (result?.body?.provider) {
    const ok = result.status >= 200 && result.status < 300 && result.body.mode === 'live-ai';
    const estTokens = Math.max(
      180,
      Math.ceil((JSON.stringify(req.body?.message || '').length + JSON.stringify(result.body?.data || '').length) / 4)
    );
    await Promise.allSettled([
      recordPersistentProviderUsage(result.body.provider, {
        ok,
        latencyMs,
        estTokens,
        estCostUsd: (estTokens / 1000) * (result.body.provider === 'openai' ? 0.0004 : 0.00025),
        lastStatus: ok ? 'healthy' : 'error',
        lastError: ok ? '' : result.body?.error || ''
      }),
      authUserId && ok ? recordUserAiUsage(authUserId, { calls: 1, tokens: estTokens, providerId: result.body.provider }) : Promise.resolve()
    ]);
  }

  return res.status(result.status).json(result.body);
}
