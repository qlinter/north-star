import 'server-only';
import { dayMs } from '../../shared/calendar.ts';
import type Database from 'better-sqlite3';
import { randomUUID } from 'node:crypto';
import { feedBindings, jobs } from '../../config/feeds.ts';
import { guideJobIds, isGuideJob } from '../../config/guide-policy.ts';
import { historyEnd, isHistoryJob } from '../../config/history.ts';
import { BTC_CORE_JOB } from '../../config/btc-core.ts';
import { Reading, type ReadingValue } from '../../shared/dashboard.ts';

const jobById = new Map(jobs.map((job) => [job.id, job]));

export function heartbeat(
  db: Database.Database,
  now = new Date().toISOString(),
  minimumIntervalSeconds = 0,
) {
  const before = new Date(Date.parse(now) - minimumIntervalSeconds * 1000).toISOString();
  db.prepare(
    `INSERT INTO feed_meta VALUES ('worker_heartbeat', ?)
     ON CONFLICT(key) DO UPDATE SET value=excluded.value WHERE feed_meta.value<=?`,
  ).run(now, before);
}
export function claim(
  db: Database.Database,
  owner: string,
  now: string,
  allowedJobs: readonly string[] = guideJobIds,
) {
  if (!allowedJobs.length) return null;
  return db
    .transaction(() => {
      const row = db
        .prepare(
          `SELECT id FROM feed_jobs j WHERE j.id IN (${allowedJobs.map(() => '?').join(',')}) AND next_run <= ? AND (owner IS NULL OR lease_until <= ?)
           AND NOT EXISTS (SELECT 1 FROM feed_jobs other WHERE other.source=j.source AND other.owner IS NOT NULL AND other.lease_until>?)
           AND NOT EXISTS (SELECT 1 FROM feed_meta m WHERE m.key='source_after:'||j.source AND m.value>?)
           ORDER BY next_run, CASE id WHEN 'cmc-quotes' THEN 0 WHEN 'cg-quotes' THEN 9 WHEN 'history-cb-btc-recent' THEN 7 WHEN 'history-cb-btc-older' THEN 8 ELSE 1 END, id LIMIT 1`,
        )
        .get(...allowedJobs, now, now, now, now) as { id: string } | undefined;
      if (!row) return null;
      const lease = new Date(Date.parse(now) + 60000).toISOString();
      db.prepare(
        "UPDATE feed_jobs SET owner=?, lease_until=?, state='running', last_attempt=? WHERE id=?",
      ).run(owner, lease, now, row.id);
      return jobById.get(row.id)!;
    })
    .immediate();
}
type RunResult = {
  readings: ReadingValue[];
  hash: string | null;
  state: 'succeeded' | 'partial' | 'failed' | 'blocked' | 'standby';
  error: string | null;
  source_backoff_seconds?: number;
};
export function finish(
  db: Database.Database,
  jobId: string,
  owner: string,
  result: RunResult,
  started: string,
  finished: string,
) {
  return db
    .transaction(() => {
      const job = db.prepare('SELECT * FROM feed_jobs WHERE id=?').get(jobId) as {
        owner: string;
        lease_until: string;
        failures: number;
        error: string | null;
      };
      if (job.owner !== owner || job.lease_until <= finished) return false;
      const checked = result.readings.map((value) => Reading.parse(value));
      const allowed = new Set(
        feedBindings
          .filter(
            (binding) =>
              binding.job === jobId ||
              (jobId === 'history-cb-btc-older' && binding.id === 'coinbase:btc:dailyClose:v1'),
          )
          .map((binding) => binding.id),
      );
      const seen = new Set<string>();
      for (const row of checked) {
        const key =
          isHistoryJob(jobId) || jobId === BTC_CORE_JOB
            ? `${row.binding_id}:${row.observed_at}`
            : row.binding_id;
        if (!allowed.has(row.binding_id) || seen.has(key))
          throw new Error('Invalid or duplicate binding');
        seen.add(key);
        if (
          isHistoryJob(jobId) &&
          (Date.parse(row.observed_at) % dayMs !== 0 ||
            Date.parse(row.observed_at) > historyEnd(finished))
        )
          throw new Error('Invalid historical boundary');
        if (
          Date.parse(row.observed_at) > Date.parse(finished) + 60000 ||
          (isGuideJob(jobId) &&
            row.source_published_at &&
            Date.parse(row.source_published_at) > Date.parse(finished) + 60000) ||
          (row.period_end && row.period_end > finished)
        )
          throw new Error('Future observation');
        const old = db
          .prepare(
            'SELECT * FROM feed_observations WHERE binding_id=? AND observed_at=? ORDER BY revision DESC LIMIT 1',
          )
          .get(row.binding_id, row.observed_at) as
          | {
              id: string;
              value: string;
              revision: number;
              period_start: string | null;
              period_end: string | null;
            }
          | undefined;
        if (
          old?.value === row.value &&
          old.period_start === row.period_start &&
          old.period_end === row.period_end
        )
          continue;
        db.prepare(
          `INSERT INTO feed_observations VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ).run(
          randomUUID(),
          row.binding_id,
          row.value,
          row.observed_at,
          row.source_published_at,
          row.period_start,
          row.period_end,
          finished,
          // Tolerate up to a minute of provider clock skew without exposing future prices.
          isGuideJob(jobId)
            ? new Date(
                Math.max(
                  Date.parse(finished),
                  Date.parse(row.observed_at),
                  Date.parse(row.source_published_at ?? row.observed_at),
                ),
              ).toISOString()
            : finished,
          (old?.revision ?? 0) + 1,
          old?.id ?? null,
          result.hash ?? '',
          jobId === BTC_CORE_JOB
            ? 'btc-cost-v1'
            : isHistoryJob(jobId)
              ? 'btc-history-v1'
              : 'feed-v1',
        );
      }
      const failures = result.state === 'failed' ? job.failures + 1 : 0;
      const spec = jobById.get(jobId)!;
      const interval = spec.seconds;
      const coolingDown =
        jobId === 'cmc-quotes' &&
        result.state === 'succeeded' &&
        job.failures >= 2 &&
        job.error?.includes('HTTP 429');
      // A successful probe after sustained throttling waits one extra interval, within the quote TTL.
      const wait = coolingDown
        ? 2 * interval
        : jobId === BTC_CORE_JOB
          ? interval
          : result.state === 'blocked'
            ? 3600
            : result.state === 'failed'
              ? isGuideJob(jobId) && !result.source_backoff_seconds
                ? interval
                : Math.min(interval * 2 ** Math.min(failures, 6), 21600)
              : result.state === 'partial'
                ? Math.min(interval, 21600)
                : interval;
      const nextRun = new Date(
        Date.parse(finished) + Math.max(wait, result.source_backoff_seconds ?? 0) * 1000,
      ).toISOString();
      if (result.source_backoff_seconds) {
        // Persist the full rate-limit wait so sibling jobs and refresh share it.
        db.prepare(
          'INSERT INTO feed_meta VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=max(value, excluded.value)',
        ).run(`source_after:${spec.source}`, nextRun);
        db.prepare('UPDATE feed_jobs SET next_run=max(next_run, ?) WHERE source=?').run(
          nextRun,
          spec.source,
        );
      }
      db.prepare(
        `UPDATE feed_jobs SET state=?, next_run=?, error=?, failures=?, owner=NULL, lease_until=NULL,
      last_success=CASE WHEN ? THEN ? ELSE last_success END WHERE id=?`,
      ).run(
        result.state,
        nextRun,
        result.error,
        failures,
        Number(checked.length > 0),
        finished,
        jobId,
      );
      db.prepare('INSERT INTO feed_runs VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
        randomUUID(),
        jobId,
        started,
        finished,
        result.state,
        result.error,
        result.hash,
        checked.length,
      );
      return true;
    })
    .immediate();
}
export function requestRefresh(db: Database.Database, id: string, now: string) {
  if (process.env.NORTHSTAR_DISABLE_WORKER === '1') return false;
  return db
    .transaction(() => {
      const created =
        db.prepare('INSERT OR IGNORE INTO feed_refresh_requests VALUES (?, ?)').run(id, now)
          .changes > 0;
      if (created) {
        // Recover old exponential network backoff after connectivity is repaired.
        // Never bypass the normal interval, active leases, or a rate-limit schedule,
        // including old versions whose source cooldown was shorter than next_run.
        for (const id of guideJobIds) {
          const interval = jobById.get(id)!.seconds;
          const before = new Date(Date.parse(now) - interval * 1000).toISOString();
          db.prepare(
            `UPDATE feed_jobs SET next_run=min(next_run, ?) WHERE id=?
          AND state='failed' AND owner IS NULL AND last_attempt<=?
          AND (error IS NULL OR error NOT LIKE '%HTTP 429%')
          AND NOT EXISTS (SELECT 1 FROM feed_meta WHERE key='source_after:'||feed_jobs.source AND value>?)`,
          ).run(now, id, before, now);
        }
      }
      return created;
    })
    .immediate();
}
