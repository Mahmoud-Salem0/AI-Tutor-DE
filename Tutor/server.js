import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkRateLimit, getBackendCapabilities, handleTutorRequest, streamTutorSse } from './lib/tutor-core.js';
import { handleLiveKitTokenRequest } from './api/livekit-token.js';
import { handleRealtimeSessionRequest } from './api/realtime-session.js';
import { handleTtsRequest } from './api/tts.js';
import { handleSttRequest } from './api/stt.js';;
import { handleV2ApiRequest } from './lib/v2-router.js';
import { authenticateRequest, userHasTabAccess } from './lib/auth.js';
import { buildContinuityContext, getUserMemory } from './lib/memory-engine.js';
import { ensureStorageInitialized, readUserRecord, writeUserRecord } from './lib/storage.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.join(__dirname, 'public');
const PORT = Number(process.env.PORT || 3000);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8'
};

function setSecurityHeaders(res) {
  res.setHeader(
    'Content-Security-Policy',
    "frame-ancestors 'self' https://sites.google.com https://*.sites.google.com https://*.googleusercontent.com https://*.google.com;"
  );
  res.setHeader(
    'Permissions-Policy',
    'microphone=(self "https://sites.google.com" "https://*.googleusercontent.com"), autoplay=(self "https://sites.google.com" "https://*.googleusercontent.com")'
  );
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 512_000) {
        reject(new Error('Payload too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function isV2ApiPath(pathname) {
  return (
    pathname.startsWith('/api/auth/') ||
    pathname === '/api/memory' ||
    pathname.startsWith('/api/memory/') ||
    pathname.startsWith('/api/sessions/') ||
    pathname === '/api/reports' ||
    pathname.startsWith('/api/reports/') ||
    pathname === '/api/feedback' ||
    pathname === '/api/telemetry' ||
    pathname.startsWith('/api/autonomy/') ||
    pathname === '/api/tutor-routed' ||
    pathname === '/api/word-lookup' ||
    pathname.startsWith('/api/usage/') ||
    pathname.startsWith('/api/users/') ||
    pathname.startsWith('/api/admin/')
  );
}

async function enrichLearnerProfileFromSession(req, body) {
  try {
    const auth = await authenticateRequest(req, process.env);
    if (!auth?.user) return body;
    const memory = await getUserMemory(auth.user.id, auth.user);
    const continuity = buildContinuityContext(memory, auth.user);
    const lp = { ...(body.learnerProfile || {}) };
    if (!lp.continuityContext) lp.continuityContext = continuity.promptBlock;
    if (!lp.level && auth.user.cefrLevel) lp.level = auth.user.cefrLevel;
    return { ...body, learnerProfile: lp };
  } catch {
    return body;
  }
}

export function createServer() {
  ensureStorageInitialized().catch(() => {});

  return http.createServer(async (req, res) => {
    setSecurityHeaders(res);
    const reqUrl = new URL(req.url || '/', `http://localhost:${PORT}`);
    const pathname = reqUrl.pathname;
    const ip = req.socket?.remoteAddress || 'local';

    // 0. AI Deutsch Tutor 2.0 API routes (Auth, Memory, Reports, Feedback, Multi-LLM, Admin)
    if (isV2ApiPath(pathname)) {
      if (!checkRateLimit(`${ip}:v2`)) {
        res.writeHead(429, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: 'Zu viele Anfragen. Bitte warte einen Moment.' }));
        return;
      }
      try {
        const body = req.method === 'GET' || req.method === 'HEAD' ? {} : await readJsonBody(req);
        const handled = await handleV2ApiRequest(req, res, pathname, body, process.env);
        if (handled) return;
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: err.message || 'Bad request' }));
        return;
      }
    }

    // 1. /api/tutor (GET capabilities / POST structured AI tutor & translator)
    if (pathname === '/api/tutor') {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      if (req.method === 'GET') {
        res.writeHead(200);
        res.end(JSON.stringify({ status: 'ok', v2Enabled: true, ...getBackendCapabilities(process.env) }));
        return;
      }
      if (req.method !== 'POST') {
        res.writeHead(405);
        res.end(JSON.stringify({ error: 'Method not allowed' }));
        return;
      }
      if (!checkRateLimit(ip)) {
        res.writeHead(429);
        res.end(JSON.stringify({ error: 'Zu viele Anfragen. Bitte warte einen Moment.' }));
        return;
      }
      try {
        const rawBody = await readJsonBody(req);
        const auth = await authenticateRequest(req, process.env);
        if (auth?.user) {
          const reqMode = String(rawBody?.mode || 'chat');
          const reqTabs =
            reqMode === 'translate'
              ? ['translator']
              : reqMode === 'exam-generate'
                ? ['assessment']
                : reqMode === 'word-lookup'
                  ? ['dashboard', 'tutor', 'modules', 'srs', 'translator', 'assessment']
                  : ['tutor'];
          if (!reqTabs.some((t) => userHasTabAccess(auth.user, t))) {
            res.writeHead(403);
            res.end(JSON.stringify({ mode: 'forbidden', code: 'TAB_ACCESS_DENIED', error: 'Zugriff verweigert: Dieser Bereich wurde vom Administrator für dein Konto deaktiviert.' }));
            return;
          }
        }
        const body = await enrichLearnerProfileFromSession(req, rawBody);
        const result = await handleTutorRequest(body, process.env);
        res.writeHead(result.status);
        res.end(JSON.stringify(result.body));
      } catch (err) {
        res.writeHead(400);
        res.end(JSON.stringify({ error: err.message || 'Bad request' }));
      }
      return;
    }

    // 2. /api/tutor-stream (POST SSE streaming for low-latency live voice)
    if (pathname === '/api/tutor-stream') {
      if (req.method !== 'POST') {
        res.writeHead(405, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: 'Method not allowed' }));
        return;
      }
      if (!checkRateLimit(ip)) {
        res.writeHead(429, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: 'Zu viele Anfragen. Bitte warte einen Moment.' }));
        return;
      }
      try {
        const rawBody = await readJsonBody(req);
        const auth = await authenticateRequest(req, process.env);
        if (auth?.user && !userHasTabAccess(auth.user, 'tutor')) {
          res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ mode: 'forbidden', code: 'TAB_ACCESS_DENIED', error: 'Zugriff verweigert: Der Live-Sprachtutor wurde vom Administrator deaktiviert.' }));
          return;
        }
        const body = await enrichLearnerProfileFromSession(req, rawBody);
        await streamTutorSse(body, res, process.env);
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: err.message || 'Bad request' }));
      }
      return;
    }

    // 2b. /api/tts (POST natural female German neural TTS)
    if (pathname === '/api/tts') {
      if (req.method !== 'POST') {
        res.writeHead(405, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: 'Method not allowed' }));
        return;
      }
      try {
        const body = await readJsonBody(req);
        const out = await handleTtsRequest(body, process.env);
        res.writeHead(out.status, { 'Content-Type': out.contentType, 'Cache-Control': 'no-store' });
        res.end(out.body);
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: err.message || 'Bad request' }));
      }
      return;
    }

    // 2c. /api/stt (POST zero-cost Groq Whisper STT fallback for iOS Chrome / Firefox)
    if (pathname === '/api/stt') {
      if (req.method !== 'POST') {
        res.writeHead(405, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: 'Method not allowed' }));
        return;
      }
      try {
        const body = await readJsonBody(req, 6 * 1024 * 1024);
        const out = await handleSttRequest(body, process.env);
        res.writeHead(out.status, { 'Content-Type': out.contentType, 'Cache-Control': 'no-store' });
        res.end(out.body);
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: err.message || 'Bad request' }));
      }
      return;
    }

    // 3. /api/livekit-token (POST signed LiveKit WebRTC room token)
    if (pathname === '/api/livekit-token') {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      if (req.method !== 'POST') {
        res.writeHead(405);
        res.end(JSON.stringify({ error: 'Method not allowed' }));
        return;
      }
      try {
        const body = await readJsonBody(req);
        const result = handleLiveKitTokenRequest(body, process.env);
        res.writeHead(result.status);
        res.end(JSON.stringify(result.body));
      } catch (err) {
        res.writeHead(400);
        res.end(JSON.stringify({ error: err.message || 'Bad request' }));
      }
      return;
    }

    // 4. /api/realtime-session (POST OpenAI Realtime WebRTC ephemeral secret)
    if (pathname === '/api/realtime-session') {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      if (req.method !== 'POST') {
        res.writeHead(405);
        res.end(JSON.stringify({ error: 'Method not allowed' }));
        return;
      }
      try {
        const body = await readJsonBody(req);
        const result = await handleRealtimeSessionRequest(body, process.env);
        res.writeHead(result.status);
        res.end(JSON.stringify(result.body));
      } catch (err) {
        res.writeHead(400);
        res.end(JSON.stringify({ error: err.message || 'Bad request' }));
      }
      return;
    }

    // 5. /api/profile (GET/POST strictly isolated per authenticated user)
    if (pathname === '/api/profile') {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      const auth = await authenticateRequest(req, process.env);
      if (!auth?.user) {
        if (req.method === 'GET') {
          res.writeHead(200);
          res.end(JSON.stringify({ persisted: false, authenticated: false }));
          return;
        }
        res.writeHead(401);
        res.end(JSON.stringify({ error: 'Authentication required' }));
        return;
      }
      if (req.method === 'GET') {
        const saved = await readUserRecord(auth.user.id, 'profile', 'app-state.json', null);
        res.writeHead(200);
        res.end(JSON.stringify(saved || { persisted: false, authenticated: true }));
        return;
      }
      if (req.method === 'POST') {
        try {
          const body = await readJsonBody(req);
          await writeUserRecord(auth.user.id, 'profile', 'app-state.json', {
            persisted: true,
            userId: auth.user.id,
            updatedAt: new Date().toISOString(),
            profile: body
          });
          res.writeHead(200);
          res.end(JSON.stringify({ status: 'saved', userId: auth.user.id }));
        } catch (err) {
          res.writeHead(400);
          res.end(JSON.stringify({ error: err.message }));
        }
        return;
      }
      res.writeHead(405);
      res.end(JSON.stringify({ error: 'Method not allowed' }));
      return;
    }

    // Static file serving from public/
    const safeRel = pathname === '/' ? '/index.html' : pathname;
    const resolvedPath = path.normalize(path.join(PUBLIC_DIR, safeRel));
    if (!resolvedPath.startsWith(PUBLIC_DIR)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }

    try {
      const data = await fs.readFile(resolvedPath);
      const ext = path.extname(resolvedPath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      res.end(data);
    } catch {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 Not Found');
    }
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const server = createServer();
  server.listen(PORT, () => {
    const caps = getBackendCapabilities(process.env);
    console.log(`DeutschMeister AI 2.0 listening on port ${PORT}`, caps);
  });
}
