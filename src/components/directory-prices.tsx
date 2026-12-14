'use client';
import { useState, useEffect } from 'react';
import type { DirectoryQuotes } from '../shared/directory-quotes';
import { changeClass, formatted, dateLabel } from './market/format';
import { sourceById } from '../config/market-catalog';

type Quote = DirectoryQuotes['quotes'][number];
export function useQuotes() {
  const [data, setData] = useState<DirectoryQuotes | null>();
  useEffect(() => {
    let controller: AbortController | undefined;
    async function read() {
      controller?.abort();
      if (document.hidden) return;
      const request = new AbortController();
      controller = request;
      try {
        const response = await fetch('/api/assets/quotes', {
          signal: request.signal,
          cache: 'no-store',
        });
        const next = response.ok ? await response.json() : null;
        if (!request.signal.aborted) setData(next);
      } catch {
        if (!request.signal.aborted) setData(null);
      }
    }
    void read();
    const timer = setInterval(read, 30000);
    document.addEventListener('visibilitychange', read);
    return () => {
      clearInterval(timer);
      controller?.abort();
      document.removeEventListener('visibilitychange', read);
    };
  }, []);
  return data;
}
export function hasTrend({ points }: Quote) {
  return points.some((p, i) => p && points[i - 1]);
}
function MiniTrend({ points }: { points: Quote['points'] }) {
  const values = points.filter((p) => p !== null).map((p) => p.y);
  const low = Math.min(...values),
    range = Math.max(...values) - low;
  const path = points
    .map((p, i) =>
      !p
        ? ''
        : (points[i - 1] ? 'L' : 'M') +
          p.x * 106 +
          ' ' +
          (range ? 31 - (28 * (p.y - low)) / range : 17),
    )
    .join(' ');
  return (
    <svg
      viewBox="0 0 106 34"
      width="106"
      height="34"
      role="img"
      aria-label="近 7 日同源价格走势，缺失时段留空"
    >
      <path
        d={path}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}
export function DirectoryPrices({ quote, showTrend }: { quote?: Quote; showTrend: boolean }) {
  const { price, day, week, points } = quote ?? {};
  return (
    <div className="directory-prices">
      <div>
        <strong>{price ? formatted(price) : '—'}</strong>
        <div>
          {[day, week].map((v, i) => (
            <span key={i} title={v ? sourceById.get(v.source)?.name : undefined}>
              {i ? '7d' : '24h'} <b className={changeClass(v?.value)}>{v ? formatted(v) : '—'}</b>
            </span>
          ))}
        </div>
      </div>
      {showTrend &&
        quote &&
        price &&
        points &&
        (hasTrend(quote) ? <MiniTrend points={points} /> : <small>7 日记录不足</small>)}
    </div>
  );
}
export function priceSource(quote?: Quote) {
  const p = quote?.price;
  return p
    ? sourceById.get(p.source)?.name + ' · ' + dateLabel(p.source_published_at ?? p.observed_at)
    : '暂无有效价格';
}
