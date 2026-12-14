import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { randomUUID } from 'node:crypto';
import { withTestDatabase } from './helpers/database.mjs';
import { migrate } from '../src/server/db/feed-database.ts';
import { claim, finish, heartbeat, requestRefresh } from '../src/server/db/feed-jobs.ts';
import { guideDashboard } from '../src/server/db/feeds.ts';
import { feedBindings, feedAssets } from '../src/config/feeds.ts';
import { marketColumns, overviewColumns } from '../src/shared/market-policy.ts';
import { refreshStatus } from '../src/shared/refresh-status.ts';
import { readDataDiagnostics, getDataDiagnostics } from '../src/server/data-diagnostics.ts';
import { sourceIssue } from '../src/shared/data-diagnostics.ts';
import { GET } from '../src/app/api/diagnostics/route.ts';

const at = (offset = 0) => new Date(Date.now() + offset * 1000).toISOString();
const coverageTotal = feedAssets.length * marketColumns.length;
function publish(db, state, started, readings = [], error = null, backoff) {
  db.prepare("UPDATE feed_jobs SET next_run=? WHERE id='cmc-quotes'").run(started);
  assert.ok(claim(db, 'diagnostic-test', started, ['cmc-quotes']));
  const ended = new Date(Date.parse(started) + 1000).toISOString();
  assert.equal(
    finish(
      db,
      'cmc-quotes',
      'diagnostic-test',
      { state, readings, error, hash: 'a'.repeat(64), source_backoff_seconds: backoff },
      started,
      ended,
    ),
    true,
  );
  return ended;
}
const readingsAt = (time) =>
  feedBindings
    .filter((b) => b.job === 'cmc-quotes')
    .map((b) => ({
      binding_id: b.id,
      value: '123',
      observed_at: time,
      source_published_at: time,
      period_start: null,
      period_end: null,
    }));

test('diagnostic failure descriptions are allowlisted and never echo sensitive errors', () => {
  const secret = 'token=SECRET https://user:password@proxy.local C:\\Users\\private notes-body';
  for (const [error, state, code] of [
    [`来源请求失败（HTTP 429） ${secret}`, 'failed', 'RATE_LIMITED'],
    [`HTTP 403 ${secret}`, 'blocked', 'ACCESS_DENIED'],
    [`域名解析失败 ${secret}`, 'failed', 'DNS_FAILURE'],
    [`连接失败或超时 ${secret}`, 'failed', 'CONNECTION_FAILURE'],
    [`HTTP 503 ${secret}`, 'failed', 'UPSTREAM_UNAVAILABLE'],
    [secret, 'partial', 'PARTIAL_DATA'],
    [secret, 'failed', 'SOURCE_FAILURE'],
  ]) {
    const issue = sourceIssue(error, state);
    assert.equal(issue.code, code);
    assert.equal(JSON.stringify(issue).includes('SECRET'), false);
    assert.equal(JSON.stringify(issue).includes('private'), false);
  }
  assert.equal(sourceIssue(null, 'standby'), null);
});

test('diagnostics distinguish cold gaps, outage with cached values, expiry and recovery without changing records', async () => {
  await withTestDatabase((db) => {
    migrate(db);
    const start = at(-3600);
    const cold = readDataDiagnostics(db, start);
    assert.deepEqual(cold.coverage, {
      total: coverageTotal,
      fresh: 0,
      stale: 0,
      missing: coverageTotal,
    });
    assert.equal(cold.history.recent.length, 0);
    const success = publish(db, 'succeeded', start, readingsAt(start));
    const afterSuccess = guideDashboard(db, success);
    const failed = publish(db, 'failed', at(-3300), [], '行情连接失败或超时；SECRET=hidden');
    const report = readDataDiagnostics(db, failed);
    assert.equal(report.coverage.fresh, coverageTotal);
    assert.equal(report.sources[0].last_success, success);
    assert.equal(report.sources[0].failures, 1);
    assert.equal(report.sources[0].issue.code, 'CONNECTION_FAILURE');
    assert.equal(report.history.counts.failed, 1);
    assert.deepEqual(
      guideDashboard(db, failed).values.map((v) => [v.value, v.observed_at]),
      afterSuccess.values.map((v) => [v.value, v.observed_at]),
    );
    const expired = readDataDiagnostics(db, at(-1800));
    assert.deepEqual(expired.coverage, {
      total: coverageTotal,
      fresh: 0,
      stale: coverageTotal,
      missing: 0,
    });
    const recovered = publish(db, 'succeeded', at(-10), readingsAt(at(-10)));
    heartbeat(db);
    const before = db.prepare('SELECT total_changes() AS n').get().n;
    const healthy = readDataDiagnostics(db);
    assert.equal(healthy.sources[0].last_success, recovered);
    assert.equal(healthy.sources[0].failures, 0);
    assert.equal(healthy.sources[0].issue, null);
    assert.equal(healthy.coverage.fresh, coverageTotal);
    assert.equal(healthy.worker.state, 'online');
    assert.equal(healthy.sources[0].succeeded, 2);
    assert.equal(healthy.sources[0].attempts, 3);
    assert.equal(
      healthy.sources.reduce((n, row) => n + row.quotes, 0),
      healthy.overview_coverage.fresh,
    );
    assert.deepEqual(healthy.history.counts, {
      succeeded: 2,
      partial: 0,
      failed: 1,
      blocked: 0,
      standby: 0,
    });
    assert.equal(db.prepare('SELECT total_changes() AS n').get().n, before);
    assert.equal(JSON.stringify(healthy).includes('SECRET'), false);
  });
});

test('diagnostics respect rate limits and distinguish standby, active lease and expired lease', async () => {
  await withTestDatabase((db) => {
    migrate(db);
    const ended = publish(db, 'failed', at(-10), [], '来源请求失败（HTTP 429）', 1800);
    db.prepare("UPDATE feed_jobs SET state='standby', error=NULL WHERE id='cg-quotes'").run();
    const before = readDataDiagnostics(db);
    const source = before.sources[0];
    assert.equal(source.schedule, 'rate_limited');
    assert.equal(source.limited, 1);
    assert.equal(source.attempts, 1);
    assert.equal(source.succeeded, 0);
    assert.equal(before.sources[1].attempts, 0);
    assert.equal(source.next_run, new Date(Date.parse(ended) + 1800000).toISOString());
    requestRefresh(db, randomUUID(), at());
    assert.equal(readDataDiagnostics(db).sources[0].next_run, source.next_run);
    assert.equal(before.sources[1].state, 'standby');
    assert.equal(before.sources[1].issue, null);
    db.prepare("UPDATE feed_jobs SET state='running', lease_until=? WHERE id='cmc-quotes'").run(
      at(40),
    );
    assert.equal(readDataDiagnostics(db).sources[0].schedule, 'running');
    db.prepare("UPDATE feed_jobs SET lease_until=? WHERE id='cmc-quotes'").run(at(-1));
    assert.equal(readDataDiagnostics(db).sources[0].schedule, 'lease_expired');
  });
});

test('overview health includes missing and stale supply, accepts a fresh zero fallback, and preserves core coverage', async () => {
  await withTestDatabase((db) => {
    migrate(db);
    const start = at(-20);
    const core = readingsAt(start).filter((reading) =>
      feedBindings.some(
        (binding) => binding.id === reading.binding_id && marketColumns.includes(binding.metric),
      ),
    );
    const missingAt = publish(db, 'partial', start, core);
    const missing = readDataDiagnostics(db, missingAt);
    assert.deepEqual(missing.coverage, {
      fresh: coverageTotal,
      stale: 0,
      missing: 0,
      total: coverageTotal,
    });
    assert.deepEqual(missing.overview_coverage, {
      fresh: coverageTotal,
      stale: 0,
      missing: feedAssets.length,
      total: feedAssets.length * overviewColumns.length,
    });
    assert.match(refreshStatus(guideDashboard(db, missingAt)), /部分数据暂未更新/);

    const oldSupply = readingsAt(at(-2000)).filter((reading) =>
      feedBindings.some(
        (binding) => binding.id === reading.binding_id && binding.metric === 'circulating',
      ),
    );
    const staleAt = publish(db, 'partial', at(-10), oldSupply);
    const stale = readDataDiagnostics(db, staleAt);
    assert.equal(stale.coverage.fresh, coverageTotal);
    assert.equal(stale.overview_coverage.stale, feedAssets.length);
    assert.equal(stale.overview_coverage.missing, 0);
    assert.match(refreshStatus(guideDashboard(db, staleAt)), /部分数据暂未更新/);

    const fallbackAt = at(-5);
    db.prepare("UPDATE feed_jobs SET next_run=? WHERE id='cg-quotes'").run(fallbackAt);
    assert.ok(claim(db, 'diagnostic-fallback', fallbackAt, ['cg-quotes']));
    assert.ok(
      finish(
        db,
        'cg-quotes',
        'diagnostic-fallback',
        {
          state: 'partial',
          readings: feedBindings
            .filter((binding) => binding.job === 'cg-quotes' && binding.metric === 'circulating')
            .map((binding) => ({
              binding_id: binding.id,
              value: '0',
              observed_at: fallbackAt,
              source_published_at: fallbackAt,
              period_start: null,
              period_end: null,
            })),
          error: null,
          hash: 'b'.repeat(64),
        },
        fallbackAt,
        fallbackAt,
      ),
    );
    const complete = readDataDiagnostics(db, fallbackAt);
    assert.equal(complete.coverage.total, coverageTotal);
    assert.equal(complete.overview_coverage.fresh, feedAssets.length * overviewColumns.length);
    assert.equal(complete.overview_coverage.stale, 0);
    assert.equal(complete.overview_coverage.missing, 0);
    assert.equal(refreshStatus(guideDashboard(db, fallbackAt)), null);
  });
});

test('history is restricted to active jobs, bounded to seven days and reports truncation', async () => {
  await withTestDatabase((db) => {
    migrate(db);
    const add = db.prepare('INSERT INTO feed_runs VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
    db.transaction(() => {
      add.run('old', 'cmc-quotes', at(-8 * 86400), at(-8 * 86400), 'failed', 'old', null, 0);
      add.run('future', 'cmc-quotes', at(300), at(300), 'failed', 'future', null, 0);
      add.run('legacy', 'cmc-global', at(-1), at(-1), 'failed', 'private research', null, 0);
      for (let i = 0; i < 5001; i++)
        add.run(`run-${i}`, 'cg-quotes', at(-i - 2), at(-i - 1), 'standby', null, null, 0);
    })();
    const history = readDataDiagnostics(db).history;
    assert.equal(history.truncated, true);
    assert.equal(history.counts.standby, 5000);
    assert.equal(history.counts.failed, 0);
    assert.equal(history.recent.length, 20);
    assert.ok(history.recent.every((r) => r.source === 'coingecko'));
  });
});

test('export stays available on storage failure and never creates or migrates a database', async () => {
  await withTestDatabase(async (_, directory) => {
    const previous = process.env.NORTHSTAR_DATA_DIR;
    try {
      process.env.NORTHSTAR_DATA_DIR = path.join(directory, 'missing');
      const missing = GET(new Request('http://localhost/api/diagnostics?download=1'));
      assert.equal(missing.status, 503);
      assert.match(missing.headers.get('content-disposition'), /^attachment;/);
      assert.equal(missing.headers.get('cache-control'), 'no-store');
      assert.equal((await missing.json()).storage.state, 'unavailable');
      assert.equal(existsSync(process.env.NORTHSTAR_DATA_DIR), false);
      process.env.NORTHSTAR_DATA_DIR = directory;
      const file = path.join(directory, 'northstar.sqlite');
      const db = new Database(file);
      try {
        migrate(db);
        db.prepare(
          "UPDATE feed_jobs SET error='SECRET token /private/path', state='failed' WHERE id='cmc-quotes'",
        ).run();
        const success = GET(new Request('http://localhost/api/diagnostics?download=1'));
        assert.equal(success.status, 200);
        const json = await success.text();
        assert.equal(json.includes('SECRET'), false);
        assert.equal(json.includes(directory), false);
        assert.equal(json.includes('csrf'), false);
        db.pragma('user_version = 3');
        assert.equal(getDataDiagnostics().storage.issue, 'SCHEMA_UPGRADE_REQUIRED');
        assert.equal(db.pragma('user_version', { simple: true }), 3);
        db.pragma('user_version = 99');
        assert.equal(getDataDiagnostics().storage.issue, 'SCHEMA_UNSUPPORTED');
      } finally {
        db.close();
      }
    } finally {
      if (previous === undefined) delete process.env.NORTHSTAR_DATA_DIR;
      else process.env.NORTHSTAR_DATA_DIR = previous;
    }
  });
});
