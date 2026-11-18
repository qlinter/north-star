'use client';
import Link from 'next/link';
import { sourceById } from '../../config/market-catalog';
import type { FeedJob } from '../../shared/dashboard';
import {
  freshMarketValue,
  hasFreshMarketCell,
  overviewColumns,
  selectMarketRow,
  summarizeMarketSources,
  type MarketCell,
} from '../../shared/market-policy';
import { useData } from './data-provider';
import { AssetIdentity, PageHeading } from '../ui';
import { Value } from './feed-value';
import { dateLabel } from './format';
import { RefreshControl } from './refresh-control';
import { useAssetOrder } from '../asset-order/use-order';
import { useAssetDrag } from '../asset-order/use-drag';
import { AssetOrderFeedback } from '../asset-order/feedback';
import { MarketChanges, VisitBaseline, VisitChangeValue } from './market-changes';
import { useVisitComparison, type VisitChangeCell } from './use-visit-comparison';
import { visitMetricLabels } from '../../shared/visit-summary';

function MarketGaps({
  cells,
  jobs,
  online,
}: {
  cells: MarketCell[];
  jobs: FeedJob[];
  online: boolean;
}) {
  const missing = cells.filter((cell) => !hasFreshMarketCell(cell));
  if (!missing.length) return null;
  const candidates = missing.flatMap((cell) =>
    cell.candidates.filter((candidate) => candidate !== undefined),
  );
  const unique = candidates.filter(
    (candidate, index) =>
      candidates.findIndex(
        (row) =>
          row.source === candidate.source && row.job === candidate.job && row.url === candidate.url,
      ) === index,
  );
  return (
    <details className="market-gap">
      <summary>{missing.length} 项数据缺口</summary>
      <div className="value-evidence">
        <p>
          {missing
            .map(
              (cell) => cell.reading?.label ?? cell.candidates.find(Boolean)?.label ?? cell.metric,
            )
            .join('、')}
          暂无有效期内的数值，旧值仅供参考。
        </p>
        {unique.map((candidate) => {
          const job = jobs.find((job) => job.id === candidate.job);
          const pending =
            !job?.last_attempt || ['queued', 'running', 'standby'].includes(job.state);
          return (
            <div key={candidate.id}>
              <strong>{sourceById.get(candidate.source)?.name}</strong>
              <p>
                {pending
                  ? online
                    ? '尚未取得本轮采集结果。'
                    : '自动采集尚未运行。'
                  : (job.error ?? '最近检查未取得该项有效期内的数值。')}
              </p>
              <p>
                最近尝试：{dateLabel(job?.last_attempt ?? null)}
                {online && job?.next_run && ` · 下次检查：${dateLabel(job.next_run)}`}
              </p>
              <a href={candidate.url} target="_blank" rel="noopener noreferrer">
                前往来源查看 ↗
              </a>
            </div>
          );
        })}
      </div>
    </details>
  );
}
function MarketQuote({
  cell,
  starting,
  comparison,
}: {
  cell: MarketCell;
  starting: boolean;
  comparison?: VisitChangeCell;
}) {
  if (starting && !hasFreshMarketCell(cell)) return <span className="missing-value">更新中…</span>;
  return (
    <>
      {(!starting || freshMarketValue(cell.reading)) && <Value reading={cell.reading} />}
      {cell.supplement && (
        <div className="market-supplement">
          <small>
            {sourceById.get(cell.supplement.source)?.name} ·
            {cell.supplement.stale ? '历史参考' : '补充值'}
          </small>
          <Value reading={cell.supplement} />
        </div>
      )}
      <VisitChangeValue cell={comparison} starting={starting} />
    </>
  );
}
export function MarketBoard() {
  const { data, starting } = useData();
  const comparison = useVisitComparison(data, starting);
  const { order, move, saved, message, orderedAssets } = useAssetOrder();
  const sorting = useAssetDrag(order, move);
  const rows = orderedAssets.map((asset) => ({
    asset,
    row: selectMarketRow(data?.values ?? [], asset.slug, overviewColumns),
    changes: comparison.rows.find((item) => item.asset === asset.slug)?.cells ?? [],
  }));
  const assetsWithPrice = rows.filter(({ row }) =>
    row.cells.some((cell) => cell.metric === 'price' && hasFreshMarketCell(cell)),
  ).length;
  const sources = summarizeMarketSources(
    rows.map(({ row }) => ({
      ...row,
      cells: starting
        ? row.cells.map((cell) => ({
            ...cell,
            reading: freshMarketValue(cell.reading) ? cell.reading : undefined,
            supplement: freshMarketValue(cell.supplement) ? cell.supplement : undefined,
          }))
        : row.cells,
    })),
  );
  return (
    <>
      <div className="overview-heading">
        <PageHeading eyebrow="MARKET OVERVIEW" title="市场总览" />
        <div className="overview-toolbar">
          <RefreshControl />
        </div>
      </div>
      <section className="panel feed-panel" aria-label="行情数据">
        <div className="market-panel-heading">
          <div className="market-panel-title">
            <h2>标的行情</h2>
            <span className="market-coverage" aria-live="polite">
              {data
                ? `${assetsWithPrice} / ${rows.length} 个标的有有效价格`
                : '暂无可读取的行情数据'}
            </span>
          </div>
          <VisitBaseline comparison={comparison} />
        </div>
        <div className="table-scroll" tabIndex={0} role="region" aria-label="标的行情表格">
          <table className="market-quotes-table">
            <caption className="sr-only">标的最新聚合行情</caption>
            <colgroup>
              <col className="market-col-asset" />
              <col className="market-col-metric" span={overviewColumns.length} />
            </colgroup>
            <thead>
              <tr>
                <th>标的</th>
                <th>价格 / USD</th>
                <th>24h 涨跌</th>
                <th>7d 涨跌</th>
                <th>市值</th>
                <th title="已进入市场流通的代币数量">流通量</th>
                <th>24h 成交额</th>
              </tr>
            </thead>
            <tbody data-asset-sort>
              {rows.map(({ asset, row, changes }) => {
                const sameQuote = changes
                  .filter((cell) => cell.reason === '数据时点未推进')
                  .map((cell) => visitMetricLabels[cell.metric]);
                return (
                  <tr key={asset.id} {...sorting.itemProps(asset.slug)}>
                    <td>
                      <Link
                        className="market-asset-order asset-drag-surface"
                        href={`/assets/${asset.slug}`}
                        {...sorting.surfaceProps(asset.slug)}
                      >
                        <AssetIdentity asset={asset} />
                      </Link>
                      {!starting && (
                        <MarketGaps
                          cells={row.cells}
                          jobs={data?.jobs ?? []}
                          online={data?.worker_online === true}
                        />
                      )}
                      {!starting && sameQuote.length > 0 && (
                        <small className="market-row-note">{sameQuote.join('、')}暂无新报价</small>
                      )}
                    </td>
                    {row.cells.map((cell) => (
                      <td key={cell.metric} data-metric={cell.metric}>
                        <MarketQuote
                          cell={cell}
                          starting={starting}
                          comparison={changes.find((item) => item.metric === cell.metric)}
                        />
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <MarketChanges comparison={comparison} order={order} />
        <div className="market-provenance" aria-label="行情来源与数据时间">
          {sources.length ? (
            <ul>
              {sources.map((source) => (
                <li key={source.source}>
                  <span>{sourceById.get(source.source)?.name}</span>
                  {sources.length > 1 && (
                    <span>（{source.assets.map((slug) => slug.toUpperCase()).join('、')}）</span>
                  )}
                  <span className="provenance-time">
                    {source.first ? (
                      <>
                        <time dateTime={source.first}>{dateLabel(source.first)}</time>
                        {dateLabel(source.first) !== dateLabel(source.last) && (
                          <>
                            {' '}
                            – <time dateTime={source.last!}>{dateLabel(source.last)}</time>
                          </>
                        )}
                      </>
                    ) : (
                      '未提供'
                    )}
                    {source.unknownTime && source.first ? ' · 部分时间未提供' : ''}
                    {source.stale ? ' · 含历史参考' : ''}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <span>{starting ? '正在更新行情…' : '暂无行情来源记录'}</span>
          )}
        </div>
      </section>
      <AssetOrderFeedback saved={saved} message={message} sorting={sorting} />
    </>
  );
}
