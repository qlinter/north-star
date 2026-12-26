import assert from 'node:assert/strict';
import test from 'node:test';
import { exportPreferences, importPreferences } from '../src/shared/preferences.ts';
function store(values = {}) {
  const map = new Map(Object.entries(values));
  return {
    map,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, v),
    removeItem: (k) => map.delete(k),
  };
}
test('preferences only move allowed settings and keep existing progress unless replacement is explicit', () => {
  const key = 'northstar.guide-progress.v1.btc';
  const raw = JSON.stringify({ last: 'price', read: ['price'], followed: [], updatedAt: 0 });
  const source = store({
    [key]: raw,
    'northstar.theme': 'dark',
    'northstar.research-draft.v1': 'secret',
    'northstar.market-visit.v1': 'sensitive',
  });
  const data = exportPreferences(source);
  assert.deepEqual(data.values, { [key]: raw, 'northstar.theme': 'dark' });
  const dest = store({ 'northstar.theme': 'light' });
  assert.equal(importPreferences(dest, data, false), 1);
  assert.equal(dest.getItem('northstar.theme'), 'light');
  assert.equal(dest.getItem(key), raw);
  assert.equal(importPreferences(dest, data, true), 1);
  assert.equal(dest.getItem('northstar.theme'), 'dark');
  for (const invalid of [
    { 'northstar.theme': 'invalid' },
    { arbitrary: 'text' },
    { [key]: '{}' },
    { 'northstar.asset-order.v1': '["invalid"]' },
  ]) {
    assert.throws(() => importPreferences(dest, { ...data, values: invalid }, true));
  }
});
test('partial writes roll back on storage quota failure', () => {
  const dest = store();
  const set = dest.setItem;
  dest.setItem = (key, value) => {
    if (key === 'northstar.rail') throw Error('quota');
    set(key, value);
  };
  const data = exportPreferences(store({ 'northstar.theme': 'light', 'northstar.rail': 'small' }));
  assert.throws(() => importPreferences(dest, data, true), /quota/);
  assert.equal(dest.map.size, 0);
});
