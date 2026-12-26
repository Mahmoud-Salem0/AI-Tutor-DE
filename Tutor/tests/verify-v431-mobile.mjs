import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

let passed = 0;
async function runTest(name, fn) {
  await fn();
  passed += 1;
  console.log(`  [PASS] ${name}`);
}

await runTest('1. api/stt.js validates audio, maps iOS mp4/Android webm MIME, and rotates Groq keys on 429', async () => {
  const { parseGroqKeys, resolveAudioExtension, handleSttRequest } = await import('../api/stt.js');
  assert.deepEqual(parseGroqKeys({ GROQ_API_KEY: 'gsk_key_one_123456, gsk_key_two_654321' }), ['gsk_key_one_123456', 'gsk_key_two_654321']);
  assert.equal(resolveAudioExtension('audio/mp4;codecs=mp4a.40.2').ext, 'm4a');
  assert.equal(resolveAudioExtension('audio/webm;codecs=opus').ext, 'webm');
  const emptyRes = await handleSttRequest({}, { GROQ_API_KEY: 'gsk_key_one_123456' });
  assert.equal(emptyRes.status, 400);
  const sampleB64 = Buffer.alloc(512, 65).toString('base64');
  let attempts = 0;
  const mockFetch = async () => {
    attempts += 1;
    if (attempts === 1) return { status: 429, ok: false, text: async () => 'rate limited' };
    return { status: 200, ok: true, json: async () => ({ text: 'Guten Tag, ich lerne Deutsch.' }) };
  };
  const okRes = await handleSttRequest({ audioBase64: sampleB64, mimeType: 'audio/mp4', language: 'de' }, { GROQ_API_KEY: 'gsk_key_one_123456,gsk_key_two_654321' }, mockFetch);
  assert.equal(okRes.status, 200);
  assert.equal(JSON.parse(okRes.body).text, 'Guten Tag, ich lerne Deutsch.');
  assert.equal(attempts, 2);
});

await runTest('2. server.js mounts /api/stt and api/stt.js enforces TAB_ACCESS_DENIED & quota', async () => {
  const serverSrc = fs.readFileSync(path.join(rootDir, 'server.js'), 'utf8');
  const sttSrc = fs.readFileSync(path.join(rootDir, 'api/stt.js'), 'utf8');
  assert.ok(serverSrc.includes('/api/stt'));
  assert.ok(serverSrc.includes('handleSttRequest'));
  assert.ok(sttSrc.includes('TAB_ACCESS_DENIED'));
  assert.ok(sttSrc.includes('checkUserAiQuota'));
  assert.ok(sttSrc.includes('whisper-large-v3-turbo'));
});

await runTest('3. speech.js exports primeCloudAudio, pickSupportedRecorderMimeType & MediaRecorder /api/stt fallback', async () => {
  const speechSrc = fs.readFileSync(path.join(rootDir, 'public/js/engine/speech.js'), 'utf8');
  assert.ok(speechSrc.includes('primeCloudAudio'));
  assert.ok(speechSrc.includes('SILENT_WAV_DATA_URI'));
  assert.ok(speechSrc.includes('isMediaRecorderSttSupported'));
  assert.ok(speechSrc.includes('/api/stt'));
  assert.ok(speechSrc.includes('CriOS'));
});

await runTest('4. live-voice.js resumes AudioContext, debounces rec.onend, and includes MediaRecorder STT fallback', async () => {
  const lvSrc = fs.readFileSync(path.join(rootDir, 'public/js/engine/live-voice.js'), 'utf8');
  assert.ok(lvSrc.includes('audioCtx.resume'));
  assert.ok(lvSrc.includes('_recRestartTimer'));
  assert.ok(lvSrc.includes('_startMediaRecorderFallback'));
  assert.ok(lvSrc.includes('mediarecorder-stt'));
  assert.ok(lvSrc.includes('/api/stt'));
});

await runTest('5. styles.css enforces 16px mobile input font-size and 50dvh chat-box', async () => {
  const cssSrc = fs.readFileSync(path.join(rootDir, 'public/css/styles.css'), 'utf8');
  assert.ok(cssSrc.includes('50dvh'));
  assert.ok(cssSrc.includes('font-size: 16px'));
});

await runTest('6. public/icons/apple-touch-icon.png exists (valid PNG) and is referenced in index.html', async () => {
  const buf = fs.readFileSync(path.join(rootDir, 'public/icons/apple-touch-icon.png'));
  assert.ok(buf.length > 500);
  assert.deepEqual([...buf.subarray(0, 4)], [0x89, 0x50, 0x4e, 0x47]);
  const htmlSrc = fs.readFileSync(path.join(rootDir, 'public/index.html'), 'utf8');
  assert.ok(htmlSrc.includes('apple-touch-icon.png'));
});

await runTest('7. package.json, index.html, and sw.js (v18) are synchronized to v4.3.1', async () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
  const htmlSrc = fs.readFileSync(path.join(rootDir, 'public/index.html'), 'utf8');
  const swSrc = fs.readFileSync(path.join(rootDir, 'public/sw.js'), 'utf8');
  assert.equal(pkg.version, '4.3.1');
  assert.ok(htmlSrc.includes('v4.3.1'));
  assert.ok(swSrc.includes('deutschmeister-shell-v18'));
  assert.ok(swSrc.includes('/icons/apple-touch-icon.png'));
});

console.log(`ALL ${passed}/7 V4.3.1 MOBILE & IOS CHROME MIC CHECKS PASSED!`);
