import { dayMs } from './calendar.ts';
import { z } from 'zod';
import { newsFeeds, type NewsTopic, type NewsSourceId } from '../config/news-feeds.ts';
import { Timestamp } from './contracts/primitives.ts';

function trustedNewsLink(value: string, sourceId: NewsSourceId) {
  try {
    const url = new URL(value);
    const feed = newsFeeds.find((source) => source.id === sourceId);
    return feed &&
      url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      !url.port &&
      (feed.hosts as readonly string[]).includes(url.hostname)
      ? { url, feed }
      : null;
  } catch {
    return null;
  }
}

export function canonicalNewsUrl(value: string, source: NewsSourceId) {
  const link = trustedNewsLink(value.trim(), source);
  if (!link) return null;
  const { url, feed } = link;
  url.hostname = feed.hosts[0];
  url.hash = '';
  for (const key of [...url.searchParams.keys()])
    if (/^utm_|^ref$|^source$/i.test(key)) url.searchParams.delete(key);
  if (url.pathname !== '/') url.pathname = url.pathname.replace(/\/+$/, '');
  return url.href;
}

export const NewsItem = z
  .strictObject({
    source: z.enum(newsFeeds.map((source) => source.id)),
    title: z.string().min(1).max(300),
    url: z.url().max(2048),
    published_at: Timestamp,
    topic: z.enum(['market', 'regulation', 'security', 'technology', 'industry']),
  })
  .refine((item) => Boolean(trustedNewsLink(item.url, item.source)));
export type NewsItem = z.infer<typeof NewsItem>;
export const NewsSourceState = z
  .strictObject({
    id: z.enum(newsFeeds.map((source) => source.id)),
    attempted_at: Timestamp.nullable(),
    succeeded_at: Timestamp.nullable(),
    next_attempt_at: Timestamp.nullable(),
    error: z.enum(['request_failed', 'rate_limited', 'invalid_feed']).nullable(),
    etag: z.string().max(512).nullable(),
    modified: z.string().max(200).nullable(),
    items: z.array(NewsItem).max(50),
  })
  .refine((row) => row.items.every((item) => item.source === row.id));
export type NewsSourceState = z.infer<typeof NewsSourceState>;
export const NewsResponse = z.strictObject({
  as_of: Timestamp,
  enabled: z.boolean(),
  updating: z.boolean(),
  persistence: z.enum(['saved', 'session']),
  sources: z
    .array(
      z.strictObject({
        id: NewsSourceState.shape.id,
        attempted_at: NewsSourceState.shape.attempted_at,
        succeeded_at: NewsSourceState.shape.succeeded_at,
        next_attempt_at: NewsSourceState.shape.next_attempt_at,
        error: NewsSourceState.shape.error,
      }),
    )
    .max(newsFeeds.length),
  items: z.array(NewsItem).max(60),
});
export type NewsResponse = z.infer<typeof NewsResponse>;
export const newsIntervalMs = 30 * 60 * 1000;
export const newsWindowMs = 7 * dayMs;
// The summary follows the accepted reading list, not a background update or a filter.
export function newsForReading(
  displayed: NewsResponse | null,
  latest: NewsResponse | null,
  excluded: ReadonlySet<string>,
  now: number,
) {
  const inWindow = (item: NewsItem) =>
    Date.parse(item.published_at) >= now - newsWindowMs && !excluded.has(item.url);
  const items = displayed?.items.filter(inWindow) ?? [];
  const ready =
    displayed && (displayed.items.length || displayed.sources.some((s) => s.succeeded_at));
  const urls = ready ? items.map((item) => item.url) : null;
  const existing = new Set(urls);
  const pending = latest?.items.filter((item) => inWindow(item) && !existing.has(item.url)) ?? [];
  return { items, urls, pending };
}

export function newsTopic(title: string, categories = ''): NewsTopic {
  const text = `${title} ${categories}`;
  if (/hack|exploit|vulnerab|breach|phish|theft|stolen|security|攻击|漏洞|被盗/i.test(text))
    return 'security';
  if (/regulat|\bsec\b|\bcftc\b|lawsuit|legislat|court|sanction|senate|监管|法案|法院/i.test(text))
    return 'regulation';
  if (
    /upgrade|mainnet|testnet|protocol|layer.?2|rollup|developer|zk.?proof|技术|升级|测试网/i.test(
      text,
    )
  )
    return 'technology';
  if (
    /price|market|\betf\b|trading|outflow|inflow|liquidat|bitcoin|ether|价格|行情|清算/i.test(text)
  )
    return 'market';
  return 'industry';
}
export function mergeNews(sources: NewsSourceState[], now = new Date()) {
  const seen = new Set<string>(),
    titles = new Set<string>();
  return sources
    .flatMap((source) => source.items)
    .filter(
      (item) =>
        Date.parse(item.published_at) <= now.getTime() &&
        Date.parse(item.published_at) >= now.getTime() - newsWindowMs,
    )
    .sort(
      (a, b) =>
        Date.parse(b.published_at) - Date.parse(a.published_at) || a.url.localeCompare(b.url),
    )
    .filter((item) => {
      const title = item.title.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
      if (seen.has(item.url) || titles.has(title)) return false;
      seen.add(item.url);
      titles.add(title);
      return true;
    })
    .slice(0, 60);
}
