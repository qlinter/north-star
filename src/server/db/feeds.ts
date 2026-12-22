import 'server-only';
import { sha256 } from '../checksum.ts';
import type Database from 'better-sqlite3';
import { feedBindings, marketBindings } from '../../config/feeds.ts';
import { guideJobIds } from '../../config/guide-policy.ts';
import { isHistoryJob } from '../../config/history.ts';
import type { Binding, Dashboard, FeedJob, FeedValue } from '../../shared/dashboard.ts';
import { readSourceReviews } from './source-reviews.ts';

const dashboardBindings = feedBindings.filter((binding) => !isHistoryJob(binding.job));
const jobColumns =
  'SELECT id, source, state, last_attempt, last_success, next_run, error FROM feed_jobs';
const marketJobs = `${jobColumns} WHERE id IN (${guideJobIds.map(() => '?').join(',')}) ORDER BY id`;

function readJobs(db: Database.Database, guideOnly: boolean): FeedJob[] {
  return (
    guideOnly
      ? db.prepare(marketJobs).all(...guideJobIds)
      : db.prepare(`${jobColumns} ORDER BY id`).all()
  ) as FeedJob[];
}

type Observation = {
  id: string;
  value: string;
  observed_at: string;
  source_published_at: string | null;
  fetched_at: string;
  period_start: string | null;
  period_end: string | null;
  revision: number;
};

function readValues(
  db: Database.Database,
  now: string,
  jobs: FeedJob[],
  bindings: Binding[],
): FeedValue[] {
  const stateById = new Map(jobs.map((job) => [job.id, job]));
  const nowMs = Date.parse(now);
  const read = db.prepare(`
    SELECT id, value, observed_at, source_published_at, fetched_at, period_start, period_end, revision
    FROM feed_observations
    WHERE binding_id=? AND available_at<=? AND observed_at<=?
      AND (source_published_at IS NULL OR source_published_at<=?)
    ORDER BY observed_at DESC, revision DESC LIMIT 1`);
  return bindings.map((binding) => {
    const row = read.get(binding.id, now, now, now) as Observation | undefined;
    const job = stateById.get(binding.job)!;
    return {
      ...binding,
      observation_id: row?.id ?? null,
      value: row?.value ?? null,
      observed_at: row?.observed_at ?? null,
      source_published_at: row?.source_published_at ?? null,
      fetched_at: row?.fetched_at ?? null,
      period_start: row?.period_start ?? null,
      period_end: row?.period_end ?? null,
      revision: row?.revision ?? null,
      stale: Boolean(
        row &&
        nowMs - Date.parse(row.period_end ?? row.source_published_at ?? row.observed_at) >
          binding.maxAgeSeconds * 1000,
      ),
      issue:
        job.error ??
        (job.last_attempt && row && row.fetched_at < job.last_attempt && job.state === 'partial'
          ? '本轮未取得该指标'
          : null),
    };
  });
}

// Keep job issues and the selected observations in the same SQLite snapshot.
export function guideValues(
  db: Database.Database,
  now: string,
  include: (binding: Binding) => boolean,
) {
  return db.transaction(() =>
    readValues(db, now, readJobs(db, true), marketBindings.filter(include)),
  )();
}

function readStatus(db: Database.Database, now: string) {
  const lastBeat = db.prepare("SELECT value FROM feed_meta WHERE key='worker_heartbeat'").get() as
    { value: string } | undefined;
  // Most snapshots include every observation. SQLite can count a complete index
  // without evaluating a timestamp predicate for every row.
  const future = db
    .prepare('SELECT 1 FROM feed_observations WHERE available_at>? LIMIT 1')
    .get(now);
  const count = (
    future
      ? db.prepare('SELECT count(*) AS count FROM feed_observations WHERE available_at<=?').get(now)
      : db.prepare('SELECT count(*) AS count FROM feed_observations').get()
  ) as { count: number };
  // A heartbeat from the previous app process must not make a newly started
  // server report its worker online before this process observes a new beat.
  const processStartedAt = new Date(Date.now() - process.uptime() * 1000).toISOString();
  return {
    observation_count: count.count,
    worker_disabled: process.env.NORTHSTAR_DISABLE_WORKER === '1',
    worker_online: Boolean(
      lastBeat &&
      lastBeat.value >= processStartedAt &&
      lastBeat.value <= now &&
      Date.parse(now) - Date.parse(lastBeat.value) < 45000,
    ),
  };
}

// Health checks validate the schema on open and only need the count and worker state.
export function marketStatus(db: Database.Database, now = new Date().toISOString()) {
  return db.transaction(() => readStatus(db, now))();
}

export function dashboard(db: Database.Database, now = new Date().toISOString()): Dashboard {
  return readDashboard(db, now, false);
}

export function guideDashboard(db: Database.Database, now = new Date().toISOString()): Dashboard {
  return readDashboard(db, now, true);
}

function readDashboard(db: Database.Database, now: string, guideOnly: boolean): Dashboard {
  return db.transaction(() => {
    const jobs = readJobs(db, guideOnly);
    return {
      as_of: now,
      source_reviews: guideOnly ? [] : readSourceReviews(db),
      values: readValues(db, now, jobs, guideOnly ? marketBindings : dashboardBindings),
      jobs,
      ...readStatus(db, now),
      refresh_seconds: 300,
    };
  })();
}

export function saveSnapshot(db: Database.Database, data: Dashboard) {
  const content = JSON.stringify(data);
  const id = sha256(content);
  db.prepare('INSERT OR IGNORE INTO feed_snapshots VALUES (?, ?, ?)').run(id, data.as_of, content);
  return id;
}
