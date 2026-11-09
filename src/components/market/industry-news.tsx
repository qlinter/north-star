'use client';
import { useEffect, useState } from 'react';
import { newsFeeds, newsTopics } from '../../config/news-feeds';
import { NewsResponse } from '../../shared/industry-news';
import { useNewsReading } from './news-reading';

const time = (at: string) =>
  new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(at));
export function IndustryNews({
  children,
  excludedUrls,
}: {
  children: React.ReactNode;
  excludedUrls: string[];
}) {
  const [data, setData] = useState<NewsResponse | null>(null);
  const [displayed, setDisplayed] = useState<NewsResponse | null>(null);
  const reading = useNewsReading();
  const { topic, source } = reading;
  const [error, setError] = useState(false),
    [limit, setLimit] = useState(8);
  useEffect(() => {
    let stopped = false,
      generation = 0,
      timer: ReturnType<typeof setTimeout> | undefined,
      controller: AbortController | undefined;
    const load = async () => {
      clearTimeout(timer);
      controller?.abort();
      const current = ++generation;
      if (document.hidden) return;
      controller = new AbortController();
      let delay = 300000;
      try {
        const response = await fetch('/api/news', { cache: 'no-store', signal: controller.signal });
        if (!response.ok) throw new Error('News unavailable');
        const next = NewsResponse.parse(await response.json());
        if (stopped || current !== generation) return;
        setData(next);
        setDisplayed((previous) => (previous?.items.length ? previous : next));
        setError(false);
        if (next.updating) delay = 2000;
      } catch {
        if (stopped || current !== generation) return;
        setError(true);
        delay = 30000;
      } finally {
        if (!stopped && current === generation && !document.hidden) timer = setTimeout(load, delay);
      }
    };
    const visibility = () => {
      void load();
    };
    void load();
    document.addEventListener('visibilitychange', visibility);
    return () => {
      stopped = true;
      generation++;
      clearTimeout(timer);
      controller?.abort();
      document.removeEventListener('visibilitychange', visibility);
    };
  }, []);
  const matches = (item: NewsResponse['items'][number]) =>
      (topic === 'all' || item.topic === topic) && (source === 'all' || item.source === source),
    inWindow = (item: NewsResponse['items'][number]) =>
      Date.parse(item.published_at) >=
        Date.parse(data?.as_of ?? displayed?.as_of ?? '1970-01-01') - 7 * 86400000 &&
      !excludedUrls.includes(item.url);
  const items = (displayed?.items ?? []).filter(inWindow);
  const visible = items.filter(matches);
  const incoming = (data?.items ?? []).filter(
    (item) => inWindow(item) && matches(item) && !items.some((row) => row.url === item.url),
  ).length;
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
      aria-labelledby="research-news-title"
    >
      <header className="module-heading">
        <h2 id="research-news-title">加密行业新闻</h2>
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
            <span className="sr-only">新闻主题</span>
            <select
              aria-label="新闻主题"
              value={topic}
              onChange={(event) => {
                reading.filter({ topic: event.target.value });
                setLimit(8);
              }}
            >
              {Object.entries(newsTopics).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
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
                setLimit(8);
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
          <button
            type="button"
            className="news-more news-incoming"
            onClick={() => setDisplayed(data)}
          >
            查看 {incoming} 条新内容
          </button>
        )}
        {status && (
          <p className="news-status" role="status">
            {status}
          </p>
        )}
        {!visible.length && data && !data.updating && (
          <p>{items.length ? '当前筛选下暂无新闻。' : '暂未取得有效日期内的新闻，请稍后查看。'}</p>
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
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => reading.markRead(item.url)}
                  onAuxClick={(event) => {
                    if (event.button === 1) reading.markRead(item.url);
                  }}
                >
                  {item.title} <span aria-hidden="true">↗</span>
                  <span className="sr-only">（在新标签页打开）</span>
                </a>
              </div>
            </li>
          ))}
        </ul>
        {visible.length > limit && (
          <button
            type="button"
            className="news-more"
            onClick={() => setLimit((value) => value + 8)}
          >
            再看 {Math.min(8, visible.length - limit)} 条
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
        <details className="curated-news">
          <summary>研究精选</summary>
          {children}
        </details>
      </div>
    </section>
  );
}
