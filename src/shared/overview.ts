import { compareMarketNumbers, freshReading, type MarketRows } from './market-policy.ts';
import type { compareVisits } from './visit-summary.ts';
import { dayMs } from './calendar.ts';
import { isPendingEvent } from './asset-events.ts';
import type { recentObservations } from './recent-observations.ts';

export function marketBreadth(rows: MarketRows) {
  function ranked(metric: 'change24h' | 'change7d') {
    return [...rows]
      .flatMap(([slug, row]) => {
        const cell = row.cells.find((c) => c.metric === metric);
        const value = cell && freshReading(cell);
        return value ? [{ slug, value }] : [];
      })
      .sort((a, b) => compareMarketNumbers(a.value.value, b.value.value, false));
  }
  const day = ranked('change24h');
  const up = day.filter((r) => Number(r.value.value) > 0).length;
  const down = day.filter((r) => Number(r.value.value) < 0).length;
  return {
    up,
    down,
    flat: day.length - up - down,
    missing: rows.size - day.length,
    day: day[0],
    week: ranked('change7d')[0],
  };
}
export function biggestChange(
  rows: ReturnType<typeof compareVisits>,
  metric: 'price' | 'marketCap',
) {
  return rows
    .flatMap(({ asset, cells }) => {
      const cell = cells.find((c) => c.metric === metric);
      if (!cell?.change?.percent || !cell.before) return [];
      const magnitude = Math.abs(Number(cell.change.delta) / Number(cell.before.value));
      return [{ asset, percent: cell.change.percent, magnitude }];
    })
    .sort((a, b) => b.magnitude - a.magnitude)[0];
}
export function upcoming({ events, asOf }: ReturnType<typeof recentObservations>) {
  return events
    .filter((event) => {
      if (!isPendingEvent(event.status) || !event.date) return false;
      const diff = Date.parse(event.date) - Date.parse(asOf);
      return diff >= 0 && diff <= 7 * dayMs;
    })
    .sort((a, b) => a.date!.localeCompare(b.date!));
}
