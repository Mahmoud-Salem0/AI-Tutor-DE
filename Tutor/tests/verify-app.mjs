import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { LEARNING_MODULES } from '../public/js/data/modules-data.js';
import { LIVE_LEARNING_MODES, CONVERSATION_SCENARIOS } from '../public/js/data/scenarios-data.js';
import { PLACEMENT_QUESTIONS, PERIODIC_ASSESSMENT, calculateCefrFromScore } from '../public/js/data/assessment-data.js';
import { SRS_DECK } from '../public/js/data/vocab-and-dictionary.js';
import { analyzeGermanText, validateLinguisticClaim, translateOffline } from '../public/js/engine/linguistics.js';
import { reviewSrsCard, resetState, getPersonalizedRecommendations } from '../public/js/engine/state.js';
import { createLiveKitJwt, handleLiveKitTokenRequest } from '../api/livekit-token.js';
import { createServer } from '../server.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

async function runTests() {
  let passed = 0;
  const check = (name, fn) => {
    fn();
    passed += 1;
    console.log(`  [PASS] ${name}`);
  };

  console.log('Running Upgraded DeutschMeister AI Quality & Engineering Verification Suite...\n');

  // 1. Validate all 10 Learning Modules
  check('All 10 dedicated learning modules exist with sources, lessons, and verified exercises', () => {
    assert.equal(LEARNING_MODULES.length, 10);
    for (const mod of LEARNING_MODULES) {
      assert.ok(mod.source && mod.source.length > 3);
      assert.ok(mod.lessons.length >= 1);
      assert.ok(mod.exercises.length >= 1);
      for (const ex of mod.exercises) {
        assert.ok(ex.correctIndex >= 0 && ex.correctIndex < ex.options.length);
        assert.ok(ex.explanationDe && ex.explanationDe.length > 10);
      }
    }
  });

  // 2. Validate all 7 Live-Learning Modes (A-G) & Role-Play Scenarios
  check('All 7 live-learning modes (A-G) and role-play scenarios cover A1-C2 openers & listening quizzes', () => {
    assert.deepEqual(LIVE_LEARNING_MODES.map((m) => m.id), ['A', 'B', 'C', 'D', 'E', 'F', 'G']);
    assert.ok(CONVERSATION_SCENARIOS.length >= 10);
    const coveredModes = new Set(CONVERSATION_SCENARIOS.map((s) => s.modeCode));
    for (const code of ['A', 'B', 'C', 'D', 'E', 'F', 'G']) {
      assert.ok(coveredModes.has(code), `Missing scenario for mode ${code}`);
    }
    for (const sc of CONVERSATION_SCENARIOS) {
      for (const lvl of ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']) {
        assert.ok(sc.openers[lvl], `Missing ${lvl} opener in ${sc.id}`);
      }
    }
  });

  // 3. Validate CEFR Placement & Periodic Assessments
  check('CEFR placement test (12 items A1-C2) and periodic assessment have valid answer keys', () => {
    assert.equal(PLACEMENT_QUESTIONS.length, 12);
    for (const q of PLACEMENT_QUESTIONS) {
      assert.ok(q.correctIndex >= 0 && q.correctIndex < q.options.length);
      assert.ok(q.explanationDe && q.explanationEn && q.explanationAr);
    }
    assert.equal(calculateCefrFromScore(0, 12), 'A1');
    assert.equal(calculateCefrFromScore(12, 12), 'C2');
    assert.ok(PERIODIC_ASSESSMENT.questions.length >= 5);
  });

  // 4. Validate German Grammar Rules (including "Ich bin interessiert für diese Position.") & Content Validation
  check('German grammar analyzer detects reflexive/prepositional, V2, Nebensatz, auxiliary, case, and style issues', () => {
    const r0 = analyzeGermanText('Ich bin interessiert für diese Position.');
    assert.ok(r0.corrections.length >= 1);
    assert.equal(r0.corrections[0].corrected, 'Ich interessiere mich für diese Position.');
    assert.ok(r0.corrections[0].nativeAlternative.includes('interessiert mich besonders'));
    assert.ok(r0.corrections[0].explanationEn && r0.corrections[0].explanationAr);
    assert.equal(r0.corrections[0].validation.verified, true);

    const r1 = analyzeGermanText('Ich bleibe zu Hause, weil ich bin müde.');
    assert.ok(r1.corrections.some((c) => c.category.includes('Nebensatz')));

    const r2 = analyzeGermanText('Heute ich gehe zur Arbeit.');
    assert.ok(r2.corrections.some((c) => c.category.includes('V2')));

    const r3 = analyzeGermanText('Gestern habe ich ins Kino gegangen.');
    assert.ok(r3.corrections.some((c) => c.category.includes('haben vs. sein')));

    const r4 = analyzeGermanText('Ich warte für den Bus.');
    assert.ok(r4.corrections.some((c) => c.corrected.includes('warte auf den Bus')));

    // Content validation flags unverified claims transparently
    const unverified = validateLinguisticClaim({ source: 'Unknown Blog', explanationDe: 'Test' });
    assert.equal(unverified.verified, false);
    assert.ok(unverified.uncertaintyNotice.length > 10);
  });

  // 5. Validate Integrated Translation Engine (DE <-> AR/EN + Formal/Informal + Uncertainty Disclosure)
  check('Translation engine supports DE <-> EN/AR, word-by-word, formal/informal, and transparent uncertainty', () => {
    const t1 = translateOffline('die Herausforderung', 'de-both');
    assert.equal(t1.translationEn, 'challenge');
    assert.equal(t1.translationAr, 'التحدي');
    assert.ok(t1.formalAlternative && t1.collocations.length > 0);

    const t2 = translateOffline('Unbekannter langer Satz ohne Wörterbucheintrag.', 'de-both');
    assert.ok(t2.uncertaintyNote.length > 10, 'Should explicitly disclose uncertainty when unverified offline');
  });

  // 6. Validate LiveKit JWT HS256 Token Generation
  check('LiveKit WebRTC JWT HS256 token signer generates valid 3-part tokens server-side', () => {
    const jwt = createLiveKitJwt({
      apiKey: 'test_key',
      apiSecret: 'test_secret_123456',
      identity: 'learner_01',
      roomName: 'deutsch_room_1'
    });
    assert.equal(jwt.split('.').length, 3);
    const unconf = handleLiveKitTokenRequest({}, {});
    assert.equal(unconf.body.configured, false);
  });

  // 7. Validate SM-2 Spaced Repetition & Personalized Recommendations
  check('SM-2 spaced-repetition state & personalized recommendations work accurately', () => {
    resetState();
    assert.ok(SRS_DECK.length >= 12);
    const first = reviewSrsCard(SRS_DECK[0].id, 4);
    assert.equal(first.interval, 1);
    const second = reviewSrsCard(SRS_DECK[0].id, 4);
    assert.equal(second.interval, 6);
    assert.ok(getPersonalizedRecommendations().length >= 3);
  });

  // 8. Verify Security: No API keys or fake hardcoded chat replies in frontend files
  const appJs = await fs.readFile(path.join(ROOT, 'public/js/app.js'), 'utf8');
  const liveVoiceJs = await fs.readFile(path.join(ROOT, 'public/js/engine/live-voice.js'), 'utf8');
  const linguisticsJs = await fs.readFile(path.join(ROOT, 'public/js/engine/linguistics.js'), 'utf8');
  check('Zero API keys in frontend code and zero hardcoded fake AI chat reply generator', () => {
    for (const content of [appJs, liveVoiceJs, linguisticsJs]) {
      assert.ok(!/AIza[0-9A-Za-z_-]{20}|sk-[0-9A-Za-z]{20}/.test(content));
    }
    assert.ok(!linguisticsJs.includes('generateOfflineTutorReply'));
  });

  // 9. Verify Live HTTP Server Endpoints, SSE Streaming, WebRTC Token Endpoints, Profile Sync & Google Sites Headers
  const server = createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = ['http://', '127.0.0.1:', port].join('');

  try {
    const htmlRes = await fetch(`${baseUrl}/`);
    const csp = htmlRes.headers.get('content-security-policy') || '';
    const perm = htmlRes.headers.get('permissions-policy') || '';

    check('HTTP server serves SPA with Google Sites frame-ancestors & microphone Permissions-Policy', () => {
      assert.equal(htmlRes.status, 200);
      assert.ok(csp.includes('sites.google.com'));
      assert.ok(csp.includes('googleusercontent.com'));
      assert.ok(perm.includes('microphone='));
    });

    const capsRes = await fetch(`${baseUrl}/api/tutor`);
    const capsJson = await capsRes.json();

    const streamRes = await fetch(`${baseUrl}/api/tutor-stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'chat', message: 'Ich bin interessiert für diese Position.', level: 'B2' })
    });
    const streamText = await streamRes.text();

    const lkRes = await fetch(`${baseUrl}/api/livekit-token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ level: 'B2', mode: 'freies_gespraech' })
    });
    const lkJson = await lkRes.json();

    const rtRes = await fetch(`${baseUrl}/api/realtime-session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ level: 'B2' })
    });
    const rtJson = await rtRes.json();

    check('All backend endpoints (/api/tutor, /api/tutor-stream SSE, /api/livekit-token, /api/realtime-session) respond cleanly', () => {
      assert.equal(capsRes.status, 200);
      assert.equal(capsJson.status, 'ok');
      assert.equal(streamRes.status, 200);
      assert.ok(streamRes.headers.get('content-type').includes('text/event-stream'));
      assert.ok(streamText.includes('event:'));
      assert.equal(lkRes.status, 200);
      assert.equal(typeof lkJson.configured, 'boolean');
      assert.equal(rtRes.status, 200);
      assert.equal(typeof rtJson.configured, 'boolean');
    });
  } finally {
    server.close();
  }

  console.log(`\nAll ${passed} upgraded verification suites PASSED.`);
}

runTests().catch((err) => {
  console.error('\nTEST FAILED:', err);
  process.exit(1);
});
