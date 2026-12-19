import { dayMs } from '../src/shared/calendar.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID, createHash } from 'node:crypto';
import { withTestDatabase } from './helpers/database.mjs';
import { migrate } from '../src/server/db/feed-database.ts';
import { claim, finish } from '../src/server/db/feed-jobs.ts';
import { dashboard } from '../src/server/db/feeds.ts';
import { captureHistory, readHistory } from '../src/server/db/history.ts';
import { fetchHistory, parseHistory, needsHistoryFallback } from '../src/server/data/history.ts';
import { captureSnapshot, readSnapshot } from '../src/server/research/journal.ts';
import { historyCsv } from '../src/shared/history.ts';
import { ratioChange } from '../src/shared/history-statistics.ts';
import { workOnce } from '../src/server/data/worker.ts';
import { historyEnd } from '../src/config/history.ts';

test('worker suppresses alternate with complete primary, tries it for a gap and persists source backoff', async () => {
  await withTestDatabase(async (db) => {
    migrate(db);
    const now = new Date().toISOString(),
      end = historyEnd(now);
    const rows = parseHistory(
      'history-cg-btc',
      JSON.stringify({ prices: Array.from({ length: 365 }, (_, i) => [end - i * dayMs, 100]) }),
      now,
    );
    insert(db, rows, now, new Date().toISOString());
    assert.equal(needsHistoryFallback(db, new Date().toISOString()), false);
    const due = () => {
      db.prepare("UPDATE feed_jobs SET next_run='9999-01-01T00:00:00.000Z'").run();
      db.prepare(
        "UPDATE feed_jobs SET next_run='1970-01-01T00:00:00.000Z' WHERE id='history-cb-btc-recent'",
      ).run();
    };
    due();
    let calls = 0;
    const transport = async () => {
      calls++;
      return new Response('', { status: 429, headers: { 'retry-after': '600' } });
    };
    assert.equal(await workOnce(db, randomUUID(), transport, ['history-cb-btc-recent']), true);
    assert.equal(calls, 0);
    db.prepare(
      'DELETE FROM feed_observations WHERE id=(SELECT id FROM feed_observations LIMIT 1)',
    ).run();
    due();
    assert.equal(await workOnce(db, randomUUID(), transport, ['history-cb-btc-recent']), true);
    assert.equal(calls, 1);
    assert.equal(
      db.prepare("SELECT state FROM feed_jobs WHERE id='history-cb-btc-recent'").get().state,
      'failed',
    );
    assert.ok(
      db.prepare("SELECT value FROM feed_meta WHERE key='source_after:coinbase'").get().value > now,
    );
    assert.equal(await workOnce(db, randomUUID(), transport, ['history-cb-btc-recent']), false);
  });
});

const at = '2026-09-22T04:00:00.000Z',
  done = '2026-09-22T04:00:01.000Z';
const end = historyEnd(at),
  binding = 'coingecko:btc:dailyPrice:v1';
const raw = (value = '123.1234567890123456789') =>
  `{"prices":[[${end - dayMs},100],[${end},${value}],[${end + 3600000},999]],"market_caps":[[${end},9007199254740993123]],"total_volumes":[[${end},0]]}`;
test('return and volume ratios use decimal inputs, not floating point operands', () => {
  assert.equal(ratioChange('110', '100'), '0.1');
  assert.equal(ratioChange('90', '100'), '-0.1');
  assert.equal(ratioChange('9007199254740993', '9007199254740993'), '0');
  assert.equal(ratioChange('10', '0'), null);
  assert.equal(ratioChange('bad', '2'), null);
});

test('7-day chart freezes 30-day comparison anchors, computes aligned metrics, and retains legacy CSV', async () => {
  await withTestDatabase((db) => {
    migrate(db);
    const rows = Array.from({ length: 31 }, (_, i) => {
      const day = new Date(end - (30 - i) * dayMs).toISOString();
      return [
        {
          binding_id: binding,
          value: i === 30 ? '110' : '100',
          observed_at: day,
          source_published_at: null,
          period_start: null,
          period_end: null,
        },
        {
          binding_id: 'coingecko:btc:dailyVolume24h:v1',
          value: i === 30 ? '200' : '100',
          observed_at: day,
          source_published_at: null,
          period_start: null,
          period_end: null,
        },
      ];
    }).flat();
    insert(db, rows);
    const fixed = captureHistory(db, { request_id: randomUUID(), days: 7, data_as_of: done });
    assert.equal(fixed.schema, 'btc-history-v2');
    assert.equal(fixed.series[0].points.length, 7);
    assert.equal(fixed.anchors[0].points.length, 24);
    const select = (id, metric) =>
      fixed.statistics.find((s) => s.binding_id === id && s.id === metric);
    assert.equal(select(binding, 'return7').value, '0.1');
    assert.equal(select(binding, 'return30').value, '0.1');
    assert.equal(select('coingecko:btc:dailyVolume24h:v1', 'volume7').value, '1');
    assert.equal(select(binding, 'volatility7').inputs.length, 8);
    assert.ok(Number(select(binding, 'volatility7').value) > 0);
    assert.equal(select('coinbase:btc:dailyClose:v1', 'return7').reason, '所需两个 UTC 日样本不齐');
    const csv = historyCsv(fixed);
    assert.match(csv, /"comparison_anchor"/);
    assert.match(csv, new RegExp(select(binding, 'return30').inputs[0].observation_id));
    const legacy = { ...fixed, schema: 'btc-history-v1' };
    delete legacy.statistics;
    delete legacy.anchors;
    const content = JSON.stringify(legacy);
    const id = createHash('sha256').update(content).digest('hex');
    db.prepare('INSERT INTO feed_snapshots VALUES (?,?,?)').run(id, done, content);
    assert.equal(readHistory(db, id).schema, 'btc-history-v1');
    assert.equal(historyCsv({ ...legacy, dataset_id: id }).split('\r\n').length, 30);
  });
});
function insert(db, rows, started = at, finished = done, job = 'history-cg-btc') {
  db.prepare("UPDATE feed_jobs SET next_run='9999-01-01T00:00:00.000Z'").run();
  db.prepare("UPDATE feed_jobs SET next_run='1970-01-01T00:00:00.000Z' WHERE id=?").run(job);
  const owner = randomUUID();
  assert.equal(claim(db, owner, started, [job]).id, job);
  return finish(
    db,
    job,
    owner,
    { readings: rows, hash: 'a'.repeat(64), state: 'succeeded', error: null },
    started,
    finished,
  );
}

test('daily history preserves decimals, excludes intraday/future/zero-price and conflicting days', () => {
  const rows = parseHistory('history-cg-btc', raw(), at);
  assert.equal(rows.length, 4);
  assert.equal(
    rows.find((r) => r.binding_id === binding && Date.parse(r.observed_at) === end).value,
    '123.1234567890123456789',
  );
  assert.equal(rows.find((r) => r.binding_id.includes('MarketCap')).value, '9007199254740993123');
  assert.equal(rows.find((r) => r.binding_id.includes('Volume')).value, '0');
  assert.equal(
    parseHistory(
      'history-cg-btc',
      `{"prices":[[${end},0],[${end + dayMs},10],[${end - 1},22]]}`,
      at,
    ).length,
    0,
  );
  assert.throws(
    () => parseHistory('history-cg-btc', `{"prices":[[${end},1],[${end},2]]}`, at),
    /冲突/,
  );
  assert.equal(historyEnd('2026-09-22T00:09:00.000Z'), end - dayMs);
});

test('Coinbase batches partition full UTC candles; close is at ending boundary, volume is not relabeled', async () => {
  const body = JSON.stringify([
    [end / 1000, 1, 9, 2, 5, 100],
    [(end - dayMs) / 1000, 1, 9, 2, 5, 100],
    [(end - 91 * dayMs) / 1000, 1, 9, 2, 6, 100],
  ]);
  const recent = parseHistory('history-cb-btc-recent', body, at);
  const older = parseHistory('history-cb-btc-older', body, at);
  assert.equal(recent.length, 1);
  assert.equal(older.length, 1);
  assert.equal(recent[0].value, '5');
  assert.equal(recent[0].period_end, new Date(end).toISOString());
  assert.equal(recent[0].period_start, new Date(end - dayMs).toISOString());
  let requests = 0;
  for (const job of ['history-cb-btc-recent', 'history-cb-btc-older'])
    await fetchHistory(
      job,
      { cmc: '', gecko: '', glass: '' },
      async (input) => {
        const url = new URL(input);
        requests++;
        assert.equal(url.hostname, 'api.exchange.coinbase.com');
        assert.ok(
          (Date.parse(url.searchParams.get('end')) - Date.parse(url.searchParams.get('start'))) /
            dayMs <=
            300,
        );
        return new Response(body);
      },
      at,
    );
  assert.equal(requests, 2);
});

test('history ingestion is atomic, deduplicates, appends revisions and schedules daily success', async () => {
  await withTestDatabase((db) => {
    migrate(db);
    const rows = parseHistory('history-cg-btc', raw(), at);
    assert.equal(insert(db, rows), true);
    assert.equal(
      db.prepare("SELECT next_run FROM feed_jobs WHERE id='history-cg-btc'").get().next_run,
      '2026-09-23T04:00:01.000Z',
    );
    insert(db, rows, '2026-09-22T05:00:00.000Z', '2026-09-22T05:00:01.000Z');
    assert.equal(db.prepare('SELECT count(*) AS n FROM feed_observations').get().n, 4);
    assert.throws(() => insert(db, [...rows, rows[0]]), /duplicate/);
    assert.equal(db.prepare('SELECT count(*) AS n FROM feed_observations').get().n, 4);
    assert.equal(
      dashboard(db, done).values.some((v) => v.id === binding),
      false,
    );
    assert.equal(needsHistoryFallback(db, done), true);
  });
});

test('fixed window, CSV, knowledge cutoff and research point survive subsequent corrections', async () => {
  await withTestDatabase((db) => {
    migrate(db);
    insert(db, parseHistory('history-cg-btc', raw(), at));
    const request = { request_id: randomUUID(), days: 7, data_as_of: done };
    const fixed = captureHistory(db, request);
    const original = historyCsv(fixed);
    assert.equal(fixed.series[0].coverage, 2);
    assert.equal(original.split('\r\n').length, 4 * 31 + 2);
    assert.match(original, /123.1234567890123456789/);
    assert.match(original, /missing/);
    const point = fixed.series[0].points.at(-1).observation;
    const snap = captureSnapshot(db, {
      request_id: randomUUID(),
      data_as_of: done,
      chart_dataset_id: fixed.dataset_id,
      selections: [{ binding_id: binding, observation_id: point.id, revision: point.revision }],
    });
    assert.equal(snap.entries[0].quality, 'historical');
    insert(
      db,
      parseHistory('history-cg-btc', raw('999'), at),
      '2026-09-22T06:00:00.000Z',
      '2026-09-22T06:00:01.000Z',
    );
    assert.equal(historyCsv(readHistory(db, fixed.dataset_id)), original);
    assert.deepEqual(captureHistory(db, request), fixed);
    assert.throws(() => captureHistory(db, { ...request, days: 30 }), /请求标识/);
    assert.equal(readSnapshot(db, snap.snapshot_id).entries[0].observation.value, point.value);
    const old = captureHistory(db, { ...request, request_id: randomUUID() });
    assert.equal(old.series[0].points.at(-1).observation.revision, 1);
    const before = captureHistory(db, { ...request, request_id: randomUUID(), data_as_of: at });
    assert.equal(before.series[0].coverage, 0);
    const newer = captureHistory(db, {
      ...request,
      request_id: randomUUID(),
      data_as_of: '2026-09-22T06:01:00.000Z',
    });
    assert.equal(newer.series[0].points.at(-1).observation.value, '999');
    assert.equal(newer.series[0].points.at(-1).observation.revision, 2);
    assert.throws(
      () =>
        captureSnapshot(db, {
          request_id: randomUUID(),
          data_as_of: done,
          chart_dataset_id: fixed.dataset_id,
          selections: [
            {
              binding_id: binding,
              observation_id: newer.series[0].points.at(-1).observation.id,
              revision: 2,
            },
          ],
        }),
      /图表快照/,
    );
  });
});

test('fixed historical payload detects tampering', async () => {
  await withTestDatabase((db) => {
    migrate(db);
    const fixed = captureHistory(db, { request_id: randomUUID(), days: 30, data_as_of: done });
    db.prepare('UPDATE feed_snapshots SET content=? WHERE id=?').run('{}', fixed.dataset_id);
    assert.throws(() => readHistory(db, fixed.dataset_id), /integrity/);
    assert.throws(() => readHistory(db, 'bad'), /标识/);
    assert.throws(() => captureHistory(db, { request_id: randomUUID(), days: 999 }), /Invalid/);
  });
});
