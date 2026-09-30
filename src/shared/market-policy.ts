import { feedAssets } from '../config/market-catalog.ts';
import type { FeedValue } from './dashboard.ts';

export const marketColumns = ['price', 'change24h', 'change7d', 'marketCap', 'volume24h'] as const;
// Supply is also collected even though it is not a column in the compact market table.
export const marketMetrics = [...marketColumns, 'circulating', 'totalSupply'] as const;
export const marketSources = ['coinmarketcap', 'coingecko'] as const;
export type MarketSource = (typeof marketSources)[number];

export function freshMarketValue(value: FeedValue | undefined): boolean {
  return Boolean(value && value.value !== null && !value.stale);
}

export function needsMarketFallback(values: FeedValue[]) {
  return feedAssets.some((asset) =>
    marketMetrics.some(
      (metric) =>
        !freshMarketValue(
          values.find(
            (value) =>
              value.asset === asset.slug &&
              value.source === 'coinmarketcap' &&
              value.metric === metric,
          ),
        ),
    ),
  );
}

// This is a display policy only. It never builds a mixed-source statistical series.
export function selectMarketRow(values: FeedValue[], asset: string) {
  const find = (source: MarketSource, metric: string) =>
    values.find(
      (value) => value.asset === asset && value.source === source && value.metric === metric,
    );
  const score = (source: MarketSource) => {
    const price = find(source, 'price');
    const columns = marketColumns.map((metric) => find(source, metric));
    return [
      Number(freshMarketValue(price)),
      columns.filter(freshMarketValue).length,
      Number(price?.value !== null && price?.value !== undefined),
      columns.filter((value) => value?.value !== null && value?.value !== undefined).length,
    ];
  };
  const primaryScore = score('coinmarketcap');
  const fallbackScore = score('coingecko');
  const difference = fallbackScore.findIndex((value, index) => value !== primaryScore[index]);
  let source: MarketSource =
    difference >= 0 && fallbackScore[difference] > primaryScore[difference]
      ? 'coingecko'
      : 'coinmarketcap';
  // When neither source has a fresh field, preserve the more recent cached row.
  if (primaryScore[1] === 0 && fallbackScore[1] === 0 && primaryScore[2] && fallbackScore[2]) {
    const time = (candidate: MarketSource) =>
      Date.parse(find(candidate, 'price')!.observed_at ?? '') || 0;
    source = time('coingecko') > time('coinmarketcap') ? 'coingecko' : 'coinmarketcap';
  }
  const other = source === 'coinmarketcap' ? 'coingecko' : 'coinmarketcap';
  return {
    source,
    price: find(source, 'price'),
    cells: marketColumns.map((metric) => {
      const reading = find(source, metric);
      const alternate = find(other, metric);
      // A supplement is separate and labelled, never silently substituted into the row.
      const supplement =
        !freshMarketValue(reading) &&
        (freshMarketValue(alternate) || (reading?.value == null && alternate?.value != null))
          ? alternate
          : undefined;
      return {
        metric,
        reading,
        supplement,
        candidates: marketSources.map((candidate) => find(candidate, metric)),
      };
    }),
  };
}
