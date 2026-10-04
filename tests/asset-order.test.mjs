import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeAssetOrder, moveAsset } from '../src/shared/asset-order.ts';
import { assets } from '../src/config/assets.ts';

const defaults = ['btc', 'eth', 'bnb', 'sol', 'hype'];

test('existing five-asset order appends AAVE without disturbing user choices', () => {
  const saved = ['hype', 'sol', 'bnb', 'btc', 'eth'];
  const expanded = normalizeAssetOrder(
    saved,
    assets.map((a) => a.slug),
  );
  assert.deepEqual(expanded, [...saved, 'aave']);
  assert.deepEqual(moveAsset(expanded, 'aave', 'hype'), ['aave', ...saved]);
});

test('saved order removes stale and duplicate assets and appends newly supported assets', () => {
  assert.deepEqual(normalizeAssetOrder(['hype', 'btc', 'removed', 'btc', null], defaults), [
    'hype',
    'btc',
    'eth',
    'bnb',
    'sol',
  ]);
  for (const invalid of [null, {}, 'btc', 5]) {
    assert.deepEqual(normalizeAssetOrder(invalid, defaults), defaults);
  }
});

test('dragging inserts at the target position without swapping intervening assets', () => {
  assert.deepEqual(moveAsset(defaults, 'hype', 'btc'), ['hype', 'btc', 'eth', 'bnb', 'sol']);
  assert.deepEqual(moveAsset(defaults, 'btc', 'sol'), ['eth', 'bnb', 'sol', 'btc', 'hype']);
  assert.deepEqual(moveAsset(defaults, 'eth', 'btc'), ['eth', 'btc', 'bnb', 'sol', 'hype']);
  assert.deepEqual(moveAsset(defaults, 'btc', 'btc'), defaults);
  assert.deepEqual(moveAsset(defaults, 'unknown', 'btc'), defaults);
  assert.deepEqual(moveAsset(defaults, 'btc', 'unknown'), defaults);
  assert.deepEqual(defaults, ['btc', 'eth', 'bnb', 'sol', 'hype']);
});
