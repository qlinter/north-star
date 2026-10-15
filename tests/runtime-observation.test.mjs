import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, appendFile, rm, readFile } from 'node:fs/promises';
import path from 'node:path';
import { mkdirSync } from 'node:fs';
import { marketCoverage, overviewColumns } from '../src/shared/market-policy.ts';
import { feedBindings } from '../src/config/feeds.ts';
import {
  runtimeSample,
  summarizeRuntime,
  recordRuntimeSample,
  readRuntimeReport,
} from '../scripts/runtime-observation.mjs';

const session = '00000000-0000-4000-8000-000000000001';
const second = '00000000-0000-4000-8000-000000000002';
function diagnostic(seconds = 0, degraded = false) {
  const at = new Date(Date.parse('2026-10-05T00:00:00Z') + seconds * 1000).toISOString();
  return {
    checked_at: at,
    app_version: '0.1.2',
    storage: { state: 'ready' },
    worker: { state: 'online', heartbeat_at: at },
    coverage: { fresh: degraded ? 29 : 30, stale: degraded ? 1 : 0, missing: 0, total: 30 },
    sources: [
      {
        id: 'coinmarketcap',
        state: 'failed',
        last_success: at,
        next_run: at,
        issue: { code: 'RATE_LIMITED', title: 'SECRET' },
      },
      { id: 'coingecko', state: 'standby', last_success: at, next_run: at, issue: null },
    ],
    secret: 'KEY PATH PRIVATE NOTE',
  };
}
const sample = (seconds, degraded = false, owner = session) =>
  runtimeSample(diagnostic(seconds, degraded), owner);

test('runtime checkpoints persist only fixed diagnostic fields', () => {
  const value = sample(0);
  assert.equal(JSON.stringify(value).includes('SECRET'), false);
  assert.equal(JSON.stringify(value).includes('PRIVATE'), false);
  assert.equal(value.sources[0].issue, 'RATE_LIMITED');
  assert.equal(value.sources[1].state, 'standby');
  assert.throws(() => runtimeSample(diagnostic(), 'private/path'), /Invalid/);
});

test('observation counts short online intervals, excluding sleep, restarts and duplicates', () => {
  const report = summarizeRuntime([
    sample(0),
    sample(60),
    sample(60),
    sample(3600),
    sample(3660),
    sample(3660, false, second),
    sample(3720, false, second),
  ]);
  assert.equal(report.sample_count, 6);
  assert.equal(report.sessions, 2);
  assert.equal(report.sampled_online_seconds, 180);
  assert.equal(report.interrupted_sample_gaps, 1);
  assert.equal(report.observation_stage, 'collecting');
  const staleHeartbeat = sample(120);
  staleHeartbeat.heartbeat_at = '2026-10-05T00:00:00Z';
  assert.equal(summarizeRuntime([sample(60), staleHeartbeat]).sampled_online_seconds, 0);
  // Overlapping collectors do not double-count the same observed window.
  assert.equal(
    summarizeRuntime([sample(0), sample(60), sample(0, false, second), sample(60, false, second)])
      .sampled_online_seconds,
    60,
  );
});

test('degraded coverage and observed recovery are distinct from source rate limits', () => {
  const report = summarizeRuntime([sample(0), sample(60, true), sample(120, true), sample(180)]);
  assert.equal(report.sampled_online_seconds, 180);
  assert.equal(report.sampled_fresh_seconds, 0);
  assert.equal(report.degraded_samples, 2);
  assert.equal(report.rate_limited_samples, 4);
  assert.equal(report.recovery_samples[0].sampled_seconds, 120);
  assert.equal(summarizeRuntime([sample(0, true), sample(3600)]).recovery_samples.length, 0);
});

test('visible observation distinguishes missing supply, stale values, real zero and fallback recovery while core remains fresh', () => {
  const values = feedBindings
    .filter(
      (binding) => binding.source === 'coinmarketcap' && overviewColumns.includes(binding.metric),
    )
    .map((binding) => ({
      ...binding,
      value: '0',
      stale: false,
      issue: null,
      source_published_at: '2026-10-05T00:00:00.000Z',
    }));
  const missing = values.filter((value) => value.metric !== 'circulating');
  const stale = values.map((value) => ({ ...value, stale: value.metric === 'circulating' }));
  const fallback = feedBindings
    .filter((binding) => binding.source === 'coingecko' && binding.metric === 'circulating')
    .map((binding) => ({
      ...binding,
      value: '0',
      stale: false,
      issue: null,
      source_published_at: '2026-10-05T00:00:00.000Z',
    }));
  const inputs = [missing, stale, [...missing, ...fallback], values];
  const samples = inputs.map((input, index) =>
    runtimeSample({ ...diagnostic(index * 60), overview_coverage: marketCoverage(input) }, session),
  );
  assert.deepEqual(
    samples.map((row) => row.overview_coverage),
    [
      { fresh: 30, stale: 0, missing: 6, total: 36 },
      { fresh: 30, stale: 6, missing: 0, total: 36 },
      { fresh: 36, stale: 0, missing: 0, total: 36 },
      { fresh: 36, stale: 0, missing: 0, total: 36 },
    ],
  );
  const report = summarizeRuntime(samples);
  assert.equal(samples[0].format_version, 2);
  assert.equal(report.sampled_fresh_seconds, 180);
  assert.equal(report.overview.sampled_observed_seconds, 180);
  assert.equal(report.overview.sampled_fresh_seconds, 60);
  assert.equal(report.overview.degraded_samples, 2);
  assert.equal(report.overview.recovery_samples[0].sampled_seconds, 120);
  assert.equal(report.overview.unobserved_samples, 0);
});

test('unknown visible samples interrupt recovery and are not counted as healthy or failed intervals', () => {
  const visible = (seconds, fresh) =>
    runtimeSample(
      {
        ...diagnostic(seconds),
        overview_coverage: { fresh, stale: 36 - fresh, missing: 0, total: 36 },
      },
      session,
    );
  const report = summarizeRuntime([visible(0, 30), sample(60), visible(120, 36), visible(180, 36)]);
  assert.equal(report.overview.observed_samples, 3);
  assert.equal(report.overview.unobserved_samples, 1);
  assert.equal(report.overview.sampled_observed_seconds, 60);
  assert.equal(report.overview.sampled_unobserved_online_seconds, 120);
  assert.equal(report.overview.sampled_fresh_seconds, 60);
  assert.equal(report.overview.degraded_samples, 1);
  assert.deepEqual(report.overview.recovery_samples, []);
});

test('mixed legacy and current files keep old overview coverage unobserved and preserve raw files', async () => {
  const testRoot = path.resolve('.local/tests');
  mkdirSync(testRoot, { recursive: true });
  const directory = await mkdtemp(path.join(testRoot, 'runtime-mixed-'));
  try {
    const known = (seconds) => ({
      ...sample(seconds),
      overview_coverage: { fresh: 36, stale: 0, missing: 0, total: 36 },
    });
    const legacy = [
      { ...known(0), format_version: 1 },
      { ...known(60), format_version: 1 },
    ];
    const raw = [...legacy, known(120), known(180)].map(JSON.stringify).join('\n') + '\n';
    const file = path.join(directory, '2026-10-05.jsonl');
    await appendFile(file, raw);
    const report = await readRuntimeReport(directory, 30, new Date('2026-10-05T01:00:00Z'));
    assert.equal(report.sample_count, 4);
    assert.equal(report.sampled_fresh_seconds, 180);
    assert.equal(report.overview.unobserved_samples, 2);
    assert.equal(report.overview.sampled_observed_seconds, 60);
    assert.equal(report.overview.sampled_unobserved_online_seconds, 120);
    assert.equal(await readFile(file, 'utf8'), raw);
    assert.equal(report.unreadable_records_or_files, 0);
  } finally {
    assert.equal(path.dirname(path.resolve(directory)), testRoot);
    await rm(directory, { recursive: true, force: true });
  }
});

test('daily files tolerate partial writes and report missing samples without creating a database', async () => {
  mkdirSync('.local/tests', { recursive: true });
  const directory = await mkdtemp(path.resolve('.local/tests/runtime-'));
  try {
    await recordRuntimeSample(directory, diagnostic(0), session);
    await recordRuntimeSample(directory, diagnostic(60), session);
    await appendFile(
      path.join(directory, '2026-10-05.jsonl'),
      JSON.stringify({ ...sample(120), format_version: 99 }) + '\n',
    );
    await appendFile(path.join(directory, '2026-10-05.jsonl'), '{"private":"SECRET"');
    const report = await readRuntimeReport(directory, 14, new Date('2026-10-05T01:00:00Z'));
    assert.equal(report.sample_count, 2);
    assert.equal(report.sampled_online_seconds, 60);
    assert.equal(report.unreadable_records_or_files, 2);
    assert.equal(JSON.stringify(report).includes('SECRET'), false);
    assert.equal(
      (await readFile(path.join(directory, '2026-10-05.jsonl'), 'utf8')).includes('KEY PATH'),
      false,
    );
    const empty = await readRuntimeReport(path.join(directory, 'missing'));
    assert.equal(empty.sample_count, 0);
    assert.equal(
      empty.window_days,
      30,
      'the window leaves room to accumulate 14 observed online days',
    );
    await assert.rejects(() => readRuntimeReport(directory, 366), /window/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
