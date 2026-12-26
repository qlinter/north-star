import 'server-only';
import { calendarDate } from '../../shared/calendar.ts';
import type { ReviewFilter } from '../../shared/journal-review.ts';
import { z } from 'zod';
import { sha256 } from '../checksum.ts';
import type Database from 'better-sqlite3';
import { JournalError, writeResearchRequest } from './requests.ts';
import { randomUUID } from 'node:crypto';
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

export function captureSnapshot(db: Database.Database, input: unknown): ResearchSnapshot {
  const parsed = SnapshotWrite.parse(input);
  const payload = {
    ...parsed,
    selections: [...parsed.selections].sort((a, b) => a.binding_id.localeCompare(b.binding_id)),
  };
  return writeResearchRequest(db, 'snapshot', payload, () => {
    const now = new Date().toISOString();
    const cutoff = new Date(payload.data_as_of).toISOString();
    if (cutoff > now) throw new JournalError('INVALID_REQUEST', '数据截止不能晚于当前时间。');
    if (payload.chart_dataset_id) {
      const stored = db
        .prepare('SELECT content FROM feed_snapshots WHERE id=?')
        .get(payload.chart_dataset_id) as { content: string } | undefined;
      if (!stored || sha256(stored.content) !== payload.chart_dataset_id)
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
    if (new Set(payload.selections.map((row) => row.binding_id)).size !== payload.selections.length)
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
        if (exists) throw new JournalError('CONFLICT', '该缺口已有可用观测，请刷新后重新选择。');
      }
      const stale =
        observation &&
        Date.parse(cutoff) -
          Date.parse(
            observation.period_end ?? observation.source_published_at ?? observation.observed_at,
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
      sha256(content),
    );
    for (const entry of entries)
      if (entry.observation)
        db.prepare('INSERT INTO research_snapshot_observations VALUES (?, ?)').run(
          snapshot.snapshot_id,
          entry.observation.id,
        );
    return snapshot;
  });
}

export function readSnapshot(db: Database.Database, id: string): ResearchSnapshot {
  const row = db.prepare('SELECT content, sha256 FROM research_snapshots WHERE id=?').get(id) as
    { content: string; sha256: string } | undefined;
  if (!row) throw new JournalError('NOT_FOUND', '研究快照不存在。');
  if (sha256(row.content) !== row.sha256) throw new Error('Snapshot checksum mismatch');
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
  return writeResearchRequest(db, 'note', payload, () => {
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
      Object.entries(payload).filter(([key]) => !['request_id', 'expected_revision'].includes(key)),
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
  });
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

// Select each note's newest revision before applying any calendar or asset filter.
const latestNotes = `WITH latest AS (
 SELECT n.*,date(json_extract(n.content,'$.next_review_at'),'+8 hours') AS review_day
 FROM research_notes n
 WHERE n.revision=(SELECT max(r.revision) FROM research_notes r WHERE r.note_id=n.note_id)
)`;

export function dueNotes(db: Database.Database, now = new Date()) {
  return db
    .prepare(latestNotes + ' SELECT count(*) FROM latest WHERE review_day<=?')
    .pluck()
    .get(calendarDate(now)) as number;
}

const cursorSchema = z.tuple([z.iso.datetime(), z.uuid()]);
export function listNotes(
  db: Database.Database,
  cursor = '',
  filter: ReviewFilter = 'all',
  asset = '',
  now = new Date(),
) {
  const conditions: string[] = [];
  const params: string[] = [];
  if (cursor) {
    const [time, id] = cursorSchema.parse(cursor.split('@'));
    conditions.push('(available_at,note_id)<(?,?)');
    params.push(time, id);
  }
  if (filter === 'due') {
    conditions.push('review_day<=?');
    params.push(calendarDate(now));
  } else if (filter === 'week') {
    conditions.push("review_day>? AND review_day<=date(?,'+7 days')");
    params.push(calendarDate(now), calendarDate(now));
  } else if (filter === 'unscheduled') conditions.push('review_day IS NULL');
  if (asset) {
    conditions.push("EXISTS(SELECT 1 FROM json_each(latest.content,'$.asset_ids') WHERE value=?)");
    params.push('asset:' + asset);
  }
  const where = conditions.length ? ' WHERE ' + conditions.join(' AND ') : '';
  const rows = db
    .prepare(
      latestNotes +
        ' SELECT content FROM latest' +
        where +
        ' ORDER BY available_at DESC,note_id DESC LIMIT 26',
    )
    .all(...params) as { content: string }[];
  const items: JournalNote[] = rows.slice(0, 25).map((row) => JSON.parse(row.content));
  const last = items.at(-1);
  return {
    items,
    next_cursor: rows.length > 25 && last ? last.available_at + '@' + last.note_id : null,
  };
}
