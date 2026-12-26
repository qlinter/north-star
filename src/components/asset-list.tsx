'use client';
import Link from 'next/link';
import { commonPriceSource, dateLabel } from './market/format';
import { useState } from 'react';
import { AssetIdentity, PageHeading } from './ui';
import { useAssetOrder } from './asset-order/use-order';
import { useAssetDrag } from './asset-order/use-drag';
import { AssetOrderFeedback } from './asset-order/feedback';
import { Icon } from './icon';
import { useLibrary } from './guide/library';
import { DirectoryPrices, hasTrend, useQuotes, priceSource } from './directory-prices';
import { recentObservations } from '../shared/recent-observations';
import { eventStatusLabels } from '../shared/asset-events';
import { useClock } from './use-clock';

export function AssetList() {
  const { order, move, saved, message, orderedAssets } = useAssetOrder();
  const sorting = useAssetDrag(order, move);
  const [list, setList] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const { items, progress } = useLibrary();
  const now = useClock(0, 1000);
  const { data, failed } = useQuotes(now);
  const showTrend = !list && !!data?.quotes.some(hasTrend);
  const trendHint = !list && !showTrend && data?.quotes.some((q) => q.price);

  const sharedPrice = commonPriceSource(data?.quotes.map((q) => q.price) ?? []);
  const { events } = recentObservations(new Date(now));
  return (
    <>
      <div className="section-bar">
        <PageHeading
          title="标的目录"
          description={orderedAssets.length + ' 个标的 · ' + items.length + ' 项指标'}
        />
        <div className="directory-actions">
          <div className="segmented">
            <button aria-pressed={!list} onClick={() => setList(false)}>
              <Icon name="grid" size={15} />
              卡片
            </button>
            <button aria-pressed={list} onClick={() => setList(true)}>
              <Icon name="list" size={15} />
              列表
            </button>
          </div>
          <div className="compare-bar">
            {selected.length >= 2 ? (
              <Link className="compare-link" href={'/topics?assets=' + selected.join(',')}>
                对比研究 <Icon name="arrow" size={15} />
              </Link>
            ) : (
              <button
                className="compare-link"
                disabled
                title="勾选至少两个标的即可对比"
                aria-label="对比研究，至少选择两个标的"
              >
                对比研究
              </button>
            )}
          </div>
        </div>
      </div>
      {(failed || sharedPrice || trendHint || !data || selected.length > 0) && (
        <div className="directory-meta" role="status">
          {(sharedPrice || !data) && (
            <span>{sharedPrice ?? (data === null ? '本地行情暂不可读' : '读取行情…')}</span>
          )}
          {failed && data && <span role="status">行情读取中断 · 仅显示有效期内的缓存</span>}
          {trendHint && <span>7 日走势记录不足</span>}
          {!!selected.length && (
            <div className="selection">
              <span>
                {selected.length === 1
                  ? '再选 1 个标的即可对比'
                  : selected.map((s) => s.toUpperCase()).join(' · ')}
              </span>
              <button className="clear-selection" onClick={() => setSelected([])}>
                清空
              </button>
            </div>
          )}
        </div>
      )}
      {!list && data && (
        <details className="sampling-help">
          <summary>7 日走势如何采样？</summary>
          <p>
            7d 涨跌由行情来源提供。走势图按同一来源的本机记录绘制，每 6
            小时取一个区间，缺段不连线。工作台未运行、采集失败或来源切换都可能留下空白。最近观测按北京时间显示。
          </p>
        </details>
      )}
      <div className={'asset-grid' + (list ? ' directory-list' : '')} data-asset-sort>
        {list && (
          <div className="directory-labels" aria-hidden="true">
            <span>
              <span>标的</span>
              <span>行情</span>
            </span>
            <span>阅读进度</span>
            <span>近期事件</span>
          </div>
        )}
        {orderedAssets.map((asset) => {
          const { slug } = asset;
          const quote = data?.quotes.find((q) => q.slug === slug);
          const { read, followed, last } = progress[slug];
          const metrics = items.filter((item) => item.slug === slug);
          const resume = metrics.find((m) => m.key === last);
          const event = events.find((e) => e.asset === slug);
          const checked = selected.includes(slug);
          return (
            <article
              className="asset-card"
              data-selected={checked}
              key={slug}
              {...sorting.itemProps(slug)}
            >
              <Link
                className="asset-card-link asset-drag-surface"
                href={'/assets/' + slug}
                {...sorting.surfaceProps(slug)}
              >
                <div className="asset-card-top">
                  <AssetIdentity asset={asset} />
                  <span className="category">{asset.category}</span>
                </div>
                <div className="asset-quote">
                  <DirectoryPrices quote={quote} showTrend={showTrend} />
                  {!list && quote?.coverage && (
                    <small className="sampling-coverage">
                      7 日覆盖 {quote.coverage.filled}/{quote.coverage.total} 段 ·{' '}
                      {quote.coverage.latest
                        ? '最近观测 ' + dateLabel(quote.coverage.latest)
                        : '暂无采样'}
                    </small>
                  )}
                  {!sharedPrice && (
                    <small>
                      {data ? priceSource(quote) : data === null ? '行情不可读' : '读取中…'}
                    </small>
                  )}
                </div>
                <h2>{asset.question}</h2>
              </Link>
              <label className="compare-check" title={checked ? '取消对比' : '加入对比'}>
                <input
                  type="checkbox"
                  checked={checked}
                  aria-label={'选择 ' + asset.symbol + ' 对比'}
                  onChange={() =>
                    setSelected(checked ? selected.filter((s) => s !== slug) : [...selected, slug])
                  }
                />
              </label>
              <div className="card-groups" aria-label={asset.symbol + ' 指标分组'} role="group">
                {asset.groups.map((group, i) => (
                  <Link key={group} href={'/assets/' + slug + '#group-' + (i + 1)}>
                    {group}
                  </Link>
                ))}
              </div>
              <div className="card-progress">
                <div>
                  <span>
                    已读 {read.length}/{metrics.length}
                  </span>
                  <progress
                    max={metrics.length}
                    value={read.length}
                    aria-label={asset.symbol + ' 阅读进度'}
                  />
                  <span>
                    <Icon name="follow" size={14} />
                    关注 {followed.length}
                  </span>
                </div>
                {resume && (
                  <Link href={resume.href} title={resume.title}>
                    续读 · {resume.title}
                  </Link>
                )}
              </div>
              <div className="card-event">
                {event ? (
                  <a
                    data-status={event.status}
                    href={'/assets/' + slug + '#event-' + event.id}
                    title={event.title}
                  >
                    <Icon name="calendar" size={14} />
                    {eventStatusLabels[event.status]} · {event.title}
                  </a>
                ) : list ? (
                  <span aria-label="近期暂无事件">—</span>
                ) : null}
              </div>
            </article>
          );
        })}
      </div>
      <AssetOrderFeedback saved={saved} message={message} sorting={sorting} />
    </>
  );
}
