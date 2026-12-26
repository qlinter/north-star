import type { Draft, JournalNote, ResearchSnapshot } from '../../shared/contracts/journal';
import { calendarDate } from '../../shared/calendar';

const sections = [
  ['long_term_facts', '长期事实'],
  ['short_term_facts', '短期事实'],
  ['synthesis', '解释与假设'],
  ['counter_evidence', '反对证据'],
  ['evidence_gaps', '证据缺口'],
  ['review_questions', '下次复盘问题'],
] as const;
export const time = (value: string) =>
  new Date(value).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false });

function Evidence({ snapshot }: { snapshot: ResearchSnapshot }) {
  return (
    <section className="journal-evidence">
      <h3>固定证据</h3>
      <p>
        数据截止 {time(snapshot.data_as_of)} · 证据固定于 {time(snapshot.created_at)}（北京时间）
      </p>
      <p>当前采集不会改写已固定的数值和版本。空项与公开页面不计作事实。</p>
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
            {entry.quality === 'stale' ? ' · 数据截止时已过期' : ''}
            {entry.quality === 'historical' ? ' · 历史观测' : ''}
          </summary>
          <p>{entry.binding.scope}</p>
          {entry.observation && (
            <>
              <p>
                观测时间 {time(entry.observation.observed_at)} · 修订 {entry.observation.revision}
              </p>
              <p>首次可用 {time(entry.observation.available_at)}</p>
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

export function DraftEditor({
  draft,
  setDraft,
  snapshot,
  busy,
  onSave,
  onDiscard,
  onRead,
}: {
  draft: Draft;
  setDraft: (draft: Draft) => void;
  snapshot: ResearchSnapshot | null;
  busy: boolean;
  onSave: () => void;
  onDiscard: () => void;
  onRead: () => void;
}) {
  return (
    <section className="panel journal-panel">
      <h2>{draft.expected_revision ? `编辑第 ${draft.expected_revision + 1} 版` : '新研究笔记'}</h2>
      <p>草稿暂存在本标签页中，关闭前请保存版本。</p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          onSave();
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
              value={draft.next_review_at ? calendarDate(new Date(draft.next_review_at)) : ''}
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
            <button className="button primary" type="submit">
              {busy ? '保存中…' : '保存笔记版本'}
            </button>
            <button
              className="text-link"
              type="button"
              onClick={() => {
                if (window.confirm('放弃当前未提交的草稿？已保存版本不受影响。')) {
                  onDiscard();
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
        <button className="button" disabled={busy} onClick={onRead}>
          读取草稿的固定证据
        </button>
      )}
    </section>
  );
}
export function SavedNote({
  view,
  viewSnapshot,
  busy,
  canStart,
  onRead,
  onEdit,
  onRetry,
  onReview,
}: {
  view: JournalNote;
  viewSnapshot: ResearchSnapshot | null;
  busy: boolean;
  canStart: boolean;
  onRead: (revision?: number) => void;
  onEdit: () => void;
  onRetry: () => void;
  onReview: () => void;
}) {
  return (
    <section id="saved-version" className="panel journal-panel saved-detail">
      <h2>
        {view.title} · 第 {view.revision} 版
      </h2>
      <p>
        笔记提交于 {time(view.available_at)}（北京时间）
        {view.next_review_at ? ` · 下次复盘 ${calendarDate(new Date(view.next_review_at))}` : ''}
      </p>
      <div className="journal-actions">
        <button
          className="button"
          disabled={busy || view.revision <= 1}
          onClick={() => onRead(view.revision - 1)}
        >
          上一版
        </button>
        <button className="button" disabled={busy} onClick={() => onRead()}>
          查看最新版本
        </button>
        <button className="button primary" disabled={busy || !canStart} onClick={onEdit}>
          基于最新版本编辑
        </button>
        <button className="button" disabled={busy || !canStart} onClick={onReview}>
          用新证据复盘
        </button>
      </div>
      {sections.map(([key, label]) => (
        <section className="journal-section" key={key}>
          <h3>{label}</h3>
          <p>{view[key] || '未填写'}</p>
        </section>
      ))}
      {viewSnapshot ? (
        <Evidence snapshot={viewSnapshot} />
      ) : (
        <button disabled={busy} className="button" onClick={onRetry}>
          重新读取固定证据
        </button>
      )}
    </section>
  );
}
