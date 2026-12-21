import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCacheKey,
  normalizeText,
  validateExplainPayload,
} from '../src/schemas/explain.js';
import { createCacheService } from '../src/services/cache.js';
import { parseExplanationBlocks } from '../../frontend/js/formatter.js';

test('normalizeText trims and collapses internal whitespace', () => {
  assert.equal(normalizeText('  mitosis   and\n\tmeiosis  '), 'mitosis and meiosis');
  assert.equal(normalizeText(null), '');
});

test('buildCacheKey produces stable fixed-length sha256 keys scoped by model and prompt', () => {
  const keyA = buildCacheKey('Explain   Mitosis');
  const keyB = buildCacheKey('explain mitosis');
  const keyOtherModel = buildCacheKey('explain mitosis', { model: 'other-model' });

  assert.equal(keyA, keyB);
  assert.notEqual(keyA, keyOtherModel);
  assert.match(keyA, /^explain-v3:[0-9a-f]{64}$/);
});

test('validateExplainPayload enforces schema and defaults unknown spatial_flag to none', () => {
  assert.deepEqual(
    validateExplainPayload({ explanation: '  Clear explanation  ', spatial_flag: 'SPHERE' }),
    { explanation: 'Clear explanation', spatial_flag: 'sphere' }
  );
  assert.deepEqual(
    validateExplainPayload({ explanation: 'Valid', spatial_flag: 'torus-knot' }),
    { explanation: 'Valid', spatial_flag: 'none' }
  );
  assert.equal(validateExplainPayload(null), null);
  assert.equal(validateExplainPayload([]), null);
  assert.equal(validateExplainPayload({ explanation: '   ' }), null);
  assert.equal(validateExplainPayload({ explanation: 123 }), null);
});

test('cache service rate limiter allows up to limit and blocks excess requests', async () => {
  const cache = createCacheService();
  const baseTime = 1_700_000_000_000;
  let lastResult;

  for (let i = 0; i < 20; i++) {
    lastResult = await cache.checkRateLimit('127.0.0.1-test', baseTime);
    assert.equal(lastResult.allowed, true);
  }

  const blocked = await cache.checkRateLimit('127.0.0.1-test', baseTime);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfter >= 1);

  const nextWindow = await cache.checkRateLimit('127.0.0.1-test', baseTime + 61_000);
  assert.equal(nextWindow.allowed, true);
});

test('parseExplanationBlocks groups list items, strips bold markers, and handles empty input', () => {
  assert.deepEqual(parseExplanationBlocks(''), []);
  assert.deepEqual(parseExplanationBlocks(null), []);

  const blocks = parseExplanationBlocks([
    '1. **In one sentence**',
    'A simple summary.',
    '',
    '- Term A: definition',
    '* Term B: definition',
    '',
    '<script>alert(1)</script>',
  ].join('\n'));

  assert.deepEqual(blocks, [
    { type: 'heading', text: 'In one sentence' },
    { type: 'paragraph', text: 'A simple summary.' },
    { type: 'list', items: ['Term A: definition', 'Term B: definition'] },
    { type: 'paragraph', text: '<script>alert(1)</script>' },
  ]);
});
