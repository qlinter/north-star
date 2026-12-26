import { sha256 } from '../src/server/checksum.ts';
import Database from 'better-sqlite3';
import { constants } from 'node:fs';
import { copyFile, mkdir, mkdtemp, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { migrate } from '../src/server/db/feed-database.ts';
import { guideDashboard } from '../src/server/db/feeds.ts';
import { readSnapshot, readNote, noteReferenceIssue } from '../src/server/research/journal.ts';
import { readHistory } from '../src/server/db/history.ts';
import { readWorkspace } from '../src/server/db/workspace.ts';
import { JournalRead } from '../src/shared/contracts/journal.ts';
import { LayoutBlock } from '../src/shared/contracts/workspace.ts';
import { historyCsv } from '../src/shared/history.ts';
import { readStorageConfig } from '../src/server/config.ts';

import { BackupError, createStorageBackup, inspectDatabase } from '../src/server/db/backup.ts';
import { durableTables, supportedBackupSchema } from '../src/server/db/schema.ts';
export { createStorageBackup };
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
      noteReferenceIssue(snapshot, note)
    )
      throw new BackupError('NOTE_REFERENCE_FAILED');
    notes++;
  }
  let charts = 0;
  let legacyDashboards = 0;
  for (const { id, content } of db.prepare('SELECT id, content FROM feed_snapshots').all()) {
    if (sha256(content) !== id) throw new BackupError('SNAPSHOT_CHECKSUM_FAILED');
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
  if (!supportedBackupSchema(metadata.schema) || !/^[a-f0-9]{64}$/.test(metadata.serialized_sha256))
    throw new BackupError('INVALID_MANIFEST');
  const before = inspectDatabase(source);
  const fileHash = sha256(await readFile(source));
  if (
    before.schema !== metadata.schema ||
    before.serialized_sha256 !== metadata.serialized_sha256 ||
    (metadata.file_sha256 && fileHash !== metadata.file_sha256) ||
    (metadata.records && JSON.stringify(before.records) !== JSON.stringify(metadata.records))
  )
    throw new BackupError('BACKUP_CHECKSUM_FAILED');
  await mkdir(restoreRoot, { recursive: true });
  const directory = await mkdtemp(path.resolve(restoreRoot, 'restore-'));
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
  if (sha256(await readFile(source)) !== fileHash)
    throw new BackupError('BACKUP_CHANGED_DURING_VERIFY');
  const report = {
    format_version: 1,
    file_sha256: fileHash,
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
  // The index is a convenience for Settings. Never write into the source backup.
  await writeFile(
    path.join(restoreRoot, fileHash + '.json'),
    JSON.stringify({
      file_sha256: fileHash,
      verified_at: report.verified_at,
      status: report.status,
    }),
  ).catch(() => {});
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
