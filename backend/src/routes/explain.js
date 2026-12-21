import { Router } from 'express';
import { MAX_INPUT_LENGTH } from '../config.js';
import { buildCacheKey } from '../schemas/explain.js';

function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

export function createExplainRouter({ cache, explainer }) {
  const router = Router();

  router.get('/health', (_req, res) => {
    res.json({
      ok: true,
      groqConfigured: explainer.isConfigured,
      redisConfigured: cache.isConfigured,
    });
  });

  router.post('/explain', async (req, res) => {
    const rate = await cache.checkRateLimit(getClientIp(req));
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfter));
      return res.status(429).json({
        error: `Too many requests. Please wait ${rate.retryAfter} seconds and try again.`,
      });
    }

    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';

    if (!text) {
      return res.status(400).json({ error: 'Please paste a lecture topic or passage first.' });
    }
    if (text.length > MAX_INPUT_LENGTH) {
      return res.status(413).json({ error: 'Please keep your input under 12,000 characters.' });
    }
    if (!explainer.isConfigured) {
      return res.status(503).json({ error: 'The explanation service is not configured right now.' });
    }

    const cacheKey = buildCacheKey(text);
    const shortKey = cacheKey.slice(0, 20);

    const cached = await cache.get(cacheKey);
    if (cached) {
      console.log(`[CACHE HIT] ${shortKey}`);
      return res.json(cached);
    }

    console.log(`[CACHE MISS] ${shortKey}`);
    const result = await explainer.generateExplanation(text);
    if (result.status !== 200) {
      return res.status(result.status).json({ error: result.error });
    }

    cache.set(cacheKey, result.data);
    return res.json(result.data);
  });

  return router;
}
