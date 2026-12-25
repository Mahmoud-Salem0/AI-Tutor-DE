/**
 * Vercel Serverless Entrypoint for AI Deutsch Tutor 2.0 API routes
 * Routes: /api/auth/*, /api/memory*, /api/sessions/*, /api/reports*,
 *         /api/feedback, /api/tutor-routed, /api/users/*, /api/admin/*
 */
import { handleV2ApiRequest } from '../lib/v2-router.js';

export default async function handler(req, res) {
  const reqUrl = new URL(req.url || '/', 'http://localhost');
  const pathname = reqUrl.pathname;
  const body = req.body && typeof req.body === 'object' ? req.body : {};

  try {
    const handled = await handleV2ApiRequest(req, res, pathname, body, process.env);
    if (!handled) {
      res.status(404).json({ error: 'V2 endpoint not found' });
    }
  } catch (err) {
    res.status(500).json({ error: err.message || 'Internal server error' });
  }
}
