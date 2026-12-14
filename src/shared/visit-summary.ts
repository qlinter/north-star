import { z } from 'zod';
import { feedAssets } from '../config/market-catalog.ts';
import { Decimal, Timestamp } from './contracts/primitives.ts';
import type { Dashboard } from './dashboard.ts';
import { freshReading, marketSources, selectMarketRows, type MarketRows } from './market-policy.ts';

export const visitMetrics = ['price', 'marketCap', 'circulating'] as const;
export const visitMetricLabels = { price: '价格', marketCap: '市值', circulating: '流通量' };
const observation = z
  .strictObject({
    asset: z.enum(feedAssets.map((a) => a.slug)),
    metric: z.enum(visitMetrics),
    source: z.enum(marketSources),
    binding: z.string().min(1).max(160),
    scope: z.string().min(1).max(2000),
    unit: z.enum(['USD', 'token']),
    value: Decimal.refine((value) => !value.startsWith('-')),
    published_at: Timestamp,
    max_age_seconds: z.number().int().positive().max(86400),
  })
  .refine((row) => row.unit === (row.metric === 'circulating' ? 'token' : 'USD'));

const snapshotSchema = z
  .strictObject({
    format_version: z.literal(1),
    viewed_at: Timestamp,
    observations: z
      .array(observation)
      .min(1)
      .max(feedAssets.length * visitMetrics.length),
  })
  .superRefine((snapshot, ctx) => {
    const keys = new Set<string>();
    for (const row of snapshot.observations) {
      const key = `${row.asset}/${row.metric}`;
      const age = Date.parse(snapshot.viewed_at) - Date.parse(row.published_at);
      if (keys.has(key) || age < 0 || age > row.max_age_seconds * 1000)
        ctx.addIssue({ code: 'custom', message: 'Duplicate or ineligible viewed observation' });
      keys.add(key);
    }
  });
export type VisitSnapshot = z.infer<typeof snapshotSchema>;
type ViewedObservation = VisitSnapshot['observations'][number];

export function parseVisitSnapshot(raw: string | null, now = new Date()): VisitSnapshot | null {
  if (raw === null) return null;
  if (raw.length > 65536) throw new Error('Viewed record is too large');
  const parsed = snapshotSchema.parse(JSON.parse(raw));
  if (Date.parse(parsed.viewed_at) > now.getTime() + 60000) throw new Error('Future viewed record');
  return parsed;
}

// Save only eligible, displayed fields. Never substitute a fetch timestamp for source time.
export function captureVisit(
  data: Dashboard,
  viewedAt = new Date(),
  rows: MarketRows = selectMarketRows(data.values, visitMetrics),
): VisitSnapshot | null {
  const observations: ViewedObservation[] = [];
  for (const asset of feedAssets) {
    const row = rows.get(asset.slug)!;
    for (const cell of row.cells) {
      if (!visitMetrics.some((metric) => metric === cell.metric)) continue;
      const value = freshReading(cell);
      if (!value?.source_published_at) continue;
      const candidate = observation.safeParse({
        asset: asset.slug,
        metric: cell.metric,
        source: value.source,
        binding: value.id,
        scope: value.scope,
        unit: value.unit,
        value: value.value,
        published_at: value.source_published_at,
        max_age_seconds: value.maxAgeSeconds,
      });
      if (!candidate.success) continue;
      const age = viewedAt.getTime() - Date.parse(candidate.data.published_at);
      if (age >= 0 && age <= candidate.data.max_age_seconds * 1000)
        observations.push(candidate.data);
    }
  }
  return observations.length
    ? { format_version: 1, viewed_at: viewedAt.toISOString(), observations }
    : null;
}

function scaled(value: string, places: number) {
  const [whole, fraction = ''] = value.split('.');
  return BigInt(whole + fraction.padEnd(places, '0'));
}
function decimal(integer: bigint, places: number) {
  const negative = integer < 0n;
  const digits = (negative ? -integer : integer).toString().padStart(places + 1, '0');
  const whole = places ? digits.slice(0, -places) : digits;
  const fraction = places ? digits.slice(-places).replace(/0+$/, '') : '';
  return `${negative ? '-' : ''}${whole}${fraction ? '.' + fraction : ''}`;
}
export function exactChange(before: string, after: string) {
  const places = Math.max(before.split('.')[1]?.length ?? 0, after.split('.')[1]?.length ?? 0);
  const base = scaled(before, places),
    change = scaled(after, places) - base;
  const delta = decimal(change, places);
  if (base === 0n) return { delta, percent: null };
  const numerator = (change < 0n ? -change : change) * 10000n;
  const rounded = (numerator + base / 2n) / base;
  const percent =
    rounded === 0n && change !== 0n
      ? '≈0.00%'
      : `${change < 0n ? '-' : change > 0n ? '+' : ''}${rounded / 100n}.${(rounded % 100n).toString().padStart(2, '0')}%`;
  return { delta, percent };
}
export function changeNumber(value: string) {
  const negative = value.startsWith('-');
  const [whole, fraction] = value.replace(/^-/, '').split('.');
  return `${negative ? '-' : value === '0' ? '' : '+'}${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}${fraction ? '.' + fraction : ''}`;
}

export function compareVisits(before: VisitSnapshot | null, after: VisitSnapshot | null) {
  return feedAssets.map((asset) => ({
    asset: asset.slug,
    cells: visitMetrics.map((metric) => {
      const old = before?.observations.find(
        (row) => row.asset === asset.slug && row.metric === metric,
      );
      const current = after?.observations.find(
        (row) => row.asset === asset.slug && row.metric === metric,
      );
      const reason = !old
        ? '无上次有效记录'
        : !current
          ? '当前无有效数据'
          : old.source !== current.source
            ? '来源已切换'
            : old.binding !== current.binding ||
                old.scope !== current.scope ||
                old.unit !== current.unit
              ? '统计口径已变化'
              : Date.parse(current.published_at) <= Date.parse(old.published_at)
                ? '数据时点未推进'
                : null;
      return {
        metric,
        before: old,
        current,
        reason,
        change: reason ? null : exactChange(old!.value, current!.value),
      };
    }),
  }));
}
