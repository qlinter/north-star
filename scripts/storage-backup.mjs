import Database from 'better-sqlite3';
import { constants } from 'node:fs';
import { copyFile, mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { migrate } from '../src/server/db/feed-database.ts';
import { guideDashboard } from '../src/server/db/feeds.ts';
import { readSnapshot, readNote } from '../src/server/research/journal.ts';
import { readHistory } from '../src/server/db/history.ts';
import { readWorkspace } from '../src/server/db/workspace.ts';
import { JournalRead } from '../src/shared/contracts/journal.ts';
import { LayoutBlock } from '../src/shared/contracts/workspace.ts';
import { historyCsv } from '../src/shared/history.ts';
import { readStorageConfig } from '../src/server/config.ts';

const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const durableTables = [
  'feed_observations',
  'feed_snapshots',
  'research_snapshots',
  'research_snapshot_observations',
  'research_notes',
  'research_requests',
  'asset_profiles',
  'asset_layouts',
  'layout_requests',
  'metric_source_reviews',
];

export class BackupError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

function inspectDatabase(filename) {
  const db = new Database(filename, { readonly: true, fileMustExist: true });
  try {
    db.pragma('busy_timeout = 5000');
    return db.transaction(() => {
      const schema = db.pragma('user_version', { simple: true });
      if (![1, 2, 3, 4].includes(schema)) throw new BackupError('UNSUPPORTED_SCHEMA');
      if (
        db.pragma('integrity_check', { simple: true }) !== 'ok' ||
        db.pragma('foreign_key_check').length
      )
        throw new BackupError('DATABASE_INTEGRITY_FAILED');
      const names = db
        .prepare(
          "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
        )
        .all()
        .map((row) => row.name);
      if (
        schema === 4 &&
        [
          ...durableTables,
          'feed_meta',
          'feed_sources',
          'feed_bindings',
          'feed_jobs',
          'feed_runs',
          'feed_refresh_requests',
        ].some((name) => !names.includes(name))
      )
        throw new BackupError('SCHEMA_INCOMPLETE');
      const records = Object.fromEntries(
        names.map((name) => [
          name,
          db.prepare(`SELECT COUNT(*) AS n FROM "${name.replaceAll('"', '""')}"`).get().n,
        ]),
      );
      return {
        schema,
        integrity: 'ok',
        foreign_key_errors: 0,
        serialized_sha256: hash(db.serialize()),
        records,
      };
    })();
  } finally {
    db.close();
  }
}

// The only source connection is read-only; SQLite's backup API includes committed WAL pages.
export async function createStorageBackup(
  dataDirectory,
  backupRoot = path.join(dataDirectory, 'backups'),
) {
  const source = path.resolve(dataDirectory, 'northstar.sqlite');
  const db = new Database(source, { readonly: true, fileMustExist: true });
  try {
    db.pragma('busy_timeout = 5000');
    if (![1, 2, 3, 4].includes(db.pragma('user_version', { simple: true })))
      throw new BackupError('UNSUPPORTED_SCHEMA');
    await mkdir(backupRoot, { recursive: true });
    const directory = path.resolve(
      backupRoot,
      `manual-${new Date().toISOString().replaceAll(':', '-')}-${randomUUID()}`,
    );
    await mkdir(directory);
    const filename = path.join(directory, 'northstar.sqlite');
    const started = Date.now();
    await db.backup(filename, {
      progress: () => {
        if (Date.now() - started > 60000) throw new BackupError('BACKUP_TIMEOUT');
        return 100;
      },
    });
    const inspection = inspectDatabase(filename);
    const manifest = {
      format_version: 1,
      kind: 'manual',
      created_at: new Date().toISOString(),
      ...inspection,
      file_sha256: hash(await readFile(filename)),
    };
    await writeFile(`${filename}.json`, JSON.stringify(manifest, null, 2) + '\n', { flag: 'wx' });
    return { filename, manifest };
  } finally {
    db.close();
  }
}

function verifyCompatibility(db) {
  const snapshots = new Map();
  let observations = 0;
  for (const { id } of db.prepare('SELECT id FROM research_snapshots').all()) {
    const snapshot = readSnapshot(db, id);
    if (
      snapshot.snapshot_id !== id ||
      snapshot.schema !== 'selected-observations-v1' ||
      !Array.isArray(snapshot.entries)
    )
      throw new BackupError('SNAPSHOT_REFERENCE_FAILED');
    const linked = db
      .prepare(
        'SELECT observation_id FROM research_snapshot_observations WHERE snapshot_id=? ORDER BY observation_id',
      )
      .all(id)
      .map((row) => row.observation_id);
    const expected = [];
    for (const entry of snapshot.entries) {
      if (!entry.observation) continue;
      const row = db
        .prepare('SELECT * FROM feed_observations WHERE id=?')
        .get(entry.observation.id);
      if (
        !row ||
        row.binding_id !== entry.binding.id ||
        [
          'revision',
          'value',
          'observed_at',
          'source_published_at',
          'period_start',
          'period_end',
          'fetched_at',
          'available_at',
          'response_sha256',
          'adapter_version',
        ].some((key) => row[key] !== entry.observation[key])
      )
        throw new BackupError('SNAPSHOT_REFERENCE_FAILED');
      expected.push(row.id);
      observations++;
    }
    if (JSON.stringify(linked) !== JSON.stringify(expected.sort()))
      throw new BackupError('SNAPSHOT_REFERENCE_FAILED');
    if (snapshot.chart_dataset_id) readHistory(db, snapshot.chart_dataset_id);
    snapshots.set(id, snapshot);
  }
  let notes = 0;
  for (const row of db.prepare('SELECT note_id, revision, snapshot_id FROM research_notes').all()) {
    const note = JournalRead.parse(readNote(db, row.note_id, row.revision));
    const snapshot = snapshots.get(row.snapshot_id);
    if (
      !snapshot ||
      note.note_id !== row.note_id ||
      note.revision !== row.revision ||
      note.snapshot_id !== row.snapshot_id ||
      note.asset_ids.some((id) => !snapshot.asset_ids.includes(id)) ||
      note.evidence_refs.some(
        (ref) =>
          ref.kind !== 'observation' ||
          !snapshot.entries.some(
            (entry) =>
              entry.observation?.id === ref.observation_id &&
              entry.observation.revision === ref.revision &&
              note.asset_ids.includes(`asset:${entry.binding.asset}`),
          ),
      )
    )
      throw new BackupError('NOTE_REFERENCE_FAILED');
    notes++;
  }
  let charts = 0;
  let legacyDashboards = 0;
  for (const { id, content } of db.prepare('SELECT id, content FROM feed_snapshots').all()) {
    if (hash(content) !== id) throw new BackupError('SNAPSHOT_CHECKSUM_FAILED');
    const stored = JSON.parse(content);
    if (['btc-history-v1', 'btc-history-v2'].includes(stored.schema)) {
      historyCsv(readHistory(db, id));
      charts++;
    } else if (
      typeof stored.as_of === 'string' &&
      Array.isArray(stored.values) &&
      Array.isArray(stored.jobs)
    ) {
      legacyDashboards++;
    } else throw new BackupError('SNAPSHOT_FORMAT_UNSUPPORTED');
  }
  let layouts = 0;
  for (const row of db
    .prepare('SELECT asset, revision, profile_version, content FROM asset_layouts')
    .all()) {
    const layout = JSON.parse(row.content);
    if (
      layout.asset !== row.asset ||
      layout.revision !== row.revision ||
      layout.profile_version !== row.profile_version ||
      !Array.isArray(layout.blocks)
    )
      throw new BackupError('LAYOUT_REFERENCE_FAILED');
    for (const block of layout.blocks) LayoutBlock.parse(block);
    readWorkspace(db, row.asset);
    layouts++;
  }
  // Read through the application's normal paths, without starting a worker or making requests.
  const market = guideDashboard(db);
  if (!Array.isArray(market.values)) throw new BackupError('MARKET_READ_FAILED');
  return {
    snapshots: snapshots.size,
    referenced_observations: observations,
    note_revisions: notes,
    history_csv: charts,
    legacy_dashboard_snapshots: legacyDashboards,
    layout_revisions: layouts,
    market_readable: true,
  };
}

export async function verifyStorageBackup(
  filename,
  restoreRoot = path.resolve('.local/validation/restore-checks'),
) {
  const source = path.resolve(filename);
  const metadataFile = `${source}.json`;
  if ((await stat(metadataFile)).size > 1024 * 1024) throw new BackupError('INVALID_MANIFEST');
  const metadata = JSON.parse(await readFile(metadataFile, 'utf8'));
  if (![1, 2, 3, 4].includes(metadata.schema) || !/^[a-f0-9]{64}$/.test(metadata.serialized_sha256))
    throw new BackupError('INVALID_MANIFEST');
  const before = inspectDatabase(source);
  const fileHash = hash(await readFile(source));
  if (
    before.schema !== metadata.schema ||
    before.serialized_sha256 !== metadata.serialized_sha256 ||
    (metadata.file_sha256 && fileHash !== metadata.file_sha256) ||
    (metadata.records && JSON.stringify(before.records) !== JSON.stringify(metadata.records))
  )
    throw new BackupError('BACKUP_CHECKSUM_FAILED');
  await mkdir(restoreRoot, { recursive: true });
  const directory = path.resolve(restoreRoot, `restore-${randomUUID()}`);
  await mkdir(directory);
  const target = path.join(directory, 'northstar.sqlite');
  await copyFile(source, target, constants.COPYFILE_EXCL);
  // A live database with WAL or a concurrent change cannot silently become a valid restored copy.
  if (inspectDatabase(target).serialized_sha256 !== metadata.serialized_sha256)
    throw new BackupError('RESTORED_CHECKSUM_FAILED');
  const db = new Database(target, { fileMustExist: true });
  let compatibility;
  try {
    migrate(db);
    for (const table of durableTables) {
      const count = db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n;
      const appendableCatalog = ['asset_profiles', 'metric_source_reviews'].includes(table);
      if (
        before.records[table] !== undefined &&
        (appendableCatalog ? count < before.records[table] : count !== before.records[table])
      )
        throw new BackupError('RESTORED_RECORD_COUNT_FAILED');
    }
    compatibility = verifyCompatibility(db);
  } catch (error) {
    if (error instanceof BackupError) throw error;
    throw new BackupError('RESTORE_COMPATIBILITY_FAILED');
  } finally {
    db.close();
  }
  const restored = inspectDatabase(target);
  if (hash(await readFile(source)) !== fileHash)
    throw new BackupError('BACKUP_CHANGED_DURING_VERIFY');
  const report = {
    format_version: 1,
    verified_at: new Date().toISOString(),
    status: 'passed',
    backup_schema: before.schema,
    restored_schema: restored.schema,
    integrity: restored.integrity,
    foreign_key_errors: restored.foreign_key_errors,
    records_preserved: true,
    compatibility,
    fixed_evidence: compatibility.snapshots ? 'verified' : 'no_records',
    note_evidence: compatibility.note_revisions ? 'verified' : 'no_records',
    source_modified: false,
    active_data_directory_switched: false,
  };
  await writeFile(
    path.join(directory, 'verification.json'),
    JSON.stringify(report, null, 2) + '\n',
    { flag: 'wx' },
  );
  return { directory, report };
}

async function main() {
  const mode = process.argv[2];
  if (mode === 'create' && [3, 4].includes(process.argv.length)) {
    const backupRoot = process.argv[3] ? path.resolve(process.argv[3]) : undefined;
    const result = await createStorageBackup(readStorageConfig().dataDirectory, backupRoot);
    console.log(
      `Consistent backup created: ${result.filename}\nSchema ${result.manifest.schema}, integrity ok. Run storage:verify with this filename.`,
    );
    return;
  }
  if (mode === 'verify' && process.argv.length === 4) {
    const result = await verifyStorageBackup(process.argv[3]);
    console.log(JSON.stringify(result.report, null, 2));
    console.log(`Isolated restored copy and report: ${result.directory}`);
    return;
  }
  throw new BackupError('USAGE_CREATE_OR_VERIFY_FILENAME');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  main().catch((error) => {
    console.error(
      `[Northstar] Backup verification: ${error instanceof BackupError ? error.code : 'BACKUP_UNAVAILABLE'}.`,
    );
    process.exitCode = 1;
  });
