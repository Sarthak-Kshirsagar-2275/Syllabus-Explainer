import { createHash } from 'node:crypto';
import {
  ALLOWED_SPATIAL_FLAGS,
  MAX_EXPLANATION_LENGTH,
  MODEL,
  PROMPT_VERSION,
} from '../config.js';

export function normalizeText(raw) {
  return typeof raw === 'string' ? raw.trim().replace(/\s+/g, ' ') : '';
}

export function buildCacheKey(text, { model = MODEL, promptVersion = PROMPT_VERSION } = {}) {
  const normalized = normalizeText(text).toLowerCase();
  const digest = createHash('sha256')
    .update(`${promptVersion}|${model}|${normalized}`)
    .digest('hex');
  return `explain-${promptVersion}:${digest}`;
}

export function validateExplainPayload(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const explanation = typeof raw.explanation === 'string' ? raw.explanation.trim() : '';
  if (!explanation || explanation.length > MAX_EXPLANATION_LENGTH) {
    return null;
  }
  const candidateFlag =
    typeof raw.spatial_flag === 'string' ? raw.spatial_flag.trim().toLowerCase() : 'none';
  const spatial_flag = ALLOWED_SPATIAL_FLAGS.has(candidateFlag) ? candidateFlag : 'none';
  return { explanation, spatial_flag };
}
