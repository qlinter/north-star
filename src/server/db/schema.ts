// Opening the market cache needs only its own tables. A complete backup also
// needs the historical tables whose records must survive restore and migration.
export const schemaVersion = 4;
export const marketTables = [
  'feed_meta',
  'feed_sources',
  'feed_bindings',
  'feed_jobs',
  'feed_observations',
  'feed_runs',
  'feed_refresh_requests',
];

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
