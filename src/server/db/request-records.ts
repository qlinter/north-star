import 'server-only';
import type Database from 'better-sqlite3';

// A successful write may only be replayed while its immutable record still exists.
export function checkRequestRecords(db: Database.Database, version: number, requestId?: string) {
  const where = requestId === undefined ? '' : 'r.request_id=? AND ';
  const ids = requestId === undefined ? [] : [requestId];
  if (
    version >= 2 &&
    db
      .prepare(
        `
 SELECT 1 FROM research_requests r WHERE ${where} CASE
 WHEN NOT json_valid(r.response) THEN 1
 WHEN operation='note' THEN NOT EXISTS (
 SELECT 1 FROM research_notes n JOIN research_snapshots s ON n.snapshot_id=s.id
 WHERE n.note_id=json_extract(r.response,'$.note_id')
 AND n.revision=json_extract(r.response,'$.revision')
 AND n.snapshot_id=json_extract(r.response,'$.snapshot_id') AND n.content=r.response)
 WHEN operation='snapshot' THEN NOT EXISTS (
 SELECT 1 FROM research_snapshots s WHERE s.id=json_extract(r.response,'$.snapshot_id') AND s.content=r.response)
 WHEN operation='history' THEN NOT EXISTS (
 SELECT 1 FROM feed_snapshots f WHERE f.id=json_extract(r.response,'$.dataset_id'))
 ELSE 1 END LIMIT 1`,
      )
      .get(...ids)
  )
    throw new Error('Missing research record');
  if (
    version >= 3 &&
    db
      .prepare(
        `SELECT 1 FROM layout_requests r WHERE ${where} CASE
 WHEN NOT json_valid(r.response) THEN 1 ELSE NOT EXISTS (
 SELECT 1 FROM asset_layouts l WHERE l.asset=json_extract(r.response,'$.asset')
 AND l.revision=json_extract(r.response,'$.revision') AND l.content=r.response) END LIMIT 1`,
      )
      .get(...ids)
  )
    throw new Error('Missing layout record');
}
