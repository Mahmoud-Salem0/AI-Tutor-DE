import { checkRateLimit, handleTutorRequest } from '../../api/tutor-core.js';

export async function handler(event) {
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  };

  if (event.httpMethod === 'GET') {
    const configured = Boolean(process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY);
    return { statusCode: 200, headers, body: JSON.stringify({ status: 'ok', liveAiConfigured: configured }) };
  }

  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, headers, body: JSON.stringify({ error: 'Method not allowed' }) };
  }

  const ip = event.headers?.['x-forwarded-for']?.split(',')[0]?.trim() || 'client';
  if (!checkRateLimit(ip)) {
    return { statusCode: 429, headers, body: JSON.stringify({ error: 'Zu viele Anfragen. Bitte warte einen Moment.' }) };
  }

  let payload = {};
  try {
    payload = JSON.parse(event.body || '{}');
  } catch {
    return { statusCode: 400, headers, body: JSON.stringify({ error: 'Invalid JSON payload' }) };
  }

  const result = await handleTutorRequest(payload, process.env);
  return { statusCode: result.status, headers, body: JSON.stringify(result.body) };
}
