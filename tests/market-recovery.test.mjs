import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { withTestDatabase } from './helpers/database.mjs';
import { feedAssets, feedBindings } from '../src/config/feeds.ts';
import { migrate } from '../src/server/db/feed-database.ts';
import { claim, finish, requestRefresh } from '../src/server/db/feed-jobs.ts';
import { guideDashboard } from '../src/server/db/feeds.ts';
import { fetchSourceText } from '../src/server/data/adapters.ts';
import { workOnce } from '../src/server/data/worker.ts';
import { selectMarketRow } from '../src/shared/market-policy.ts';

const at = '2026-10-14T09:00:00.000Z';
const after = (seconds) => new Date(Date.parse(at) + seconds * 1000).toISOString();
const job = (db, id = 'cmc-quotes') => db.prepare('SELECT * FROM feed_jobs WHERE id=?').get(id);
const complete = (id, time) => ({
  state: 'succeeded',
  error: null,
  hash: 'a'.repeat(64),
  readings: feedBindings
    .filter((binding) => binding.job === id)
    .map((binding) => ({
      binding_id: binding.id,
      value: '123',
      observed_at: time,
      source_published_at: time,
      period_start: null,
      period_end: null,
    })),
});
const fail = (seconds) => ({
  state: 'failed',
  error: '来源请求失败（HTTP 429）；保留旧值，稍后重试',
  readings: [],
  hash: null,
  source_backoff_seconds: seconds,
});

test('429 accepts long Retry-After seconds and dates, and safely defaults invalid headers', async (t) => {
  t.mock.method(Date, 'now', () => Date.parse(at));
  for (const [header, seconds] of [
    ['86400', 86400],
    [new Date(Date.parse(at) + 86400000).toUTCString(), 86400],
    ['900', 900],
    ['0', 300],
    ['-1', 300],
    ['invalid', 300],
    [null, 300],
  ]) {
    await assert.rejects(
      fetchSourceText(
        { url: 'https://example.com', headers: {} },
        async () =>
          new Response('private upstream body', {
            status: 429,
            headers: header === null ? {} : { 'retry-after': header },
          }),
      ),
      (error) => {
        assert.equal(error.sourceBackoffSeconds, seconds, String(header));
        assert.match(error.message, /HTTP 429/);
        assert.ok(!error.message.includes('private'));
        return true;
      },
    );
  }
});

test('429 backoff persists across reopen, and two successful probes restore normal cadence', async () => {
  await withTestDatabase((db) => {
    migrate(db);
    assert.equal(claim(db, 'owner', at, ['cmc-quotes']).id, 'cmc-quotes');
    finish(db, 'cmc-quotes', 'owner', fail(300), at, at);
    assert.equal(job(db).next_run, after(600));
    requestRefresh(db, 'early-rate-refresh', after(360));
    assert.equal(job(db).next_run, after(600));
    const reopened = new Database(db.name);
    try {
      assert.equal(claim(reopened, 'restart', after(599), ['cmc-quotes']), null);
      assert.equal(claim(reopened, 'backup', after(360), ['cg-quotes']).id, 'cg-quotes');
      assert.equal(claim(reopened, 'restart', after(600), ['cmc-quotes']).id, 'cmc-quotes');
      finish(reopened, 'cmc-quotes', 'restart', fail(86400), after(600), after(600));
      assert.equal(job(reopened).next_run, after(87000));
      assert.equal(claim(reopened, 'too-soon', after(22200), ['cmc-quotes']), null);
      requestRefresh(reopened, 'long-rate-refresh', after(22200));
      assert.equal(job(reopened).next_run, after(87000));
      assert.equal(claim(reopened, 'recovered', after(87000), ['cmc-quotes']).id, 'cmc-quotes');
      finish(
        reopened,
        'cmc-quotes',
        'recovered',
        complete('cmc-quotes', after(87000)),
        after(87000),
        after(87000),
      );
      assert.equal(job(reopened).failures, 0);
      assert.equal(job(reopened).next_run, after(87600));
      requestRefresh(reopened, 'early-recovery-refresh', after(87300));
      assert.equal(claim(reopened, 'early', after(87300), ['cmc-quotes']), null);
      assert.equal(claim(reopened, 'normal', after(87600), ['cmc-quotes']).id, 'cmc-quotes');
      finish(
        reopened,
        'cmc-quotes',
        'normal',
        complete('cmc-quotes', after(87600)),
        after(87600),
        after(87600),
      );
      assert.equal(job(reopened).next_run, after(87900));
    } finally {
      reopened.close();
    }
  });
});

test('refresh preserves legacy 429 schedules after the shorter source limit expires', async () => {
  await withTestDatabase((db) => {
    migrate(db);
    db.prepare(
      "UPDATE feed_jobs SET state='failed', last_attempt=?, next_run=?, error=? WHERE id='cmc-quotes'",
    ).run(at, after(1200), '来源请求失败（HTTP 429）；保留旧值，稍后重试');
    db.prepare('INSERT INTO feed_meta VALUES (?, ?)').run('source_after:coinmarketcap', after(300));
    requestRefresh(db, 'old-rate-schedule', after(360));
    assert.equal(job(db).next_run, after(1200));
  });
});

test('fresh cached primary failure uses fallback, recovery restores primary, and dual failure keeps observations', async () => {
  await withTestDatabase(async (db) => {
    migrate(db);
    const seeded = new Date(Date.now() - 1000).toISOString();
    db.prepare("UPDATE feed_jobs SET next_run='9999-01-01T00:00:00.000Z'").run();
    db.prepare('UPDATE feed_jobs SET next_run=? WHERE id=?').run(seeded, 'cmc-quotes');
    claim(db, 'seed', seeded);
    finish(db, 'cmc-quotes', 'seed', complete('cmc-quotes', seeded), seeded, seeded);
    const due = (id) =>
      db.prepare("UPDATE feed_jobs SET next_run='1970-01-01T00:00:00.000Z' WHERE id=?").run(id);
    let primaryFails = true;
    let backupFails = false;
    const calls = [];
    const transport = async (url) => {
      calls.push(url.includes('coinmarketcap') ? 'primary' : 'backup');
      if (url.includes('coinmarketcap'))
        return primaryFails
          ? new Response('', { status: 503 })
          : Response.json({
              status: { error_code: 0 },
              data: feedAssets.map((asset) => ({
                id: asset.cmc,
                symbol: asset.symbol,
                slug: asset.cmcSlug,
                last_updated: new Date().toISOString(),
                circulating_supply: 4,
                total_supply: 5,
                quote: [
                  {
                    symbol: 'USD',
                    price: 222,
                    market_cap: 456,
                    volume_24h: 789,
                    percent_change_24h: 2,
                    percent_change_7d: 3,
                    last_updated: new Date().toISOString(),
                  },
                ],
              })),
            });
      if (backupFails) return new Response('', { status: 503 });
      return Response.json(
        feedAssets.map((asset) => ({
          id: asset.gecko,
          symbol: asset.symbol.toLowerCase(),
          current_price: 111,
          market_cap: 456,
          total_volume: 789,
          price_change_percentage_24h: 2,
          price_change_percentage_7d_in_currency: 3,
          circulating_supply: 4,
          total_supply: 5,
          last_updated: new Date().toISOString(),
        })),
      );
    };
    due('cmc-quotes');
    await workOnce(db, 'worker', transport);
    assert.ok(
      guideDashboard(db)
        .values.filter((v) => v.source === 'coinmarketcap')
        .every((v) => !v.stale),
    );
    due('cg-quotes');
    await workOnce(db, 'worker', transport);
    assert.deepEqual(calls, ['primary', 'backup']);
    for (const asset of feedAssets)
      assert.equal(selectMarketRow(guideDashboard(db).values, asset.slug).source, 'coingecko');
    primaryFails = false;
    due('cmc-quotes');
    await workOnce(db, 'worker', transport);
    due('cg-quotes');
    await workOnce(db, 'worker', transport);
    assert.deepEqual(calls, ['primary', 'backup', 'primary']);
    assert.equal(job(db, 'cg-quotes').state, 'standby');
    assert.equal(job(db).failures, 0);
    for (const asset of feedAssets) {
      const row = selectMarketRow(guideDashboard(db).values, asset.slug);
      assert.equal(row.source, 'coinmarketcap');
      assert.equal(row.price.value, '222');
    }
    const before = guideDashboard(db).values.map(({ observation_id, fetched_at, observed_at }) => ({
      observation_id,
      fetched_at,
      observed_at,
    }));
    primaryFails = true;
    backupFails = true;
    due('cmc-quotes');
    await workOnce(db, 'worker', transport);
    due('cg-quotes');
    await workOnce(db, 'worker', transport);
    assert.equal(job(db).state, 'failed');
    assert.equal(job(db, 'cg-quotes').state, 'failed');
    assert.deepEqual(
      guideDashboard(db).values.map(({ observation_id, fetched_at, observed_at }) => ({
        observation_id,
        fetched_at,
        observed_at,
      })),
      before,
    );
  });
});

test('isolated rate limit still returns to five minutes on the first successful quote', async () => {
  await withTestDatabase((db) => {
    migrate(db);
    assert.equal(claim(db, 'owner', at, ['cmc-quotes']).id, 'cmc-quotes');
    finish(db, 'cmc-quotes', 'owner', fail(300), at, at);
    assert.equal(claim(db, 'owner', after(600), ['cmc-quotes']).id, 'cmc-quotes');
    finish(db, 'cmc-quotes', 'owner', complete('cmc-quotes', after(600)), after(600), after(600));
    assert.equal(job(db).next_run, after(900));
  });
});
