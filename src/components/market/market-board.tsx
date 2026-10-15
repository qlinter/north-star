'use client';
import Link from 'next/link';
import { sourceById } from '../../config/market-catalog';
import type { FeedJob } from '../../shared/dashboard';
import {
  freshMarketValue,
  overviewColumns,
  selectMarketRow,
  summarizeMarketSources,
} from '../../shared/market-policy';
import { useData } from './data-provider';
import { AssetIdentity, PageHeading } from '../ui';
import { Value } from './feed-value';
import { dateLabel } from './format';
import { RefreshControl } from './refresh-control';
import { useAssetOrder } from '../asset-order/use-order';
import { useAssetDrag } from '../asset-order/use-drag';
import { AssetOrderFeedback } from '../asset-order/feedback';
function MarketCell({
  cell,
  jobs,
}: {
  cell: ReturnType<typeof selectMarketRow>['cells'][number];
  jobs: FeedJob[];
}) {
  const missing = !freshMarketValue(cell.reading) && !freshMarketValue(cell.supplement);
  return (
    <>
      <Value reading={cell.reading} />
      {cell.supplement && (
        <div className="market-supplement">
          <small>
            {sourceById.get(cell.supplement.source)?.name} ·
            {cell.supplement.stale ? '历史参考' : '补充值'}
          </small>
          <Value reading={cell.supplement} />
        </div>
      )}
      {missing && (
        <details className="market-gap">
          <summary>数据缺口与来源</summary>
          <div className="value-evidence">
            <p>当前暂无有效期内的数值；旧值仅供参考，公开页面不计作已取得数据。</p>
            {cell.candidates.map((candidate) => {
              if (!candidate) return null;
              const job = jobs.find((job) => job.id === candidate.job);
              const pending =
                !job?.last_attempt || ['queued', 'running', 'standby'].includes(job.state);
              return (
                <div key={candidate.id}>
                  <strong>{sourceById.get(candidate.source)?.name}</strong>
                  <p>
                    {pending
                      ? '等待到期采集或重试，尚未确认本轮可用性。'
                      : (job.error ?? '最近检查未取得该项有效期内的数值。')}
                  </p>
                  <p>
                    最近尝试：{dateLabel(job?.last_attempt ?? null)} · 下次检查：
                    {dateLabel(job?.next_run ?? null)}
                  </p>
                  <a href={candidate.url} target="_blank" rel="noreferrer">
                    前往来源查看 ↗
                  </a>
                </div>
              );
            })}
          </div>
        </details>
      )}
    </>
  );
}
export function MarketBoard() {
  const { data } = useData();
  const { order, move, saved, message, orderedAssets } = useAssetOrder();
  const sorting = useAssetDrag(order, move);
  const rows = orderedAssets.map((asset) => ({
    asset,
    row: selectMarketRow(data?.values ?? [], asset.slug, overviewColumns),
  }));
  const sources = summarizeMarketSources(rows.map(({ row }) => row));
  return (
    <>
      <div className="overview-heading">
        <PageHeading eyebrow="MARKET OVERVIEW" title="市场总览" />
        <div className="overview-toolbar">
          <RefreshControl />
        </div>
      </div>
      <section className="panel feed-panel" aria-label="行情数据">
        <div className="table-scroll" tabIndex={0} role="region" aria-label="标的行情表格">
          <table>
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
              {rows.map(({ asset, row }) => {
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
                    </td>
                    {row.cells.map((cell) => (
                      <td key={cell.metric} data-metric={cell.metric}>
                        <MarketCell cell={cell} jobs={data?.jobs ?? []} />
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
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
            <span>等待行情数据</span>
          )}
        </div>
      </section>
      <AssetOrderFeedback saved={saved} message={message} sorting={sorting} />
    </>
  );
}
