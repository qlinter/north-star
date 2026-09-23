import 'server-only';
import type Database from 'better-sqlite3';
import {
  MetricSourceReview,
  type MetricSourceReviewRecord,
} from '../../shared/contracts/sources.ts';
import { sourceReviewSeeds } from '../../config/source-reviews.ts';
import { getAssetProfile } from '../../config/asset-workspace.ts';

export function saveSourceReview(db: Database.Database, input: unknown) {
  const review = MetricSourceReview.parse(input);
  const target = getAssetProfile(review.asset)?.modules.find((m) => m.id === review.module_id);
  if (!target || target.metric_id !== review.metric_id)
    throw new Error('Invalid source review target');
  const content = JSON.stringify(review);
  const old = db
    .prepare('SELECT content FROM metric_source_reviews WHERE id=?')
    .get(review.review_id) as { content: string } | undefined;
  if (old && old.content !== content) throw new Error('Immutable source review');
  db.prepare('INSERT OR IGNORE INTO metric_source_reviews VALUES (?, ?, ?, ?, ?)').run(
    review.review_id,
    review.asset,
    review.module_id,
    review.checked_at,
    content,
  );
}
export function migrateSourceReviews(db: Database.Database) {
  db.exec(`CREATE TABLE IF NOT EXISTS metric_source_reviews (id TEXT PRIMARY KEY, asset TEXT NOT NULL, module_id TEXT NOT NULL, checked_at TEXT NOT NULL, content TEXT NOT NULL);
    CREATE TRIGGER IF NOT EXISTS metric_source_reviews_no_update BEFORE UPDATE ON metric_source_reviews BEGIN SELECT RAISE(ABORT, 'Immutable source review'); END;
    CREATE TRIGGER IF NOT EXISTS metric_source_reviews_no_delete BEFORE DELETE ON metric_source_reviews BEGIN SELECT RAISE(ABORT, 'Immutable source review'); END;`);
  for (const review of sourceReviewSeeds) saveSourceReview(db, review);
}
export function readSourceReviews(db: Database.Database): MetricSourceReviewRecord[] {
  const rows = db
    .prepare('SELECT content FROM metric_source_reviews ORDER BY checked_at DESC, id DESC')
    .all() as { content: string }[];
  const seen = new Set<string>();
  return rows
    .map((r) => MetricSourceReview.parse(JSON.parse(r.content)))
    .filter((r) => {
      const key = `${r.asset}:${r.module_id}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}
