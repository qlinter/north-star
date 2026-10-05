import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, appendFile, rm, readFile } from 'node:fs/promises';
import path from 'node:path';
import { mkdirSync } from 'node:fs';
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
