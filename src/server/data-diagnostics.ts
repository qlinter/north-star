import 'server-only';
import { dayMs } from '../shared/calendar.ts';
import type Database from 'better-sqlite3';
import { validateMarketSchema, withReadonlyMarketDatabase } from './db/feed-database.ts';
import { guideDashboard } from './db/feeds.ts';
import { localIssue } from './diagnostics.ts';
import { appVersion } from '../shared/version.ts';
import { guideJobIds } from '../config/guide-policy.ts';
import {
  marketSources,
  marketColumns,
  rowCoverage,
  selectMarketRows,
  freshReading,
  freshMarketValue,
} from '../shared/market-policy.ts';
import {
  sourceIssue,
  runStates,
  type DataDiagnostics,
  type RunState,
} from '../shared/data-diagnostics.ts';

const sampleLimit = 5000;
const timestamp = (value: unknown): string | null =>
  typeof value === 'string' && Number.isFinite(Date.parse(value))
    ? new Date(value).toISOString()
    : null;
const count = (value: number) => (Number.isSafeInteger(value) && value >= 0 ? value : 0);

export function readDataDiagnostics(
  db: Database.Database,
  now = new Date().toISOString(),
): DataDiagnostics {
  validateMarketSchema(db);
  return collectDiagnostics(db, now);
}

function collectDiagnostics(db: Database.Database, now: string): DataDiagnostics {
  return db.transaction((): DataDiagnostics => {
    const data = guideDashboard(db, now);
    const selected = selectMarketRows(data.values);
    const meta = (key: string) =>
      timestamp(
        (
          db.prepare('SELECT value FROM feed_meta WHERE key=?').get(key) as
            { value: string } | undefined
        )?.value,
      );
    const since = new Date(Date.parse(now) - 7 * dayMs).toISOString();
    const rows = db
      .prepare(
        `SELECT job_id, started_at, finished_at, state, error, count FROM feed_runs
      WHERE job_id IN (${guideJobIds.map(() => '?').join(',')}) AND finished_at >= ? AND finished_at <= ?
      ORDER BY finished_at DESC, rowid DESC LIMIT ?`,
      )
      .all(...guideJobIds, since, now, sampleLimit + 1) as {
      job_id: string;
      started_at: string;
      finished_at: string;
      state: string;
      error: string | null;
      count: number;
    }[];
    const runs = rows.slice(0, sampleLimit).map((row) => {
      const state = runStates.includes(row.state as RunState) ? (row.state as RunState) : 'failed';
      return {
        source: row.job_id === 'cmc-quotes' ? ('coinmarketcap' as const) : ('coingecko' as const),
        started_at: timestamp(row.started_at) ?? now,
        finished_at: timestamp(row.finished_at) ?? now,
        state,
        count: count(row.count),
        issue: sourceIssue(row.error, state),
      };
    });
    const counts = { succeeded: 0, partial: 0, failed: 0, blocked: 0, standby: 0 };
    const stats = new Map(
      marketSources.map((id) => [id, { attempts: 0, succeeded: 0, limited: 0, quotes: 0 }]),
    );
    for (const run of runs) {
      counts[run.state]++;
      const summary = stats.get(run.source)!;
      if (run.state === 'standby') continue;
      summary.attempts++;
      if (run.state === 'succeeded') summary.succeeded++;
      if (run.issue?.code === 'RATE_LIMITED') summary.limited++;
    }
    for (const row of selected.values())
      for (const cell of row.cells) {
        const source = freshReading(cell)?.source;
        if (source === 'coinmarketcap' || source === 'coingecko') stats.get(source)!.quotes++;
      }
    return {
      format_version: 1,
      app_version: appVersion,
      checked_at: now,
      storage: { state: 'ready', issue: null },
      worker: {
        state:
          process.env.NORTHSTAR_DISABLE_WORKER === '1'
            ? 'disabled'
            : data.worker_online
              ? 'online'
              : 'offline',
        heartbeat_at: meta('worker_heartbeat'),
      },
      coverage: rowCoverage(selected, marketColumns),
      overview_coverage: rowCoverage(selected),
      sources: marketSources.map((id) => {
        const job = data.jobs.find((item) => item.source === id)!;
        const extra = db
          .prepare('SELECT failures, lease_until FROM feed_jobs WHERE id=?')
          .get(job.id) as { failures: number; lease_until: string | null };
        const limited = meta(`source_after:${id}`);
        const lease = timestamp(extra.lease_until);
        const limitedUntil = limited && limited > now ? limited : null;
        const next = [
          timestamp(job.next_run) ?? now,
          limitedUntil ?? '',
          job.state === 'running' ? (lease ?? '') : '',
        ]
          .sort()
          .at(-1)!;
        const values = data.values.filter((value) => value.source === id);
        return {
          id,
          ...stats.get(id)!,
          state: [...runStates, 'queued', 'running'].includes(job.state) ? job.state : 'failed',
          last_attempt: timestamp(job.last_attempt),
          last_success: timestamp(job.last_success),
          next_run: next,
          failures: count(extra.failures),
          limited_until: limitedUntil,
          lease_until: lease,
          schedule:
            job.state === 'running'
              ? lease && lease > now
                ? 'running'
                : 'lease_expired'
              : limitedUntil
                ? 'rate_limited'
                : next <= now
                  ? 'due'
                  : 'scheduled',
          issue: job.state === 'running' ? null : sourceIssue(job.error, job.state),
          coverage: {
            total: values.length,
            fresh: values.filter(freshMarketValue).length,
            stale: values.filter((value) => value.value !== null && value.stale).length,
            missing: values.filter((value) => value.value === null).length,
          },
        };
      }),
      history: {
        since,
        first_record_at: runs.at(-1)?.finished_at ?? null,
        last_record_at: runs[0]?.finished_at ?? null,
        sample_limit: sampleLimit,
        truncated: rows.length > sampleLimit,
        counts,
        recent: runs.slice(0, 20),
      },
    };
  })();
}

// Read-only, no worker start, migration, token creation, request registration or external traffic.
export function getDataDiagnostics(now = new Date().toISOString()): DataDiagnostics {
  try {
    // Opening the read-only connection already validated the schema and bindings.
    return withReadonlyMarketDatabase((db) => collectDiagnostics(db, now));
  } catch (error) {
    return {
      format_version: 1,
      app_version: appVersion,
      checked_at: now,
      storage: { state: 'unavailable', issue: localIssue(error) },
      worker: { state: 'unknown', heartbeat_at: null },
      coverage: null,
      overview_coverage: null,
      sources: [],
      history: null,
    };
  }
}
