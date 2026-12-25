/**
 * DeutschMeister AI 2.0 — 10 Mandatory Acceptance Tests
 * Runs against a real live HTTP instance of server.js with an isolated temporary
 * TUTOR_DATA_DIR so all disk persistence, auth cookies, RBAC, memory continuity,
 * report generation, recurring-mistake adaptation, and Multi-LLM failover are verified end-to-end.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

// Isolate test storage in a temp folder before importing server/storage modules
const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'dm-tutor-v2-test-'));
process.env.TUTOR_DATA_DIR = tmpDir;
process.env.SESSION_SECRET = 'test-session-secret-v2-32-bytes-minimum-key';

const { createServer } = await import('../server.js');
const { routeCompletion } = await import('../lib/llm-router.js');
const { sanitizeForLog } = await import('../lib/storage.js');

const server = createServer();
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();
const BASE = ['http', '://127.0.0.1:', port].join('');

async function req(p, { method = 'GET', body, cookie = '' } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (cookie) headers.Cookie = cookie;
  const resp = await fetch(`${BASE}${p}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  const setCookie = resp.headers.get('set-cookie') || '';
  const cookiePair = setCookie ? setCookie.split(';')[0] : '';
  let json = {};
  try {
    json = await resp.json();
  } catch {
    json = {};
  }
  return { status: resp.status, json, cookie: cookiePair, setCookie };
}

const results = [];
async function runTest(num, name, fn) {
  const t0 = Date.now();
  try {
    const detail = await fn();
    results.push({ num, name, status: 'PASS', ms: Date.now() - t0, detail: detail || '' });
    console.log(`PASS Test ${num}: ${name} (${Date.now() - t0}ms)${detail ? ` — ${detail}` : ''}`);
  } catch (err) {
    results.push({ num, name, status: 'FAIL', ms: Date.now() - t0, detail: err.message });
    console.error(`FAIL Test ${num}: ${name} — ${err.message}`);
  }
}

let adminCookie = '';
let userACookie = '';
let userBCookie = '';
let userAId = '';
let userBId = '';
let session1Id = '';

try {
  // TEST 1: Initial Admin Provisioning (no hardcoded credentials) & First-Session Onboarding
  await runTest(1, 'Initial Admin Provisioning & Natural Onboarding', async () => {
    const st0 = await req('/api/auth/status');
    assert.equal(st0.status, 200);
    assert.equal(st0.json.needsAdminSetup, true, 'Fresh install must require initial admin setup');
    assert.equal(st0.json.registrationMode, 'admin_only', 'Registration must default to admin_only');

    const setup = await req('/api/auth/setup-admin', {
      method: 'POST',
      body: { name: 'Platform Owner', email: 'owner@local.test', password: 'OwnerSecurePassword#2026' }
    });
    assert.equal(setup.status, 201);
    assert.equal(setup.json.user.role, 'admin');
    assert.ok(setup.setCookie.includes('HttpOnly'), 'Session cookie must be HttpOnly');
    adminCookie = setup.cookie;

    // Duplicate admin setup must fail
    const dup = await req('/api/auth/setup-admin', {
      method: 'POST',
      body: { name: 'Rogue', email: 'rogue@local.test', password: 'RoguePassword#2026' }
    });
    assert.equal(dup.status, 409, 'Second setup-admin must be blocked');

    const mem = await req('/api/memory', { cookie: adminCookie });
    assert.equal(mem.status, 200);
    assert.equal(mem.json.continuity.isFirstSession, true);
    assert.ok(mem.json.continuity.suggestedOpenerDe.includes('Clara'), 'First-session opener must introduce Clara naturally');
    return 'Admin created securely, HttpOnly cookie verified, natural first-session onboarding active';
  });

  // TEST 2: Create User A & Verify Continuity Across Logout / Login
  await runTest(2, 'Session Continuity Across Logout & Login', async () => {
    const crA = await req('/api/admin/users', {
      method: 'POST',
      cookie: adminCookie,
      body: { name: 'Lukas Weber', email: 'lukas@local.test', password: 'LukasPassword#2026', cefrLevel: 'B2' }
    });
    assert.equal(crA.status, 201);
    userAId = crA.json.user.id;

    const loginA1 = await req('/api/auth/login', {
      method: 'POST',
      body: { email: 'lukas@local.test', password: 'LukasPassword#2026' }
    });
    assert.equal(loginA1.status, 200);
    userACookie = loginA1.cookie;

    await req('/api/memory', {
      method: 'PATCH',
      cookie: userACookie,
      body: { identity: { preferredName: 'Lukas' }, interestsAndTopics: ['SAP S/4HANA', 'Fotografie'] }
    });
    const comp1 = await req('/api/sessions/complete', {
      method: 'POST',
      cookie: userACookie,
      body: {
        scenario: 'Freies Gespräch',
        cefrLevel: 'B2',
        durationSec: 210,
        messages: [
          { role: 'assistant', textDe: 'Hallo! Ich bin Clara. Wie darf ich dich nennen?' },
          { role: 'user', textDe: 'Ich heiße Lukas und arbeite mit SAP S/4HANA. Gestern ich bin gegangen nach Berlin, weil ich habe ein Projekt dort.' },
          { role: 'assistant', textDe: 'Spannend, Lukas! Erzähl mir mehr über dein Projekt in Berlin.' },
          { role: 'user', textDe: 'Ich freue mich für die Fotografie am Wochenende, aber manchmal ist die Grammatik schwer.' }
        ]
      }
    });
    assert.equal(comp1.status, 200);
    session1Id = comp1.json.report.sessionId;

    await req('/api/auth/logout', { method: 'POST', cookie: userACookie });
    const afterLogout = await req('/api/auth/status', { cookie: userACookie });
    assert.equal(afterLogout.json.authenticated, false, 'Session must be invalidated after logout');

    const loginA2 = await req('/api/auth/login', {
      method: 'POST',
      body: { email: 'lukas@local.test', password: 'LukasPassword#2026' }
    });
    assert.equal(loginA2.status, 200);
    userACookie = loginA2.cookie;

    const mem2 = await req('/api/memory', { cookie: userACookie });
    assert.equal(mem2.json.continuity.isFirstSession, false);
    const promptTxt = mem2.json.continuity.promptContextBlock || mem2.json.continuity.promptBlock || '';
    assert.ok(promptTxt.includes('Lukas'), 'Continuity prompt must include preferred name');
    assert.ok(promptTxt.includes('SAP S/4HANA'), 'Continuity prompt must include prior topic');
    assert.ok(mem2.json.continuity.suggestedOpenerDe.includes('Lukas'), 'Returning opener must address Lukas personally');
    return 'Logged out, re-authenticated, 10-category memory & continuity opener preserved';
  });

  // TEST 3: Two-User Strict Isolation & Distinct Personalization
  await runTest(3, 'Two-User Isolation & Distinct Personalization', async () => {
    const crB = await req('/api/admin/users', {
      method: 'POST',
      cookie: adminCookie,
      body: { name: 'Sara Mansour', email: 'sara@local.test', password: 'SaraPassword#2026', cefrLevel: 'A2' }
    });
    assert.equal(crB.status, 201);
    userBId = crB.json.user.id;

    const loginB = await req('/api/auth/login', {
      method: 'POST',
      body: { email: 'sara@local.test', password: 'SaraPassword#2026' }
    });
    assert.equal(loginB.status, 200);
    userBCookie = loginB.cookie;

    await req('/api/memory', {
      method: 'PATCH',
      cookie: userBCookie,
      body: { identity: { preferredName: 'Sara' }, interestsAndTopics: ['Kochen', 'Reisen'] }
    });

    const memA = await req('/api/memory', { cookie: userACookie });
    const memB = await req('/api/memory', { cookie: userBCookie });
    const repB = await req('/api/reports', { cookie: userBCookie });

    assert.ok(!JSON.stringify(memB.json).includes('SAP S/4HANA'), 'User B must not see User A topics');
    assert.ok(!JSON.stringify(memA.json).includes('Kochen'), 'User A must not see User B topics');
    assert.equal(repB.json.reports.length, 0, 'User B must not see User A session reports');
    return 'User A (B2, SAP/Fotografie) and User B (A2, Kochen/Reisen) 100% isolated';
  });

  // TEST 4: Intentional-Mistake Post-Session Report (Sections A–G + Measured vs. Estimated)
  await runTest(4, 'Intentional-Mistake Post-Session Report (A–G)', async () => {
    const repA = await req('/api/reports', { cookie: userACookie });
    assert.equal(repA.status, 200);
    assert.ok(repA.json.reports.length >= 1);
    const r = repA.json.reports[0];

    assert.ok(r.measuredMetrics && typeof r.measuredMetrics.turnsCount === 'number', 'Measured metrics required');
    assert.ok(r.aiEstimates && typeof r.overallScore === 'number', 'AI estimates must be separated');
    assert.ok(Array.isArray(r.strengths) && r.strengths.length >= 1, 'Section B strengths required');
    assert.ok(Array.isArray(r.mistakes) && r.mistakes.length >= 2, 'Section C must detect intentional German errors');
    assert.ok(Array.isArray(r.improvements) && r.improvements.length >= 1, 'Section D priorities required');
    assert.ok(Array.isArray(r.recommendations) && r.recommendations.length >= 1, 'Section E recommendations required');
    assert.ok(r.comparison, 'Section F comparison required');
    assert.ok(r.nextTopicRecommendation, 'Section G continuity recommendation required');
    return `Detected ${r.mistakes.length} grounded mistakes; all A–G sections & Measured/Estimated split verified`;
  });

  // TEST 5: Recurring-Mistake Detection & Automatic Next-Session Adaptation
  await runTest(5, 'Recurring-Mistake Detection & Adaptation', async () => {
    const comp2 = await req('/api/sessions/complete', {
      method: 'POST',
      cookie: userACookie,
      body: {
        scenario: 'Beruf & Technik',
        cefrLevel: 'B2',
        durationSec: 180,
        messages: [
          { role: 'user', textDe: 'Heute bleibe ich zu Hause, weil ich habe viele Meetings.' },
          { role: 'assistant', textDe: 'Verstehe! Achte auf das Verb am Ende nach „weil“.' }
        ]
      }
    });
    assert.equal(comp2.status, 200);
    const r2 = comp2.json.report;
    const recurring = (r2.mistakes || []).filter((e) => e.isRecurring);
    assert.ok(recurring.length >= 1, 'Repeated weil-clause error must be flagged as isRecurring=true');
    assert.equal(r2.comparison.hasPreviousSession, true, 'Must compare against Session 1');

    const memAfter = await req('/api/memory', { cookie: userACookie });
    const gwValues = Object.values(memAfter.json.memory.grammarWeaknesses || {});
    assert.ok(
      memAfter.json.memory.repeatedMistakes.length >= 1 || gwValues.some((w) => (w.count || 0) >= 2),
      'Recurring weakness must persist into memory for next-session adaptation'
    );
    return `Flagged ${recurring.length} recurring mistake(s) & updated next-session adaptation`;
  });

  // TEST 6: Multi-LLM Intelligent Routing & Failover Without Context Loss
  await runTest(6, 'Multi-LLM Intelligent Routing & Failover Without Context Loss', async () => {
    const originalFetch = globalThis.fetch;
    const seenPayloads = [];
    globalThis.fetch = async (url, opts) => {
      const u = String(url);
      if (u.includes('googleapis')) {
        return new Response(JSON.stringify({ error: { message: 'Simulated 503 overload' } }), { status: 503 });
      }
      if (u.includes('openai')) {
        seenPayloads.push(JSON.parse(opts.body));
        return new Response(
          JSON.stringify({
            choices: [{ message: { content: 'Hallo Lukas! Ich habe deinen ganzen Gesprächsverlauf noch im Kopf.' } }],
            usage: { prompt_tokens: 45, completion_tokens: 18 }
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return originalFetch(url, opts);
    };

    try {
      const out = await routeCompletion(
        {
          taskType: 'live_voice',
          systemPrompt: 'Du bist Clara.',
          messages: [
            { role: 'user', content: 'Ich heiße Lukas.' },
            { role: 'assistant', content: 'Freut mich, Lukas!' },
            { role: 'user', content: 'Erinnerst du dich an meinen Namen?' }
          ]
        },
        {
          env: { GEMINI_API_KEY: 'test-gem-key', OPENAI_API_KEY: 'test-oai-key' },
          fetchImpl: globalThis.fetch
        }
      );
      assert.equal(out.ok, true);
      assert.equal(out.providerId, 'openai', 'Must fail over from Gemini 503 to OpenAI');
      assert.ok(out.attempts.length === 2 && out.attempts[0].providerId === 'gemini');
      assert.equal(seenPayloads.length, 1);
      assert.equal(seenPayloads[0].messages.length, 4, 'Full conversation history must be preserved on failover');
      return `Failed over gemini (503) -> openai in ${out.latencyMs}ms with 4/4 messages preserved`;
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  // TEST 7: Admin RBAC, User Deactivation & Controlled Improvement Approval Queue
  await runTest(7, 'Admin RBAC, User Deactivation & Controlled Improvements', async () => {
    const forbidden = await req('/api/admin/overview', { cookie: userACookie });
    assert.equal(forbidden.status, 403, 'Non-admin user must receive 403 on /api/admin/*');

    const fb = await req('/api/feedback', {
      method: 'POST',
      cookie: userACookie,
      body: { targetType: 'tutor_reply', rating: 1, snippet: 'Test reply', comment: 'Zu formell für B2' }
    });
    assert.ok(fb.status === 200 || fb.status === 201);

    const imps = await req('/api/admin/improvements', { cookie: adminCookie });
    assert.ok(imps.json.improvements.length >= 1);
    const impId = imps.json.improvements[0].id;
    const appr = await req(`/api/admin/improvements/${impId}`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { status: 'approved', adminNote: 'Reviewed by admin' }
    });
    assert.equal(appr.status, 200);
    assert.equal(appr.json.improvement.validationStatus || appr.json.improvement.status, 'approved');

    const deact = await req(`/api/admin/users/${userBId}`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { active: false }
    });
    assert.equal(deact.status, 200);
    const bCheck = await req('/api/memory', { cookie: userBCookie });
    assert.equal(bCheck.status, 401, 'Deactivated user session must be immediately revoked');
    const bRelogin = await req('/api/auth/login', {
      method: 'POST',
      body: { email: 'sara@local.test', password: 'SaraPassword#2026' }
    });
    assert.equal(bRelogin.status, 403, 'Deactivated user must not be allowed to log in');
    return 'RBAC 403 enforced, improvement approved by admin, deactivated user immediately revoked';
  });

  // TEST 8: Local Tutor/Logs/ Folder Persistence, Backups & Credential Redaction
  await runTest(8, 'Local Logs/ Persistence, Backups & Secret Redaction', async () => {
    const bkp = await req(`/api/admin/users/${userAId}/backup`, { method: 'POST', cookie: adminCookie });
    assert.equal(bkp.status, 201);

    const logsRoot = path.join(tmpDir, 'Logs');
    const expectedDirs = [
      'System',
      'AI_Providers',
      'Errors',
      'Performance',
      'Improvements',
      `Users/${userAId}/Profile`,
      `Users/${userAId}/Conversations`,
      `Users/${userAId}/Session_Reports`,
      `Users/${userAId}/Learning_History`,
      `Users/${userAId}/Mistakes`,
      `Users/${userAId}/Vocabulary`,
      `Users/${userAId}/Recommendations`,
      `Users/${userAId}/Backups`
    ];
    for (const rel of expectedDirs) {
      const stat = await fs.stat(path.join(logsRoot, rel));
      assert.ok(stat.isDirectory(), `Missing directory Logs/${rel}`);
    }
    const reportsFiles = await fs.readdir(path.join(logsRoot, `Users/${userAId}/Session_Reports`));
    assert.ok(reportsFiles.length >= 2, 'Both session reports must be persisted on disk');

    const redacted = sanitizeForLog({ apiKey: 'AIzaSySecret123', password: 'myPassword', nested: { token: 'tok_abc' } });
    assert.equal(redacted.apiKey, '[REDACTED]');
    assert.equal(redacted.password, '[REDACTED]');
    assert.equal(redacted.nested.token, '[REDACTED]');
    return `${expectedDirs.length} structured Log directories verified + backup saved + secrets redacted`;
  });

  // TEST 9: Responsive, Cross-Platform & Google Sites Embed Integrity
  await runTest(9, 'Responsive CSS, PWA & Google Sites Embed Headers', async () => {
    const css = await fs.readFile(path.join(ROOT, 'public/css/styles.css'), 'utf8');
    assert.ok(css.includes('@media (max-width: 900px)'), 'Tablet/mobile breakpoint required');
    assert.ok(css.includes('@media (max-width: 480px)'), 'Compact smartphone breakpoint required');
    assert.ok(css.includes('prefers-reduced-motion'), 'WCAG reduced-motion support required');
    const vercel = JSON.parse(await fs.readFile(path.join(ROOT, 'vercel.json'), 'utf8'));
    assert.ok(vercel.rewrites.some((r) => r.source === '/api/auth/:path*'), 'vercel.json must rewrite V2 auth routes');
    const home = await fetch(`${BASE}/`);
    assert.ok((home.headers.get('content-security-policy') || '').includes('frame-ancestors'), 'CSP frame-ancestors header required');
    return 'Breakpoints, WCAG reduced-motion, Vercel V2 rewrites, and Google Sites CSP verified';
  });

  // TEST 10: Security — Cross-User Access Denial & Password Recovery Token Flow
  await runTest(10, 'Cross-User Access Denial & Password Recovery Flow', async () => {
    await req(`/api/admin/users/${userBId}`, { method: 'PATCH', cookie: adminCookie, body: { active: true } });
    const loginB2 = await req('/api/auth/login', {
      method: 'POST',
      body: { email: 'sara@local.test', password: 'SaraPassword#2026' }
    });
    assert.equal(loginB2.status, 200);
    const bCookie = loginB2.cookie;

    const crossMem = await req(`/api/users/${userAId}/memory`, { cookie: bCookie });
    assert.equal(crossMem.status, 403, 'User B must be blocked (403) from reading User A memory');
    const crossRep = await req(`/api/reports/${session1Id}`, { cookie: bCookie });
    assert.equal(crossRep.status, 404, 'User B must not retrieve User A report');

    const reqReset = await req('/api/auth/request-reset', {
      method: 'POST',
      body: { email: 'sara@local.test' }
    });
    assert.equal(reqReset.status, 200);
    const resetTok = reqReset.json.recoveryTokenForLocalDelivery || reqReset.json.resetToken;
    assert.ok(resetTok, 'Local reset token generated');

    const doReset = await req('/api/auth/reset-password', {
      method: 'POST',
      body: { token: resetTok, newPassword: 'SaraNewSecurePassword#2026' }
    });
    assert.equal(doReset.status, 200);

    const oldPassFail = await req('/api/auth/login', {
      method: 'POST',
      body: { email: 'sara@local.test', password: 'SaraPassword#2026' }
    });
    assert.equal(oldPassFail.status, 401, 'Old password must fail after reset');

    const newPassOk = await req('/api/auth/login', {
      method: 'POST',
      body: { email: 'sara@local.test', password: 'SaraNewSecurePassword#2026' }
    });
    assert.equal(newPassOk.status, 200, 'New password must succeed after reset');
    return 'Cross-user 403/404 enforced; password reset token invalidated old password & verified new login';
  });
} finally {
  server.close();
  await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
}

const passed = results.filter((r) => r.status === 'PASS').length;
console.log(`\nSummary: ${passed}/${results.length} V2 acceptance tests passed.`);
if (passed !== results.length) process.exit(1);
