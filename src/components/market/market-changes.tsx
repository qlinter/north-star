'use client';

import Link from 'next/link';
import { sourceById } from '../../config/market-catalog';
import { changeNumber, visitMetricLabels } from '../../shared/visit-summary';
import type { VisitComparison, VisitChangeCell } from './use-visit-comparison';
import { dateLabel } from './format';

const dateTime = (value: string) => dateLabel(value, true);

export function VisitBaseline({ comparison }: { comparison: VisitComparison }) {
  const { state } = comparison;
  return (
    <div className="market-visit-baseline">
      {!state.ready ? (
        '读取记录中'
      ) : state.baseline ? (
        <>
          <span className="sr-only">上次查看</span>
          <time dateTime={state.baseline.viewed_at}>{dateTime(state.baseline.viewed_at)}</time>
        </>
      ) : (
        '首次查看'
      )}
    </div>
  );
}
export function VisitChangeValue({
  cell,
  starting,
}: {
  cell: VisitChangeCell | undefined;
  starting: boolean;
}) {
  if (!cell?.before || !cell.change || starting) return null;
  const unit = cell.current?.unit === 'USD' ? 'USD' : cell.before.asset.toUpperCase();
  const title = `距上次查看：${changeNumber(cell.change.delta)} ${unit} · ${cell.change.percent ?? '基准为 0，不计算百分比'}`;
  return (
    <span
      className="market-visit-delta"
      data-inline-change={cell.metric}
      title={title}
      aria-label={title}
    >
      <span>较上次</span>
      <strong>{cell.change.percent ?? '基准为 0'}</strong>
    </span>
  );
}
export function MarketChanges({
  comparison,
  order,
}: {
  comparison: VisitComparison;
  order: readonly string[];
}) {
  const { state, starting } = comparison;
  const rows = [...comparison.rows].sort((a, b) => order.indexOf(a.asset) - order.indexOf(b.asset));
  return (
    <details className="market-changes">
      <summary>变化明细</summary>
      <div className="changes-content">
        {!state.saved && <p role="status">查看记录仅在本次会话暂存。</p>}
        {state.invalid && <p role="status">原查看记录不可用，已重新开始记录。</p>}
        {!state.baseline ? (
          <p>下次打开总览时显示变化。</p>
        ) : (
          <>
            {starting && <p role="status">行情更新中…</p>}
            <p className="swipe-hint">左右滑动表格，查看市值和流通量变化 ↔</p>
            <div
              className="table-scroll"
              tabIndex={0}
              role="region"
              aria-label="距上次查看的行情变化"
            >
              <table className="changes-table">
                <caption className="sr-only">
                  价格、市值和流通量相对上次查看的同源变化，与滚动 24h / 7d 涨跌不同
                </caption>
                <thead>
                  <tr>
                    <th>标的</th>
                    <th>价格</th>
                    <th>市值</th>
                    <th>流通量</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.asset}>
                      <th scope="row">
                        <Link href={`/assets/${row.asset}`}>{row.asset.toUpperCase()}</Link>
                      </th>
                      {row.cells.map((cell) => (
                        <td key={cell.metric} data-change-metric={cell.metric}>
                          {cell.change ? (
                            <>
                              <span className="change-number">
                                {changeNumber(cell.change.delta)}{' '}
                                {cell.current!.unit === 'USD' ? 'USD' : row.asset.toUpperCase()}
                              </span>
                              <small
                                title={
                                  cell.change.percent === null
                                    ? '基准为 0，不计算百分比'
                                    : undefined
                                }
                              >
                                {cell.change.percent ?? '基准为 0'}
                              </small>
                            </>
                          ) : (
                            <span className="change-unavailable">
                              {starting ? '更新中…' : cell.reason}
                            </span>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <details className="change-evidence">
              <summary>来源、时点与原值</summary>
              <ul>
                {rows.flatMap((row) =>
                  row.cells
                    .filter((cell) => cell.before || cell.current)
                    .map((cell) => (
                      <li key={`${row.asset}/${cell.metric}`}>
                        <strong>
                          {row.asset.toUpperCase()} · {visitMetricLabels[cell.metric]}
                        </strong>
                        <div className="change-evidence-values">
                          <span>
                            <small>上次</small>
                            {cell.before
                              ? `${sourceById.get(cell.before.source)?.name} ${dateTime(cell.before.published_at)} · ${cell.before.value}`
                              : '无上次记录'}
                          </span>
                          <span>
                            <small>当前</small>
                            {cell.current
                              ? `${sourceById.get(cell.current.source)?.name} ${dateTime(cell.current.published_at)} · ${cell.current.value}`
                              : '当前不可用'}
                          </span>
                        </div>
                      </li>
                    )),
                )}
              </ul>
            </details>
          </>
        )}
      </div>
    </details>
  );
}
