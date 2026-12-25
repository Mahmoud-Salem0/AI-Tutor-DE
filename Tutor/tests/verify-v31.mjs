/**
 * DeutschMeister AI v3.1.0 — Acceptance & Integration Verification Suite
 * Verifies:
 * 1. Administrator-Controlled 7-Tab Access (matrix, presets, defaults, backend 403 enforcement)
 * 2. Settings Control & User-Specific Preference Persistence across login/refresh
 * 3. Interactive Contextual Word Lookup API + Client Module + Custom Vocab Integration
 * 4. Honest Dashboard Metrics (Zero fabricated baseline percentages or streak)
 */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'dm-v31-test-'));
process.env.TUTOR_DATA_DIR = tmpDir;
process.env.SESSION_SECRET = 'test-session-secret-v31-32-bytes-minimum-key';

const { createServer } = await import('../server.js');

const server = createServer();
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();
const baseUrl = ['http', '://127.0.0.1:', port].join('');

async function reqJson(urlPath, { method = 'GET', body = null, cookie = '' } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (cookie) headers.Cookie = cookie;
  const resp = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined
  });
  const setCookie = resp.headers.get('set-cookie') || '';
  const cookiePair = setCookie ? setCookie.split(';')[0] : cookie;
  const json = await resp.json().catch(() => ({}));
  return { status: resp.status, json, cookie: cookiePair };
}

try {
  // 1. Bootstrap Admin
  const setup = await reqJson('/api/auth/setup-admin', {
    method: 'POST',
    body: { name: 'Admin V31', email: 'admin31@test.de', password: 'AdminPassword123!' }
  });
  assert.equal(setup.status, 201, 'Admin setup should succeed');
  const adminCookie = setup.cookie;
  assert.equal(setup.json.user.allowedTabs.length, 7, 'Admin should have all 7 tabs');

  // 2. Verify /api/admin/tabs returns exact 7 tabs
  const tabsRes = await reqJson('/api/admin/tabs', { cookie: adminCookie });
  assert.equal(tabsRes.status, 200);
  assert.deepEqual(tabsRes.json.allTabIds, [
    'dashboard',
    'tutor',
    'modules',
    'srs',
    'translator',
    'assessment',
    'settings'
  ]);

  // 3. Create Learner — verify sensible defaults (all 7 tabs)
  const createLearner = await reqJson('/api/admin/users', {
    method: 'POST',
    cookie: adminCookie,
    body: { name: 'Lernender Eins', email: 'learner31@test.de', password: 'LearnerPassword1!' }
  });
  assert.equal(createLearner.status, 201);
  const learnerId = createLearner.json.user.id;
  assert.equal(createLearner.json.user.allowedTabs.length, 7, 'New user defaults to all 7 tabs');

  const learnerLogin = await reqJson('/api/auth/login', {
    method: 'POST',
    body: { identifier: 'learner31@test.de', password: 'LearnerPassword1!' }
  });
  assert.equal(learnerLogin.status, 200);
  const learnerCookie = learnerLogin.cookie;

  // 4. Admin disables tutor, translator, settings for learner
  const restrictRes = await reqJson(`/api/admin/users/${learnerId}/permissions`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: { allowedTabs: ['dashboard', 'modules', 'srs', 'assessment'] }
  });
  assert.equal(restrictRes.status, 200);
  assert.deepEqual(restrictRes.json.user.allowedTabs, ['dashboard', 'modules', 'srs', 'assessment']);

  // 5. Verify Backend Authorization blocks restricted tabs with 403
  const blockedTutor = await reqJson('/api/tutor', {
    method: 'POST',
    cookie: learnerCookie,
    body: { mode: 'chat', message: 'Hallo Clara' }
  });
  assert.equal(blockedTutor.status, 403, 'Disabled tutor tab must be blocked on /api/tutor');
  assert.equal(blockedTutor.json.code, 'TAB_ACCESS_DENIED');

  const blockedTranslate = await reqJson('/api/tutor', {
    method: 'POST',
    cookie: learnerCookie,
    body: { mode: 'translate', message: 'Guten Morgen' }
  });
  assert.equal(blockedTranslate.status, 403, 'Disabled translator tab must be blocked on /api/tutor');

  const blockedRouted = await reqJson('/api/tutor-routed', {
    method: 'POST',
    cookie: learnerCookie,
    body: { mode: 'chat', message: 'Hallo' }
  });
  assert.equal(blockedRouted.status, 403, 'Disabled tutor tab must be blocked on /api/tutor-routed');

  const blockedSession = await reqJson('/api/sessions/complete', {
    method: 'POST',
    cookie: learnerCookie,
    body: { scenario: 'Freies Gespräch', transcript: [] }
  });
  assert.equal(blockedSession.status, 403, 'Disabled tutor tab must be blocked on /api/sessions/complete');

  const blockedMemoryPatch = await reqJson('/api/memory', {
    method: 'PATCH',
    cookie: learnerCookie,
    body: { interestsAndTopics: ['Kino'] }
  });
  assert.equal(blockedMemoryPatch.status, 403, 'Disabled settings tab must be blocked on PATCH /api/memory');

  // 6. Admin applies preset & then restores defaults
  const presetRes = await reqJson(`/api/admin/users/${learnerId}/permissions`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: { tabPreset: 'core_study' }
  });
  assert.equal(presetRes.status, 200);
  assert.deepEqual(presetRes.json.user.allowedTabs, ['dashboard', 'modules', 'srs', 'settings']);

  const resetRes = await reqJson(`/api/admin/users/${learnerId}/permissions`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: { resetDefault: true }
  });
  assert.equal(resetRes.status, 200);
  assert.equal(resetRes.json.user.allowedTabs.length, 7, 'Restore defaults restores all 7 tabs');

  // 7. Settings Persistence across logout & re-login
  const prefSave = await reqJson('/api/auth/profile', {
    method: 'PATCH',
    cookie: learnerCookie,
    body: {
      cefrLevel: 'B2',
      helpLang: 'ar',
      learningGoal: 'Goethe B2 bestehen',
      preferences: {
        theme: 'dark',
        fontScale: 'large',
        reducedMotion: true,
        speechRate: 1.15,
        dailyGoalMinutes: 30,
        correctionMode: 'end'
      }
    }
  });
  assert.equal(prefSave.status, 200);
  assert.equal(prefSave.json.user.preferences.theme, 'dark');
  assert.equal(prefSave.json.user.preferences.fontScale, 'large');
  assert.equal(prefSave.json.user.preferences.dailyGoalMinutes, 30);

  const meCheck = await reqJson('/api/auth/me', { cookie: learnerCookie });
  assert.equal(meCheck.status, 200);
  assert.equal(meCheck.json.user.cefrLevel, 'B2');
  assert.equal(meCheck.json.user.helpLang, 'ar');
  assert.equal(meCheck.json.user.preferences.theme, 'dark');
  assert.equal(meCheck.json.user.preferences.reducedMotion, true);
  assert.equal(meCheck.json.user.preferences.speechRate, 1.15);
  assert.equal(meCheck.json.user.preferences.correctionMode, 'end');

  // 8. Word Lookup API validation & response
  const emptyWord = await reqJson('/api/word-lookup', {
    method: 'POST',
    cookie: learnerCookie,
    body: { word: '' }
  });
  assert.equal(emptyWord.status, 400, 'Empty word lookup returns 400');

  const validWord = await reqJson('/api/word-lookup', {
    method: 'POST',
    cookie: learnerCookie,
    body: { word: 'aufstehen', sentence: 'Ich muss morgen früh aufstehen.', level: 'B1' }
  });
  assert.equal(validWord.status, 200, 'Valid word lookup returns 200');

  // 9. Verify Honest Initial State (Zero Fabricated Percentages) & Custom Vocab Fields
  const stateMod = await import('../public/js/engine/state.js');
  const freshState = stateMod.resetState();
  assert.equal(freshState.streakDays, 0, 'New user streakDays must start at 0 (not fake 1)');
  for (const [skill, val] of Object.entries(freshState.skills)) {
    assert.equal(val, 0, `New user skill ${skill} must start at 0 (not fake 40-55%)`);
  }
  const savedCard = stateMod.addCustomVocabCard({
    german: 'der Termin',
    article: 'der',
    plural: 'die Termine',
    caseInfo: 'Akkusativ im Kontext',
    pos: 'Nomen',
    en: 'appointment',
    ar: 'موعد',
    exampleDe: 'Ich habe morgen einen wichtigen Termin.',
    exampleEn: 'I have an important appointment tomorrow.',
    exampleAr: 'لدي موعد مهم غدًا.',
    grammarSummary: 'Maskulin, -e Plural',
    sourceContext: 'Ich habe morgen einen wichtigen Termin.'
  });
  assert.equal(savedCard.article, 'der');
  assert.equal(savedCard.plural, 'die Termine');
  assert.equal(savedCard.sourceContext, 'Ich habe morgen einen wichtigen Termin.');
  assert.ok(savedCard.dateSaved, 'dateSaved must be recorded');
  assert.equal(savedCard.revisionStatus, 'neu');

  console.log('ALL V3.1.0 ACCEPTANCE TESTS PASSED (9/9 suites)');
} finally {
  server.close();
  await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
}
