'use client';
import { useEffect, useRef, useState } from 'react';
import { assets } from '../config/assets';
import { useData } from './market/data-provider';
import type { FeedValue } from '../shared/dashboard';
import { JournalWrite, type JournalNote, type ResearchSnapshot } from '../shared/contracts/journal';

const sections = [
  ['long_term_facts', '长期事实'],
  ['short_term_facts', '短期事实'],
  ['synthesis', '解释与假设'],
  ['counter_evidence', '反对证据'],
  ['evidence_gaps', '证据缺口'],
  ['review_questions', '下次复盘问题'],
] as const;
type Draft = Omit<JournalNote, 'revision' | 'available_at'> & { expected_revision: number };
const draftKey = 'northstar.research-draft.v1';
const time = (value: string) =>
  new Date(value).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false });

async function readJson<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...options,
    cache: 'no-store',
    signal: AbortSignal.timeout(15000),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error?.message ?? '请求失败，草稿仍保留。');
  return result;
}

function Evidence({ snapshot }: { snapshot: ResearchSnapshot }) {
  return (
    <section className="journal-evidence">
      <h3>固定证据</h3>
      <p>
        数据可知截止：{time(snapshot.data_as_of)} · 保存于 {time(snapshot.created_at)}（北京时间）
      </p>
      <p>数值与修订已固定。当前采集不会改写此处内容；空项和公开页面不计作事实。</p>
      {snapshot.chart_dataset_id && (
        <p>
          <a href={`/api/history/btc/${snapshot.chart_dataset_id}?format=csv`}>
            下载这条历史证据的固定数据 CSV →
          </a>
        </p>
      )}
      {snapshot.entries.map((entry) => (
        <details key={entry.binding.id}>
          <summary>
            {entry.binding.asset.toUpperCase()} · {entry.binding.label} ·{' '}
            {entry.observation?.value ?? '缺失'} {entry.binding.unit} · {entry.source.name}
            {entry.quality === 'stale' ? ' · 保存时已过期' : ''}
            {entry.quality === 'historical' ? ' · 历史观测' : ''}
          </summary>
          <p>{entry.binding.scope}</p>
          {entry.observation && (
            <>
              <p>
                观测时间：{time(entry.observation.observed_at)} · 修订 {entry.observation.revision}
              </p>
              <p>首次可用：{time(entry.observation.available_at)}</p>
              <p>
                观测引用：<code>{entry.observation.id}</code>
              </p>
              {entry.observation.period_start && (
                <p>
                  覆盖区间：{entry.observation.period_start} 至 {entry.observation.period_end}
                </p>
              )}
            </>
          )}
          <a href={entry.binding.url} target="_blank" rel="noreferrer">
            前往来源查看 ↗
          </a>
        </details>
      ))}
    </section>
  );
}

export function ResearchJournal({
  initialAsset = 'btc',
  initialSnapshot,
}: {
  initialAsset?: string;
  initialSnapshot?: string;
}) {
  const { data } = useData();
  const [asset, setAsset] = useState(
    assets.some((a) => a.slug === initialAsset) ? initialAsset : 'btc',
  );
  const [candidates, setCandidates] = useState<{ asOf: string; values: FeedValue[] } | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [snapshot, setSnapshot] = useState<ResearchSnapshot | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [notes, setNotes] = useState<JournalNote[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [view, setView] = useState<JournalNote | null>(null);
  const [viewSnapshot, setViewSnapshot] = useState<ResearchSnapshot | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [restored, setRestored] = useState(false);
  const pending = useRef<{ signature: string; request_id: string } | null>(null);
  const locked = useRef(false);

  async function importChartPoint() {
    const fixed = await readJson<ResearchSnapshot>(
      `/api/datasets/${encodeURIComponent(initialSnapshot!)}`,
    );
    setSnapshot(fixed);
    setCandidates(null);
    setDraft({
      note_id: crypto.randomUUID(),
      expected_revision: 0,
      snapshot_id: fixed.snapshot_id,
      asset_ids: fixed.asset_ids,
      title: 'BTC 历史观测研究',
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

  async function post<T>(url: string, body: object): Promise<T> {
    const signature = JSON.stringify({ url, body });
    if (pending.current?.signature !== signature)
      pending.current = { signature, request_id: crypto.randomUUID() };
    const { token } = await readJson<{ token: string }>('/api/dashboard');
    return readJson<T>(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-northstar-token': token },
      body: JSON.stringify({ ...body, request_id: pending.current.request_id }),
    });
  }
  async function refreshList(after = '') {
    const result = await readJson<{ items: JournalNote[]; next_cursor: string | null }>(
      `/api/research/notes${after ? `?cursor=${encodeURIComponent(after)}` : ''}`,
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
      try {
        const raw = sessionStorage.getItem(draftKey);
        if (raw) {
          const saved = JSON.parse(raw);
          const parsed = JournalWrite.safeParse({
            ...saved,
            title: saved.title === '' ? '未命名草稿' : saved.title,
            request_id: crypto.randomUUID(),
          });
          if (parsed.success) {
            setDraft(saved);
            setMessage('已恢复本标签页的未提交草稿，请核对后保存。');
          }
        }
      } catch {
        /* Invalid local drafts do not prevent opening the journal. */
      }
      setRestored(true);
    }, 0);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (!restored) return;
    try {
      if (draft) sessionStorage.setItem(draftKey, JSON.stringify(draft));
      else sessionStorage.removeItem(draftKey);
    } catch {
      /* Visible editor remains available when browser storage is unavailable. */
    }
  }, [draft, restored]);
  useEffect(() => {
    if (!draft) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [draft]);

  async function showNote(note: JournalNote) {
    const evidence = await readJson<ResearchSnapshot>(`/api/datasets/${note.snapshot_id}`);
    setView(note);
    setViewSnapshot(evidence);
  }
  async function save() {
    if (!draft) return;
    const saved = await post<JournalNote>('/api/research/notes', draft);
    await showNote(saved);
    setDraft(null);
    setSnapshot(null);
    setMessage(`已保存第 ${saved.revision} 版，证据引用保持固定。`);
    try {
      await refreshList();
    } catch {
      setMessage(`已保存第 ${saved.revision} 版，列表暂不可读，可稍后刷新。`);
    }
  }

  return (
    <div className="journal-workspace">
      <p className="journal-message" role="status">
        {message || '研究与草稿仅保存在本机，不会发送给模型。'}
      </p>
      {initialSnapshot && (
        <section className="panel journal-panel">
          <h2>历史快照中的固定观测</h2>
          <p>创建笔记后，可在证据区查看固定观测并下载对应的历史数据 CSV。</p>
          {draft && <p>开始新笔记前，请先保存或取消当前草稿。</p>}
          <button
            className="button"
            disabled={busy || !!draft || !restored}
            onClick={() => void run(importChartPoint)}
          >
            以历史快照新建笔记
          </button>
        </section>
      )}
      <section className="panel journal-panel">
        <h2>从当前观察开始</h2>
        <p>先选择并固定证据，再写判断。当前只保存所选观测，不把最新值当作完整历史窗口。</p>
        <div className="journal-actions">
          <label>
            研究标的{' '}
            <select
              value={asset}
              disabled={busy || !!draft}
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
            className="button"
            disabled={busy || !!draft || !data || !restored}
            onClick={() => {
              if (!data) return;
              setCandidates({
                asOf: data.as_of,
                values: data.values.filter((value) => value.asset === asset),
              });
              setSelected([]);
              setMessage('请选择需要引用的指标，缺失项也可作为证据缺口保存。');
            }}
          >
            选择当前证据
          </button>
        </div>
        {candidates && !draft && (
          <>
            <p>选择列表固定于 {time(candidates.asOf)}；后台刷新不会替换正在选择的观测。</p>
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
              className="button"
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
                  setSnapshot(fixed);
                  setCandidates(null);
                  setDraft({
                    note_id: crypto.randomUUID(),
                    expected_revision: 0,
                    snapshot_id: fixed.snapshot_id,
                    asset_ids: fixed.asset_ids,
                    title: `${asset.toUpperCase()} 研究记录`,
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
                })
              }
            >
              固定证据并撰写笔记（{selected.length} 项）
            </button>
          </>
        )}
      </section>
      {draft && (
        <section className="panel journal-panel">
          <h2>
            {draft.expected_revision ? `编辑第 ${draft.expected_revision + 1} 版` : '新研究笔记'}
          </h2>
          <p>编辑追加新版本，旧版本保留。本标签页暂存草稿；关闭标签页后不保证恢复。</p>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void run(save);
            }}
          >
            <fieldset disabled={busy}>
              <label>
                标题
                <input
                  required
                  maxLength={200}
                  value={draft.title}
                  onChange={(event) => setDraft({ ...draft, title: event.target.value })}
                />
              </label>
              {sections.map(([key, label]) => (
                <label key={key}>
                  {label}
                  <textarea
                    rows={3}
                    maxLength={20000}
                    value={draft[key]}
                    onChange={(event) => setDraft({ ...draft, [key]: event.target.value })}
                  />
                </label>
              ))}
              <label>
                下次复盘日期（北京时间）
                <input
                  type="date"
                  value={
                    draft.next_review_at
                      ? new Date(Date.parse(draft.next_review_at) + 8 * 3600000)
                          .toISOString()
                          .slice(0, 10)
                      : ''
                  }
                  onChange={(event) =>
                    setDraft({
                      ...draft,
                      next_review_at: event.target.value
                        ? new Date(`${event.target.value}T09:00:00+08:00`).toISOString()
                        : null,
                    })
                  }
                />
              </label>
              <div className="journal-actions">
                <button className="button" type="submit">
                  {busy ? '保存中…' : '保存笔记版本'}
                </button>
                <button
                  className="text-link"
                  type="button"
                  onClick={() => {
                    if (window.confirm('放弃当前未提交的草稿？已保存版本不受影响。')) {
                      setDraft(null);
                      setSnapshot(null);
                    }
                  }}
                >
                  放弃草稿
                </button>
              </div>
            </fieldset>
          </form>
          {snapshot ? (
            <Evidence snapshot={snapshot} />
          ) : (
            <button
              className="button"
              disabled={busy}
              onClick={() =>
                void run(async () =>
                  setSnapshot(
                    await readJson<ResearchSnapshot>(`/api/datasets/${draft.snapshot_id}`),
                  ),
                )
              }
            >
              读取草稿的固定证据
            </button>
          )}
        </section>
      )}
      <section className="panel journal-panel">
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
        {!notes.length && <p>尚无已保存的研究记录。可先选择一项数据或缺口开始。</p>}
        {notes.map((note) => (
          <button
            className="journal-note"
            key={note.note_id}
            disabled={busy}
            onClick={() =>
              void run(async () =>
                showNote(await readJson<JournalNote>(`/api/research/notes/${note.note_id}`)),
              )
            }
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
      {view && viewSnapshot && (
        <section className="panel journal-panel">
          <h2>
            {view.title} · 第 {view.revision} 版
          </h2>
          <p>
            保存时间：{time(view.available_at)}
            {view.next_review_at ? ` · 下次复盘：${time(view.next_review_at)}` : ''}
          </p>
          <div className="journal-actions">
            <button
              className="button"
              disabled={busy || view.revision <= 1}
              onClick={() =>
                void run(async () =>
                  showNote(
                    await readJson<JournalNote>(
                      `/api/research/notes/${view.note_id}?revision=${view.revision - 1}`,
                    ),
                  ),
                )
              }
            >
              上一版
            </button>
            <button
              className="button"
              disabled={busy}
              onClick={() =>
                void run(async () =>
                  showNote(await readJson<JournalNote>(`/api/research/notes/${view.note_id}`)),
                )
              }
            >
              查看最新版本
            </button>
            <button
              className="button"
              disabled={busy || !!draft}
              onClick={() =>
                void run(async () => {
                  const latest = await readJson<JournalNote>(`/api/research/notes/${view.note_id}`);
                  const evidence = await readJson<ResearchSnapshot>(
                    `/api/datasets/${latest.snapshot_id}`,
                  );
                  const { revision, available_at: _availableAt, ...content } = latest;
                  void _availableAt;
                  setDraft({ ...content, expected_revision: revision });
                  setSnapshot(evidence);
                  setCandidates(null);
                })
              }
            >
              基于最新版本编辑
            </button>
          </div>
          {sections.map(([key, label]) => (
            <section className="journal-section" key={key}>
              <h3>{label}</h3>
              <p>{view[key] || '未填写'}</p>
            </section>
          ))}
          <Evidence snapshot={viewSnapshot} />
        </section>
      )}
    </div>
  );
}
