'use client';
import { useState } from 'react';
import { feedAssets } from '../../config/market-catalog';
import { mentionsAsset } from '../../shared/news-assets';
import { newsFeeds, newsTopics } from '../../config/news-feeds';
import type { NewsItem } from '../../shared/industry-news';
import type { IndustryFeed } from './use-industry-news';
import { useNewsReading } from './news-reading';
import { dateLabel as time } from './format';
import { ExternalLink } from '../external-link';
import { Icon } from '../icon';

const pageSize = 8;

export function IndustryNews({
  feed,
  children,
}: {
  feed: IndustryFeed;
  children: React.ReactNode;
}) {
  const { data, error, items, pending, insert } = feed;
  const reading = useNewsReading();
  const { topic, source, asset } = reading;
  const [limit, setLimit] = useState(pageSize);
  const matches = (item: NewsItem) =>
    mentionsAsset(item.title, asset) &&
    (topic === 'all' || item.topic === topic) &&
    (source === 'all' || item.source === source);
  const visible = items.filter(matches);
  const incoming = pending.filter(matches).length;
  const latest = data?.sources
    .map((row) => row.succeeded_at)
    .filter((at): at is string => Boolean(at))
    .sort()
    .at(-1);
  const incomplete = data?.sources.some((row) => row.error || !row.succeeded_at);
  const status = error
    ? data
      ? '新闻读取失败，保留已加载内容。'
      : '新闻读取失败，请稍后重试。'
    : !data
      ? '新闻读取中…'
      : data.updating
        ? '新闻更新中…'
        : !data.enabled
          ? '自动更新已暂停。'
          : incomplete
            ? '部分来源暂未更新。'
            : null;
  return (
    <section
      className="panel observation-panel research-news"
      id="research-news"
      tabIndex={-1}
      aria-labelledby="research-news-title"
    >
      <header className="module-heading">
        <h2 id="research-news-title">
          <Icon name="news" size={19} />
          加密行业新闻
        </h2>
        <span className="module-meta" aria-live="polite">
          {data
            ? visible.length > limit
              ? `${limit} / ${visible.length} 条`
              : `${visible.length} 条`
            : ''}
        </span>
      </header>
      <div className="observations-content">
        <div className="news-filters">
          <label>
            <select
              aria-label="新闻标的"
              title="按标题中的标的名称或代号筛选"
              value={reading.asset}
              onChange={(event) => {
                reading.filter({ asset: event.target.value });
                setLimit(pageSize);
              }}
            >
              <option value="all">全部标的</option>
              {feedAssets.map((item) => (
                <option key={item.slug} value={item.slug}>
                  {item.symbol}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="sr-only">新闻主题</span>
            <select
              aria-label="新闻主题"
              value={topic}
              onChange={(event) => {
                reading.filter({ topic: event.target.value });
                setLimit(pageSize);
              }}
            >
              {Object.entries(newsTopics).map(([id, label]) => (
                <option key={id} value={id}>
                  {id === 'all' ? '全部主题' : label}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="sr-only">新闻来源</span>
            <select
              aria-label="新闻来源"
              value={source}
              onChange={(event) => {
                reading.filter({ source: event.target.value });
                setLimit(pageSize);
              }}
            >
              <option value="all">全部来源</option>
              {newsFeeds.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        {incoming > 0 && (
          <button type="button" className="news-more news-incoming" onClick={insert}>
            查看 {incoming} 条新内容
          </button>
        )}
        {status && (
          <p className="news-status" role="status">
            {status}
          </p>
        )}
        {!visible.length && data && !data.updating && (
          <p>{items.length ? '当前筛选下暂无新闻。' : '近 7 天暂无新闻。'}</p>
        )}
        <ul className="industry-list">
          {visible.slice(0, limit).map((item) => (
            <li
              key={item.url}
              className={reading.read.includes(item.url) ? 'news-read' : undefined}
            >
              <div className="observation-meta">
                <span>{newsTopics[item.topic]}</span>
                <span>{newsFeeds.find((row) => row.id === item.source)!.name}</span>
                <time dateTime={item.published_at}>{time(item.published_at)}</time>
              </div>
              <div className="observation-title">
                <ExternalLink
                  href={item.url}
                  onClick={() => reading.markRead(item.url)}
                  onAuxClick={(event) => {
                    if (event.button === 1) reading.markRead(item.url);
                  }}
                >
                  {item.title}
                </ExternalLink>
              </div>
            </li>
          ))}
        </ul>
        {visible.length > limit && (
          <button
            type="button"
            className="news-more"
            onClick={() => setLimit((value) => value + pageSize)}
          >
            再看 {Math.min(pageSize, visible.length - limit)} 条
          </button>
        )}
        <details className="news-source-status">
          <summary>
            来源状态
            {latest && (
              <span className="news-checked">
                读取{' '}
                <time dateTime={latest} title="上次成功读取">
                  {time(latest)}
                </time>
              </span>
            )}
          </summary>
          {newsFeeds.map((feed) => {
            const state = data?.sources.find((row) => row.id === feed.id);
            return (
              <p key={feed.id}>
                {feed.name} ·{' '}
                {state?.error === 'rate_limited'
                  ? '限流等待'
                  : state?.error
                    ? '读取失败'
                    : state?.succeeded_at
                      ? '最近检查成功'
                      : '等待检查'}
                {state?.next_attempt_at ? ` · 下次 ${time(state.next_attempt_at)}` : ''}
              </p>
            );
          })}
          {data?.persistence === 'session' && <p>本地新闻缓存未能保存，当前仅在本次运行暂存。</p>}
        </details>
        {children && (
          <details className="curated-news">
            <summary>研究精选</summary>
            {children}
          </details>
        )}
      </div>
    </section>
  );
}
