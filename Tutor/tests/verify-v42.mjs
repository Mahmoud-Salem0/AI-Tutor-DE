import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const importLocal = (rel) => import(pathToFileURL(path.join(rootDir, rel)).href);

const { AdaptiveVadGate } = await importLocal('public/js/engine/vad-gate.js');
const {
  READER_PASSAGES,
  tokenizeGermanText,
  normalizeGermanToken,
  nextWordStatus,
  computePassageStats
} = await importLocal('public/js/engine/reader.js');
const { CommuteSprintSession } = await importLocal('public/js/engine/commute-sprint.js');
const { LiveVoiceSession } = await importLocal('public/js/engine/live-voice.js');
const { loadState, setWordStatus, getWordStatusCounts, resetState } = await importLocal('public/js/engine/state.js');

let passed = 0;
async function test(name, fn) {
  await fn();
  passed += 1;
  console.log(`  PASS: ${name}`);
}

console.log('Running DeutschMeister AI V4.2.0 Verification Suite...');

await test('1. AdaptiveVadGate rejects low-energy silence and broadband white noise', () => {
  const vad = new AdaptiveVadGate({ onsetFramesRequired: 2, hangoverMs: 200 });
  const silence = new Float32Array(128).fill(0.002);
  assert.equal(vad.evaluateFrame(silence, null, 1000).isSpeech, false);
  assert.equal(vad.evaluateFrame(silence, null, 1020).isSpeech, false);

  const noisy = new Float32Array(128);
  for (let i = 0; i < 128; i += 1) noisy[i] = i % 2 === 0 ? 0.15 : -0.15;
  const flatFreq = new Uint8Array(64).fill(180);
  const rNoise = vad.evaluateFrame(noisy, flatFreq, 1040);
  assert.equal(rNoise.isSpeech, false);
  assert.ok(rNoise.flatness > 0.9);
});

await test('2. AdaptiveVadGate detects tonal speech onset and holds through hangover', () => {
  const vad = new AdaptiveVadGate({ onsetFramesRequired: 2, hangoverMs: 300 });
  const voice = new Float32Array(128);
  for (let i = 0; i < 128; i += 1) voice[i] = Math.sin((i / 128) * Math.PI * 6) * 0.25;
  const harmonicFreq = new Uint8Array(64).fill(2);
  harmonicFreq[3] = 220;
  harmonicFreq[6] = 190;
  harmonicFreq[10] = 140;

  assert.equal(vad.evaluateFrame(voice, harmonicFreq, 2000).rawSpeech, true);
  assert.equal(vad.evaluateFrame(voice, harmonicFreq, 2020).isSpeech, true);

  const silence = new Float32Array(128).fill(0.001);
  assert.equal(vad.evaluateFrame(silence, null, 2150).isSpeech, true);
  assert.equal(vad.evaluateFrame(silence, null, 2400).isSpeech, false);
});

await test('3. AdaptiveVadGate supports optional Silero ONNX predictor hook', () => {
  const vad = new AdaptiveVadGate({ onsetFramesRequired: 1, sileroThreshold: 0.55 });
  vad.attachSileroOnnx(() => 0.88);
  const res = vad.evaluateFrame(new Float32Array(128).fill(0.001), null, 3000);
  assert.equal(res.source, 'silero-onnx');
  assert.equal(res.isSpeech, true);
  assert.equal(vad.getStats().sileroAttached, true);
});

await test('4. LiveVoiceSession exposes AdaptiveVadGate stats and Silero hook', () => {
  const session = new LiveVoiceSession();
  const stats = session.getVadStats();
  assert.ok(stats && typeof stats.noiseFloorRms === 'number');
  session.attachSileroOnnx(() => 0.1);
  assert.equal(session.getVadStats().sileroAttached, true);
});

await test('5. Interactive Reader covers A1-C2 passages and preserves German umlauts & ß', () => {
  const levels = new Set(READER_PASSAGES.map((p) => p.level));
  for (const lv of ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']) assert.ok(levels.has(lv));
  const tokens = tokenizeGermanText('„Grüße aus Österreich!“ — E-Mail-Adresse: Straße.');
  const words = tokens.filter((t) => t.type === 'word').map((t) => t.text);
  assert.deepEqual(words, ['Grüße', 'aus', 'Österreich', 'E-Mail-Adresse', 'Straße']);
  assert.equal(normalizeGermanToken('„Grüße!“'), 'grüße');
  assert.equal(nextWordStatus('new'), 'learning');
  assert.equal(nextWordStatus('learning'), 'known');
  assert.equal(nextWordStatus('known'), 'new');
});

await test('6. Per-word LingQ mastery status persists in state.js and updates passage stats', () => {
  resetState();
  setWordStatus('Straße', 'known');
  setWordStatus('Grüße', 'learning');
  const st = loadState();
  assert.equal(st.wordStatus['straße'], 'known');
  assert.equal(st.wordStatus['grüße'], 'learning');
  const counts = getWordStatusCounts();
  assert.equal(counts.known, 1);
  assert.equal(counts.learning, 1);
  const pStats = computePassageStats('Grüße auf der Straße.', st.wordStatus);
  assert.equal(pStats.uniqueWords, 4);
  assert.equal(pStats.knownCount, 1);
  assert.equal(pStats.learningCount, 1);
  assert.equal(pStats.newCount, 2);
});

await test('7. CommuteSprintSession runs prompt -> pause -> reveal -> done cleanly', async () => {
  const spoken = [];
  const phases = [];
  const sprint = new CommuteSprintSession({
    cards: [{ id: 'c1', german: 'der Termin', en: 'the appointment', exampleDe: 'Ich habe einen Termin.' }],
    pauseMs: 1500,
    speakFn: async (text) => { spoken.push(text); },
    onUpdate: (snap) => { if (phases[phases.length - 1] !== snap.state) phases.push(snap.state); }
  });
  sprint.start();
  await new Promise((r) => setTimeout(r, 1800));
  assert.ok(phases.includes('prompt'));
  assert.ok(phases.includes('pause'));
  assert.ok(phases.includes('reveal'));
  assert.equal(sprint.state, 'done');
  assert.equal(sprint.completedCount, 1);
  assert.equal(spoken.length, 2);
  sprint.stop();
});

await test('8. Service Worker precaches V4.2.0 modules and versions are >= 4.2.0', () => {
  const sw = fs.readFileSync(path.join(rootDir, 'public/sw.js'), 'utf8');
  assert.match(sw, /deutschmeister-shell-v(1[6-9]|[2-9]\d)/);
  assert.ok(sw.includes('/js/engine/vad-gate.js'));
  assert.ok(sw.includes('/js/engine/reader.js'));
  assert.ok(sw.includes('/js/engine/commute-sprint.js'));
  const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
  assert.match(pkg.version, /^4\.[2-9]\.\d+$/);
  const html = fs.readFileSync(path.join(rootDir, 'public/index.html'), 'utf8');
  assert.match(html, /v4\.[2-9]\.\d+/);
  const manifest = fs.readFileSync(path.join(rootDir, 'IMPROVEMENT_MANIFEST.md'), 'utf8');
  assert.match(manifest, /"stableVersion":\s*"4\.[2-9]\.\d+"/);
});

console.log(`ALL ${passed}/8 V4.2.0 VERIFICATION CHECKS PASSED!`);
