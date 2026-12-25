import { checkRateLimit, getBackendCapabilities, handleTutorRequest } from '../lib/tutor-core.js';

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'GET') {
    return res.status(200).json({ status: 'ok', ...getBackendCapabilities(process.env) });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const ip = req.headers['x-forwarded-for']?.split(',')[0]?.trim() || 'client';
  if (!checkRateLimit(ip)) {
    return res.status(429).json({ error: 'Zu viele Anfragen. Bitte warte einen Moment.' });
  }

  const result = await handleTutorRequest(req.body, process.env);
  return res.status(result.status).json(result.body);
}
