/**
 * Secure LiveKit WebRTC Token Endpoint (Zero External Dependencies)
 * Signs LiveKit access tokens (HS256 JWT) strictly server-side using node:crypto.
 * Requires env vars: LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET
 */

import crypto from 'node:crypto';

function base64UrlEncode(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(String(input), 'utf8');
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

export function createLiveKitJwt({ apiKey, apiSecret, identity, roomName, metadata = '', ttlSeconds = 3600 }) {
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: 'HS256', typ: 'JWT' };
  const payload = {
    iss: apiKey,
    sub: identity,
    nbf: now - 10,
    exp: now + ttlSeconds,
    metadata,
    video: {
      room: roomName,
      roomJoin: true,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true
    }
  };
  const encodedHeader = base64UrlEncode(JSON.stringify(header));
  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const data = `${encodedHeader}.${encodedPayload}`;
  const sig = crypto.createHmac('sha256', apiSecret).update(data).digest();
  return `${data}.${base64UrlEncode(sig)}`;
}

export function handleLiveKitTokenRequest(body = {}, env = process.env) {
  const url = env.LIVEKIT_URL || '';
  const apiKey = env.LIVEKIT_API_KEY || '';
  const apiSecret = env.LIVEKIT_API_SECRET || '';

  if (!url || !apiKey || !apiSecret) {
    return {
      status: 200,
      body: {
        configured: false,
        error: 'LiveKit WebRTC ist nicht konfiguriert. Setze LIVEKIT_URL, LIVEKIT_API_KEY und LIVEKIT_API_SECRET auf dem Server.'
      }
    };
  }

  const level = String(body.level || 'B1').slice(0, 4);
  const mode = String(body.mode || 'freies_gespraech').slice(0, 40);
  const helpLang = String(body.helpLang || 'de').slice(0, 4);
  const identity = `learner_${crypto.randomBytes(4).toString('hex')}`;
  const roomName = `deutsch_tutor_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`;
  const metadata = JSON.stringify({ level, mode, helpLang });

  const token = createLiveKitJwt({ apiKey, apiSecret, identity, roomName, metadata });
  return {
    status: 200,
    body: {
      configured: true,
      url,
      roomName,
      identity,
      token
    }
  };
}

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const result = handleLiveKitTokenRequest(req.body || {}, process.env);
  return res.status(result.status).json(result.body);
}
