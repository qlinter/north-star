import test from 'node:test';
import assert from 'node:assert/strict';
import { withTestDatabase } from './helpers/database.mjs';
import {
  migrate,
  claim,
  dashboard,
  guideDashboard,
  requestRefresh,
} from '../src/server/db/feeds.ts';
import { workOnce } from '../src/server/data/worker.ts';
import { metricGuides } from '../src/config/metric-guide.ts';
import { assetProfiles } from '../src/config/asset-workspace.ts';

test('guide preserves the complete per-asset core selection with safe source links', () => {
  for (const profile of assetProfiles) {
    const expected = profile.modules
      .filter((m) => /^g[123]$/.test(m.group))
      .map((m) => m.id.split(':')[1])
      .sort();
    const actual = metricGuides[profile.asset];
    assert.deepEqual(actual.map((m) => m.key).sort(), expected);
    assert.equal(new Set(actual.map((m) => m.key)).size, actual.length);
    for (const metric of actual) {
      assert.ok(metric.definition && metric.reading && metric.caution && metric.purpose);
      assert.ok(metric.links.length);
      for (const source of metric.links) {
        assert.equal(new URL(source.url).protocol, 'https:');
        assert.ok(source.note);
      }
    }
  }
});

test('default worker skips every legacy job even after refresh and restart registration', async () => {
  await withTestDatabase(async (db) => {
    migrate(db);
    const calls = [];
    const transport = async (url) => {
      calls.push(String(url));
      throw new Error('offline fixture');
    };
    assert.equal(await workOnce(db, 'guide-test', transport), true);
    assert.equal(await workOnce(db, 'guide-test', transport), true);
    assert.equal(await workOnce(db, 'guide-test', transport), false);
    assert.equal(calls.length, 2);
    const runs = db.prepare('SELECT job_id FROM feed_runs ORDER BY job_id').all();
    assert.deepEqual(
      runs.map((r) => r.job_id),
      ['cg-quotes', 'cmc-quotes'],
    );
    const legacy = dashboard(db).jobs.filter((j) => !['cg-quotes', 'cmc-quotes'].includes(j.id));
    assert.ok(legacy.length > 0);
    assert.ok(legacy.every((j) => j.last_attempt === null));
    requestRefresh(db, 'guide-refresh', new Date().toISOString());
    migrate(db);
    assert.equal(await workOnce(db, 'restarted', transport), false);
    assert.equal(calls.length, 2);
    assert.deepEqual(
      dashboard(db).jobs.filter((j) => !['cg-quotes', 'cmc-quotes'].includes(j.id)),
      legacy,
    );
  });
});

test('public dashboard excludes paused jobs/values while internal archive remains intact', async () => {
  await withTestDatabase(async (db) => {
    migrate(db);
    const now = new Date().toISOString();
    const all = dashboard(db, now),
      visible = guideDashboard(db, now);
    assert.equal(visible.jobs.length, 2);
    assert.ok(visible.values.length > 0 && visible.values.length < all.values.length);
    assert.ok(visible.values.every((v) => ['cmc-quotes', 'cg-quotes'].includes(v.job)));
    assert.deepEqual(visible.source_reviews, []);
    assert.ok(all.source_reviews.length > 0);
    assert.deepEqual(visible, {
      ...all,
      values: all.values.filter((v) => ['cmc-quotes', 'cg-quotes'].includes(v.job)),
      jobs: all.jobs.filter((j) => ['cmc-quotes', 'cg-quotes'].includes(j.id)),
      source_reviews: [],
    });
    db.prepare(
      "UPDATE feed_jobs SET next_run='9999-01-01T00:00:00.000Z' WHERE id IN ('cmc-quotes','cg-quotes')",
    ).run();
    assert.equal(claim(db, 'guide', new Date().toISOString()), null);
    assert.equal(claim(db, 'empty', new Date().toISOString(), []), null);
  });
});
