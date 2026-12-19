'use client';
import { useEffect, useRef, useState } from 'react';
import { assets } from '../config/assets';
import { readMarketData } from './market/market-request';
import type { FeedValue } from '../shared/dashboard';
import type { JournalNote, ResearchSnapshot } from '../shared/contracts/journal';
import { useJournalDraft } from './journal/use-journal-draft';
import { notesUrl, readEvidence, readJson, readNote } from './journal/client';
import { DraftEditor, SavedNote, time } from './journal/note-panels';

export function ResearchJournal({
  initialAsset = 'btc',
  initialSnapshot,
}: {
  initialAsset?: string;
  initialSnapshot?: string;
}) {
  const [asset, setAsset] = useState(
    assets.some((a) => a.slug === initialAsset) ? initialAsset : 'btc',
  );
  const [candidates, setCandidates] = useState<{ asOf: string; values: FeedValue[] } | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [snapshot, setSnapshot] = useState<ResearchSnapshot | null>(null);
  const [notes, setNotes] = useState<JournalNote[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [view, setView] = useState<JournalNote | null>(null);
  const [viewSnapshot, setViewSnapshot] = useState<ResearchSnapshot | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);

  const { draft, setDraft, canStart, recovery, storageWarning, clearDraft, post } =
    useJournalDraft(setMessage);
  function discard() {
    clearDraft();
    setSnapshot(null);
  }
  function startDraft(fixed: ResearchSnapshot, title: string) {
    setSnapshot(fixed);
    setCandidates(null);
    setDraft({
      note_id: crypto.randomUUID(),
      expected_revision: 0,
      snapshot_id: fixed.snapshot_id,
      asset_ids: fixed.asset_ids,
      title,
      long_term_facts: '',
      short_term_facts: '',
      synthesis: '',
      counter_evidence: '',
      evidence_gaps: '',
      review_questions: '',
      next_review_at: null,
      evidence_refs: fixed.entries.flatMap((entry) =>
        entry.observation
          ? [
              {
                kind: 'observation' as const,
                observation_id: entry.observation.id,
                revision: entry.observation.revision,
              },
            ]
          : [],
      ),
    });
  }

  async function refreshList(after = '') {
    const result = await readJson<{ items: JournalNote[]; next_cursor: string | null }>(
      `${notesUrl}${after ? `?cursor=${encodeURIComponent(after)}` : ''}`,
    );
    setNotes((previous) => (after ? [...previous, ...result.items] : result.items));
    setCursor(result.next_cursor);
  }
  async function run(action: () => Promise<void>) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setMessage('');
    try {
      await action();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '操作失败，草稿仍保留。');
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  useEffect(() => {
    const timer = setTimeout(() => {
      void refreshList().catch(() => setMessage('笔记列表暂不可读，请重试。'));
    }, 0);
    return () => clearTimeout(timer);
  }, []);
  async function showNote(note: JournalNote) {
    const evidence = await readEvidence(note.snapshot_id);
    setView(note);
    setViewSnapshot(evidence);
  }
  async function save() {
    if (!draft) return;
    if (!draft.title.trim()) {
      setMessage('标题不能全为空格，正文已保留。');
      return;
    }

    let saved: JournalNote;
    try {
      saved = await post<JournalNote>(notesUrl, draft);
    } catch (error) {
      if (
        error instanceof TypeError ||
        error instanceof SyntaxError ||
        error instanceof DOMException
      ) {
        setMessage('未能确认保存结果。草稿已保留，可保持原文再次保存以核对版本。');
        return;
      }
      throw error;
    }
    discard();
    setView(saved);
    setViewSnapshot(null);
    const success = `已保存第 ${saved.revision} 版`;
    setMessage(success + '，证据引用保持固定。');
    const [evidence, list] = await Promise.allSettled([showNote(saved), refreshList()]);
    const missing = [
      evidence.status === 'rejected' ? '固定证据' : '',
      list.status === 'rejected' ? '列表' : '',
    ].filter(Boolean);
    if (missing.length)
      setMessage(success + '，' + missing.join('和') + '暂不可读，请稍后重试读取。');
  }

  function openNote(id: string, revision?: number) {
    void run(async () => showNote(await readNote(id, revision)));
  }
  async function editLatest(id: string) {
    const latest = await readNote(id);
    const evidence = await readEvidence(latest.snapshot_id);
    const { revision, available_at: _availableAt, ...content } = latest;
    void _availableAt;
    setDraft({ ...content, expected_revision: revision });
    setSnapshot(evidence);
    setCandidates(null);
  }
  return (
    <div className="journal-workspace">
      <p className="journal-message" role="status">
        {message || '研究与草稿仅保存在本机，不会发送给模型。'}
      </p>
      {storageWarning && (
        <p role="alert">浏览器暂存不可用，离开前请保存或复制正文，并在下次打开时核对草稿。</p>
      )}
      <div className="journal-main">
        {recovery !== null && (
          <section className="panel journal-panel">
            <h2>草稿格式无法识别</h2>
            <p>原文仍留在本标签页。请先复制备份，确认放弃后可新建笔记。</p>
            <textarea
              aria-label="原始草稿"
              readOnly
              rows={8}
              value={recovery}
              onFocus={(event) => event.target.select()}
            />
            <button
              className="text-link"
              onClick={() => {
                if (window.confirm('确认已备份并放弃这份草稿？')) discard();
              }}
            >
              放弃无法识别的草稿
            </button>
          </section>
        )}
        {initialSnapshot && !draft && recovery === null && (
          <section className="panel journal-panel">
            <h2>历史快照中的固定观测</h2>
            <p>创建笔记后，可在证据区查看固定观测并下载对应的历史数据 CSV。</p>
            <button
              className="button"
              disabled={busy || !canStart}
              onClick={() =>
                void run(async () =>
                  startDraft(await readEvidence(initialSnapshot), 'BTC 历史观测研究'),
                )
              }
            >
              以历史快照新建笔记
            </button>
          </section>
        )}
        {!draft && recovery === null && (
          <section className="panel journal-panel journal-create">
            <h2>从当前观察开始</h2>
            <p>选择一个标的，固定所选时点的观测值或数据缺口。</p>
            <div className="journal-actions">
              <label>
                研究标的{' '}
                <select
                  value={asset}
                  disabled={busy || !canStart}
                  onChange={(event) => {
                    setAsset(event.target.value);
                    setCandidates(null);
                  }}
                >
                  {assets.map((a) => (
                    <option value={a.slug} key={a.id}>
                      {a.symbol}
                    </option>
                  ))}
                </select>
              </label>
              <button
                className="button primary"
                disabled={busy || !canStart}
                onClick={() =>
                  void run(async () => {
                    const { dashboard } = await readMarketData();
                    setCandidates({
                      asOf: dashboard.as_of,
                      values: dashboard.values.filter((value) => value.asset === asset),
                    });
                    setSelected([]);
                    setMessage('请选择需要引用的指标，缺失项也可作为证据缺口保存。');
                  })
                }
              >
                选择当前证据
              </button>
            </div>
            {candidates && (
              <>
                <p>取自 {time(candidates.asOf)} 的缓存，后台刷新不会改变这份列表。</p>
                <div className="journal-candidates">
                  {candidates.values.map((value) => (
                    <label key={value.id}>
                      <input
                        type="checkbox"
                        disabled={busy}
                        checked={selected.includes(value.id)}
                        onChange={(event) =>
                          setSelected((old) =>
                            event.target.checked
                              ? [...old, value.id]
                              : old.filter((id) => id !== value.id),
                          )
                        }
                      />
                      <span>
                        {value.label} · {value.source} · {value.value ?? '缺失'} {value.unit}
                        {value.stale ? ' · 已过期' : ''}
                      </span>
                    </label>
                  ))}
                </div>
                <button
                  className="button primary"
                  disabled={busy || !selected.length}
                  onClick={() =>
                    void run(async () => {
                      const fixed = await post<ResearchSnapshot>('/api/datasets', {
                        data_as_of: candidates.asOf,
                        selections: candidates.values
                          .filter((value) => selected.includes(value.id))
                          .map((value) => ({
                            binding_id: value.id,
                            observation_id: value.observation_id,
                            revision: value.revision,
                          })),
                      });
                      startDraft(fixed, `${asset.toUpperCase()} 研究记录`);
                    })
                  }
                >
                  固定证据并撰写笔记（{selected.length} 项）
                </button>
              </>
            )}
          </section>
        )}
        {draft && (
          <DraftEditor
            draft={draft}
            setDraft={setDraft}
            snapshot={snapshot}
            busy={busy}
            onSave={() => void run(save)}
            onDiscard={discard}
            onRead={() => void run(async () => setSnapshot(await readEvidence(draft.snapshot_id)))}
          />
        )}
        {view && (
          <SavedNote
            view={view}
            viewSnapshot={viewSnapshot}
            busy={busy}
            canStart={canStart}
            onRead={(revision) => openNote(view.note_id, revision)}
            onEdit={() => void run(() => editLatest(view.note_id))}
            onRetry={() => void run(() => showNote(view))}
          />
        )}
      </div>
      <section className="panel journal-panel journal-saved">
        <div className="journal-actions">
          <h2>已保存研究</h2>
          <button
            className="text-link"
            disabled={busy}
            onClick={() => void run(() => refreshList())}
          >
            刷新列表
          </button>
        </div>
        {!notes.length && <p>保存后可在这里查看笔记和历史版本。</p>}
        {notes.map((note) => (
          <button
            className="journal-note"
            aria-current={view?.note_id === note.note_id ? 'true' : undefined}
            key={note.note_id}
            disabled={busy}
            onClick={() => openNote(note.note_id)}
          >
            {note.title}
            <small>
              第 {note.revision} 版 · {time(note.available_at)}
              {note.next_review_at ? ` · 复盘 ${time(note.next_review_at)}` : ''}
            </small>
          </button>
        ))}
        {cursor && (
          <button
            className="button"
            disabled={busy}
            onClick={() => void run(() => refreshList(cursor))}
          >
            加载更多
          </button>
        )}
      </section>
    </div>
  );
}
