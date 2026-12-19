import type Database from 'better-sqlite3';
// Opening the market cache needs only its own tables. A complete backup also
// needs the historical tables whose records must survive restore and migration.
export const schemaVersion = 4;

export const durableTables = [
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

export function supportedBackupSchema(value: unknown): value is number {
  return (
    typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= schemaVersion
  );
}

// Required columns are additive. A table introduced later may legitimately be absent.
const base = {
  feed_meta: 'key value',
  feed_sources: 'id definition',
  feed_bindings: 'id source definition',
  feed_jobs: 'id source state next_run last_attempt last_success error failures owner lease_until',
  feed_observations:
    'id binding_id value observed_at source_published_at period_start period_end fetched_at available_at revision supersedes_id response_sha256 adapter_version',
  feed_runs: 'id job_id started_at finished_at state error response_sha256 count',
  feed_refresh_requests: 'id created_at',
};

const versions = [
  { ...base, feed_snapshots: 'id created_at content' },
  {
    research_snapshots: 'id created_at content sha256',
    research_snapshot_observations: 'snapshot_id observation_id',
    research_notes: 'note_id revision available_at snapshot_id content',
    research_requests: 'request_id operation payload_hash response',
  },
  {
    asset_profiles: 'asset version content',
    asset_layouts: 'asset revision profile_version content',
    layout_requests: 'request_id payload_hash response',
  },
  { metric_source_reviews: 'id asset module_id checked_at content' },
];
export function hasSchema(db: Database.Database, version: number, marketOnly = false) {
  if (version === 0)
    return !db.prepare("SELECT 1 FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' LIMIT 1").get();
  const expected: Record<string, string> = marketOnly
    ? base
    : Object.assign({}, ...versions.slice(0, version));
  const rows = db
    .prepare(
      "SELECT m.name AS tbl, p.name AS col FROM sqlite_master m JOIN pragma_table_info(m.name) p WHERE m.type='table' AND m.name IN (" +
        Object.keys(expected)
          .map(() => '?')
          .join(',') +
        ')',
    )
    .all(...Object.keys(expected)) as { tbl: string; col: string }[];
  const columns = new Set(rows.map((r) => r.tbl + '.' + r.col));
  return Object.entries(expected).every(([name, cols]) =>
    cols.split(' ').every((col) => columns.has(name + '.' + col)),
  );
}
