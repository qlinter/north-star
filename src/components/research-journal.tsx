'use client';
import { useLibrary } from './guide/library';
import { calendarDate } from '../shared/calendar';
import { isReviewFilter, reviewLabels, type ReviewFilter } from '../shared/journal-review';
import { useCallback, useEffect, useRef, useState } from 'react';
import { assets } from '../config/assets';
import { readMarketData } from './market/market-request';
import type { FeedValue } from '../shared/dashboard';
import type { JournalNote, ResearchSnapshot } from '../shared/contracts/journal';
import { useJournalDraft } from './journal/use-journal-draft';
import { notesUrl, readEvidence, readJson, readNote } from './journal/client';
import { DraftEditor, SavedNote, time } from './journal/note-panels';

export function ResearchJournal({
  initialAsset,
  initialReview,
  initialMetric,
  initialSnapshot,
}: {
  initialAsset?: string;
  initialReview?: string;
  initialMetric?: string;
  initialSnapshot?: string;
}) {
  const start = assets.find((a) => a.slug === initialAsset)?.slug;
  const [asset, setAsset] = useState<string>(start ?? 'btc');
  const [filter, setFilter] = useState<ReviewFilter>(
    isReviewFilter(initialReview) ? initialReview : 'all',
  );
  const [listAsset, setListAsset] = useState<string>(start ?? '');
  const [review, setReview] = useState<JournalNote | null>(null);
  const { items } = useLibrary();
  const metric =
    !review && asset === start
      ? items.find((i) => i.slug === start && i.key === initialMetric)
      : undefined;
  const listSequence = useRef({ id: 0 });
  const [listState, setListState] = useState<'loading' | 'error' | 'ready'>('loading');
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

  const { draft, setDraft, canStart, recovery, storageWarning, clearDraft, post, notice } =
    useJournalDraft();
  const active = useRef(false);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  function discard() {
    clearDraft();
    setMessage('');
    setSnapshot(null);
  }
  function startDraft(fixed: ResearchSnapshot, title: string, reading?: typeof metric) {
    if (!active.current) return;
    setMessage('');
    setSnapshot(fixed);
    setReview(null);
    setCandidates(null);
    setDraft({
      note_id: review?.note_id ?? crypto.randomUUID(),
      expected_revision: review?.revision ?? 0,
      snapshot_id: fixed.snapshot_id,
      asset_ids: fixed.asset_ids,
      title: review?.title ?? (reading ? asset.toUpperCase() + ' · ' + reading.title : title),
      long_term_facts: '',
      short_term_facts: '',
      synthesis: '',
      counter_evidence: '',
      evidence_gaps: reading
        ? '手查线索（未作为固定证据） · ' +
          calendarDate() +
          ' · ' +
          reading.title +
          '\n' +
          reading.href +
          '\n' +
          reading.links.map((link) => link.label + ' ' + link.url).join('\n')
        : '',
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

  const refreshList = useCallback(
    async (after = '') => {
      const id = ++listSequence.current.id;
      const params = new URLSearchParams();
      if (after) params.set('cursor', after);
      if (filter !== 'all') params.set('review', filter);
      if (listAsset) params.set('asset', listAsset);
      if (!after) setListState('loading');
      try {
        const result = await readJson<{ items: JournalNote[]; next_cursor: string | null }>(
          notesUrl + (params.size ? '?' + params : ''),
        );
        if (id !== listSequence.current.id) return;
        setNotes((previous) => (after ? [...previous, ...result.items] : result.items));
        setCursor(result.next_cursor);
        setListState('ready');
      } catch (error) {
        if (id === listSequence.current.id && !after) setListState('error');
        throw error;
      }
    },
    [listAsset, filter],
  );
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
    const sequence = listSequence.current;
    const reload = () => {
      void refreshList().catch(() => {});
    };
    const timer = setTimeout(reload, 0);
    window.addEventListener('northstar:journal-saved', reload);
    return () => {
      window.removeEventListener('northstar:journal-saved', reload);
      clearTimeout(timer);
      sequence.id++;
    };
  }, [refreshList]);
  async function showNote(note: JournalNote) {
    const evidence = await readEvidence(note.snapshot_id);
    setView(note);
    setViewSnapshot(evidence);
    if (!active.current) return;
    requestAnimationFrame(() =>
      document.querySelector('.saved-detail')?.scrollIntoView({ block: 'start' }),
    );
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
    if (!active.current) {
      window.dispatchEvent(new Event('northstar:journal-saved'));
      return;
    }
    setSnapshot(null);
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
  async function chooseEvidence(slug: string) {
    const { dashboard } = await readMarketData();
    setCandidates({
      asOf: dashboard.as_of,
      values: dashboard.values.filter((value) => value.asset === slug),
    });
    setSelected([]);
    setMessage('请选择需要引用的指标，缺失项也可作为证据缺口保存。');
  }
  async function beginReview(note: JournalNote) {
    const latest = await readNote(note.note_id);
    if (latest.revision !== note.revision) throw Error('请先查看最新版本，再用新证据复盘。');
    if (latest.asset_ids.length !== 1)
      throw Error('多标的笔记请沿用原证据编辑，或分别新建单标的复盘。');
    const slug = assets.find((a) => latest.asset_ids.includes(a.id))?.slug;
    if (!slug) throw Error('暂不支持此标的。');
    await chooseEvidence(slug);
    setAsset(slug);
    setReview(latest);
    requestAnimationFrame(() =>
      document.querySelector('.journal-create')?.scrollIntoView({ block: 'start' }),
    );
  }
  async function editLatest(id: string) {
    const latest = await readNote(id);
    const evidence = await readEvidence(latest.snapshot_id);
    const { revision, available_at: _availableAt, ...content } = latest;
    void _availableAt;
    setView(latest);
    setViewSnapshot(evidence);
    if (!active.current) return;
    setReview(null);
    setDraft({ ...content, expected_revision: revision });
    setSnapshot(evidence);
    setCandidates(null);
    requestAnimationFrame(() =>
      document.querySelector('.journal-main')?.scrollIntoView({ block: 'start' }),
    );
  }
  return (
    <div className="journal-workspace">
      <p className="journal-message" role="status">
        {message || notice || '研究与草稿仅保存在本机，不会发送给模型。'}
      </p>
      {storageWarning && (
        <p role="alert">浏览器暂存不可用，离开前请保存或复制正文，并在下次打开时核对草稿。</p>
      )}
      <div className="journal-main">
        {draft &&
          view &&
          draft.note_id === view.note_id &&
          view.revision === draft.expected_revision && (
            <details className="panel previous-judgment">
              <summary>上次判断与复盘问题 · 第 {view.revision} 版</summary>
              <strong>解释与假设</strong>
              <p>{view.synthesis || '未填写'}</p>
              <strong>反对证据</strong>
              <p>{view.counter_evidence || '未填写'}</p>
              <strong>下次复盘问题</strong>
              <p>{view.review_questions || '未填写'}</p>
              <a href="#saved-version">查看完整笔记和原始证据 ↓</a>
            </details>
          )}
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
        {initialSnapshot && !review && !draft && recovery === null && (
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
            <h2>{review ? '复盘 · ' + review.title : '从当前观察开始'}</h2>
            {review ? (
              <>
                <p>
                  将在第 {review.revision}{' '}
                  版后追加新版本，重新选择证据并填写本次判断。旧版与原始证据保留在下方。
                </p>
                <button
                  className="text-link"
                  disabled={busy}
                  onClick={() => {
                    setReview(null);
                    setCandidates(null);
                    setMessage('');
                  }}
                >
                  取消复盘
                </button>
              </>
            ) : (
              <p>选择一个标的，固定所选时点的观测值或数据缺口。</p>
            )}
            {metric && <p>手查线索「{metric.title}」将写入证据缺口，和固定行情分开记录。</p>}
            <div className="journal-actions">
              <label>
                研究标的{' '}
                <select
                  value={asset}
                  disabled={busy || !canStart || !!review}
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
                onClick={() => void run(() => chooseEvidence(asset))}
              >
                选择当前证据
              </button>
            </div>
            {candidates && (
              <>
                <p>数据截止 {time(candidates.asOf)}（北京时间），后台刷新不会改变这份列表。</p>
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
                      startDraft(fixed, `${asset.toUpperCase()} 研究记录`, metric);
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
        {draft &&
          (draft.expected_revision > 0 ||
            notice ||
            notes.some((n) => n.note_id === draft.note_id)) && (
            <div className="journal-compare">
              {draft.expected_revision > 0 && (
                <button
                  className="button"
                  disabled={busy}
                  onClick={() => openNote(draft.note_id, draft.expected_revision)}
                >
                  对照第 {draft.expected_revision} 版
                </button>
              )}
              <button className="button" disabled={busy} onClick={() => openNote(draft.note_id)}>
                核对已保存版本
              </button>
              {view?.note_id === draft.note_id && view.revision > draft.expected_revision && (
                <button
                  className="button"
                  disabled={busy}
                  onClick={() => {
                    if (
                      window.confirm(
                        '保留当前草稿正文与固定证据，作为第 ' +
                          view.revision +
                          ' 版的后续版本继续编辑？请先核对下方保存内容。',
                      )
                    ) {
                      setDraft({ ...draft, expected_revision: view.revision });
                      setMessage('已保留当前草稿和证据。核对后请保存新版本。');
                    }
                  }}
                >
                  保留草稿并接续第 {view.revision} 版
                </button>
              )}
            </div>
          )}
        {view && (
          <SavedNote
            view={view}
            viewSnapshot={viewSnapshot}
            busy={busy}
            canStart={canStart && !review}
            onReview={() => void run(() => beginReview(view))}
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
        <div className="journal-filters">
          <select
            aria-label="按标的筛选笔记"
            disabled={busy}
            value={listAsset}
            onChange={(e) => {
              setListState('loading');
              setListAsset(e.target.value);
            }}
          >
            <option value="">全部标的</option>
            {assets.map((a) => (
              <option key={a.id} value={a.slug}>
                {a.symbol}
              </option>
            ))}
          </select>
          <select
            aria-label="按复盘日期筛选"
            disabled={busy}
            value={filter}
            onChange={(e) => {
              if (isReviewFilter(e.target.value)) {
                setListState('loading');
                setFilter(e.target.value);
              }
            }}
          >
            {Object.entries(reviewLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <p className="journal-hint">按更新排序 · 已到期含今天（北京时间）</p>
        {listState === 'error' ? (
          <p role="alert">笔记列表暂不可读，请刷新列表。</p>
        ) : listState === 'loading' ? (
          <p>读取中…</p>
        ) : (
          !notes.length && (
            <p>
              {filter !== 'all' || listAsset
                ? '没有符合筛选条件的笔记。'
                : '保存后可在这里查看笔记和历史版本。'}
            </p>
          )
        )}
        {listState === 'ready' &&
          notes.map((note) => (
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
                {note.next_review_at
                  ? ` · 复盘 ${calendarDate(new Date(note.next_review_at))}`
                  : ''}
              </small>
            </button>
          ))}
        {listState === 'ready' && cursor && (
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
