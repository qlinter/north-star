import { feedAssets } from '../config/market-catalog.ts';
import type { FeedValue } from './dashboard.ts';

export const marketColumns = ['price', 'change24h', 'change7d', 'marketCap', 'volume24h'] as const;
// Core quote coverage uses five fields; supply is collected alongside them for display.
export const marketMetrics = [...marketColumns, 'circulating', 'totalSupply'] as const;
export const overviewColumns = [
  'price',
  'change24h',
  'change7d',
  'marketCap',
  'circulating',
  'volume24h',
] as const;
export const marketSources = ['coinmarketcap', 'coingecko'] as const;
export type MarketSource = (typeof marketSources)[number];

export function freshMarketValue(value: FeedValue | undefined): boolean {
  return Boolean(value && value.value !== null && !value.stale);
}

export function needsMarketFallback(values: FeedValue[]) {
  return feedAssets.some((asset) =>
    marketMetrics.some((metric) => {
      const primary = values.find(
        (value) =>
          value.asset === asset.slug && value.source === 'coinmarketcap' && value.metric === metric,
      );
      // A retained fresh cache is not evidence that the latest request succeeded.
      return !freshMarketValue(primary) || Boolean(primary?.issue);
    }),
  );
}

// This is a display policy only. It never builds a mixed-source statistical series.
export function selectMarketRow(
  values: FeedValue[],
  asset: string,
  displayColumns: readonly (typeof marketMetrics)[number][] = marketColumns,
) {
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
      Number(columns.every((value) => !value?.issue)),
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
    cells: displayColumns.map((metric) => {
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

export type MarketCell = ReturnType<typeof selectMarketRow>['cells'][number];

export function hasFreshMarketCell(cell: MarketCell) {
  return freshMarketValue(cell.reading) || freshMarketValue(cell.supplement);
}

// Coverage follows the displayed cells, including explicitly labelled fallback values.
export function marketCoverage(
  values: FeedValue[],
  columns: readonly (typeof marketMetrics)[number][] = overviewColumns,
) {
  const cells = feedAssets.flatMap((asset) => selectMarketRow(values, asset.slug, columns).cells);
  const fresh = cells.filter(hasFreshMarketCell).length;
  const cached = cells.filter(
    (cell) => cell.reading?.value != null || cell.supplement?.value != null,
  ).length;
  return { fresh, stale: cached - fresh, missing: cells.length - cached, total: cells.length };
}

// Describe only observations actually displayed, including separately labelled supplements.
export function summarizeMarketSources(rows: ReturnType<typeof selectMarketRow>[]) {
  return marketSources.flatMap((source) => {
    const readings = rows
      .flatMap((row) => row.cells.flatMap((cell) => [cell.reading, cell.supplement]))
      .filter((reading): reading is FeedValue =>
        Boolean(reading && reading.source === source && reading.value !== null),
      );
    if (!readings.length) return [];
    const times = readings
      .map((reading) => reading.source_published_at)
      .filter((at): at is string => at !== null)
      .sort();
    return [
      {
        source,
        first: times[0] ?? null,
        last: times.at(-1) ?? null,
        unknownTime: times.length !== readings.length,
        stale: readings.some((reading) => reading.stale),
        assets: [...new Set(readings.map((reading) => reading.asset))],
      },
    ];
  });
}
