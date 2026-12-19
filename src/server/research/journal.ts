import 'server-only';
import type Database from 'better-sqlite3';
import { checkRequestRecords } from '../db/request-records.ts';
import { createHash, randomUUID } from 'node:crypto';
import {
  JournalRead,
  JournalWrite,
  SnapshotWrite,
  type JournalNote,
  type ResearchSnapshot,
  type SnapshotEntry,
} from '../../shared/contracts/journal.ts';
import type { Binding } from '../../shared/dashboard.ts';
import { isHistoryJob } from '../../config/history.ts';
import type { HistoryDataset } from '../../shared/history.ts';

export class JournalError extends Error {
  code: 'INVALID_REQUEST' | 'NOT_FOUND' | 'CONFLICT';
  constructor(code: 'INVALID_REQUEST' | 'NOT_FOUND' | 'CONFLICT', message: string) {
    super(message);
    this.code = code;
  }
}
const hash = (value: string) => createHash('sha256').update(value).digest('hex');
function idempotent<T>(
  db: Database.Database,
  requestId: string,
  operation: string,
  payload: unknown,
  action: () => T,
): T {
  const digest = hash(JSON.stringify(payload));
  const prior = db.prepare('SELECT * FROM research_requests WHERE request_id=?').get(requestId) as
    { operation: string; payload_hash: string; response: string } | undefined;
  if (prior) {
    if (prior.operation !== operation || prior.payload_hash !== digest)
      throw new JournalError('CONFLICT', '该请求标识已用于不同内容，请重新发起操作。');
    checkRequestRecords(db, 2, requestId);
    return JSON.parse(prior.response);
  }
  const response = action();
  db.prepare('INSERT INTO research_requests VALUES (?, ?, ?, ?)').run(
    requestId,
    operation,
    digest,
    JSON.stringify(response),
  );
  return response;
}

export function captureSnapshot(db: Database.Database, input: unknown): ResearchSnapshot {
  const parsed = SnapshotWrite.parse(input);
  const payload = {
    ...parsed,
    selections: [...parsed.selections].sort((a, b) => a.binding_id.localeCompare(b.binding_id)),
  };
  return db
    .transaction(() =>
      idempotent(db, payload.request_id, 'snapshot', payload, () => {
        const now = new Date().toISOString();
        const cutoff = new Date(payload.data_as_of).toISOString();
        if (cutoff > now) throw new JournalError('INVALID_REQUEST', '数据截止不能晚于当前时间。');
        if (payload.chart_dataset_id) {
          const stored = db
            .prepare('SELECT content FROM feed_snapshots WHERE id=?')
            .get(payload.chart_dataset_id) as { content: string } | undefined;
          if (!stored || hash(stored.content) !== payload.chart_dataset_id)
            throw new JournalError('INVALID_REQUEST', '图表快照不存在或校验失败。');
          const chart: HistoryDataset = JSON.parse(stored.content);
          if (
            !['btc-history-v1', 'btc-history-v2'].includes(chart.schema) ||
            chart.data_as_of !== cutoff ||
            payload.selections.some(
              (s) =>
                !chart.series.some(
                  (series) =>
                    series.binding.id === s.binding_id &&
                    series.points.some(
                      (p) =>
                        p.observation &&
                        p.observation.id === s.observation_id &&
                        p.observation.revision === s.revision,
                    ),
                ),
            )
          )
            throw new JournalError('INVALID_REQUEST', '所选证据不属于该图表快照。');
        }
        if (
          new Set(payload.selections.map((row) => row.binding_id)).size !==
          payload.selections.length
        )
          throw new JournalError('INVALID_REQUEST', '不能重复选择同一绑定。');
        const entries: SnapshotEntry[] = payload.selections.map((selection) => {
          const registered = db
            .prepare('SELECT definition FROM feed_bindings WHERE id=?')
            .get(selection.binding_id) as { definition: string } | undefined;
          if (!registered) throw new JournalError('INVALID_REQUEST', '选中的数据绑定不存在。');
          const binding: Binding = JSON.parse(registered.definition);
          const sourceRow = db
            .prepare('SELECT definition FROM feed_sources WHERE id=?')
            .get(binding.source) as { definition: string };
          const source = JSON.parse(sourceRow.definition);
          let observation: SnapshotEntry['observation'] = null;
          if (selection.observation_id !== null) {
            const row = db
              .prepare(
                `SELECT id, binding_id, revision, value, observed_at, source_published_at,
          period_start, period_end, fetched_at, available_at, response_sha256, adapter_version
          FROM feed_observations WHERE id=?`,
              )
              .get(selection.observation_id) as
              (NonNullable<SnapshotEntry['observation']> & { binding_id: string }) | undefined;
            if (
              !row ||
              row.binding_id !== binding.id ||
              row.revision !== selection.revision ||
              row.available_at > cutoff ||
              row.observed_at > cutoff ||
              (row.source_published_at && row.source_published_at > cutoff)
            )
              throw new JournalError(
                'INVALID_REQUEST',
                '引用与绑定、修订或数据截止不匹配。请重新选择证据。',
              );
            observation = row;
          } else {
            // A gap must really have been a gap at the selected knowledge cutoff.
            const exists = db
              .prepare(
                'SELECT 1 FROM feed_observations WHERE binding_id=? AND available_at<=? AND observed_at<=? AND (source_published_at IS NULL OR source_published_at<=?) LIMIT 1',
              )
              .get(binding.id, cutoff, cutoff, cutoff);
            if (exists)
              throw new JournalError('CONFLICT', '该缺口已有可用观测，请刷新后重新选择。');
          }
          const stale =
            observation &&
            Date.parse(cutoff) -
              Date.parse(
                observation.period_end ??
                  observation.source_published_at ??
                  observation.observed_at,
              ) >
              binding.maxAgeSeconds * 1000;
          return {
            binding,
            source: { id: source.id, name: source.name, url: source.url },
            observation,
            quality: observation
              ? isHistoryJob(binding.job)
                ? 'historical'
                : stale
                  ? 'stale'
                  : 'available'
              : 'missing',
          };
        });
        const snapshot: ResearchSnapshot = {
          ...(payload.chart_dataset_id ? { chart_dataset_id: payload.chart_dataset_id } : {}),
          snapshot_id: randomUUID(),
          schema: 'selected-observations-v1',
          data_as_of: cutoff,
          created_at: now,
          definition_captured_at: now,
          asset_ids: [
            ...new Set(
              entries
                .filter((entry) => entry.binding.asset !== 'global')
                .map((entry) => `asset:${entry.binding.asset}`),
            ),
          ].sort(),
          entries,
        };
        const content = JSON.stringify(snapshot);
        db.prepare('INSERT INTO research_snapshots VALUES (?, ?, ?, ?)').run(
          snapshot.snapshot_id,
          now,
          content,
          hash(content),
        );
        for (const entry of entries)
          if (entry.observation)
            db.prepare('INSERT INTO research_snapshot_observations VALUES (?, ?)').run(
              snapshot.snapshot_id,
              entry.observation.id,
            );
        return snapshot;
      }),
    )
    .immediate();
}

export function readSnapshot(db: Database.Database, id: string): ResearchSnapshot {
  const row = db.prepare('SELECT content, sha256 FROM research_snapshots WHERE id=?').get(id) as
    { content: string; sha256: string } | undefined;
  if (!row) throw new JournalError('NOT_FOUND', '研究快照不存在。');
  if (hash(row.content) !== row.sha256) throw new Error('Snapshot checksum mismatch');
  return JSON.parse(row.content);
}

// The same reference rules apply when saving a note and verifying a restored copy.
export function noteReferenceIssue(
  snapshot: ResearchSnapshot,
  { asset_ids, evidence_refs }: Pick<JournalNote, 'asset_ids' | 'evidence_refs'>,
) {
  const assets = new Set(asset_ids);
  if (assets.size !== asset_ids.length || asset_ids.some((id) => !snapshot.asset_ids.includes(id)))
    return '笔记标的必须在所选快照范围内。';
  for (const ref of evidence_refs) {
    if (
      ref.kind !== 'observation' ||
      !snapshot.entries.some(
        (entry) =>
          entry.observation?.id === ref.observation_id &&
          entry.observation.revision === ref.revision &&
          assets.has(`asset:${entry.binding.asset}`),
      )
    )
      return '引用必须是所选快照及笔记标的内的观测修订，外链不能作为事实引用。';
  }
  return null;
}

export function writeNote(db: Database.Database, input: unknown): JournalNote {
  const payload = JournalWrite.parse(input);
  return db
    .transaction(() =>
      idempotent(db, payload.request_id, 'note', payload, () => {
        const current = db
          .prepare('SELECT max(revision) revision FROM research_notes WHERE note_id=?')
          .get(payload.note_id) as { revision: number | null };
        const revision = current.revision ?? 0;
        if (payload.expected_revision !== revision)
          throw new JournalError(
            'CONFLICT',
            `笔记已更新至第 ${revision} 版。草稿仍保留，请先查看最新版本。`,
          );
        const snapshot = readSnapshot(db, payload.snapshot_id);
        const issue = noteReferenceIssue(snapshot, payload);
        if (issue) throw new JournalError('INVALID_REQUEST', issue);
        const content = Object.fromEntries(
          Object.entries(payload).filter(
            ([key]) => !['request_id', 'expected_revision'].includes(key),
          ),
        );
        const note = JournalRead.parse({
          ...content,
          revision: revision + 1,
          available_at: new Date().toISOString(),
        });
        db.prepare('INSERT INTO research_notes VALUES (?, ?, ?, ?, ?)').run(
          note.note_id,
          note.revision,
          note.available_at,
          note.snapshot_id,
          JSON.stringify(note),
        );
        return note;
      }),
    )
    .immediate();
}

export function readNote(db: Database.Database, id: string, revision?: number): JournalNote {
  const row = (
    revision === undefined
      ? db
          .prepare(
            'SELECT content FROM research_notes WHERE note_id=? ORDER BY revision DESC LIMIT 1',
          )
          .get(id)
      : db
          .prepare('SELECT content FROM research_notes WHERE note_id=? AND revision=?')
          .get(id, revision)
  ) as { content: string } | undefined;
  if (!row) throw new JournalError('NOT_FOUND', '笔记或该版本不存在。');
  return JSON.parse(row.content);
}

export function listNotes(db: Database.Database, cursor = '') {
  const rows = db
    .prepare(
      `SELECT n.content FROM research_notes n WHERE n.note_id>?
    AND n.revision=(SELECT max(r.revision) FROM research_notes r WHERE r.note_id=n.note_id)
    ORDER BY n.note_id LIMIT 26`,
    )
    .all(cursor) as { content: string }[];
  const items: JournalNote[] = rows.slice(0, 25).map((row) => JSON.parse(row.content));
  return { items, next_cursor: rows.length > 25 ? items.at(-1)!.note_id : null };
}
