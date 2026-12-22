import { claim, finish, requestRefresh } from '../src/server/db/feed-jobs.ts';
import { classifyHealth } from '../scripts/launcher-health.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mentionsAsset } from '../src/shared/news-assets.ts';
import { reviewDays, dueReviews } from '../src/shared/source-maintenance.ts';
import {
  eventWindow,
  recentObservations,
  observationDate,
} from '../src/shared/recent-observations.ts';
import { compareMarketNumbers } from '../src/shared/market-policy.ts';
import { withTestDatabase } from './helpers/database.mjs';
import { csrfToken, openMarketDatabase, migrate } from '../src/server/db/feed-database.ts';
import { guideDashboard, guideValues, marketStatus } from '../src/server/db/feeds.ts';
import { readStorageOverview } from '../src/server/storage.ts';
import { POST } from '../src/app/api/storage/backup/route.ts';
import { GET } from '../src/app/api/health/route.ts';
import { readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

test('title filters have token boundaries and recognize names without confusing general words', () => {
  assert.equal(mentionsAsset('Bitcoin supply', 'btc'), true);
  assert.equal(mentionsAsset('以太坊周报', 'eth'), true);
  assert.equal(mentionsAsset('Together and solid', 'eth'), false);
  assert.equal(mentionsAsset('Together and solid', 'sol'), false);
  assert.equal(mentionsAsset('market hype', 'hype'), false);
  assert.equal(mentionsAsset('HYPE moves', 'hype'), true);
  assert.equal(mentionsAsset('BSC validators', 'bnb'), true);
  assert.equal(mentionsAsset('Aave update', 'aave'), true);
  assert.equal(mentionsAsset('news', '__proto__'), false);
});

test('Shanghai midnight rolls planned labels and empty windows without inferring confirmation', () => {
  const before = new Date('2030-01-01T15:59:59.999Z'),
    after = new Date(before.getTime() + 1);
  const date = observationDate(before);
  const plan = {
    date,
    reviewedAt: date,
    id: 'example',
    status: 'planned',
    source: { url: 'https://example.com/' },
  };
  const events = { eth: [plan] };
  assert.match(eventWindow(plan, date), /今日/);
  const next = recentObservations(after, events, []);
  assert.equal(next.pending, 1);
  assert.equal(next.events[0].overdue, true);
  assert.equal(next.events[0].status, 'planned');
  for (const [day, label] of [
    ['08', /未来 7/],
    ['09', /8–30/],
    ['31', /8–30/],
  ]) {
    assert.match(eventWindow({ ...plan, date: '2030-01-' + day }, date), label);
  }
  assert.match(eventWindow({ ...plan, date: '2030-02-01' }, date), /31–60/);
  assert.deepEqual(recentObservations(before, {}, []), {
    events: [],
    news: [],
    asOf: date,
    pending: 0,
  });
});

test('review intervals depend on use and switch to daily close to a plan, shared sources use shortest interval', () => {
  const today = '2030-01-01';
  const source = (...uses) => ({ url: 'https://example.com', checked_at: '2029-12-31', uses });
  for (const [category, days] of [
    ['basic', 180],
    ['supply', 60],
    ['ecosystem', 90],
    ['development', 90],
    ['metric', 30],
    ['event', 365],
  ])
    assert.equal(reviewDays(source({ category }), today), days);
  const plan = { category: 'event', status: 'planned', date: '2030-01-08' };
  assert.equal(reviewDays(source({ ...plan, date: null }), today), 7);
  assert.equal(reviewDays(source({ ...plan, date: '2030-01-09' }), today), 7);
  assert.equal(reviewDays(source({ ...plan, date: '2029-01-01' }), today), 1);
  assert.equal(dueReviews([source({ category: 'basic' }, plan)], today)[0].due_at, today);
});

test('quote ordering preserves signed decimal precision, ties and missing values', () => {
  const ordered = [null, '0', '-0.1', '9007199254740993.01', '-0.1001', '9007199254740993'];
  ordered.sort((a, b) => compareMarketNumbers(a, b, true));
  assert.deepEqual(ordered, [
    '-0.1001',
    '-0.1',
    '0',
    '9007199254740993',
    '9007199254740993.01',
    null,
  ]);
  assert.equal(compareMarketNumbers('1.00', '1', true), 0);
  assert.ok(compareMarketNumbers(null, '1', false) > 0);
  assert.ok(compareMarketNumbers('2', '1', false) < 0);
});

test('snapshot counts exclude future values and indexed range lookup is available', async () => {
  await withTestDatabase(async (db) => {
    migrate(db);
    const at = '2030-01-01T00:00:00.000Z';
    const binding = guideDashboard(db, at).values[0].id;
    const insert = db.prepare(
      'INSERT INTO feed_observations (id,binding_id,value,observed_at,source_published_at,fetched_at,available_at,revision,response_sha256,adapter_version) VALUES (?,?,?,?,?,?,?,1,?,?)',
    );
    for (const time of [at, '2030-01-02T00:00:00.000Z'])
      insert.run(time, binding, '0', time, time, time, time, 'f'.repeat(64), 'sample');
    const snapshot = guideDashboard(db, at);
    assert.equal(snapshot.observation_count, 1);
    assert.deepEqual(marketStatus(db, at), {
      observation_count: 1,
      worker_online: snapshot.worker_online,
      worker_disabled: snapshot.worker_disabled,
    });
    assert.equal(guideDashboard(db, '2031-01-01T00:00:00.000Z').observation_count, 2);
    assert.match(
      db
        .prepare('EXPLAIN QUERY PLAN SELECT 1 FROM feed_observations WHERE available_at>? LIMIT 1')
        .get(at).detail,
      /feed_observation_available/,
    );
  });
});

test('selective market reads keep the dashboard cutoff, job issues and missing bindings', () =>
  withTestDatabase((db) => {
    migrate(db);
    const at = '2026-12-21T12:00:00.000Z';
    const old = '2026-12-21T11:30:00.000Z';
    const late = '2026-12-21T12:01:00.000Z';
    const binding = 'coinmarketcap:btc:circulating:v1';
    const add = db.prepare(
      'INSERT INTO feed_observations (id,binding_id,value,observed_at,fetched_at,available_at,revision,response_sha256,adapter_version) VALUES (?,?,?,?,?,?,?,?,?)',
    );
    add.run('initial', binding, '0', old, old, old, 1, 'a'.repeat(64), 'read-test');
    add.run('revision', binding, '1', old, late, late, 2, 'b'.repeat(64), 'read-test');
    db.prepare("UPDATE feed_jobs SET state='partial', last_attempt=? WHERE id='cmc-quotes'").run(
      at,
    );
    db.pragma('query_only=ON');
    const include = (item) =>
      item.asset === 'btc' && ['circulating', 'totalSupply'].includes(item.metric);
    const values = guideValues(db, at, include);
    assert.deepEqual(values, guideDashboard(db, at).values.filter(include));
    assert.equal(values.length, 4);
    assert.equal(values.filter((value) => value.value === null).length, 3);
    const circulating = values.find((value) => value.id === binding);
    assert.equal(circulating.value, '0');
    assert.equal(circulating.stale, true);
    assert.equal(circulating.issue, '本轮未取得该指标');
    assert.equal(guideValues(db, late, include).find((value) => value.id === binding).value, '1');
  }));

test('health leaves legacy databases untouched and local backups require a valid origin, token and empty body', async () => {
  await withTestDatabase(async (_, directory) => {
    const previous = process.env.NORTHSTAR_DATA_DIR;
    process.env.NORTHSTAR_DATA_DIR = directory;
    try {
      const db = openMarketDatabase();
      const token = csrfToken(db);
      try {
        db.pragma('user_version=3');
        assert.equal(
          (await GET(new Request('http://localhost/api/health')).json()).storage.issue,
          'SCHEMA_UPGRADE_REQUIRED',
        );
        assert.equal(db.pragma('user_version', { simple: true }), 3);
        db.pragma('user_version=4');
      } finally {
        db.close();
      }
      const origin = 'http://127.0.0.1:3107';
      const request = (from, secret, body) =>
        new Request(origin + '/api/storage/backup', {
          method: 'POST',
          headers: { origin: from, 'x-northstar-token': secret },
          body,
        });
      for (const invalid of [
        request(origin, 'wrong'),
        request('https://example.com', token),
        request(origin, token, '{}'),
      ])
        assert.equal((await POST(invalid)).status, 403);
      assert.equal((await readStorageOverview()).backup, null);
      const responses = await Promise.all([
        POST(request(origin, token)),
        POST(request(origin, token)),
      ]);
      for (const response of responses) {
        assert.equal(response.status, 200);
        const overview = await response.json();
        assert.ok(overview.backup.bytes > 0 && overview.backup.created);
        assert.equal(overview.overdue, false);
        assert.ok(!JSON.stringify(overview).includes(directory));
      }
      const root = path.join(directory, 'backups');
      const entries = await readdir(root);
      assert.equal(entries.length, 1);
      await writeFile(path.join(root, entries[0], 'northstar.sqlite.json'), '{broken');
      assert.equal((await readStorageOverview()).backup.created, null);
    } finally {
      if (previous === undefined) delete process.env.NORTHSTAR_DATA_DIR;
      else process.env.NORTHSTAR_DATA_DIR = previous;
    }
  });
});

test('primary rate limit recovery respects the upstream wait, probes slowly then returns to normal', async () => {
  await withTestDatabase((db) => {
    migrate(db);
    let at = '2030-01-01T00:00:00.000Z';
    const job = 'cmc-quotes';
    const quote = guideDashboard(db, at).values.find((value) => value.job === job);
    for (const [seconds, backoff] of [
      [900, 900],
      [1200, 60],
      [600, 0],
      [300, 0],
    ]) {
      assert.equal(claim(db, 'test', at, [job]).id, job);
      const end = new Date(Date.parse(at) + 1000).toISOString();
      const reading = {
        binding_id: quote.id,
        value: '2',
        observed_at: at,
        source_published_at: at,
        period_start: null,
        period_end: null,
      };
      finish(
        db,
        job,
        'test',
        backoff
          ? {
              readings: [],
              state: 'failed',
              hash: null,
              error: 'HTTP 429',
              source_backoff_seconds: backoff,
            }
          : { readings: [reading], state: 'succeeded', hash: '1'.repeat(64), error: null },
        at,
        end,
      );
      const scheduled = new Date(Date.parse(end) + seconds * 1000).toISOString();
      const early = new Date(Date.parse(scheduled) - 1000).toISOString();
      requestRefresh(db, crypto.randomUUID(), early);
      assert.equal(claim(db, 'test', early, [job]), null);
      assert.equal(
        guideDashboard(db, early).jobs.find((row) => row.id === job).next_run,
        scheduled,
      );
      at = scheduled;
    }
  });
});
test('launcher distinguishes a cold cache from paused collection', () => {
  assert.equal(
    classifyHealth(503, { app: 'northstar', storage: { state: 'not_initialized' } }).issue,
    'NOT_INITIALIZED',
  );
  assert.equal(
    classifyHealth(200, { app: 'northstar', storage: { state: 'ready' }, ingestion: 'not_started' })
      .worker,
    'disabled',
  );
});
