import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const importLocal = (rel) => import(pathToFileURL(path.join(rootDir, rel)).href);

const {
  GERMAN_PHONEME_RULES,
  scoreGermanPronunciation,
  buildPronunciationRevisionItem,
  detectWordPhonemes
} = await importLocal('public/js/engine/pronunciation.js');
const { lookupGermanWordLocal } = await importLocal('public/js/engine/word-lookup.js');
const { parseImportedReaderText } = await importLocal('public/js/engine/reader.js');

let passed = 0;
async function test(name, fn) {
  await fn();
  passed += 1;
  console.log(`  PASS: ${name}`);
}

await test('1. Exact German sentence scores 100% with zero missed words', () => {
  const res = scoreGermanPronunciation(
    'Ich möchte bitte einen Termin beim Arzt vereinbaren.',
    'Ich möchte bitte einen Termin beim Arzt vereinbaren'
  );
  assert.equal(res.overallScore, 100);
  assert.equal(res.missedCount, 0);
  assert.equal(res.phonemeFeedback.length, 0);
});

await test('2. Umlaut & Ich-Laut confusion flagged with targeted phoneme tips', () => {
  const res = scoreGermanPronunciation(
    'Ich möchte über die Straße sprechen.',
    'Ik mochte uber die Strasse prechen'
  );
  assert.ok(res.overallScore < 95 && res.overallScore > 20);
  const umlautWord = res.wordResults.find((w) => w.target === 'möchte' || w.target === 'über');
  assert.ok(umlautWord && umlautWord.status === 'close' && umlautWord.umlautMismatch === true);
  assert.ok(res.phonemeFeedback.some((p) => p.id === 'umlaut_front_rounded'));
});

await test('3. German phoneme detector identifies ch, sch/st/sp, ei/ie, z, pf, ß', () => {
  assert.ok(GERMAN_PHONEME_RULES.length >= 7);
  assert.ok(detectWordPhonemes('sprechen').some((r) => r.id === 'sch_st_sp'));
  assert.ok(detectWordPhonemes('sprechen').some((r) => r.id === 'ich_ach_laut'));
  assert.ok(detectWordPhonemes('Zeit').some((r) => r.id === 'z_tz_affricate'));
  assert.ok(detectWordPhonemes('Zeit').some((r) => r.id === 'ei_ie_diphthong'));
  assert.ok(detectWordPhonemes('Apfel').some((r) => r.id === 'pf_cluster'));
  assert.ok(detectWordPhonemes('Straße').some((r) => r.id === 'eszett_sharp_s'));
});

await test('4. buildPronunciationRevisionItem creates valid Revision Queue payload', () => {
  const res = scoreGermanPronunciation('Ich möchte einen Apfel.', 'Ich mochte einen');
  const item = buildPronunciationRevisionItem('Ich möchte einen Apfel.', res);
  assert.equal(item.skill, 'Aussprache');
  assert.ok(item.promptDe.includes('Aussprache üben'));
  assert.ok(item.correctAnswer.includes('Apfel'));
});

await test('5. Interactive Reader inline local dictionary returns article, plural, EN & AR', () => {
  const entry = lookupGermanWordLocal('Termin', 'Ich habe morgen einen Termin.');
  assert.ok(entry);
  assert.equal(entry.article, 'der');
  assert.ok(entry.plural.includes('Termine'));
  assert.ok(entry.meaningEn.toLowerCase().includes('appointment'));
  assert.ok(entry.meaningAr.length > 0);
});

await test('6. parseImportedReaderText strips Markdown syntax and counts words cleanly', () => {
  const parsed = parseImportedReaderText('# Kapitel 1\n\n**Guten Morgen!** Ich lerne __Deutsch__.\n\n\nBis bald!', 'Notizen_B2.md');
  assert.equal(parsed.title, 'Notizen_B2');
  assert.ok(!parsed.text.includes('#'));
  assert.ok(!parsed.text.includes('**'));
  assert.ok(parsed.text.includes('Guten Morgen!'));
  assert.ok(parsed.wordCount >= 8);
});

await test('7. Service Worker v17+ precaches pronunciation.js and V4.3.x versions match', () => {
  const sw = fs.readFileSync(path.join(rootDir, 'public/sw.js'), 'utf8');
  const swMatch = sw.match(/deutschmeister-shell-v(\d+)/);
  assert.ok(swMatch && Number(swMatch[1]) >= 17);
  assert.ok(sw.includes('/js/engine/pronunciation.js'));
  const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
  assert.match(pkg.version, /^4\.[3-9]\.\d+$/);
  const html = fs.readFileSync(path.join(rootDir, 'public/index.html'), 'utf8');
  assert.ok(html.includes('v' + pkg.version));
  const manifest = fs.readFileSync(path.join(rootDir, 'IMPROVEMENT_MANIFEST.md'), 'utf8');
  assert.ok(manifest.includes('"stableVersion": "' + pkg.version + '"'));
  assert.ok(manifest.includes('Future Improvements Roadmap'));
});

console.log(`ALL ${passed}/7 V4.3.0 VERIFICATION CHECKS PASSED!`);
