import 'server-only';
import type { DirectoryQuotes } from '../shared/directory-quotes.ts';
import type { FeedValue } from '../shared/dashboard.ts';
import type Database from 'better-sqlite3';
import { guideDashboard } from './db/feeds.ts';
import { freshReading, selectMarketRows } from '../shared/market-policy.ts';
import { dayMs } from '../shared/calendar.ts';

function publicValue(input?: FeedValue) {
  if (!input) return undefined;
  const { metric, asset, unit, value, source, source_published_at, observed_at, maxAgeSeconds } =
    input;
  return { metric, asset, unit, value, source, source_published_at, observed_at, maxAgeSeconds };
}
export function directoryQuotes(
  db: Database.Database,
  now = new Date().toISOString(),
): DirectoryQuotes {
  return db.transaction(() => {
    const snapshot = guideDashboard(db, now);
    const rows = selectMarketRows(snapshot.values);
    // Bound the read to the latest available revision in each six-hour interval.
    const read = db.prepare(`SELECT observed_at,value FROM feed_observations
 WHERE binding_id=? AND observed_at>? AND observed_at<=? AND available_at<=? AND (source_published_at IS NULL OR source_published_at<=?)
 ORDER BY observed_at DESC, revision DESC LIMIT 1`);
    const end = Date.parse(now);
    const start = end - 7 * dayMs;
    return {
      asOf: now,
      quotes: Array.from(rows, ([slug, row]) => {
        const [price, day, week] = row.cells.slice(0, 3).map(freshReading);
        const points = price
          ? Array.from({ length: 28 }, (_, i) => {
              const from = start + (i * dayMs) / 4;
              const until = new Date(from + dayMs / 4).toISOString();
              const point = read.get(
                price.id,
                new Date(from).toISOString(),
                until,
                until,
                until,
              ) as { observed_at: string; value: string } | undefined;
              return point
                ? {
                    x: (Date.parse(point.observed_at) - start) / (7 * dayMs),
                    y: Number(point.value),
                  }
                : null;
            })
          : [];
        return {
          slug,
          price: publicValue(price),
          day: publicValue(day),
          week: publicValue(week),
          points,
        };
      }),
    };
  })();
}
