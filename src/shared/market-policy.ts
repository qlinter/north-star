import { feedAssets } from '../config/market-catalog.ts';
import type { Dashboard, FeedValue } from './dashboard.ts';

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
  const primary = new Map(
    values
      .filter((value) => value.source === 'coinmarketcap')
      .map((value) => [value.asset + '/' + value.metric, value]),
  );
  return feedAssets.some(({ slug }) =>
    marketMetrics.some((metric) => {
      const reading = primary.get(slug + '/' + metric);
      return !freshMarketValue(reading) || Boolean(reading?.issue);
    }),
  );
}

// This is a display policy only. It never builds a mixed-source statistical series.
export function selectMarketRow(
  values: FeedValue[],
  asset: string,
  displayColumns: readonly (typeof marketMetrics)[number][] = marketColumns,
) {
  const indexed = new Map<string, FeedValue>();
  for (const value of values) {
    if (value.asset !== asset) continue;
    const key = value.source + '/' + value.metric;
    if (!indexed.has(key)) indexed.set(key, value);
  }
  const find = (source: MarketSource, metric: string) => indexed.get(source + '/' + metric);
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

// A cached dashboard can outlive the server connection, including while a tab sleeps.
export function expireDashboard(data: Dashboard, now: number): Dashboard {
  let changed = false;
  const values = data.values.map((value) => {
    const time = value.period_end ?? value.source_published_at ?? value.observed_at;
    if (
      value.stale ||
      value.value === null ||
      !time ||
      now - Date.parse(time) <= value.maxAgeSeconds * 1000
    )
      return value;
    changed = true;
    return { ...value, stale: true };
  });
  return changed ? { ...data, values } : data;
}

export function selectMarketRows(
  values: FeedValue[],
  columns: readonly (typeof marketMetrics)[number][] = overviewColumns,
) {
  const grouped = new Map<string, FeedValue[]>();
  for (const value of values) {
    const group = grouped.get(value.asset);
    if (group) group.push(value);
    else grouped.set(value.asset, [value]);
  }
  return new Map(
    feedAssets.map(({ slug }) => [slug, selectMarketRow(grouped.get(slug) ?? [], slug, columns)]),
  );
}
export type MarketRows = ReturnType<typeof selectMarketRows>;

export function freshReading(cell: MarketCell) {
  if (freshMarketValue(cell.reading)) return cell.reading;
  return freshMarketValue(cell.supplement) ? cell.supplement : undefined;
}

export function hasFreshMarketCell(cell: MarketCell) {
  return Boolean(freshReading(cell));
}

// Coverage follows the displayed cells, including explicitly labelled fallback values.
export function marketCoverage(
  values: FeedValue[],
  columns: readonly (typeof marketMetrics)[number][] = overviewColumns,
) {
  return rowCoverage(selectMarketRows(values, columns));
}

export function rowCoverage(rows: MarketRows, columns?: readonly string[]) {
  const cells = [...rows.values()].flatMap((row) =>
    columns ? row.cells.filter((cell) => columns.includes(cell.metric)) : row.cells,
  );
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

/** Compare canonical decimals without rounding large token counts. Empty values always sort last. */
export function compareMarketNumbers(
  a: string | null | undefined,
  b: string | null | undefined,
  ascending: boolean,
) {
  if (a == null || b == null) return Number(a == null) - Number(b == null);
  const [left, lf = ''] = a.split('.');
  const [right, rf = ''] = b.split('.');
  const scale = Math.max(lf.length, rf.length);
  const x = BigInt(left + lf.padEnd(scale, '0'));
  const y = BigInt(right + rf.padEnd(scale, '0'));
  return (ascending ? 1 : -1) * (x < y ? -1 : x > y ? 1 : 0);
}
