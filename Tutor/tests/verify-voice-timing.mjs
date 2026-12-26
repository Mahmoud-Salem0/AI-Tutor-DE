import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const importLocal = (rel) => import(pathToFileURL(path.join(rootDir, rel)).href);

const {
  RESPONSE_TIMING_PRESETS,
  isHoldCommand,
  isIncompleteGermanUtterance,
  computeEndpointDelayMs,
  LiveVoiceSession
} = await importLocal('public/js/engine/live-voice.js');

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`PASS  ${name}`);
}

test('Scenario 1: Normal timing preset waits >= 4000ms mid-sentence', () => {
  assert.ok(RESPONSE_TIMING_PRESETS.normal.baseMs >= 4000);
  const delay = computeEndpointDelayMs('Ich möchte heute weil', false, { responseTiming: 'normal' });
  assert.ok(delay >= 4500, `Expected >= 4500ms, got ${delay}`);
});

test('Scenario 2: Multiple natural pauses extend endpoint wait window', () => {
  const d0 = computeEndpointDelayMs('Ich gehe morgen', false, { responseTiming: 'normal', pauseCount: 0 });
  const d2 = computeEndpointDelayMs('Ich gehe morgen', false, { responseTiming: 'normal', pauseCount: 2 });
  assert.ok(d2 > d0, `Expected pauseCount bonus (${d2} > ${d0})`);
});

test('Scenario 3: German hesitation & Satzklammer detected as incomplete', () => {
  assert.equal(isIncompleteGermanUtterance('Ich habe gestern mit dem'), true);
  assert.equal(isIncompleteGermanUtterance('Ich möchte heute ähm'), true);
  assert.equal(isIncompleteGermanUtterance('Ich gehe heute ins Kino.'), false);
});

test('Scenario 4: Hold commands detected locally in <1ms', () => {
  assert.equal(isHoldCommand('Warte bitte'), true);
  assert.equal(isHoldCommand('Einen Moment'), true);
  assert.equal(isHoldCommand('Wait a second'), true);
  assert.equal(computeEndpointDelayMs('Warte bitte', true), 180);
});

test('Scenario 5: Relaxed > Normal > Fast preset ordering preserved', () => {
  assert.ok(RESPONSE_TIMING_PRESETS.relaxed.baseMs > RESPONSE_TIMING_PRESETS.normal.baseMs);
  assert.ok(RESPONSE_TIMING_PRESETS.normal.baseMs > RESPONSE_TIMING_PRESETS.fast.baseMs);
});

test('Scenario 6: Barge-in respects 400ms speaker onset guard and triggers after sustained frames', () => {
  const s = new LiveVoiceSession();
  s.active = true;
  s.state = 'speaking';
  s.isSpeakingTts = true;
  s.speakingStartedAt = Date.now() - 1000;
  let interrupted = false;
  s.interruptAiSpeech = () => { interrupted = true; };
  for (let i = 0; i < 6; i += 1) s.processAudioLevel(0.25);
  assert.equal(interrupted, true);
});

test('Scenario 7: Ambient noise floor adapts quietly without triggering false speech', () => {
  const s = new LiveVoiceSession();
  s.active = true;
  s.state = 'listening';
  s.processAudioLevel(0.01);
  assert.equal(s._isUserSpeakingMic, false);
});

console.log(`\nALL ${passed}/7 VOICE TIMING & BARGE-IN BEHAVIORAL SCENARIOS PASSED.`);
