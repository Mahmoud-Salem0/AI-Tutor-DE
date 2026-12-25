import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkRateLimit, getBackendCapabilities, handleTutorRequest, streamTutorSse } from './api/tutor-core.js';
import { handleLiveKitTokenRequest } from './api/livekit-token.js';
import { handleRealtimeSessionRequest } from './api/realtime-session.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');
const PROFILE_FILE = path.join(DATA_DIR, 'learner-profile.json');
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
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 200_000) {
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

export function createServer() {
  return http.createServer(async (req, res) => {
    setSecurityHeaders(res);
    const reqUrl = new URL(req.url || '/', `http://localhost:${PORT}`);
    const pathname = reqUrl.pathname;
    const ip = req.socket?.remoteAddress || 'local';

    // 1. /api/tutor (GET capabilities / POST structured AI tutor & translator)
    if (pathname === '/api/tutor') {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      if (req.method === 'GET') {
        res.writeHead(200);
        res.end(JSON.stringify({ status: 'ok', ...getBackendCapabilities(process.env) }));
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
        const body = await readJsonBody(req);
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
        const body = await readJsonBody(req);
        await streamTutorSse(body, res, process.env);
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

    // 5. /api/profile (GET/POST optional server-side persistent learning profile)
    if (pathname === '/api/profile') {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      if (req.method === 'GET') {
        try {
          const raw = await fs.readFile(PROFILE_FILE, 'utf8');
          res.writeHead(200);
          res.end(raw);
        } catch {
          res.writeHead(200);
          res.end(JSON.stringify({ persisted: false }));
        }
        return;
      }
      if (req.method === 'POST') {
        try {
          const body = await readJsonBody(req);
          await fs.mkdir(DATA_DIR, { recursive: true });
          await fs.writeFile(PROFILE_FILE, JSON.stringify({ persisted: true, updatedAt: new Date().toISOString(), profile: body }, null, 2), 'utf8');
          res.writeHead(200);
          res.end(JSON.stringify({ status: 'saved' }));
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
    console.log(`DeutschMeister AI Tutor listening on port ${PORT}`, caps);
  });
}
