import { appendFile, mkdir, readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { readStorageConfig } from '../src/server/config.ts';
import { writeJsonAtomic } from './lib/json-file.mjs';

export const observationIntervalMs = 60000;
export const maximumSampleGapMs = 90000;
const states = new Set([
  'succeeded',
  'partial',
  'failed',
  'blocked',
  'standby',
  'queued',
  'running',
]);
const issues = new Set([
  'RATE_LIMITED',
  'ACCESS_DENIED',
  'DNS_FAILURE',
  'CONNECTION_FAILURE',
  'UPSTREAM_UNAVAILABLE',
  'PARTIAL_DATA',
  'SOURCE_FAILURE',
]);
const dateTime = (value) =>
  typeof value === 'string' && Number.isFinite(Date.parse(value))
    ? new Date(value).toISOString()
    : null;
const coverage = (value) =>
  value &&
  ['fresh', 'stale', 'missing', 'total'].every(
    (key) => Number.isSafeInteger(value[key]) && value[key] >= 0,
  ) &&
  value.fresh + value.stale + value.missing === value.total
    ? Object.fromEntries(['fresh', 'stale', 'missing', 'total'].map((key) => [key, value[key]]))
    : null;

// Persist a whitelist only: no prices, response bodies, configuration or private content.
export function runtimeSample(diagnostics, session) {
  if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(session))
    throw new Error('Invalid observation session.');
  const checkedAt = dateTime(diagnostics.checked_at);
  if (!checkedAt) throw new Error('Invalid observation timestamp.');
  return {
    format_version: 2,
    session,
    checked_at: checkedAt,
    app_version: /^\d+\.\d+\.\d+$/.test(diagnostics.app_version)
      ? diagnostics.app_version
      : 'unknown',
    storage: diagnostics.storage?.state === 'ready' ? 'ready' : 'unavailable',
    worker: ['online', 'offline', 'disabled', 'unknown'].includes(diagnostics.worker?.state)
      ? diagnostics.worker.state
      : 'unknown',
    heartbeat_at: dateTime(diagnostics.worker?.heartbeat_at),
    coverage: coverage(diagnostics.coverage),
    overview_coverage: coverage(diagnostics.overview_coverage),
    sources: (diagnostics.sources ?? [])
      .filter((source) => ['coinmarketcap', 'coingecko'].includes(source.id))
      .map((source) => ({
        id: source.id,
        state: states.has(source.state) ? source.state : 'failed',
        last_success: dateTime(source.last_success),
        next_run: dateTime(source.next_run),
        issue: issues.has(source.issue?.code) ? source.issue.code : null,
      })),
  };
}

export async function recordRuntimeSample(directory, diagnostics, session) {
  const sample = runtimeSample(diagnostics, session);
  await mkdir(directory, { recursive: true });
  await appendFile(
    path.join(directory, `${sample.checked_at.slice(0, 10)}.jsonl`),
    JSON.stringify(sample) + '\n',
  );
  return sample;
}

const online = (sample) => {
  const age = Date.parse(sample.checked_at) - Date.parse(sample.heartbeat_at);
  return sample.storage === 'ready' && sample.worker === 'online' && age >= 0 && age <= 45000;
};
const fresh = (sample) =>
  online(sample) && sample.coverage?.total > 0 && sample.coverage.fresh === sample.coverage.total;
const overviewKnown = (sample) => sample.overview_coverage?.total > 0;
const overviewFresh = (sample) =>
  online(sample) &&
  overviewKnown(sample) &&
  sample.overview_coverage.fresh === sample.overview_coverage.total;

export function summarizeRuntime(samples) {
  // Ignore duplicated checkpoints; credit only short, same-process observed intervals.
  const sorted = [
    ...new Map(
      samples.map((sample) => [`${sample.session}/${sample.checked_at}`, sample]),
    ).values(),
  ].sort((a, b) => a.checked_at.localeCompare(b.checked_at));
  const sessions = new Map();
  const intervals = [];
  const freshIntervals = [];
  const overviewIntervals = [];
  const overviewFreshIntervals = [];
  let interrupted = 0;
  const recovered = [];
  const degraded = new Map();
  const overviewDegraded = new Map();
  const overviewRecovered = [];
  for (const sample of sorted) {
    const previous = sessions.get(sample.session);
    const gap = previous ? Date.parse(sample.checked_at) - Date.parse(previous.checked_at) : 0;
    const continuous = previous && gap > 0 && gap <= maximumSampleGapMs;
    if (continuous && online(previous) && online(sample)) {
      intervals.push([Date.parse(previous.checked_at), Date.parse(sample.checked_at)]);
      if (fresh(previous) && fresh(sample)) freshIntervals.push(intervals.at(-1));
      if (overviewKnown(previous) && overviewKnown(sample)) {
        overviewIntervals.push(intervals.at(-1));
        if (overviewFresh(previous) && overviewFresh(sample))
          overviewFreshIntervals.push(intervals.at(-1));
      }
    } else if (previous && gap > maximumSampleGapMs) {
      interrupted++;
      degraded.delete(sample.session);
      overviewDegraded.delete(sample.session);
    }
    if (online(sample) && !fresh(sample) && !degraded.has(sample.session))
      degraded.set(sample.session, sample.checked_at);
    if (continuous && fresh(sample) && degraded.has(sample.session)) {
      recovered.push({
        first_degraded_at: degraded.get(sample.session),
        recovered_at: sample.checked_at,
        sampled_seconds:
          (Date.parse(sample.checked_at) - Date.parse(degraded.get(sample.session))) / 1000,
      });
      degraded.delete(sample.session);
    }
    if (!online(sample)) degraded.delete(sample.session);
    if (!online(sample) || !overviewKnown(sample)) overviewDegraded.delete(sample.session);
    else if (!overviewFresh(sample) && !overviewDegraded.has(sample.session))
      overviewDegraded.set(sample.session, sample.checked_at);
    else if (
      continuous &&
      overviewKnown(previous) &&
      overviewFresh(sample) &&
      overviewDegraded.has(sample.session)
    ) {
      overviewRecovered.push({
        first_degraded_at: overviewDegraded.get(sample.session),
        recovered_at: sample.checked_at,
        sampled_seconds:
          (Date.parse(sample.checked_at) - Date.parse(overviewDegraded.get(sample.session))) / 1000,
      });
      overviewDegraded.delete(sample.session);
    }
    sessions.set(sample.session, sample);
  }
  const unionSeconds = (rows) => {
    let total = 0,
      start = null,
      end = null;
    for (const [left, right] of rows.sort((a, b) => a[0] - b[0])) {
      if (end !== null && left <= end) end = Math.max(end, right);
      else {
        if (end !== null) total += end - start;
        start = left;
        end = right;
      }
    }
    if (end !== null) total += end - start;
    return total / 1000;
  };
  const observedSeconds = unionSeconds(intervals);
  return {
    format_version: 2,
    sample_count: sorted.length,
    first_sample_at: sorted[0]?.checked_at ?? null,
    last_sample_at: sorted.at(-1)?.checked_at ?? null,
    sessions: sessions.size,
    sampled_online_seconds: observedSeconds,
    sampled_fresh_seconds: unionSeconds(freshIntervals),
    interrupted_sample_gaps: interrupted,
    degraded_samples: sorted.filter((sample) => online(sample) && !fresh(sample)).length,
    rate_limited_samples: sorted.filter((sample) =>
      sample.sources.some((source) => source.issue === 'RATE_LIMITED'),
    ).length,
    recovery_samples: recovered,
    overview: {
      observed_samples: sorted.filter(overviewKnown).length,
      unobserved_samples: sorted.filter((sample) => !overviewKnown(sample)).length,
      sampled_observed_seconds: unionSeconds(overviewIntervals),
      sampled_unobserved_online_seconds: Math.max(
        0,
        observedSeconds - unionSeconds(overviewIntervals),
      ),
      sampled_fresh_seconds: unionSeconds(overviewFreshIntervals),
      degraded_samples: sorted.filter(
        (sample) => online(sample) && overviewKnown(sample) && !overviewFresh(sample),
      ).length,
      recovery_samples: overviewRecovered,
    },
    observation_stage:
      observedSeconds >= 14 * 86400
        ? '14_days_observed'
        : observedSeconds >= 7 * 86400
          ? '7_days_observed'
          : 'collecting',
    meaning:
      'Top-level freshness retains core quote coverage. Overview coverage is independent; legacy or absent overview fields are unobserved, never backfilled as fresh or failed. Intervals require online checkpoints at most 90 seconds apart in one process. Restarts and gaps are unobserved. Source states count checkpoints, not requests; observed days do not certify stability.',
  };
}

export async function readRuntimeReport(directory, days = 30, now = new Date()) {
  if (!Number.isSafeInteger(days) || days < 1 || days > 365)
    throw new Error('Observation window must be 1–365 days.');
  const since = new Date(now.getTime() - days * 86400000).toISOString();
  let filenames;
  try {
    filenames = await readdir(directory);
  } catch (error) {
    if (error.code === 'ENOENT') filenames = [];
    else throw error;
  }
  const samples = [];
  let unreadable = 0;
  for (const filename of filenames.filter(
    (name) =>
      /^\d{4}-\d{2}-\d{2}\.jsonl$/.test(name) &&
      name.slice(0, 10) >= since.slice(0, 10) &&
      name.slice(0, 10) <= now.toISOString().slice(0, 10),
  )) {
    const file = path.join(directory, filename);
    if ((await stat(file)).size > 16 * 1024 * 1024) {
      unreadable++;
      continue;
    }
    for (const line of (await readFile(file, 'utf8')).split(/\r?\n/).filter(Boolean)) {
      try {
        const raw = JSON.parse(line);
        if (![1, 2].includes(raw.format_version))
          throw new Error('Unsupported observation record.');
        // Revalidate stored records, keeping unknown or malformed text out of the report.
        const sample = runtimeSample(
          {
            ...raw,
            overview_coverage: raw.format_version === 2 ? raw.overview_coverage : null,
            storage: { state: raw.storage },
            worker: { state: raw.worker, heartbeat_at: raw.heartbeat_at },
            sources: raw.sources?.map((source) => ({ ...source, issue: { code: source.issue } })),
          },
          raw.session,
        );
        if (sample.checked_at >= since && sample.checked_at <= now.toISOString())
          samples.push(sample);
      } catch {
        unreadable++;
      }
    }
  }
  return {
    ...summarizeRuntime(samples),
    generated_at: now.toISOString(),
    window_days: days,
    unreadable_records_or_files: unreadable,
  };
}

async function main() {
  const mode = process.argv[2] ?? 'report';
  const directory = path.join(readStorageConfig().dataDirectory, 'runtime-observation');
  if (mode === 'sample') {
    const url = new URL(process.argv[3] ?? 'http://127.0.0.1:3000');
    if (
      url.protocol !== 'http:' ||
      !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) ||
      url.username ||
      url.password
    )
      throw new Error('Use the local NorthStar instance.');
    const response = await fetch(new URL('/api/diagnostics', url), {
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    });
    if (![200, 503].includes(response.status)) throw new Error('Local diagnostics unavailable.');
    const sample = await recordRuntimeSample(directory, await response.json(), randomUUID());
    console.log(`Runtime checkpoint saved: ${sample.checked_at}, worker ${sample.worker}.`);
    return;
  }
  if (mode !== 'report')
    throw new Error('Usage: runtime-observation.mjs report [days]|sample [local URL]');
  const report = await readRuntimeReport(directory, Number(process.argv[3] ?? 30));
  const output = path.resolve('.local/validation/runtime-observation-report.json');
  await writeJsonAtomic(output, report);
  console.log(JSON.stringify(report, null, 2));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  main().catch(() => {
    console.error(
      '[Northstar] Runtime observation unavailable; check local service or observation files.',
    );
    process.exitCode = 1;
  });
