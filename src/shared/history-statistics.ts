import { dayMs } from './calendar.ts';
import type { HistoryDataset, HistoryPoint, HistorySeries } from './history.ts';

type StatisticInput = {
  date: string;
  observation_id: string;
  revision: number;
  value: string;
};
export type HistoryStatistic = {
  id: 'return7' | 'return30' | 'volume7' | 'volatility7';
  binding_id: string;
  label: string;
  formula_version: string;
  value: string | null;
  reason: string | null;
  inputs: StatisticInput[];
};
const at = (series: HistorySeries, date: string) => series.points.find((p) => p.date === date);
const input = (point: HistoryPoint): StatisticInput | null =>
  point.observation
    ? {
        date: point.date,
        observation_id: point.observation.id,
        revision: point.observation.revision,
        value: point.observation.value,
      }
    : null;

// Decimal division uses integer arithmetic; no binary float enters return/volume ratios.
export function ratioChange(current: string, previous: string): string | null {
  const parts = (value: string) => {
    if (!/^\d+(?:\.\d+)?$/.test(value)) return null;
    const fraction = value.split('.')[1] ?? '';
    return { integer: BigInt(value.replace('.', '')), scale: fraction.length };
  };
  const a = parts(current),
    b = parts(previous);
  if (!a || !b || b.integer <= 0n || a.integer < 0n) return null;
  const numerator = a.integer * 10n ** BigInt(b.scale);
  const denominator = b.integer * 10n ** BigInt(a.scale);
  const signed = (numerator - denominator) * 100000000n;
  const rounded =
    ((signed < 0n ? -1n : 1n) * ((signed < 0n ? -signed : signed) + denominator / 2n)) /
    denominator;
  const negative = rounded < 0n ? '-' : '';
  const abs = rounded < 0n ? -rounded : rounded;
  const whole = abs / 100000000n,
    fraction = String(abs % 100000000n)
      .padStart(8, '0')
      .replace(/0+$/, '');
  return negative + whole + (fraction ? `.${fraction}` : '');
}

export function calculateHistoryStatistics(dataset: HistoryDataset): HistoryStatistic[] {
  if (dataset.schema !== 'btc-history-v2') return [];
  const all = dataset.series.map((series) => ({
    ...series,
    points: [
      ...(dataset.anchors?.find((anchor) => anchor.binding.id === series.binding.id)?.points ?? []),
      ...series.points,
    ],
  }));
  const end = Date.parse(dataset.end);
  const day = (n: number) => new Date(end - n * dayMs).toISOString();
  function ratio(
    series: HistorySeries,
    id: 'return7' | 'return30' | 'volume7',
    days: number,
    label: string,
  ): HistoryStatistic {
    const start = at(series, day(days)),
      last = at(series, day(0));
    const inputs = [start, last].flatMap((point) =>
      point ? [input(point)].filter((v): v is StatisticInput => !!v) : [],
    );
    const value =
      start?.observation && last?.observation
        ? ratioChange(last.observation.value, start.observation.value)
        : null;
    return {
      id,
      binding_id: series.binding.id,
      label,
      formula_version: 'daily-ratio-v1',
      value,
      reason:
        value === null
          ? inputs.length < 2
            ? '所需两个 UTC 日样本不齐'
            : '期初值必须大于零'
          : null,
      inputs,
    };
  }
  const results: HistoryStatistic[] = [];
  for (const series of all.filter((s) => ['dailyPrice', 'dailyClose'].includes(s.binding.metric))) {
    results.push(
      ratio(series, 'return7', 7, '7 日收益'),
      ratio(series, 'return30', 30, '30 日收益'),
    );
    const points = Array.from({ length: 8 }, (_, i) => at(series, day(7 - i)));
    const inputs = points.flatMap((p) =>
      p ? [input(p)].filter((v): v is StatisticInput => !!v) : [],
    );
    let value: string | null = null;
    if (inputs.length === 8 && inputs.every((p) => Number(p.value) > 0)) {
      const changes = inputs
        .slice(1)
        .map((p, i) => Math.log(Number(p.value) / Number(inputs[i].value)));
      const mean = changes.reduce((a, b) => a + b, 0) / 7;
      const variance = changes.reduce((sum, n) => sum + (n - mean) ** 2, 0) / 6;
      value = (Math.sqrt(variance) * Math.sqrt(365))
        .toFixed(8)
        .replace(/0+$/, '')
        .replace(/\.$/, '');
    }
    results.push({
      id: 'volatility7',
      binding_id: series.binding.id,
      label: '7 日实现波动率',
      formula_version: 'sample-log-volatility-v1',
      value,
      reason: value === null ? '需要连续 8 个正价格日样本' : null,
      inputs,
    });
  }
  const volume = all.find((s) => s.binding.metric === 'dailyVolume24h');
  if (volume) results.push(ratio(volume, 'volume7', 7, '24h 成交额较七日前变化'));
  return results;
}
