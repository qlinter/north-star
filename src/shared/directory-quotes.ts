import type { FeedValue } from './dashboard.ts';
export type DirectoryValue = Pick<
  FeedValue,
  'metric' | 'asset' | 'unit' | 'value' | 'source' | 'source_published_at' | 'observed_at'
>;
export type DirectoryQuotes = {
  asOf: string;
  quotes: {
    slug: string;
    price?: DirectoryValue;
    day?: DirectoryValue;
    week?: DirectoryValue;
    points: ({ x: number; y: number } | null)[];
  }[];
};
