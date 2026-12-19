import 'server-only';
import { isDeepStrictEqual } from 'node:util';
import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { feedBindings, jobs, sources } from '../../config/feeds.ts';
import { guideJobIds, isGuideJob } from '../../config/guide-policy.ts';
import { readStorageConfig } from '../config.ts';
import { checkRequestRecords } from './request-records.ts';
import { backupDatabase } from './backup.ts';
import { schemaVersion, hasSchema } from './schema.ts';
import { migrateResearch } from './research-schema.ts';
import { migrateWorkspace } from './workspace.ts';
import { migrateSourceReviews } from './source-reviews.ts';

const marketBindings = feedBindings.filter((binding) => isGuideJob(binding.job));
const marketBindingIds = marketBindings.map((binding) => binding.id);
const marketBindingParameters = marketBindingIds.map(() => '?').join(',');
const marketIndexes = `
  CREATE INDEX IF NOT EXISTS feed_observation_available ON feed_observations(available_at);
  CREATE INDEX IF NOT EXISTS feed_runs_recent ON feed_runs(finished_at DESC);
`;

type StoredBinding = { source: string; definition: string };
function assertCompatible(existing: StoredBinding, binding: (typeof feedBindings)[number]) {
  if (existing.source === binding.source && existing.definition === JSON.stringify(binding)) return;
  let prior;
  try {
    prior = { ...JSON.parse(existing.definition), label: binding.label, url: binding.url };
  } catch {
    prior = null;
  }
  if (existing.source !== binding.source || !isDeepStrictEqual(prior, binding))
    throw new Error('Binding changed without a version increment');
}
function checkBindings(db: Database.Database, allowNew = false) {
  const rows = db
    .prepare(
      `SELECT id, source, definition FROM feed_bindings WHERE id IN (${marketBindingParameters})`,
    )
    .all(...marketBindingIds) as (StoredBinding & { id: string })[];
  const definitions = new Map(rows.map((row) => [row.id, row]));
  let changed = false;
  for (const binding of marketBindings) {
    const existing = definitions.get(binding.id);
    if (!existing && !allowNew) throw new Error('Market bindings incomplete');
    if (existing) assertCompatible(existing, binding);
    if (existing?.definition !== JSON.stringify(binding)) changed = true;
  }
  return changed;
}

function registerBindings(db: Database.Database, definitions: typeof feedBindings) {
  const addedJobs = new Set<string>();
  const read = db.prepare('SELECT source, definition FROM feed_bindings WHERE id = ?');
  const write = db.prepare(
    'INSERT INTO feed_bindings VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET definition=excluded.definition WHERE definition<>excluded.definition',
  );
  for (const binding of definitions) {
    const existing = read.get(binding.id) as StoredBinding | undefined;
    if (existing) assertCompatible(existing, binding);
    else addedJobs.add(binding.job);
    write.run(binding.id, binding.source, JSON.stringify(binding));
  }
  return addedJobs;
}

function configureDatabase(db: Database.Database) {
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  db.pragma('journal_mode = WAL');
}

function readSchemaVersion(db: Database.Database) {
  const version = db.pragma('user_version', { simple: true }) as number;
  if (version < 0 || version > schemaVersion) throw new Error('Unsupported database version');
  return version;
}

export function migrate(db: Database.Database) {
  migrateSchema(db, readSchemaVersion(db));
}

function migrateSchema(db: Database.Database, version: number) {
  if (!hasSchema(db, version)) throw new Error('Database schema incomplete');
  if (version > 0) checkBindings(db, true);
  if (version > 0 && version < schemaVersion) {
    checkRequestRecords(db, version);
    backupDatabase(db);
  }
  configureDatabase(db);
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
      PRAGMA user_version = ${schemaVersion};
    `);
    db.exec(marketIndexes);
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
  const version = readSchemaVersion(db);
  if (version < schemaVersion) {
    migrateSchema(db, version);
    return;
  }
  validateMarketTables(db);
  const changed = checkBindings(db, true);
  configureDatabase(db);
  db.exec(marketIndexes);
  // A new display asset adds quote definitions to v4 without touching archived
  // profiles, observations or schema versions. Existing rows stay immutable.
  // Most opens only read existing quotes; avoid acquiring a write lock for an
  // unchanged catalog. Recheck inside the transaction when registration is needed.
  if (changed)
    db.transaction(() => {
      const addedJobs = registerBindings(db, marketBindings);
      const now = new Date().toISOString();
      for (const job of addedJobs)
        db.prepare(
          `UPDATE feed_jobs SET next_run=MIN(next_run, ?) WHERE id=? AND owner IS NULL
           AND NOT EXISTS (SELECT 1 FROM feed_meta WHERE key='source_after:'||feed_jobs.source AND value>?)`,
        ).run(now, job, now);
    }).immediate();
  if (changed) validateMarketSchema(db);
}

// Diagnostics use this read-only check without migration or journal-mode changes.
export function validateMarketSchema(db: Database.Database) {
  validateMarketTables(db);
  checkBindings(db);
}

function validateMarketTables(db: Database.Database) {
  const version = readSchemaVersion(db);
  if (version > 0 && version < schemaVersion) throw new Error('Market upgrade required');
  if (version !== schemaVersion) throw new Error('Market schema incomplete');
  if (!hasSchema(db, version, true)) throw new Error('Market schema incomplete');
  const activeJobs = db
    .prepare(`SELECT id FROM feed_jobs WHERE id IN (${guideJobIds.map(() => '?').join(',')})`)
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
