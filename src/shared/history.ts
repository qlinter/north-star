import { z } from 'zod';
import { Timestamp, WriteRequest } from './contracts/primitives.ts';
import type { Binding, FeedJob } from './dashboard.ts';
import type { SnapshotEntry } from './contracts/journal.ts';
import type { HistoryStatistic } from './history-statistics.ts';

export const HistoryQuery = WriteRequest.extend({
  days: z.union([z.literal(7), z.literal(30), z.literal(90), z.literal(365)]),
  data_as_of: Timestamp.optional(),
});
export type HistoryPoint = { date: string; observation: SnapshotEntry['observation'] };
export type HistorySeries = { binding: Binding; points: HistoryPoint[]; coverage: number };
export type HistoryDataset = {
  schema: 'btc-history-v1' | 'btc-history-v2';
  data_as_of: string;
  created_at: string;
  start: string;
  end: string;
  days: number;
  series: HistorySeries[];
  anchors?: HistorySeries[];
  statistics?: HistoryStatistic[];
  jobs: FeedJob[];
};
export type FixedHistory = HistoryDataset & { dataset_id: string };

export function historyCsv(dataset: FixedHistory) {
  const version2 = dataset.schema === 'btc-history-v2';
  const header = [
    'dataset_id',
    'data_as_of',
    'window_start',
    'window_end',
    'binding_id',
    'source',
    'scope',
    'unit',
    'date_utc',
    'value',
    'observation_id',
    'revision',
    'observed_at',
    'period_start',
    'period_end',
    'fetched_at',
    'available_at',
    'response_sha256',
    'adapter_version',
    'status',
    ...(version2 ? ['row_role'] : []),
  ];
  const rowsFor = (series: HistorySeries[], role: string) =>
    series.flatMap(({ binding, points }) =>
      points.map(({ date, observation: o }) => [
        dataset.dataset_id,
        dataset.data_as_of,
        dataset.start,
        dataset.end,
        binding.id,
        binding.source,
        binding.scope,
        binding.unit,
        date,
        o?.value ?? '',
        o?.id ?? '',
        o?.revision ?? '',
        o?.observed_at ?? '',
        o?.period_start ?? '',
        o?.period_end ?? '',
        o?.fetched_at ?? '',
        o?.available_at ?? '',
        o?.response_sha256 ?? '',
        o?.adapter_version ?? '',
        o ? 'available' : 'missing',
        ...(version2 ? [role] : []),
      ]),
    );
  const rows = [
    ...rowsFor(dataset.series, 'chart'),
    ...(version2 ? rowsFor(dataset.anchors ?? [], 'comparison_anchor') : []),
  ];
  return (
    [header, ...rows]
      .map((row) => row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(','))
      .join('\r\n') + '\r\n'
  );
}
