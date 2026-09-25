import 'server-only';
import Database from 'better-sqlite3';
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { readStorageConfig } from './config.ts';
import { guideDashboard, validateMarketSchema } from './db/feeds.ts';
import { localIssue } from './diagnostics.ts';
import { feedAssets } from '../config/feeds.ts';
import { guideJobIds } from '../config/guide-policy.ts';
import { marketSources, selectMarketRow, freshMarketValue } from '../shared/market-policy.ts';
import {
  sourceIssue,
  runStates,
  type DataDiagnostics,
  type RunState,
} from '../shared/data-diagnostics.ts';

const appVersion = (
  JSON.parse(readFileSync(path.join(process.cwd(), 'package.json'), 'utf8')) as { version: string }
).version;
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
  return db.transaction((): DataDiagnostics => {
    const data = guideDashboard(db, now);
    const meta = (key: string) =>
      timestamp(
        (
          db.prepare('SELECT value FROM feed_meta WHERE key=?').get(key) as
            { value: string } | undefined
        )?.value,
      );
    const cells = feedAssets.flatMap((asset) => selectMarketRow(data.values, asset.slug).cells);
    const fresh = cells.filter(
      (cell) => freshMarketValue(cell.reading) || freshMarketValue(cell.supplement),
    ).length;
    const cached = cells.filter(
      (cell) => cell.reading?.value != null || cell.supplement?.value != null,
    ).length;
    const since = new Date(Date.parse(now) - 7 * 86400000).toISOString();
    const rows = db
      .prepare(
        `SELECT job_id, started_at, finished_at, state, error, count FROM feed_runs
      WHERE job_id IN (?, ?) AND finished_at >= ? AND finished_at <= ?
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
    runs.forEach((run) => counts[run.state]++);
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
      coverage: {
        fresh,
        stale: cached - fresh,
        missing: cells.length - cached,
        total: cells.length,
      },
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
  let db: Database.Database | undefined;
  try {
    const { dataDirectory } = readStorageConfig();
    db = new Database(path.join(dataDirectory, 'northstar.sqlite'), {
      readonly: true,
      fileMustExist: true,
    });
    db.pragma('busy_timeout = 1000');
    return readDataDiagnostics(db, now);
  } catch (error) {
    return {
      format_version: 1,
      app_version: appVersion,
      checked_at: now,
      storage: { state: 'unavailable', issue: localIssue(error) },
      worker: { state: 'unknown', heartbeat_at: null },
      coverage: null,
      sources: [],
      history: null,
    };
  } finally {
    db?.close();
  }
}
