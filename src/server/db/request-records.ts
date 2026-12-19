import 'server-only';
import type Database from 'better-sqlite3';

// The two logs have independent request IDs. Keep the indexed lookup on retry
// and use the same reference checks for a full backup or migration.
const invalidRecord = {
  research: `CASE
    WHEN NOT json_valid(r.response) THEN 1
    WHEN operation='note' THEN NOT EXISTS (
      SELECT 1 FROM research_notes n JOIN research_snapshots s ON n.snapshot_id=s.id
      WHERE n.note_id=json_extract(r.response,'$.note_id')
        AND n.revision=json_extract(r.response,'$.revision')
        AND n.snapshot_id=json_extract(r.response,'$.snapshot_id') AND n.content=r.response)
    WHEN operation='snapshot' THEN NOT EXISTS (
      SELECT 1 FROM research_snapshots s
      WHERE s.id=json_extract(r.response,'$.snapshot_id') AND s.content=r.response)
    WHEN operation='history' THEN NOT EXISTS (
      SELECT 1 FROM feed_snapshots f WHERE f.id=json_extract(r.response,'$.dataset_id'))
    ELSE 1 END`,
  layout: `CASE
    WHEN NOT json_valid(r.response) THEN 1
    ELSE NOT EXISTS (
      SELECT 1 FROM asset_layouts l WHERE l.asset=json_extract(r.response,'$.asset')
        AND l.revision=json_extract(r.response,'$.revision') AND l.content=r.response)
    END`,
};

export function checkRequestLog(
  db: Database.Database,
  log: keyof typeof invalidRecord,
  requestId?: string,
) {
  const where = requestId === undefined ? '' : 'r.request_id=? AND ';
  const query = `SELECT 1 FROM ${log}_requests r WHERE ${where}${invalidRecord[log]} LIMIT 1`;
  if (db.prepare(query).get(...(requestId === undefined ? [] : [requestId])))
    throw new Error(`Missing ${log} record`);
}

export function checkRequestRecords(db: Database.Database, version: number) {
  if (version >= 2) checkRequestLog(db, 'research');
  if (version >= 3) checkRequestLog(db, 'layout');
}
