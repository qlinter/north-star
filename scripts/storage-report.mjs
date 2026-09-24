import Database from 'better-sqlite3';
import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const tables = [
  'feed_observations',
  'feed_runs',
  'feed_refresh_requests',
  'feed_snapshots',
  'research_snapshots',
  'research_snapshot_observations',
  'research_notes',
  'asset_profiles',
  'asset_layouts',
];

export function collectStorageReport(dataDirectory) {
  const filename = path.join(dataDirectory, 'northstar.sqlite');
  if (!existsSync(filename)) throw new Error('Database file does not exist');
  const db = new Database(filename, { readonly: true, fileMustExist: true });
  try {
    db.pragma('busy_timeout = 5000');
    const existing = new Set(
      db
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
        .all()
        .map((row) => row.name),
    );
    const bytes = Object.fromEntries(
      [
        ['database', ''],
        ['wal', '-wal'],
        ['shm', '-shm'],
      ].map(([name, suffix]) => {
        const file = filename + suffix;
        return [name, existsSync(file) ? statSync(file).size : 0];
      }),
    );
    const records = Object.fromEntries(
      tables
        .filter((table) => existing.has(table))
        .map((table) => [table, db.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get().count]),
    );
    const observations = existing.has('feed_observations')
      ? db
          .prepare(
            `SELECT MIN(available_at) AS earliest_available_at,
                  MAX(available_at) AS latest_available_at,
                  COUNT(DISTINCT binding_id) AS binding_count,
                  SUM(CASE WHEN supersedes_id IS NOT NULL THEN 1 ELSE 0 END) AS revisions
           FROM feed_observations`,
          )
          .get()
      : null;
    const pageSize = db.pragma('page_size', { simple: true });
    const pageCount = db.pragma('page_count', { simple: true });
    const freePages = db.pragma('freelist_count', { simple: true });
    return {
      measured_at: new Date().toISOString(),
      schema_version: db.pragma('user_version', { simple: true }),
      bytes: { ...bytes, total: bytes.database + bytes.wal + bytes.shm },
      pages: { size: pageSize, allocated: pageCount, free: freePages },
      records,
      observations,
      integrity: db.pragma('quick_check', { simple: true }),
      policy: {
        review_database_bytes: 100 * 1024 * 1024,
        review_wal_bytes: 16 * 1024 * 1024,
        automatic_row_deletion: false,
      },
    };
  } finally {
    db.close();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const directory = path.resolve(process.env.NORTHSTAR_DATA_DIR?.trim() || '.local/northstar');
  try {
    const report = collectStorageReport(directory);
    const json = JSON.stringify(report, null, 2) + '\n';
    if (process.argv.includes('--save')) {
      const output = path.resolve('.local/validation/storage-report.json');
      mkdirSync(path.dirname(output), { recursive: true });
      writeFileSync(output, json);
      console.log(`Storage report saved to ${output}`);
    } else console.log(json);
  } catch (error) {
    console.error(
      `Storage report failed: ${error instanceof Error ? error.message : 'unknown error'}`,
    );
    process.exitCode = 1;
  }
}
