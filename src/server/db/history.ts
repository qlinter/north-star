import 'server-only';
import { dayMs } from '../../shared/calendar.ts';
import { sha256 } from '../checksum.ts';
import type Database from 'better-sqlite3';
import { historyBindings, historyEnd } from '../../config/history.ts';
import {
  HistoryQuery,
  type FixedHistory,
  type HistoryDataset,
  type HistoryPoint,
} from '../../shared/history.ts';
import type { FeedJob } from '../../shared/dashboard.ts';
import { JournalError, writeResearchRequest } from '../research/requests.ts';
import { calculateHistoryStatistics } from '../../shared/history-statistics.ts';

export function captureHistory(db: Database.Database, input: unknown): FixedHistory {
  const query = HistoryQuery.parse(input);
  return writeResearchRequest<FixedHistory>(
    db,
    'history',
    query,
    () => {
      const created = new Date().toISOString();
      const cutoff = new Date(query.data_as_of ?? created).toISOString();
      if (cutoff > created)
        throw new JournalError('INVALID_REQUEST', '数据可知截止不能晚于当前时间。');
      const end = historyEnd(cutoff),
        start = end - (query.days - 1) * dayMs;
      const from = new Date(start).toISOString(),
        to = new Date(end).toISOString();
      const read =
        db.prepare(`SELECT id, revision, value, observed_at, source_published_at, period_start, period_end,
          fetched_at, available_at, response_sha256, adapter_version FROM feed_observations
          WHERE binding_id=? AND observed_at BETWEEN ? AND ? AND available_at<=? ORDER BY observed_at, revision`);
      const points = (bindingId: string, first: number, last: number) => {
        const rows = read.all(
          bindingId,
          new Date(first).toISOString(),
          new Date(last).toISOString(),
          cutoff,
        ) as NonNullable<HistoryPoint['observation']>[];
        const byDate = new Map(rows.map((row) => [row.observed_at, row]));
        return Array.from({ length: (last - first) / dayMs + 1 }, (_, i) => {
          const date = new Date(first + i * dayMs).toISOString();
          return { date, observation: byDate.get(date) ?? null };
        });
      };
      const dataset: HistoryDataset = {
        schema: 'btc-history-v2',
        data_as_of: cutoff,
        created_at: created,
        start: from,
        end: to,
        days: query.days,
        series: historyBindings.map((binding) => {
          const window = points(binding.id, start, end);
          return { binding, points: window, coverage: window.filter((p) => p.observation).length };
        }),
        anchors: historyBindings.map((binding) => {
          const older =
            start > end - 30 * dayMs ? points(binding.id, end - 30 * dayMs, start - dayMs) : [];
          return { binding, points: older, coverage: older.filter((p) => p.observation).length };
        }),
        jobs: db
          .prepare(
            "SELECT id, source, state, last_attempt, last_success, next_run, error FROM feed_jobs WHERE id LIKE 'history-%' ORDER BY id",
          )
          .all() as FeedJob[],
      };
      dataset.statistics = calculateHistoryStatistics(dataset);
      const content = JSON.stringify(dataset),
        id = sha256(content);
      db.prepare('INSERT OR IGNORE INTO feed_snapshots VALUES (?, ?, ?)').run(id, created, content);
      return { ...dataset, dataset_id: id };
    },
    {
      // Only the reference belongs in the request log, never a second copy of the dataset.
      encode: ({ dataset_id }) => JSON.stringify({ dataset_id }),
      decode: (raw) => readHistory(db, JSON.parse(raw).dataset_id),
    },
  );
}
export function readHistory(db: Database.Database, id: string): FixedHistory {
  if (!/^[a-f0-9]{64}$/.test(id)) throw new JournalError('INVALID_REQUEST', '图表快照标识无效。');
  const row = db.prepare('SELECT content FROM feed_snapshots WHERE id=?').get(id) as
    { content: string } | undefined;
  if (!row) throw new JournalError('NOT_FOUND', '图表快照不存在。');
  if (sha256(row.content) !== id) throw new Error('Snapshot integrity failure');
  const content: HistoryDataset = JSON.parse(row.content);
  if (content.schema !== 'btc-history-v1' && content.schema !== 'btc-history-v2')
    throw new JournalError('NOT_FOUND', '不是历史图表快照。');
  return { ...content, dataset_id: id };
}
