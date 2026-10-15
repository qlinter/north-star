import 'server-only';
import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { feedBindings, jobs, sources } from '../../config/feeds.ts';
import { guideJobIds, isGuideJob } from '../../config/guide-policy.ts';
import {
  Reading,
  type ReadingValue,
  type Dashboard,
  type FeedJob,
} from '../../shared/dashboard.ts';
import { readStorageConfig } from '../config.ts';
import { backupDatabase, migrateResearch } from './research-schema.ts';
import { DAY, historyEnd, isHistoryJob } from '../../config/history.ts';
import { migrateWorkspace } from './workspace.ts';
import { BTC_CORE_JOB } from '../../config/btc-core.ts';
import { migrateSourceReviews, readSourceReviews } from './source-reviews.ts';

const jobById = new Map(jobs.map((job) => [job.id, job]));
const marketBindings = feedBindings.filter((binding) => isGuideJob(binding.job));

function bindingsChanged(db: Database.Database) {
  const rows = db
    .prepare(
      `SELECT id, definition FROM feed_bindings WHERE id IN (${marketBindings.map(() => '?').join(',')})`,
    )
    .all(...marketBindings.map((binding) => binding.id)) as { id: string; definition: string }[];
  const definitions = new Map(rows.map((row) => [row.id, row.definition]));
  return marketBindings.some((binding) => definitions.get(binding.id) !== JSON.stringify(binding));
}

function registerBindings(db: Database.Database, definitions: typeof feedBindings) {
  const addedJobs = new Set<string>();
  const read = db.prepare('SELECT definition FROM feed_bindings WHERE id = ?');
  const write = db.prepare(
    'INSERT INTO feed_bindings VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET definition=excluded.definition WHERE definition<>excluded.definition',
  );
  for (const binding of definitions) {
    const existing = read.get(binding.id) as { definition: string } | undefined;
    // Copy and public-link repairs cannot change published metric semantics.
    const prior = existing
      ? { ...JSON.parse(existing.definition), label: binding.label, url: binding.url }
      : null;
    if (prior && JSON.stringify(prior) !== JSON.stringify(binding))
      throw new Error('Binding changed without a version increment');
    if (!existing) addedJobs.add(binding.job);
    write.run(binding.id, binding.source, JSON.stringify(binding));
  }
  return addedJobs;
}

export function migrate(db: Database.Database) {
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  db.pragma('journal_mode = WAL');
  const version = db.pragma('user_version', { simple: true }) as number;
  if (version > 4) throw new Error('Unsupported database version');
  if (version > 0 && version < 4) backupDatabase(db);
  db.transaction(() => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS feed_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS feed_sources (id TEXT PRIMARY KEY, definition TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS feed_bindings (id TEXT PRIMARY KEY, source TEXT NOT NULL REFERENCES feed_sources(id), definition TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS feed_jobs (
        id TEXT PRIMARY KEY, source TEXT NOT NULL REFERENCES feed_sources(id), state TEXT NOT NULL DEFAULT 'queued',
        next_run TEXT NOT NULL, last_attempt TEXT, last_success TEXT, error TEXT, failures INTEGER NOT NULL DEFAULT 0,
        owner TEXT, lease_until TEXT
      );
      CREATE TABLE IF NOT EXISTS feed_observations (
        id TEXT PRIMARY KEY, binding_id TEXT NOT NULL REFERENCES feed_bindings(id), value TEXT NOT NULL,
        observed_at TEXT NOT NULL, source_published_at TEXT, period_start TEXT, period_end TEXT,
        fetched_at TEXT NOT NULL, available_at TEXT NOT NULL, revision INTEGER NOT NULL,
        supersedes_id TEXT REFERENCES feed_observations(id), response_sha256 TEXT NOT NULL,
        adapter_version TEXT NOT NULL, UNIQUE(binding_id, observed_at, revision)
      );
      CREATE INDEX IF NOT EXISTS feed_observation_lookup ON feed_observations(binding_id, observed_at DESC, revision DESC);
      CREATE TABLE IF NOT EXISTS feed_runs (
        id TEXT PRIMARY KEY, job_id TEXT NOT NULL REFERENCES feed_jobs(id), started_at TEXT NOT NULL,
        finished_at TEXT NOT NULL, state TEXT NOT NULL, error TEXT, response_sha256 TEXT, count INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS feed_refresh_requests (id TEXT PRIMARY KEY, created_at TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS feed_snapshots (id TEXT PRIMARY KEY, created_at TEXT NOT NULL, content TEXT NOT NULL);
      PRAGMA user_version = 4;
    `);
    migrateResearch(db);
    migrateWorkspace(db);
    migrateSourceReviews(db);
    for (const source of sources)
      db.prepare('INSERT OR IGNORE INTO feed_sources VALUES (?, ?)').run(
        source.id,
        JSON.stringify(source),
      );
    registerBindings(db, feedBindings);
    for (const job of jobs)
      db.prepare('INSERT OR IGNORE INTO feed_jobs (id, source, next_run) VALUES (?, ?, ?)').run(
        job.id,
        job.source,
        new Date(0).toISOString(),
      );
    db.prepare('INSERT OR IGNORE INTO feed_meta VALUES (?, ?)').run('csrf', randomUUID());
  }).immediate();
}
function openDatabase(prepare: (db: Database.Database) => void, readonly = false) {
  const config = readStorageConfig();
  if (!readonly) mkdirSync(config.dataDirectory, { recursive: true });
  const db = new Database(path.join(config.dataDirectory, 'northstar.sqlite'), {
    readonly,
    fileMustExist: readonly,
  });
  try {
    prepare(db);
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}
export function openFeedDatabase() {
  return openDatabase(migrate);
}

// A v4 market read only needs the quote schema. Research/profile compatibility is
// checked by the legacy routes, never on each homepage request or worker restart.
export function prepareMarketDatabase(db: Database.Database) {
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  db.pragma('journal_mode = WAL');
  const version = db.pragma('user_version', { simple: true }) as number;
  if (version > 4) throw new Error('Unsupported database version');
  if (version < 4) {
    migrate(db);
    return;
  }
  validateMarketTables(db);
  // A new display asset adds quote definitions to v4 without touching archived
  // profiles, observations or schema versions. Existing rows stay immutable.
  // Most opens only read existing quotes; avoid acquiring a write lock for an
  // unchanged catalog. Recheck inside the transaction when registration is needed.
  if (bindingsChanged(db))
    db.transaction(() => {
      const addedJobs = registerBindings(db, marketBindings);
      const now = new Date().toISOString();
      for (const job of addedJobs)
        db.prepare(
          `UPDATE feed_jobs SET next_run=MIN(next_run, ?) WHERE id=? AND owner IS NULL
           AND NOT EXISTS (SELECT 1 FROM feed_meta WHERE key='source_after:'||feed_jobs.source AND value>?)`,
        ).run(now, job, now);
    }).immediate();
  validateMarketSchema(db);
}

// Diagnostics use this read-only check without migration or journal-mode changes.
export function validateMarketSchema(db: Database.Database) {
  validateMarketTables(db);
  const bindingCount = db
    .prepare(
      `SELECT count(*) AS count FROM feed_bindings WHERE id IN (${marketBindings.map(() => '?').join(',')})`,
    )
    .get(...marketBindings.map((binding) => binding.id)) as { count: number };
  if (bindingCount.count !== marketBindings.length) throw new Error('Market bindings incomplete');
}

function validateMarketTables(db: Database.Database) {
  const version = db.pragma('user_version', { simple: true }) as number;
  if (version > 4) throw new Error('Unsupported database version');
  if (version !== 4) throw new Error('Market schema incomplete');
  const requiredTables = [
    'feed_meta',
    'feed_sources',
    'feed_bindings',
    'feed_jobs',
    'feed_observations',
    'feed_runs',
    'feed_refresh_requests',
  ];
  const rows = db
    .prepare(
      `SELECT name FROM sqlite_master WHERE type='table' AND name IN (${requiredTables.map(() => '?').join(',')})`,
    )
    .all(...requiredTables) as { name: string }[];
  if (rows.length !== requiredTables.length) throw new Error('Market schema incomplete');
  const activeJobs = db
    .prepare('SELECT id FROM feed_jobs WHERE id IN (?, ?)')
    .all(...guideJobIds) as { id: string }[];
  if (activeJobs.length !== guideJobIds.length) throw new Error('Market jobs incomplete');
}

export function openMarketDatabase() {
  return openDatabase(prepareMarketDatabase);
}

function withDatabase<T>(open: () => Database.Database, run: (db: Database.Database) => T): T {
  const db = open();
  try {
    return run(db);
  } finally {
    db.close();
  }
}
export function withMarketDatabase<T>(run: (db: Database.Database) => T): T {
  return withDatabase(openMarketDatabase, run);
}
export function withReadonlyMarketDatabase<T>(run: (db: Database.Database) => T): T {
  return withDatabase(
    () =>
      openDatabase((db) => {
        db.pragma('busy_timeout = 1000');
        validateMarketSchema(db);
      }, true),
    run,
  );
}
export function withFeedDatabase<T>(run: (db: Database.Database) => T): T {
  return withDatabase(openFeedDatabase, run);
}
export function csrfToken(db: Database.Database): string {
  return (db.prepare("SELECT value FROM feed_meta WHERE key = 'csrf'").get() as { value: string })
    .value;
}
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
export type RunResult = {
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
          (Date.parse(row.observed_at) % DAY !== 0 ||
            Date.parse(row.observed_at) > historyEnd(finished))
        )
          throw new Error('Invalid historical boundary');
        if (
          Date.parse(row.observed_at) > Date.parse(finished) + 60000 ||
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
          finished,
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
      const wait =
        jobId === BTC_CORE_JOB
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
      'SELECT * FROM feed_observations WHERE binding_id=? AND available_at<=? ORDER BY observed_at DESC, revision DESC LIMIT 1',
    );
    const values = feedBindings
      .filter((binding) => (guideOnly ? isGuideJob(binding.job) : !isHistoryJob(binding.job)))
      .map((binding) => {
        const row = read.get(binding.id, now) as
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
    const count = db
      .prepare('SELECT count(*) AS count FROM feed_observations WHERE available_at<=?')
      .get(now) as {
      count: number;
    };
    // A heartbeat from the previous app process must not make a newly started
    // server report its worker online before this process observes a new beat.
    const processStartedAt = new Date(Date.now() - process.uptime() * 1000).toISOString();
    return {
      as_of: now,
      source_reviews: guideOnly ? [] : readSourceReviews(db),
      values,
      jobs: guideOnly ? state.filter((job) => isGuideJob(job.id)) : state,
      observation_count: count.count,
      worker_online: Boolean(
        lastBeat &&
        lastBeat.value >= processStartedAt &&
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
