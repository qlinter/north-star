import 'server-only';
import sax from 'sax';
import { newsFeeds, type NewsSourceId } from '../config/news-feeds.ts';
import { NewsItem, newsTopic, newsWindowMs } from '../shared/industry-news.ts';

export function canonicalNewsUrl(value: string, source: NewsSourceId) {
  const config = newsFeeds.find((row) => row.id === source)!;
  try {
    const url = new URL(value.trim());
    if (
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      url.port ||
      !(config.hosts as readonly string[]).includes(url.hostname)
    )
      return null;
    url.hostname = config.hosts[0];
    url.hash = '';
    for (const key of [...url.searchParams.keys()])
      if (/^utm_|^ref$|^source$/i.test(key)) url.searchParams.delete(key);
    if (url.pathname !== '/') url.pathname = url.pathname.replace(/\/+$/, '');
    return url.href;
  } catch {
    return null;
  }
}
const plain = (value: string) =>
  value
    .replace(/<[^>]*>/g, ' ')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
export function parseNewsRss(xml: string, source: NewsSourceId, now = new Date()): NewsItem[] {
  if (Buffer.byteLength(xml) > 1024 * 1024 || /<!DOCTYPE|<!ENTITY/i.test(xml))
    throw new Error('Invalid RSS');
  const options = { trim: false, strictEntities: true };
  const parser = sax.parser(true, options);
  const path: string[] = [];
  let row: Record<string, string> | null = null,
    count = 0,
    valid = 0,
    channel = false;
  const items: NewsItem[] = [];
  parser.onerror = () => {
    throw new Error('Invalid RSS');
  };
  parser.ondoctype = () => {
    throw new Error('Invalid RSS');
  };
  parser.onopentag = (tag) => {
    path.push(tag.name.toLowerCase());
    if (path.length > 32) throw new Error('Invalid RSS');
    if (path.join('/') === 'rss/channel') channel = true;
    if (path.join('/') === 'rss/channel/item') {
      if (++count > 200) throw new Error('Invalid RSS');
      row = Object.create(null) as Record<string, string>;
    }
  };
  const text = (value: string) => {
    if (row && path.length === 4 && ['title', 'link', 'pubdate', 'category'].includes(path[3])) {
      const key = path[3];
      row[key] = ((row[key] ?? '') + value).slice(0, 4096);
    }
  };
  parser.ontext = text;
  parser.oncdata = text;
  parser.onclosetag = () => {
    if (row && path.join('/') === 'rss/channel/item') {
      const title = plain(row.title ?? '').slice(0, 300);
      const url = canonicalNewsUrl(row.link ?? '', source);
      const date = (row.pubdate ?? '').trim();
      const timestamp = /(?:[+-]\d{4}|GMT|UTC)$/i.test(date) ? Date.parse(date) : NaN;
      if (title && url && Number.isFinite(timestamp)) {
        valid++;
        if (
          timestamp <= now.getTime() &&
          timestamp >= now.getTime() - newsWindowMs &&
          !/sponsor|press release|advertorial|paid post|partner content|price prediction|best cryptos? to buy/i.test(
            `${title} ${row.category ?? ''}`,
          )
        ) {
          items.push(
            NewsItem.parse({
              source,
              title,
              url,
              published_at: new Date(timestamp).toISOString(),
              topic: newsTopic(title, row.category),
            }),
          );
        }
      }
      row = null;
    }
    path.pop();
  };
  parser.write(xml).close();
  if (!channel || (count > 0 && valid === 0)) throw new Error('Invalid RSS');
  return items.sort((a, b) => Date.parse(b.published_at) - Date.parse(a.published_at)).slice(0, 50);
}
