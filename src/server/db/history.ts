import 'server-only';
import { createHash } from 'node:crypto';
import type Database from 'better-sqlite3';
import { DAY, historyBindings, historyEnd } from '../../config/history.ts';
import {
  HistoryQuery,
  type FixedHistory,
  type HistoryDataset,
  type HistoryPoint,
} from '../../shared/history.ts';
import type { FeedJob } from '../../shared/dashboard.ts';
import { JournalError } from '../research/journal.ts';
import { calculateHistoryStatistics } from '../../shared/history-statistics.ts';

const hash = (s: string) => createHash('sha256').update(s).digest('hex');
export function captureHistory(db: Database.Database, input: unknown): FixedHistory {
  const query = HistoryQuery.parse(input);
  return db
    .transaction(() => {
      const signature = hash(JSON.stringify(query));
      const existing = db
        .prepare('SELECT * FROM research_requests WHERE request_id=?')
        .get(query.request_id) as
        { operation: string; payload_hash: string; response: string } | undefined;
      if (existing) {
        if (existing.operation !== 'history' || existing.payload_hash !== signature)
          throw new JournalError('CONFLICT', '请求标识已用于其他内容。');
        return readHistory(db, JSON.parse(existing.response).dataset_id);
      }
      const created = new Date().toISOString();
      const cutoff = new Date(query.data_as_of ?? created).toISOString();
      if (cutoff > created)
        throw new JournalError('INVALID_REQUEST', '数据可知截止不能晚于当前时间。');
      const end = historyEnd(cutoff),
        start = end - (query.days - 1) * DAY;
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
        return Array.from({ length: (last - first) / DAY + 1 }, (_, i) => {
          const date = new Date(first + i * DAY).toISOString();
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
            start > end - 30 * DAY ? points(binding.id, end - 30 * DAY, start - DAY) : [];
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
        id = hash(content);
      db.prepare('INSERT OR IGNORE INTO feed_snapshots VALUES (?, ?, ?)').run(id, created, content);
      db.prepare('INSERT INTO research_requests VALUES (?, ?, ?, ?)').run(
        query.request_id,
        'history',
        signature,
        JSON.stringify({ dataset_id: id }),
      );
      return { ...dataset, dataset_id: id };
    })
    .immediate();
}
export function readHistory(db: Database.Database, id: string): FixedHistory {
  if (!/^[a-f0-9]{64}$/.test(id)) throw new JournalError('INVALID_REQUEST', '图表快照标识无效。');
  const row = db.prepare('SELECT content FROM feed_snapshots WHERE id=?').get(id) as
    { content: string } | undefined;
  if (!row) throw new JournalError('NOT_FOUND', '图表快照不存在。');
  if (hash(row.content) !== id) throw new Error('Snapshot integrity failure');
  const content: HistoryDataset = JSON.parse(row.content);
  if (content.schema !== 'btc-history-v1' && content.schema !== 'btc-history-v2')
    throw new JournalError('NOT_FOUND', '不是历史图表快照。');
  return { ...content, dataset_id: id };
}
