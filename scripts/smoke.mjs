import assert from 'node:assert/strict';
import { assets } from '../src/config/assets.ts';

const base = new URL(process.argv[2] || 'http://127.0.0.1:3000');
if (!['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname))
  throw new Error('Smoke checks are restricted to the local app');
for (const route of [
  '/api/dashboard',
  '/api/assets/quotes',
  '/api/assets/btc/supply',
  '/api/assets/btc/layout',
  '/api/datasets/test',
  '/api/research/notes',
  '/api/research/notes/test',
  '/api/history/btc/test',
  '/api/health',
  '/api/diagnostics',
  '/api/news',
]) {
  const response = await fetch(new URL(route, base), {
    headers: { origin: 'https://example.com' },
  });
  assert.equal(response.status, 403, route);
}
const feedResponse = await fetch(new URL('/api/dashboard', base));
assert.equal(feedResponse.status, 200);
const healthResponse = await fetch(new URL('/api/health', base));
assert.equal(healthResponse.status, 200);
const health = await healthResponse.json();
assert.equal(health.storage.driver, 'ok');
assert.ok(Number.isSafeInteger(health.observations) && health.observations >= 0);
assert.equal(health.stage, 'live-data');
assert.equal(health.storage.state, 'ready');
assert.equal('model' in health, false);
const feed = await feedResponse.json();
assert.ok(Array.isArray(feed.dashboard.values));
assert.deepEqual(feed.dashboard.jobs.map((job) => job.id).sort(), ['cg-quotes', 'cmc-quotes']);
assert.ok(feed.dashboard.values.every((value) => ['cg-quotes', 'cmc-quotes'].includes(value.job)));
const refreshBody = JSON.stringify({ request_id: crypto.randomUUID() });
const refreshHeaders = {
  'content-type': 'application/json',
  'x-northstar-token': feed.token,
  origin: base.origin,
};
const foreign = await fetch(new URL('/api/data/refresh', base), {
  method: 'POST',
  headers: { ...refreshHeaders, origin: 'https://example.com' },
  body: refreshBody,
});
assert.equal(foreign.status, 403);
for (const created of [true, false]) {
  const response = await fetch(new URL('/api/data/refresh', base), {
    method: 'POST',
    headers: refreshHeaders,
    body: refreshBody,
  });
  assert.equal(response.status, feed.dashboard.worker_disabled ? 200 : 202);
  const result = await response.json();
  assert.equal(result.created, feed.dashboard.worker_disabled ? false : created);
  if (feed.dashboard.worker_disabled) assert.equal(result.paused, true);
}
const root = await fetch(base, { redirect: 'manual' });
assert.equal(root.status, 307);
assert.equal(root.headers.get('location'), '/overview');
for (const route of ['/data-health', '/tracking', '/settings/data', '/settings/model']) {
  const response = await fetch(new URL(route, base), { redirect: 'manual' });
  assert.equal(response.status, 307, route);
  assert.equal(response.headers.get('location'), '/settings', route);
}
const pages = [
  '/overview',
  '/assets',
  '/research',
  '/topics',
  '/tracking',
  '/data-health',
  '/settings',
  '/settings/model',
  '/settings/data',
  ...assets.flatMap((asset) =>
    ['overview', 'long', 'short', 'research'].map((view) => `/assets/${asset.slug}?view=${view}`),
  ),
];
for (const route of pages) {
  const response = await fetch(new URL(route, base));
  assert.equal(response.status, 200, route);
  assert.equal(response.headers.get('x-frame-options'), 'DENY');
  assert.match(await response.text(), /<main/);
}
assert.equal((await fetch(new URL('/assets/unknown', base))).status, 404);
const closed = await fetch(new URL('/api/assistant/runs', base), {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: '{}',
});
assert.equal(closed.status, 404);
assert.equal((await closed.json()).error.code, 'NOT_FOUND');
assert.equal((await fetch(new URL('/api/health', base), { method: 'POST' })).status, 405);
console.log(
  `Smoke passed: ${pages.length} pages, redirect, unknown asset, native SQLite, paid endpoint closed, read-only health.`,
);
