'use client';
import Link from 'next/link';
import { assets } from '../../config/assets';
import { sources } from '../../config/feeds';
import type { FeedJob } from '../../shared/dashboard';
import { freshMarketValue, selectMarketRow } from '../../shared/market-policy';
import { useData } from '../data-provider';
import { AssetIdentity } from '../ui';
import { Value } from './feed-value';
import { dateLabel } from './format';
import { RefreshBar } from './refresh-bar';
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
            {sources.find((source) => source.id === cell.supplement!.source)?.name} ·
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
                  <strong>{sources.find((source) => source.id === candidate.source)?.name}</strong>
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
  return (
    <>
      <RefreshBar />
      <section className="panel feed-panel">
        <div className="section-heading">
          <div>
            <h2>五币行情</h2>
            <p>点击标的进入核心指标指引；点开数值查看精确值、时间与来源。</p>
          </div>
          <span className="subtle-label">5 ASSETS</span>
        </div>
        <div className="table-scroll" tabIndex={0} role="region" aria-label="五币行情表格">
          <p className="feed-explanation">
            优先展示价格有效且覆盖更完整的同源行情；缺项的其他来源数值单列为补充。时间为该行价格时间，行情约
            5 分钟更新。
          </p>
          <table>
            <caption className="sr-only">五币最新聚合行情</caption>
            <thead>
              <tr>
                <th>标的</th>
                <th>价格 / USD</th>
                <th>24h 涨跌</th>
                <th>7d 涨跌</th>
                <th>市值</th>
                <th>24h 成交额</th>
                <th>来源时间</th>
              </tr>
            </thead>
            <tbody>
              {assets.map((asset) => {
                const row = selectMarketRow(data?.values ?? [], asset.slug);
                return (
                  <tr key={asset.id}>
                    <td>
                      <Link href={`/assets/${asset.slug}`}>
                        <AssetIdentity asset={asset} />
                        <span className="text-link">核心指标 →</span>
                      </Link>
                    </td>
                    {row.cells.map((cell) => (
                      <td key={cell.metric}>
                        <MarketCell cell={cell} jobs={data?.jobs ?? []} />
                      </td>
                    ))}
                    <td>
                      <small>
                        {row.source === 'coingecko' ? 'CoinGecko · 备用' : 'CoinMarketCap'}
                        <br />
                        {dateLabel(row.price?.source_published_at ?? null)}
                      </small>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
