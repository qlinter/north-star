import test from 'node:test';
import assert from 'node:assert/strict';
import { feedAssets, feedBindings } from '../src/config/feeds.ts';
import {
  needsMarketFallback,
  selectMarketRow,
  marketMetrics,
  overviewColumns,
  summarizeMarketSources,
} from '../src/shared/market-policy.ts';
import { withTestDatabase } from './helpers/database.mjs';
import { migrate } from '../src/server/db/feed-database.ts';
import { claim, finish, requestRefresh } from '../src/server/db/feed-jobs.ts';
import { dashboard } from '../src/server/db/feeds.ts';
import { workOnce } from '../src/server/data/worker.ts';

function values(source, metrics = marketMetrics, asset = 'btc', at = new Date().toISOString()) {
  return feedBindings
    .filter(
      (binding) =>
        binding.source === source && binding.asset === asset && metrics.includes(binding.metric),
    )
    .map((binding) => ({
      ...binding,
      value: '0',
      observed_at: at,
      source_published_at: at,
      fetched_at: at,
      observation_id: `test:${binding.id}`,
      period_start: null,
      period_end: null,
      revision: 1,
      stale: false,
      issue: null,
    }));
}
const primary = () =>
  feedAssets.flatMap((asset) => values('coinmarketcap', marketMetrics, asset.slug));

test('overview includes circulating supply without changing core source selection or diagnostics coverage', () => {
  const input = [
    ...values('coinmarketcap', ['price', 'change24h', 'change7d', 'marketCap', 'volume24h']),
    ...values('coingecko', ['circulating']),
  ];
  const core = selectMarketRow(input, 'btc');
  const overview = selectMarketRow(input, 'btc', overviewColumns);
  assert.equal(overview.source, core.source);
  assert.equal(core.cells.length, 5);
  assert.equal(overview.cells.length, 6);
  const supply = overview.cells.find((cell) => cell.metric === 'circulating');
  assert.equal(supply.reading, undefined);
  assert.equal(supply.supplement.value, '0');
  assert.equal(supply.supplement.source, 'coingecko');
  assert.equal(summarizeMarketSources([overview]).length, 2);
  const missing = selectMarketRow([], 'btc', overviewColumns).cells.find(
    (cell) => cell.metric === 'circulating',
  );
  assert.equal(missing.reading, undefined);
  assert.equal(missing.supplement, undefined);
});

test('market provenance covers only displayed sources and all displayed data times', () => {
  const earlier = '2026-10-15T01:00:00.000Z';
  const later = '2026-10-15T01:05:00.000Z';
  const input = [
    ...values('coinmarketcap', marketMetrics, 'btc', earlier),
    ...values('coinmarketcap', marketMetrics, 'eth', later),
    ...values('coingecko', marketMetrics, 'btc', later),
  ];
  const summary = summarizeMarketSources(
    ['btc', 'eth'].map((asset) => selectMarketRow(input, asset)),
  );
  assert.deepEqual(summary, [
    {
      source: 'coinmarketcap',
      first: earlier,
      last: later,
      unknownTime: false,
      stale: false,
      assets: ['btc', 'eth'],
    },
  ]);
  assert.deepEqual(summarizeMarketSources([selectMarketRow([], 'btc')]), []);
});

test('market provenance retains supplemental sources, missing publication times and historical references', () => {
  const input = [
    ...values('coinmarketcap', ['price', 'change24h', 'change7d', 'marketCap']),
    ...values('coingecko', ['volume24h']).map((value) => ({
      ...value,
      source_published_at: null,
      fetched_at: new Date().toISOString(),
      stale: true,
    })),
  ];
  const summary = summarizeMarketSources([selectMarketRow(input, 'btc')]);
  assert.equal(summary.length, 2);
  assert.equal(summary[1].source, 'coingecko');
  assert.equal(summary[1].first, null);
  assert.equal(summary[1].last, null);
  assert.equal(summary[1].unknownTime, true);
  assert.equal(summary[1].stale, true);
  assert.deepEqual(summary[1].assets, ['btc']);
});

test('each registered market field can trigger fallback; zero and complete primary do not', () => {
  assert.equal(needsMarketFallback(primary()), false);
  for (const metric of marketMetrics) {
    const missing = primary().filter((value) => value.asset !== 'eth' || value.metric !== metric);
    assert.equal(needsMarketFallback(missing), true, metric);
    const stale = primary().map((value) =>
      value.asset === 'hype' && value.metric === metric ? { ...value, stale: true } : value,
    );
    assert.equal(needsMarketFallback(stale), true, metric);
  }
  assert.equal(needsMarketFallback([]), true);
});

test('fresh primary price with missing volume selects a complete fallback row without mixing sources', () => {
  const input = [
    ...values('coinmarketcap').filter((value) => value.metric !== 'volume24h'),
    ...values('coingecko'),
  ];
  const row = selectMarketRow(input, 'btc');
  assert.equal(row.source, 'coingecko');
  assert.ok(row.cells.every((cell) => cell.reading.source === 'coingecko' && !cell.supplement));
  assert.deepEqual(
    row.price,
    input.find((value) => value.id === 'coingecko:btc:price:v1'),
  );
  assert.equal(
    selectMarketRow([...values('coinmarketcap'), ...values('coingecko')], 'btc').source,
    'coinmarketcap',
  );
});

test('latest primary errors trigger fallback and prefer healthy rows with equal fresh coverage', () => {
  for (const issue of ['HTTP 429', 'HTTP 403', '本轮 41/42 项有值']) {
    const cached = primary().map((value) => ({ ...value, issue }));
    assert.equal(needsMarketFallback(cached), true, issue);
    const backup = feedAssets.flatMap((asset) => values('coingecko', marketMetrics, asset.slug));
    for (const asset of feedAssets) {
      assert.equal(selectMarketRow([...cached, ...backup], asset.slug).source, 'coingecko');
      // A healthy but incomplete backup cannot displace a more complete fresh row.
      assert.equal(
        selectMarketRow([...cached, ...values('coingecko', ['price'], asset.slug)], asset.slug)
          .source,
        'coinmarketcap',
      );
    }
  }
});

test('complementary partial rows keep one main source and explicitly separate the supplemental observation', () => {
  const input = [
    ...values('coinmarketcap', ['price', 'change24h', 'change7d', 'marketCap']),
    ...values('coingecko', ['price', 'volume24h']),
  ];
  const copy = structuredClone(input);
  const row = selectMarketRow(input, 'btc');
  assert.equal(row.source, 'coinmarketcap');
  const volume = row.cells.find((cell) => cell.metric === 'volume24h');
  assert.equal(volume.reading, undefined);
  assert.equal(volume.supplement.source, 'coingecko');
  assert.equal(volume.supplement.observation_id, 'test:coingecko:btc:volume24h:v1');
  assert.deepEqual(input, copy);
});

test('stale alternate never outranks a fresh price; both stale retain dates and freshest cached row', () => {
  const old = values('coinmarketcap', marketMetrics, 'btc', '2026-09-20T00:00:00.000Z').map(
    (value) => ({ ...value, stale: true }),
  );
  const newer = values('coingecko', marketMetrics, 'btc', '2026-09-21T00:00:00.000Z').map(
    (value) => ({ ...value, stale: true }),
  );
  const staleRow = selectMarketRow([...old, ...newer], 'btc');
  assert.equal(staleRow.source, 'coingecko');
  assert.equal(staleRow.price.observed_at, '2026-09-21T00:00:00.000Z');
  assert.ok(staleRow.cells.every((cell) => cell.reading.stale));
  assert.equal(
    selectMarketRow([...values('coinmarketcap', ['price']), ...newer], 'btc').source,
    'coinmarketcap',
  );
  const empty = selectMarketRow([], 'btc');
  assert.ok(empty.cells.every((cell) => !cell.reading && !cell.supplement));
});

function seedPrimary(db, metrics) {
  const at = new Date().toISOString();
  db.prepare("UPDATE feed_jobs SET next_run='9999-01-01T00:00:00.000Z'").run();
  db.prepare('UPDATE feed_jobs SET next_run=? WHERE id=?').run(at, 'cmc-quotes');
  claim(db, 'seed', at);
  const readings = feedAssets
    .flatMap((asset) => values('coinmarketcap', metrics, asset.slug, at))
    .map((value) => ({
      binding_id: value.id,
      value: value.value,
      observed_at: at,
      source_published_at: at,
      period_start: null,
      period_end: null,
    }));
  finish(
    db,
    'cmc-quotes',
    'seed',
    { readings, hash: 'a'.repeat(64), state: 'partial', error: null },
    at,
    at,
  );
  db.prepare('UPDATE feed_jobs SET next_run=? WHERE id=?').run(at, 'cg-quotes');
}

test('manual refresh recovers old network backoff after five minutes without bypassing rate limits', async () => {
  await withTestDatabase((db) => {
    migrate(db);
    const now = '2026-09-25T10:00:00.000Z';
    db.prepare(
      "UPDATE feed_jobs SET state='failed', last_attempt='2026-09-25T09:54:00.000Z', next_run='2026-09-25T12:00:00.000Z' WHERE id IN ('cmc-quotes','cg-quotes')",
    ).run();
    db.prepare('INSERT INTO feed_meta VALUES (?,?)').run(
      'source_after:coingecko',
      '2026-09-25T10:30:00.000Z',
    );
    assert.equal(requestRefresh(db, 'recover', now), true);
    assert.equal(
      db.prepare('SELECT next_run FROM feed_jobs WHERE id=?').get('cmc-quotes').next_run,
      now,
    );
    assert.equal(
      db.prepare('SELECT next_run FROM feed_jobs WHERE id=?').get('cg-quotes').next_run,
      '2026-09-25T12:00:00.000Z',
    );
    assert.equal(requestRefresh(db, 'recover', now), false);
    const job = claim(db, 'worker', now);
    assert.equal(job.id, 'cmc-quotes');
    finish(
      db,
      job.id,
      'worker',
      { readings: [], hash: null, state: 'failed', error: 'offline' },
      now,
      now,
    );
    assert.equal(
      db.prepare('SELECT next_run FROM feed_jobs WHERE id=?').get('cmc-quotes').next_run,
      '2026-09-25T10:05:00.000Z',
    );
    requestRefresh(db, 'too-soon', '2026-09-25T10:01:00.000Z');
    assert.equal(claim(db, 'early', '2026-09-25T10:01:00.000Z'), null);
  });
});

test('worker requests fallback for price-only primary, publishes response, and respects the due time', async () => {
  await withTestDatabase(async (db) => {
    migrate(db);
    seedPrimary(db, ['price']);
    let calls = 0;
    const transport = async (url) => {
      calls++;
      assert.match(url, /api.coingecko.com/);
      return Response.json(
        feedAssets.map((asset) => ({
          id: asset.gecko,
          symbol: asset.symbol.toLowerCase(),
          current_price: 123,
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
    assert.equal(await workOnce(db, 'worker', transport), true);
    assert.equal(calls, 1);
    const view = dashboard(db);
    assert.equal(view.jobs.find((job) => job.id === 'cg-quotes').state, 'succeeded');
    assert.equal(selectMarketRow(view.values, 'btc').source, 'coingecko');
    requestRefresh(db, 'repeated-click', new Date().toISOString());
    assert.equal(await workOnce(db, 'worker', transport), false);
    assert.equal(calls, 1);
  });
});

test('complete primary suppresses transport while a failed fallback is persisted and cannot bypass backoff', async () => {
  await withTestDatabase(async (db) => {
    migrate(db);
    seedPrimary(db, marketMetrics);
    let calls = 0;
    const transport = async () => {
      calls++;
      return new Response('', { status: 429, headers: { 'retry-after': '900' } });
    };
    await workOnce(db, 'worker', transport);
    assert.equal(calls, 0);
    assert.equal(dashboard(db).jobs.find((job) => job.id === 'cg-quotes').state, 'standby');
    db.prepare(
      "DELETE FROM feed_observations WHERE binding_id='coinmarketcap:btc:volume24h:v1'",
    ).run();
    db.prepare(
      "UPDATE feed_jobs SET next_run='1970-01-01T00:00:00.000Z' WHERE id='cg-quotes'",
    ).run();
    await workOnce(db, 'worker', transport);
    assert.equal(calls, 1);
    const job = dashboard(db).jobs.find((job) => job.id === 'cg-quotes');
    assert.equal(job.state, 'failed');
    assert.match(job.error, /429/);
    assert.ok(Date.parse(job.next_run) - Date.now() > 890000);
    requestRefresh(db, 'retry', new Date().toISOString());
    assert.equal(await workOnce(db, 'worker', transport), false);
    assert.equal(calls, 1);
  });
});
