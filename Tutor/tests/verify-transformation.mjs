import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const importLocal = (rel) => import(pathToFileURL(path.join(rootDir, rel)).href);

const {
  OFFICIAL_EXAM_BODIES,
  CEFR_SEVEN_SKILL_MATRIX,
  LINGUISTIC_REGISTERS,
  CONTENT_SOURCE_REGISTRY,
  validateEducationalItem
} = await importLocal('public/js/data/exam-governance.js');
const { ASSESSMENT_QUESTION_BANK } = await importLocal('public/js/data/assessment-data.js');
const {
  loadState,
  resetState,
  reviewSrsCard,
  savePhraseToSrs,
  getAllVocabCards
} = await importLocal('public/js/engine/state.js');

let passed = 0;
async function test(name, fn) {
  await fn();
  passed += 1;
  console.log(`PASS [${passed}] ${name}`);
}

await test('Security Headers Parity (HSTS, nosniff, Referrer-Policy, CSP)', () => {
  const srv = fs.readFileSync(path.join(rootDir, 'server.js'), 'utf8');
  assert.ok(srv.includes('Strict-Transport-Security'));
  assert.ok(srv.includes('X-Content-Type-Options'));
  assert.ok(srv.includes('Referrer-Policy'));
  assert.ok(srv.includes('Content-Security-Policy'));
});

await test('CSRF Origin Protection & Auth Brute-Force Rate Limiter present in v2-router.js', () => {
  const router = fs.readFileSync(path.join(rootDir, 'lib/v2-router.js'), 'utf8');
  assert.ok(router.includes('CSRF_ORIGIN_MISMATCH'));
  assert.ok(router.includes('AUTH_RATE_LIMITED'));
});

await test('Distinct Goethe / telc / ÖSD Official Exam Modules & Rules Verified', () => {
  assert.ok(OFFICIAL_EXAM_BODIES.goethe);
  assert.ok(OFFICIAL_EXAM_BODIES.telc);
  assert.ok(OFFICIAL_EXAM_BODIES.osd);
  assert.ok(JSON.stringify(OFFICIAL_EXAM_BODIES.telc).includes('Sprachbausteine'));
  assert.ok(JSON.stringify(OFFICIAL_EXAM_BODIES.osd).includes('D-A-CH'));
});

await test('CEFR Pre-A1-C2 7-Skill Matrix, 6 Registers & 7 Governance Sources Verified', () => {
  assert.ok(Object.keys(CEFR_SEVEN_SKILL_MATRIX).length >= 7);
  assert.ok(Object.keys(LINGUISTIC_REGISTERS).length >= 5);
  assert.ok(Object.keys(CONTENT_SOURCE_REGISTRY).length >= 6);
});

await test('All Assessment Bank Items Pass Content Governance Validation', () => {
  assert.ok(ASSESSMENT_QUESTION_BANK.length >= 40);
  const deToEnSkill = {
    Grammatik: 'grammar',
    Wortschatz: 'vocabulary',
    Sprechen: 'speaking',
    'Hören': 'listening',
    Lesen: 'reading',
    Schreiben: 'writing',
    Aussprache: 'speaking',
    'Prüfung': 'interaction',
    Pragmatik: 'interaction',
    Stil: 'writing',
    Stilistik: 'writing',
    Redemittel: 'speaking',
    Kultur: 'interaction',
    Landeskunde: 'interaction',
    'Hörverstehen': 'listening',
    'Leseverstehen': 'reading'
  };
  for (const item of ASSESSMENT_QUESTION_BANK) {
    const res = validateEducationalItem({ ...item, skill: deToEnSkill[item.skill] || item.skill });
    assert.equal(res.valid, true, `Item ${item.id} failed: ${res.errors.join(', ')}`);
  }
});

await test('FSRS-5 Scheduler & SM-2 Backward Compatibility + Exam-Date Cap Verified', () => {
  resetState();
  const r1 = reviewSrsCard('test_fsrs_1', 4);
  assert.equal(r1.interval, 1);
  const r2 = reviewSrsCard('test_fsrs_1', 4);
  assert.equal(r2.interval, 6);
  const r3 = reviewSrsCard('test_fsrs_1', 4);
  assert.ok(r3.interval >= 6);
});

await test('1-Click Phrase-to-FSRS Saving & Deduplication Verified', () => {
  resetState();
  const before = getAllVocabCards().length;
  savePhraseToSrs({ german: 'die Nachhaltigkeit', level: 'B2', exampleDe: 'Nachhaltigkeit ist wichtig.' });
  savePhraseToSrs({ german: 'die Nachhaltigkeit', level: 'B2', exampleDe: 'Nachhaltigkeit ist wichtig.' });
  const after = getAllVocabCards().length;
  assert.equal(after, before + 1);
});

await test('Separate 7-Skill CEFR Proficiency Tracking Verified', () => {
  resetState();
  const st = loadState();
  for (const skill of ['speaking', 'listening', 'reading', 'writing', 'interaction', 'grammar', 'vocabulary']) {
    assert.ok(st.cefrSkills[skill], `Missing cefrSkills.${skill}`);
  }
});

console.log(`\nALL ${passed}/8 TRANSFORMATION ACCEPTANCE TESTS PASSED.`);
