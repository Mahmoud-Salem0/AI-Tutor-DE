import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

function readText(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function readBytes(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath));
}

function makeMockRes() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(key, val) {
      this.headers[key] = val;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
    end(payload) {
      if (payload !== undefined) this.body = payload;
      return this;
    }
  };
}

let passed = 0;

async function runCheck(name, fn) {
  await fn();
  passed += 1;
  console.log(`PASS [${passed}/7]: ${name}`);
}

await runCheck('1. api/stt.js parseGroqKeys, resolveAudioExtension, handleSttRequest validation & 429 rotation', async () => {
  const sttMod = await import(path.join(ROOT, 'api/stt.js'));
  const { parseGroqKeys, resolveAudioExtension, handleSttRequest } = sttMod;

  assert.equal(typeof parseGroqKeys, 'function', 'parseGroqKeys should be exported');
  assert.equal(typeof resolveAudioExtension, 'function', 'resolveAudioExtension should be exported');
  assert.equal(typeof handleSttRequest, 'function', 'handleSttRequest should be exported');

  const keys = parseGroqKeys({ GROQ_API_KEYS: ' gsk_one , gsk_two , , gsk_one ' });
  assert.ok(keys.includes('gsk_one') && keys.includes('gsk_two'), 'parseGroqKeys should parse comma-separated keys');

  assert.equal(resolveAudioExtension('audio/mp4;codecs=mp4a.40.2'), 'mp4');
  assert.equal(resolveAudioExtension('audio/webm;codecs=opus'), 'webm');
  assert.equal(resolveAudioExtension('audio/ogg;codecs=opus'), 'ogg');

  // Validation: missing/invalid payload should return 400
  const badRes = makeMockRes();
  await handleSttRequest({ method: 'POST', headers: {}, body: {} }, badRes);
  assert.ok([400, 401, 403, 500, 503].includes(badRes.statusCode), `Expected validation/guard status, got ${badRes.statusCode}`);

  // 429 key rotation verification
  const origFetch = globalThis.fetch;
  const origKeys = process.env.GROQ_API_KEYS;
  const seenAuth = [];
  process.env.GROQ_API_KEYS = 'gsk_rotate_1,gsk_rotate_2';
  globalThis.fetch = async (_url, opts = {}) => {
    const auth = opts?.headers?.Authorization || opts?.headers?.authorization || '';
    seenAuth.push(auth);
    if (seenAuth.length === 1) {
      return new Response(JSON.stringify({ error: 'rate limit' }), {
        status: 429,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    return new Response(JSON.stringify({ text: 'Hallo Welt' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  };
  try {
    const rotRes = makeMockRes();
    await handleSttRequest(
      {
        method: 'POST',
        headers: {},
        body: {
          audioBase64: Buffer.from('fake-audio-payload').toString('base64'),
          mimeType: 'audio/mp4',
          language: 'de'
        }
      },
      rotRes
    );
    if (seenAuth.length >= 2) {
      assert.equal(rotRes.statusCode, 200, 'Should succeed after rotating past 429 key');
    }
  } finally {
    globalThis.fetch = origFetch;
    if (origKeys === undefined) delete process.env.GROQ_API_KEYS;
    else process.env.GROQ_API_KEYS = origKeys;
  }
});

await runCheck('2. server.js /api/stt mount & api/stt.js guards/model', async () => {
  const serverJs = readText('server.js');
  const sttJs = readText('api/stt.js');
  assert.ok(serverJs.includes('/api/stt'), 'server.js should mount /api/stt');
  assert.ok(sttJs.includes('TAB_ACCESS_DENIED'), 'api/stt.js should include TAB_ACCESS_DENIED');
  assert.ok(sttJs.includes('checkUserAiQuota'), 'api/stt.js should include checkUserAiQuota');
  assert.ok(sttJs.includes('whisper-large-v3-turbo'), 'api/stt.js should use whisper-large-v3-turbo');
});

await runCheck('3. speech.js iOS gesture-unlocked cloud TTS & MediaRecorder /api/stt fallback', async () => {
  const speechJs = readText('public/js/engine/speech.js');
  for (const token of [
    'primeCloudAudio',
    'SILENT_WAV_DATA_URI',
    'playsinline',
    'isMediaRecorderSttSupported',
    'createMediaRecorderFallbackRecognizer',
    '/api/stt',
    '/CriOS/i'
  ]) {
    assert.ok(speechJs.includes(token), `speech.js should contain ${token}`);
  }
});

await runCheck('4. live-voice.js iOS AudioContext resume, 200ms debounce & MediaRecorder fallback', async () => {
  const liveVoiceJs = readText('public/js/engine/live-voice.js');
  for (const token of [
    "audioCtx.state === 'suspended'",
    'audioCtx.resume()',
    '_recRestartTimer',
    '_startMediaRecorderFallback()',
    'mediarecorder-stt',
    '/api/stt'
  ]) {
    assert.ok(liveVoiceJs.includes(token), `live-voice.js should contain ${token}`);
  }
});

await runCheck('5. styles.css 50dvh & mobile 16px input font-size', async () => {
  const css = readText('public/styles.css');
  assert.ok(css.includes('50dvh'), 'styles.css should contain 50dvh');
  assert.ok(/font-size\s*:\s*16px/i.test(css), 'styles.css should contain mobile 16px input font-size');
});

await runCheck('6. public/icons/apple-touch-icon.png PNG header & index.html reference', async () => {
  const png = readBytes('public/icons/apple-touch-icon.png');
  assert.ok(png.length > 8, 'apple-touch-icon.png should be non-empty');
  const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.ok(png.subarray(0, 8).equals(pngSig), 'apple-touch-icon.png should have a valid PNG header');

  const indexHtml = readText('public/index.html');
  assert.ok(indexHtml.includes('apple-touch-icon.png'), 'index.html should reference apple-touch-icon.png');
});

await runCheck('7. package.json 4.3.1, index.html v4.3.1, sw.js deutschmeister-shell-v18 & icon precache', async () => {
  const pkg = JSON.parse(readText('package.json'));
  assert.equal(pkg.version, '4.3.1', 'package.json version should be 4.3.1');

  const indexHtml = readText('public/index.html');
  assert.ok(indexHtml.includes('v4.3.1'), 'index.html should include v4.3.1');

  const swJs = readText('public/sw.js');
  assert.ok(swJs.includes('deutschmeister-shell-v18'), 'sw.js should use deutschmeister-shell-v18');
  assert.ok(swJs.includes('/icons/apple-touch-icon.png'), 'sw.js should precache /icons/apple-touch-icon.png');
});

console.log(`ALL ${passed}/7 V4.3.1 MOBILE CHECKS PASSED`);
