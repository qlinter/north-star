'use client';
import { MarketSummary, type OverviewData } from './market-summary';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { sourceById } from '../../config/market-catalog';
import type { FeedJob } from '../../shared/dashboard';
import {
  freshMarketValue,
  hasFreshMarketCell,
  overviewColumns,
  selectMarketRows,
  freshReading,
  compareMarketNumbers,
  summarizeMarketSources,
  type MarketCell,
} from '../../shared/market-policy';
import { useData } from './data-provider';
import { AssetIdentity, PageHeading } from '../ui';
import { Icon } from '../icon';
import { Value } from './feed-value';
import { dateLabel, sameDisplayMinute, commonPriceSource } from './format';
import { RefreshControl } from './refresh-control';
import { useAssetOrder } from '../asset-order/use-order';
import { useAssetDrag } from '../asset-order/use-drag';
import { AssetOrderFeedback } from '../asset-order/feedback';
import { MarketChanges, VisitChangeValue } from './market-changes';
import { useVisitComparison, type VisitChangeCell } from './use-visit-comparison';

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
export function MarketBoard(props: OverviewData) {
  const { data, starting, error } = useData();
  const { now } = props;
  const selected = useMemo(() => selectMarketRows(data?.values ?? []), [data]);
  const comparison = useVisitComparison(data, starting, selected);
  const [compact, setCompact] = useState(false);
  type Column = (typeof overviewColumns)[number];
  const [sort, setSort] = useState<{ metric: Column; ascending: boolean } | null>(null);
  const headers: Record<Column, string> = {
    price: '价格 / USD',
    change24h: '24h 涨跌',
    change7d: '7d 涨跌',
    marketCap: '市值',
    circulating: '流通量',
    volume24h: '24h 成交额',
  };
  const { order, move, saved, message, orderedAssets } = useAssetOrder();
  const sorting = useAssetDrag(order, move);
  const rows = orderedAssets.map((asset) => ({
    asset,
    row: selected.get(asset.slug)!,
    changes: comparison.rows.find((item) => item.asset === asset.slug)?.cells ?? [],
  }));
  if (sort) {
    const index = overviewColumns.indexOf(sort.metric);
    rows.sort((left, right) =>
      compareMarketNumbers(
        freshReading(left.row.cells[index])?.value,
        freshReading(right.row.cells[index])?.value,
        sort.ascending,
      ),
    );
  }
  const gaps = rows
    .flatMap(({ row }) => row.cells)
    .filter((cell) => !hasFreshMarketCell(cell)).length;
  const assetsWithPrice = rows.filter(({ row }) =>
    row.cells.some((cell) => cell.metric === 'price' && hasFreshMarketCell(cell)),
  ).length;
  const sharedPrice = commonPriceSource(rows.map(({ row }) => freshReading(row.cells[0])));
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
        <PageHeading
          title="市场总览"
          description={
            <>
              <time dateTime={props.observations.asOf}>{props.observations.asOf}</time> · 北京时间
            </>
          }
        />
        <div className="overview-toolbar">
          <RefreshControl />
        </div>
      </div>
      <MarketSummary {...props} rows={selected} comparison={comparison} />
      <section
        id="quotes"
        tabIndex={-1}
        className={compact ? 'panel feed-panel compact-quotes' : 'panel feed-panel'}
        aria-label="行情数据"
      >
        <div className="market-panel-heading">
          <div className="market-panel-title">
            <h2>
              <Icon name="chart" />
              标的行情
            </h2>
            <span
              className="market-coverage"
              aria-live="polite"
              data-complete={assetsWithPrice === rows.length}
            >
              {data ? `${assetsWithPrice} / ${rows.length} 报价有效` : '暂无行情'}
            </span>
          </div>
          <div className="quote-actions">
            {sort && (
              <button type="button" onClick={() => setSort(null)}>
                恢复自定义顺序
              </button>
            )}
            <button type="button" aria-pressed={compact} onClick={() => setCompact(!compact)}>
              <Icon name="rows" size={15} />
              {compact ? '标准行距' : '紧凑行距'}
            </button>
          </div>
        </div>
        {data && (
          <div className="quote-summary">
            <span>
              读取 <time dateTime={data.as_of}>{dateLabel(data.as_of)}</time>
              {now - Date.parse(data.as_of) >= 60000 &&
                ' · ' + Math.floor((now - Date.parse(data.as_of)) / 60000) + ' 分钟前'}
            </span>
            {sharedPrice && <span>价格来源 {sharedPrice}</span>}
            {error && <span>连接中断，按来源时间判断有效期</span>}
            {!starting && gaps > 0 && <span className="quote-gaps">{gaps} 项缺口</span>}
            {data.worker_disabled && !error && <span>自动更新已暂停</span>}
          </div>
        )}
        {!starting && gaps >= (rows.length * overviewColumns.length) / 2 && (
          <p className="gap-hint">
            {!data || error
              ? '本机行情读取中断。'
              : data.worker_disabled
                ? '自动更新已暂停。'
                : !data.worker_online
                  ? '采集进程尚未就绪。'
                  : data.jobs.some((j) => j.error)
                    ? '部分来源最近采集异常。'
                    : '部分指标尚无记录或已过有效期。'}{' '}
            旧值仅供参考。{' '}
            <Link href="/settings#sources" prefetch={false}>
              检查来源 →
            </Link>
          </p>
        )}
        <div
          className="table-scroll"
          tabIndex={0}
          role="region"
          aria-label="标的行情表格，可横向滚动"
        >
          <table className="market-quotes-table">
            <caption className="sr-only">标的最新聚合行情</caption>
            <colgroup>
              <col className="market-col-asset" />
              {overviewColumns.map((metric) => (
                <col key={metric} className="market-col-metric" data-column={metric} />
              ))}
            </colgroup>
            <thead>
              <tr>
                <th scope="col">
                  标的
                  <span className="table-hint" aria-hidden="true">
                    {' '}
                    ↔
                  </span>
                </th>
                {overviewColumns.map((metric) => (
                  <th
                    key={metric}
                    scope="col"
                    aria-sort={
                      sort?.metric === metric
                        ? sort.ascending
                          ? 'ascending'
                          : 'descending'
                        : 'none'
                    }
                  >
                    <button
                      className="quote-sort"
                      type="button"
                      title={
                        metric === 'circulating' ? '已进入市场流通的代币数量' : headers[metric]
                      }
                      onClick={() =>
                        setSort({ metric, ascending: sort?.metric === metric && !sort.ascending })
                      }
                    >
                      {headers[metric]}
                      <span aria-hidden="true">
                        {sort?.metric === metric ? (sort.ascending ? ' ↑' : ' ↓') : ' ↕'}
                      </span>
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody data-asset-sort>
              {rows.map(({ asset, row, changes }) => {
                const price = freshReading(row.cells[0]);
                return (
                  <tr key={asset.id} {...(sort ? {} : sorting.itemProps(asset.slug))}>
                    <td>
                      <Link
                        className="market-asset-order asset-drag-surface"
                        href={`/assets/${asset.slug}`}
                        {...(sort ? {} : sorting.surfaceProps(asset.slug))}
                      >
                        <AssetIdentity asset={asset} />
                      </Link>
                      {price && !sharedPrice && (
                        <small className="market-row-note">
                          {sourceById.get(price.source)?.name} ·{' '}
                          {dateLabel(price.source_published_at ?? null)}
                        </small>
                      )}
                      {!starting && (
                        <MarketGaps
                          cells={row.cells}
                          jobs={data?.jobs ?? []}
                          online={!error && !data?.worker_disabled && data?.worker_online === true}
                        />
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
        <MarketChanges comparison={comparison} order={rows.map(({ asset }) => asset.slug)} />
        <div
          className="market-provenance"
          hidden={
            !!sharedPrice &&
            sources.length === 1 &&
            sameDisplayMinute(sources[0].first, sources[0].last) &&
            !sources[0].unknownTime &&
            !sources[0].stale
          }
          aria-label="行情来源与数据时间"
        >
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
