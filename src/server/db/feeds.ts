import 'server-only';
import type Database from 'better-sqlite3';
import { createHash } from 'node:crypto';
import { feedBindings } from '../../config/feeds.ts';
import { isGuideJob } from '../../config/guide-policy.ts';
import { isHistoryJob } from '../../config/history.ts';
import type { Dashboard, FeedJob } from '../../shared/dashboard.ts';
import { readSourceReviews } from './source-reviews.ts';

export function dashboard(db: Database.Database, now = new Date().toISOString()): Dashboard {
  return readDashboard(db, now, false);
}

export function guideDashboard(db: Database.Database, now = new Date().toISOString()): Dashboard {
  return readDashboard(db, now, true);
}

function readDashboard(db: Database.Database, now: string, guideOnly: boolean): Dashboard {
  return db.transaction(() => {
    const state = db
      .prepare(
        'SELECT id, source, state, last_attempt, last_success, next_run, error FROM feed_jobs ORDER BY id',
      )
      .all() as FeedJob[];
    const stateById = new Map(state.map((job) => [job.id, job]));
    const lastBeat = db
      .prepare("SELECT value FROM feed_meta WHERE key='worker_heartbeat'")
      .get() as { value: string } | undefined;
    const read = db.prepare(
      'SELECT * FROM feed_observations WHERE binding_id=? AND available_at<=? AND observed_at<=? AND (source_published_at IS NULL OR source_published_at<=?) ORDER BY observed_at DESC, revision DESC LIMIT 1',
    );
    const values = feedBindings
      .filter((binding) => (guideOnly ? isGuideJob(binding.job) : !isHistoryJob(binding.job)))
      .map((binding) => {
        const row = read.get(binding.id, now, now, now) as
          | {
              id: string;
              value: string;
              observed_at: string;
              source_published_at: string | null;
              fetched_at: string;
              period_start: string | null;
              period_end: string | null;
              revision: number;
            }
          | undefined;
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
            Date.parse(now) -
              Date.parse(row.period_end ?? row.source_published_at ?? row.observed_at) >
              binding.maxAgeSeconds * 1000,
          ),
          issue:
            job.error ??
            (job.last_attempt && row && row.fetched_at < job.last_attempt && job.state === 'partial'
              ? '本轮未取得该指标'
              : null),
        };
      });
    // Most snapshots include every observation. SQLite can count a complete index
    // without evaluating a timestamp predicate for every row.
    const future = db
      .prepare('SELECT 1 FROM feed_observations WHERE available_at>? LIMIT 1')
      .get(now);
    const count = (
      future
        ? db
            .prepare('SELECT count(*) AS count FROM feed_observations WHERE available_at<=?')
            .get(now)
        : db.prepare('SELECT count(*) AS count FROM feed_observations').get()
    ) as { count: number };
    // A heartbeat from the previous app process must not make a newly started
    // server report its worker online before this process observes a new beat.
    const processStartedAt = new Date(Date.now() - process.uptime() * 1000).toISOString();
    return {
      as_of: now,
      source_reviews: guideOnly ? [] : readSourceReviews(db),
      values,
      jobs: guideOnly ? state.filter((job) => isGuideJob(job.id)) : state,
      observation_count: count.count,
      worker_disabled: process.env.NORTHSTAR_DISABLE_WORKER === '1',
      worker_online: Boolean(
        lastBeat &&
        lastBeat.value >= processStartedAt &&
        lastBeat.value <= now &&
        Date.parse(now) - Date.parse(lastBeat.value) < 45000,
      ),
      refresh_seconds: 300,
    };
  })();
}
export function saveSnapshot(db: Database.Database, data: Dashboard) {
  const content = JSON.stringify(data);
  const id = createHash('sha256').update(content).digest('hex');
  db.prepare('INSERT OR IGNORE INTO feed_snapshots VALUES (?, ?, ?)').run(id, data.as_of, content);
  return id;
}
