import 'server-only';
import type { DirectoryQuotes } from '../shared/directory-quotes.ts';
import type { FeedValue } from '../shared/dashboard.ts';
import type Database from 'better-sqlite3';
import { guideValues } from './db/feeds.ts';
import { freshReading, marketColumns, selectMarketRows } from '../shared/market-policy.ts';
import { dayMs } from '../shared/calendar.ts';

const weekMs = 7 * dayMs;
const intervalMs = dayMs / 4;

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
    // All five core fields affect source selection, even though only three are shown.
    const values = guideValues(db, now, (binding) =>
      marketColumns.some((metric) => binding.metric === metric),
    );
    const rows = selectMarketRows(values, ['price', 'change24h', 'change7d']);
    // Bound the read to the latest available revision in each six-hour interval.
    const read = db.prepare(`
      SELECT observed_at, value FROM feed_observations
      WHERE binding_id=? AND observed_at>? AND observed_at<=? AND available_at<=?
        AND (source_published_at IS NULL OR source_published_at<=?)
      ORDER BY observed_at DESC, revision DESC LIMIT 1`);
    const start = Date.parse(now) - weekMs;
    const boundaries = Array.from({ length: weekMs / intervalMs + 1 }, (_, i) =>
      new Date(start + i * intervalMs).toISOString(),
    );
    return {
      asOf: now,
      quotes: Array.from(rows, ([slug, row]) => {
        const [price, day, week] = row.cells.map(freshReading);
        // Coverage can still explain a stale quote. Never expose stale values as a chart.
        const sample = price ?? row.price;
        let latest: string | null = null;
        const points = sample?.observed_at
          ? Array.from({ length: boundaries.length - 1 }, (_, i) => {
              const until = boundaries[i + 1];
              const point = read.get(sample.id, boundaries[i], until, until, until) as
                { observed_at: string; value: string } | undefined;
              if (point) latest = point.observed_at;
              return point
                ? {
                    x: (Date.parse(point.observed_at) - start) / weekMs,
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
          coverage: sample
            ? {
                filled: points.filter(Boolean).length,
                total: boundaries.length - 1,
                latest: latest ?? sample.observed_at,
                source: sample.source,
              }
            : undefined,
          points: price ? points : [],
        };
      }),
    };
  })();
}
