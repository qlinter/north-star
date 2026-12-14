import { expireDashboard, marketCoverage } from '../src/shared/market-policy.ts';
import { refreshPending, refreshStatus } from '../src/shared/refresh-status.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { feedBindings } from '../src/config/feeds.ts';
import { overviewColumns } from '../src/shared/market-policy.ts';
import { startupUpdateNeeded } from '../src/shared/refresh-status.ts';
import { prepareMarketStartup } from '../scripts/launcher-market.mjs';
import { validLocalWrite } from '../src/server/data/request-guard.ts';
import { migrate } from '../src/server/db/feed-database.ts';
import { requestRefresh } from '../src/server/db/feed-jobs.ts';
import { guideDashboard } from '../src/server/db/feeds.ts';
import { withTestDatabase } from './helpers/database.mjs';

const now = '2026-10-28T05:00:00.000Z';
const later = '2026-10-28T05:05:00.000Z';
const frame = (stale = false) => ({
  as_of: now,
  worker_online: true,
  values: feedBindings
    .filter((b) => b.source === 'coinmarketcap' && overviewColumns.includes(b.metric))
    .map((b) => ({
      ...b,
      value: '0',
      stale,
      issue: null,
      source_published_at: now,
    })),
  jobs: ['cmc-quotes', 'cg-quotes'].map((id) => ({
    id,
    state: 'succeeded',
    last_attempt: now,
    next_run: later,
  })),
});
const json = (data) => Response.json({ dashboard: data, token: 'local-startup-token' });

test('startup checks cold or pending data, but not fresh zero values or an online source waiting to retry', () => {
  assert.equal(startupUpdateNeeded(null), true);
  assert.equal(startupUpdateNeeded(frame()), false);
  const stale = frame(true);
  assert.equal(startupUpdateNeeded(stale), false, 'do not immediately repeat the launcher check');
  assert.equal(startupUpdateNeeded({ ...stale, worker_online: false }), true);
  stale.jobs[0].state = 'running';
  assert.equal(startupUpdateNeeded(stale), true);
  stale.jobs[0].state = 'failed';
  stale.jobs[0].next_run = now;
  assert.equal(startupUpdateNeeded(stale), true);
});

test('launcher registers one same-origin update, replaces stale coverage and finishes when visible fields are fresh', async () => {
  const old = frame(true),
    current = frame();
  current.jobs[1].state = 'running';
  const calls = [];
  const result = await prepareMarketStartup('http://127.0.0.1:3000', async (url, options) => {
    const request = new Request(url, options);
    calls.push([new URL(url).pathname, request.method]);
    if (request.method === 'POST') {
      assert.equal(validLocalWrite(request, 'local-startup-token'), true);
      assert.match((await request.json()).request_id, /^[\da-f-]{36}$/);
      return Response.json({ created: true }, { status: 202 });
    }
    return json(calls.length === 1 ? old : current);
  });
  assert.deepEqual(calls, [
    ['/api/dashboard', 'GET'],
    ['/api/data/refresh', 'POST'],
    ['/api/dashboard', 'GET'],
  ]);
  assert.deepEqual(result, {
    state: 'fresh',
    coverage: { fresh: 36, stale: 0, missing: 0, total: 36 },
  });
  assert.equal(old.values[0].stale, true);
  assert.equal('token' in result, false);
});

test('startup respects persisted provider cooldowns and legacy 429 schedules', async () => {
  await withTestDatabase(async (db) => {
    migrate(db);
    db.prepare(
      "UPDATE feed_jobs SET state='failed',last_attempt=?,next_run=?,error='HTTP 429',owner=NULL,lease_until=NULL WHERE id IN ('cmc-quotes','cg-quotes')",
    ).run(now, later);
    db.prepare("INSERT OR REPLACE INTO feed_meta VALUES ('source_after:coinmarketcap', ?)").run(
      later,
    );
    const before = db
      .prepare("SELECT * FROM feed_jobs WHERE id IN ('cmc-quotes','cg-quotes') ORDER BY id")
      .all();
    const result = await prepareMarketStartup('http://127.0.0.1:3107', async (url, options) => {
      if (options.method === 'POST') {
        assert.equal(validLocalWrite(new Request(url, options), 'local-startup-token'), true);
        requestRefresh(db, 'startup-rate-limit', now);
        return Response.json({ created: true }, { status: 202 });
      }
      return json(guideDashboard(db, now));
    });
    assert.equal(result.state, 'incomplete');
    assert.deepEqual(
      db
        .prepare("SELECT * FROM feed_jobs WHERE id IN ('cmc-quotes','cg-quotes') ORDER BY id")
        .all(),
      before,
    );
    assert.equal(db.prepare('SELECT count(*) n FROM feed_observations').get().n, 0);
  });
});

test('startup failure and cancellation preserve the observed gap instead of reporting a successful update', async () => {
  const stale = frame(true);
  const failed = await prepareMarketStartup('http://localhost:3000', async (_, options) =>
    options.method === 'POST' ? Response.json({}, { status: 503 }) : json(stale),
  );
  assert.equal(failed.state, 'unavailable');
  assert.equal(failed.coverage.stale, 36);
  const controller = new AbortController();
  const pending = await prepareMarketStartup(
    'http://localhost:3000',
    async (_, options) => {
      options.signal.throwIfAborted();
      if (options.method === 'POST') {
        controller.abort();
        return Response.json({}, { status: 202 });
      }
      return json(stale);
    },
    controller.signal,
  );
  assert.equal(pending.state, 'pending');
  assert.equal(pending.coverage.stale, 36);
  assert.equal(stale.values[0].source_published_at, now);
});

test('startup refuses remote or credential-bearing destinations before sending a token', async () => {
  let calls = 0;
  for (const url of ['https://example.com', 'http://user:pass@127.0.0.1:3000'])
    await assert.rejects(
      prepareMarketStartup(url, async () => {
        calls++;
      }),
      /local NorthStar/,
    );
  assert.equal(calls, 0);
});

test('paused cold or stale startup does one read and never schedules or waits', async () => {
  const data = { ...frame(true), worker_disabled: true, worker_online: false };
  data.jobs[0].state = 'running';
  assert.equal(startupUpdateNeeded(data), false);
  assert.equal(refreshPending(data), false);
  assert.match(refreshStatus(data), /已暂停/);
  const calls = [];
  const status = await prepareMarketStartup(undefined, async (url) => {
    calls.push(url.pathname);
    return json(data);
  });
  assert.deepEqual(calls, ['/api/dashboard']);
  assert.equal(status.state, 'incomplete');
});
test('disconnected dashboards age by the original timestamp at the exact TTL and never mutate the saved snapshot', () => {
  const data = frame();
  const expiry = Date.parse(now) + data.values[0].maxAgeSeconds * 1000;
  assert.equal(expireDashboard(data, expiry), data);
  const expired = expireDashboard(data, expiry + 1);
  assert.equal(marketCoverage(expired.values).fresh, 0);
  assert.equal(expired.values[0].value, '0');
  assert.equal(expired.as_of, now);
  assert.equal(expireDashboard(expired, expiry + 2), expired);
  assert.equal(marketCoverage(data.values).fresh, 36);
});
