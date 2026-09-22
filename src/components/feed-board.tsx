'use client';
import { useState } from 'react';
import Link from 'next/link';
import { assets } from '../config/assets';
import { sources } from '../config/feeds';
import type { FeedJob, FeedValue } from '../shared/dashboard';
import { freshMarketValue, selectMarketRow } from '../shared/market-policy';
import { useData } from './data-provider';
import { AssetIdentity } from './ui';
export function dateLabel(value: string | null) {
  return value
    ? new Intl.DateTimeFormat('zh-CN', {
        timeZone: 'Asia/Shanghai',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(new Date(value))
    : '尚未取得';
}
function formatted(reading: FeedValue) {
  if (reading.value === null) return '—';
  const value = Number(reading.value);
  if (reading.unit === 'ratio')
    return `${value > 0 && reading.metric.startsWith('change') ? '+' : ''}${(value * 100).toLocaleString('zh-CN', { maximumFractionDigits: reading.metric === 'funding' ? 5 : 2 })}%`;
  return `${reading.unit === 'USD' ? '$' : ''}${value.toLocaleString('zh-CN', { notation: reading.metric === 'price' || reading.unit === 'index' ? 'standard' : 'compact', maximumFractionDigits: reading.metric === 'price' && value < 1 ? 6 : 2 })}`;
}
export function Value({ reading }: { reading?: FeedValue }) {
  if (!reading) return <span className="missing-value">—</span>;
  return (
    <details className="feed-value">
      <summary aria-label={`${reading.label}：${formatted(reading)}，展开来源`}>
        <span
          className={
            reading.metric.startsWith('change') && reading.value
              ? Number(reading.value) >= 0
                ? 'value-up'
                : 'value-down'
              : ''
          }
        >
          {formatted(reading)}
        </span>
        {reading.stale && <span className="feed-warning">已过期</span>}
        {!reading.stale && reading.issue && reading.value !== null && (
          <span className="feed-warning">来源有缺口</span>
        )}
      </summary>
      <div className="value-evidence">
        <strong>{reading.label}</strong>
        <p>
          精确值：{reading.value ?? '缺失'}{' '}
          {reading.unit === 'ratio' ? '（1 = 100%）' : reading.unit}
        </p>
        <p>{reading.scope}</p>
        <p>
          来源更新时间：
          {reading.source_published_at ? dateLabel(reading.source_published_at) : '未提供'}
        </p>
        {reading.period_start && (
          <p>
            UTC 日期：{reading.period_start.slice(0, 10)}，区间结束{' '}
            {reading.period_end?.slice(0, 10)}
          </p>
        )}
        <p>采集时间：{dateLabel(reading.fetched_at)}（北京时间）</p>
        {reading.issue && <p>{reading.issue}</p>}
        <a href={reading.url} target="_blank" rel="noreferrer">
          前往 {sources.find((source) => source.id === reading.source)?.name} 查看 ↗
        </a>
      </div>
    </details>
  );
}
export function RefreshBar() {
  const { data, error, checking, refresh } = useData();
  const running = data?.jobs.some((job) => job.state === 'running');
  return (
    <div className="refresh-bar">
      <div aria-live="polite">
        <strong>
          {error ??
            (running
              ? '正在获取到期数据…'
              : data?.worker_online
                ? '后台更新已开启'
                : '等待后台连接')}
        </strong>
        <p>行情约 5 分钟 · 链上每小时检查 · 先显示缓存 · 北京时间</p>
        {data && !data.worker_online && (
          <p>后台未在线或正在启动，缓存仍可查看。若持续如此，请重启 Northstar。</p>
        )}
      </div>
      <button className="button" disabled={checking} onClick={() => void refresh()}>
        {checking ? '检查中…' : '检查更新'}
      </button>
    </div>
  );
}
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
export function FeedBoard({ asset: assetFilter }: { asset?: string }) {
  const { data } = useData();
  const [tab, setTab] = useState('market');
  const selected = assets.filter((asset) => !assetFilter || asset.slug === assetFilter);
  const readings = data?.values ?? [];
  const find = (asset: string, source: string, metric: string) =>
    readings.find(
      (reading) =>
        reading.asset === asset && reading.source === source && reading.metric === metric,
    );
  return (
    <>
      <RefreshBar />
      {!assetFilter && (
        <div className="market-background">
          {['marketCap', 'btcDominance', 'volume24h', 'fearGreed'].map((metric) => {
            const reading = find('global', 'coinmarketcap', metric);
            return (
              <section className="panel background-card" key={metric}>
                <span>{reading?.label ?? metric}</span>
                <Value reading={reading} />
                <small>CoinMarketCap · {dateLabel(reading?.source_published_at ?? null)}</small>
              </section>
            );
          })}
        </div>
      )}
      <section className="panel feed-panel">
        <div className="section-heading">
          <div>
            <h2>{assetFilter ? '最新数据' : '核心观察'}</h2>
            <p>点开数值查看口径、精确值和来源；缺失值不补零。</p>
          </div>
          <span className="subtle-label">{selected.length} ASSETS</span>
          <Link className="text-link" href={`/research?asset=${assetFilter ?? 'btc'}`}>
            记录研究 →
          </Link>
        </div>
        <div className="view-tabs" role="tablist" aria-label="数据视图">
          {[
            ['market', '行情'],
            ['derivatives', '合约风险'],
            ['chain', '链上数据'],
          ].map(([id, title]) => (
            <button
              id={`feed-tab-${id}`}
              key={id}
              role="tab"
              aria-selected={tab === id}
              aria-controls="feed-panel"
              tabIndex={tab === id ? 0 : -1}
              onKeyDown={(event) => {
                const keys = ['market', 'derivatives', 'chain'];
                const next =
                  event.key === 'ArrowRight'
                    ? (keys.indexOf(tab) + 1) % 3
                    : event.key === 'ArrowLeft'
                      ? (keys.indexOf(tab) + 2) % 3
                      : -1;
                if (next >= 0) {
                  event.preventDefault();
                  setTab(keys[next]);
                  document.getElementById(`feed-tab-${keys[next]}`)?.focus();
                }
              }}
              onClick={() => setTab(id)}
            >
              {title}
            </button>
          ))}
        </div>
        <div
          id="feed-panel"
          role="tabpanel"
          aria-labelledby={`feed-tab-${tab}`}
          className="table-scroll"
        >
          {tab === 'market' && (
            <>
              <p className="feed-explanation">
                优先展示价格有效且覆盖更完整的同源行情；缺项的其他来源数值单列为补充，不用于拼接收益。时间为该行价格时间，各项时间可展开查看。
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
                  {selected.map((asset) => {
                    const row = selectMarketRow(readings, asset.slug);
                    return (
                      <tr key={asset.id}>
                        <td>
                          <Link href={`/assets/${asset.slug}`}>
                            <AssetIdentity asset={asset} />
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
            </>
          )}
          {tab === 'derivatives' && (
            <>
              <p className="feed-explanation">
                全市场与单场所分别展示。CoinGlass 聚合数据需要 API 权限；Hyperliquid
                免费数据仅覆盖该场所，不代表全市场。
              </p>
              <table>
                <caption className="sr-only">全市场与 Hyperliquid 合约数据</caption>
                <thead>
                  <tr>
                    <th>标的</th>
                    <th>全市场持仓</th>
                    <th>24h 清算</th>
                    <th>Hyperliquid 持仓</th>
                    <th>当前小时资金费率</th>
                    <th>Hyperliquid 24h 量</th>
                  </tr>
                </thead>
                <tbody>
                  {selected.map((asset) => (
                    <tr key={asset.id}>
                      <td>
                        <strong>{asset.symbol}</strong>
                        <small>
                          <a
                            href={`https://www.coinglass.com/currencies/${asset.symbol}`}
                            target="_blank"
                            rel="noreferrer"
                          >
                            CoinGlass ↗
                          </a>
                        </small>
                      </td>
                      <td>
                        <Value reading={find(asset.slug, 'coinglass', 'openInterest')} />
                      </td>
                      <td>
                        <Value reading={find(asset.slug, 'coinglass', 'liquidation24h')} />
                      </td>
                      <td>
                        <Value reading={find(asset.slug, 'hyperliquid', 'openInterest')} />
                      </td>
                      <td>
                        <Value reading={find(asset.slug, 'hyperliquid', 'funding')} />
                      </td>
                      <td>
                        <Value reading={find(asset.slug, 'hyperliquid', 'volume24h')} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="feed-explanation">
                {data?.jobs.find((job) => job.id === 'glass-markets')?.error ??
                  'CoinGlass 权限状态见数据来源。'}{' '}
                清算热力图、ETF 与多空账户比尚未接入。
              </p>
            </>
          )}
          {tab === 'chain' && (
            <>
              <p className="feed-explanation">
                DefiLlama：TVL 与稳定币为当前快照，量费采用最近已结束的 UTC 日期桶。HYPE 费用仅指
                Hyperliquid Perps；TVL 与稳定币对应来源的 Hyperliquid L1 范围。
              </p>
              <table>
                <caption className="sr-only">链上规模与使用数据</caption>
                <thead>
                  <tr>
                    <th>标的</th>
                    <th>链 TVL</th>
                    <th>美元锚定稳定币</th>
                    <th>DEX 成交额 · 日</th>
                    <th>费用 · 日</th>
                  </tr>
                </thead>
                <tbody>
                  {selected.map((asset) => (
                    <tr key={asset.id}>
                      <td>
                        <strong>{asset.symbol}</strong>
                        {asset.slug === 'btc' && <small>本轮未接入</small>}
                      </td>
                      {['tvl', 'stablecoins', 'dexVolume', 'fees'].map((metric) => (
                        <td key={metric}>
                          <Value reading={find(asset.slug, 'defillama', metric)} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </div>
      </section>
    </>
  );
}
const stateNames: Record<string, string> = {
  queued: '待采集',
  running: '更新中',
  succeeded: '已取得',
  partial: '部分覆盖',
  blocked: '需要权限',
  failed: '更新失败',
  standby: '备用待命',
};
export function SourceStatus({ detailed = false }: { detailed?: boolean }) {
  const { data } = useData();
  return (
    <section className="panel source-panel">
      <div className="section-heading">
        <div>
          <h2>数据来源</h2>
          <p>免费优先，按核心标的筛选；来源失败不影响其他数据更新。</p>
        </div>
        <Link className="text-link" href="/settings/data">
          接入配置 →
        </Link>
      </div>
      <div className="source-grid">
        {sources.map((source) => {
          const jobs = data?.jobs.filter((job) => job.source === source.id) ?? [];
          const available =
            data?.values.filter(
              (value) => value.source === source.id && value.value !== null && !value.stale,
            ).length ?? 0;
          const errors = [...new Set(jobs.flatMap((job) => (job.error ? [job.error] : [])))];
          return (
            <article className="source-card" key={source.id}>
              <div className="section-heading">
                <a href={source.url} target="_blank" rel="noreferrer">
                  <strong>{source.name} ↗</strong>
                </a>
                <span className="badge">
                  {available
                    ? `${available} 项在有效期`
                    : jobs.every((job) => job.state === 'standby') && jobs.length
                      ? '备用待命'
                      : '尚无有效值'}
                </span>
              </div>
              <p>{source.description}</p>
              {errors.map((error) => (
                <p className="source-error" key={error}>
                  {error}
                </p>
              ))}
              {detailed &&
                jobs.map((job) => (
                  <div className="job-row" key={job.id}>
                    <code>{job.id}</code>
                    <span>{stateNames[job.state] ?? job.state}</span>
                    <small>
                      尝试 {dateLabel(job.last_attempt)} · 下次 {dateLabel(job.next_run)}
                    </small>
                  </div>
                ))}
            </article>
          );
        })}
      </div>
    </section>
  );
}
