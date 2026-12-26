import type { FeedValue } from './dashboard.ts';
type DirectoryValue = Pick<
  FeedValue,
  | 'metric'
  | 'asset'
  | 'unit'
  | 'value'
  | 'source'
  | 'source_published_at'
  | 'observed_at'
  | 'maxAgeSeconds'
>;
export type DirectoryQuotes = {
  asOf: string;
  quotes: {
    slug: string;
    coverage?: { filled: number; total: number; latest: string | null; source: string };
    price?: DirectoryValue;
    day?: DirectoryValue;
    week?: DirectoryValue;
    points: ({ x: number; y: number } | null)[];
  }[];
};

// Re-evaluate each field separately. A stale price also invalidates its trailing chart.
export function expireDirectory(data: DirectoryQuotes, now: number): DirectoryQuotes {
  const fresh = (value?: DirectoryValue) => {
    if (!value) return;
    const age = now - Date.parse(value.source_published_at ?? value.observed_at ?? '');
    if (age >= 0 && age <= value.maxAgeSeconds * 1000) return value;
  };
  return {
    ...data,
    quotes: data.quotes.map((row) => {
      const price = fresh(row.price);
      return {
        ...row,
        price,
        day: fresh(row.day),
        week: fresh(row.week),
        points: price ? row.points : [],
      };
    }),
  };
}
