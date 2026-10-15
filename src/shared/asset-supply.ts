import { z } from 'zod';
import { Decimal, Timestamp } from './contracts/primitives.ts';
import type { FeedValue } from './dashboard.ts';
import { freshMarketValue, marketSources, type MarketSource } from './market-policy.ts';

export const supplyMetrics = ['circulating', 'totalSupply'] as const;
const SupplyReading = z.strictObject({
  value: Decimal.nullable(),
  source_published_at: Timestamp.nullable(),
  fetched_at: Timestamp.nullable(),
  stale: z.boolean(),
});
export const SupplySnapshot = z.strictObject({
  asset: z.string(),
  as_of: Timestamp,
  source: z.enum(marketSources),
  delayed: z.boolean(),
  circulating: SupplyReading,
  totalSupply: SupplyReading,
});
export type SupplySnapshot = z.infer<typeof SupplySnapshot>;

// Prefer fresh coverage, cached coverage, then the oldest available field timestamp.
// A single source owns both fields; never compute
// unlocked amounts or ratios from observations with different statistical scopes.
export function selectAssetSupply(values: FeedValue[], asset: string, now: string): SupplySnapshot {
  const readings = (source: MarketSource) =>
    supplyMetrics.map((metric) =>
      values.find(
        (value) => value.asset === asset && value.source === source && value.metric === metric,
      ),
    );
  const score = (source: MarketSource) => {
    const row = readings(source);
    const times = row
      .filter((value) => value?.value != null)
      .map((value) => Date.parse(value!.source_published_at ?? value!.observed_at ?? '') || 0);
    return [
      row.filter(freshMarketValue).length,
      row.filter((value) => value?.value != null).length,
      row.filter((value) => freshMarketValue(value) && !value!.issue).length,
      times.length ? Math.min(...times) : 0,
      Math.min(...row.map((value) => Date.parse(value?.fetched_at ?? '') || 0)),
    ];
  };
  const primary = score('coinmarketcap');
  const fallback = score('coingecko');
  const difference = fallback.findIndex((value, index) => value !== primary[index]);
  const source =
    difference >= 0 && fallback[difference] > primary[difference] ? 'coingecko' : 'coinmarketcap';
  const row = readings(source);
  const reading = (value: FeedValue | undefined) => ({
    value: value?.value ?? null,
    source_published_at: value?.source_published_at ?? null,
    fetched_at: value?.fetched_at ?? null,
    stale: value?.stale ?? false,
  });
  return {
    asset,
    as_of: now,
    source,
    delayed: row.some((value) => Boolean(value?.issue)),
    circulating: reading(row[0]),
    totalSupply: reading(row[1]),
  };
}

// Group decimal text without converting to a floating point number.
export function supplyNumber(value: string | null) {
  if (value === null) return '未提供';
  const [whole, fraction] = value.split('.');
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (fraction ? `.${fraction}` : '');
}
