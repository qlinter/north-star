import test from 'node:test';
import assert from 'node:assert/strict';
import { createNewsService } from '../src/server/industry-news.ts';
import { canonicalNewsUrl, parseNewsRss } from '../src/server/news-parser.ts';
import {
  NewsItem,
  mergeNews,
  newsIntervalMs,
  newsForReading,
  newsWindowMs,
} from '../src/shared/industry-news.ts';
import { validLocalRead } from '../src/server/data/request-guard.ts';
import { readNewsConfig } from '../src/server/config.ts';

const at = Date.parse('2026-10-28T06:00:00Z'),
  now = new Date(at);
const published = new Date(at - 3600000).toUTCString();
const rss = (
  title = 'Bitcoin ETF market updates',
  url = 'https://cointelegraph.com/news/example',
  date = published,
) =>
  `<rss version="2.0"><channel><item><title><![CDATA[${title}]]></title><link>${url}</link><pubDate>${date}</pubDate></item></channel></rss>`;
const response = (source = 'cointelegraph', title = 'Bitcoin ETF market updates') =>
  new Response(
    rss(
      title,
      source === 'cointelegraph'
        ? 'https://cointelegraph.com/news/example'
        : 'https://www.coindesk.com/markets/example',
    ),
    { headers: { 'Content-Type': 'application/rss+xml', etag: '"v1"' } },
  );
const item = (
  source = 'cointelegraph',
  title = 'Bitcoin ETF market updates',
  when = at - 3600000,
) => ({
  source,
  title,
  url:
    source === 'cointelegraph'
      ? 'https://cointelegraph.com/news/example'
      : 'https://www.coindesk.com/markets/example',
  published_at: new Date(when).toISOString(),
  topic: 'market',
});
const states = () =>
  ['cointelegraph', 'coindesk'].map((id) => ({
    id,
    attempted_at: new Date(at - 60000).toISOString(),
    succeeded_at: new Date(at - 60000).toISOString(),
    next_attempt_at: new Date(at - 1).toISOString(),
    error: null,
    etag: '"old"',
    modified: null,
    items: [item(id, id + ' original report')],
  }));

test('RSS reads safe plain headlines with real dates, classifies topics and skips ads, old, future and foreign links', () => {
  const good = rss('SEC court ruling and crypto regulation').match(/<item>[\s\S]*<\/item>/)[0];
  const other = [
    rss('sponsored announcement'),
    rss('future', 'https://cointelegraph.com/news/future', new Date(at + 60000).toUTCString()),
    rss('old', 'https://cointelegraph.com/news/old', new Date(at - 8 * 86400000).toUTCString()),
    rss('foreign', 'https://evil.test/a'),
  ].map((xml) => xml.match(/<item>[\s\S]*<\/item>/)[0]);
  const parsed = parseNewsRss(
    `<rss><channel>${good}${other.join('')}</channel></rss>`,
    'cointelegraph',
    now,
  );
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].topic, 'regulation');
  assert.equal(parsed[0].published_at, new Date(at - 3600000).toISOString());
  assert.equal(
    parseNewsRss(rss('<img src=x onerror=alert(1)>Hack exploit reported'), 'cointelegraph', now)[0]
      .title,
    'Hack exploit reported',
  );
  assert.equal(
    parseNewsRss(rss('Protocol upgrade on mainnet'), 'cointelegraph', now)[0].topic,
    'technology',
  );
  assert.equal(
    parseNewsRss(rss('Company acquires exchange'), 'cointelegraph', now)[0].topic,
    'industry',
  );
});
test('RSS rejects malformed XML, DTD, deep or oversized input and entries without unambiguous dates', () => {
  for (const xml of [
    '<html>login</html>',
    '<rss><channel>',
    '<!DOCTYPE rss [<!ENTITY x "boom">]>' + rss(),
    '<rss><channel>' + '<x>'.repeat(34) + '</x>'.repeat(34) + '</channel></rss>',
    ' '.repeat(1024 * 1024 + 1),
    rss('undated', 'https://cointelegraph.com/news/x', '2026-10-28'),
  ])
    assert.throws(() => parseNewsRss(xml, 'cointelegraph', now));
  assert.deepEqual(parseNewsRss('<rss><channel></channel></rss>', 'cointelegraph', now), []);
});
test('canonical URLs strip tracking while ownership, credentials, ports and unsafe schemes stay rejected', () => {
  assert.equal(
    canonicalNewsUrl(
      'https://www.cointelegraph.com/news/a/?utm_source=x&ref=y#top',
      'cointelegraph',
    ),
    'https://cointelegraph.com/news/a',
  );
  for (const url of [
    'javascript:alert(1)',
    'http://cointelegraph.com/news/a',
    'https://cointelegraph.com.evil.test/x',
    'https://user:secret@cointelegraph.com/x',
    'https://cointelegraph.com:3000/x',
    'https://127.0.0.1/x',
  ])
    assert.equal(canonicalNewsUrl(url, 'cointelegraph'), null);
  assert.equal(NewsItem.safeParse({ ...item('coindesk'), source: 'cointelegraph' }).success, false);
  assert.equal(NewsItem.safeParse({ ...item(), url: 'not a URL' }).success, false);
});
test('combined news deduplicates normalized titles and URLs without moving source publication times', () => {
  const input = states();
  input[0].items = [
    item('cointelegraph', 'Same headline!'),
    item('cointelegraph', 'Future', at + 1),
  ];
  input[1].items = [
    item('coindesk', 'same headline'),
    { ...item('coindesk', 'Old'), published_at: new Date(at - 8 * 86400000).toISOString() },
  ];
  assert.equal(mergeNews(input, now).length, 1);
  assert.equal(mergeNews(input, now)[0].published_at, new Date(at - 3600000).toISOString());
});
test('summary and reading list exclude curated links and expired items until updates are inserted', () => {
  const shown = item('cointelegraph', 'Shown', at - newsWindowMs);
  const next = item('coindesk', 'New');
  const expired = {
    ...shown,
    url: 'https://cointelegraph.com/news/expired',
    published_at: new Date(at - newsWindowMs - 1).toISOString(),
  };
  const curated = { ...next, url: 'https://www.coindesk.com/news/curated' };
  const excluded = new Set([curated.url]);
  const displayed = { items: [shown, expired, curated], sources: states() };
  const latest = { items: [next, shown, curated, expired], sources: states() };
  assert.deepEqual(newsForReading(displayed, latest, excluded, at), {
    items: [shown],
    urls: [shown.url],
    pending: [next],
  });
  assert.deepEqual(newsForReading(latest, latest, excluded, at), {
    items: [next, shown],
    urls: [next.url, shown.url],
    pending: [],
  });
});
test('a failed first read keeps the prior news baseline while a verified empty feed clears it', () => {
  const empty = { items: [], sources: [] };
  assert.equal(newsForReading(empty, empty, new Set(), at).urls, null);
  assert.deepEqual(newsForReading({ ...empty, sources: states() }, empty, new Set(), at).urls, []);
});

test('service deduplicates concurrent updates, persists cache and revalidates with ETag after its cadence', async () => {
  let current = at,
    saved = null,
    calls = 0,
    release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const headers = [];
  const service = createNewsService({
    clock: () => new Date(current),
    read: async () => null,
    write: async (value) => {
      saved = JSON.stringify(value);
    },
    transport: async (url, options) => {
      calls++;
      headers.push(options.headers);
      await gate;
      return current === at
        ? response(
            url.includes('coindesk') ? 'coindesk' : 'cointelegraph',
            url.includes('coindesk') ? 'Exchange acquisition' : 'Bitcoin ETF',
          )
        : new Response(null, { status: 304 });
    },
  });
  const first = await Promise.all([service.read(), service.read(), service.read()]);
  assert.ok(first.every((value) => value.updating));
  assert.equal(calls, 2);
  release();
  await service.settled();
  assert.equal((await service.read()).items.length, 2);
  assert.equal(calls, 2);
  const original = (await service.read()).items.map((row) => row.published_at);
  current += newsIntervalMs;
  await service.read();
  await service.settled();
  assert.equal(calls, 4);
  assert.ok(headers.slice(2).every((value) => value['If-None-Match'] === '"v1"'));
  assert.deepEqual(
    (await service.read()).items.map((row) => row.published_at),
    original,
  );
  const reopened = createNewsService({
    clock: () => new Date(current),
    read: async () => saved,
    write: async () => {},
    transport: () => {
      throw new Error('must use persisted cache');
    },
  });
  assert.equal((await reopened.read()).updating, false);
  assert.equal((await reopened.read()).items.length, 2);
});
test('failure and Retry-After retain cached stories and cannot be bypassed by repeated reads', async () => {
  let current = at,
    calls = 0;
  const service = createNewsService({
    clock: () => new Date(current),
    read: async () => JSON.stringify({ format_version: 1, sources: states() }),
    write: async () => {},
    transport: async (url) => {
      calls++;
      if (url.includes('coindesk'))
        return new Response(null, { status: 429, headers: { 'Retry-After': '3600' } });
      throw new Error('PRIVATE_REQUEST_DETAILS');
    },
  });
  await service.read();
  await service.settled();
  const failed = await service.read();
  assert.equal(failed.items.length, 2);
  assert.equal(failed.sources[1].error, 'rate_limited');
  assert.equal(failed.sources[1].next_attempt_at, new Date(at + 3600000).toISOString());
  assert.ok(!JSON.stringify(failed).includes('PRIVATE_REQUEST_DETAILS'));
  assert.ok(!JSON.stringify(failed).includes('etag'));
  await service.read();
  assert.equal(calls, 2);
  current += newsIntervalMs;
  await service.read();
  await service.settled();
  assert.equal(calls, 3, 'limited source remains deferred');
});
test('bad or future cache recovers clearly and failed persistence keeps the new session data', async () => {
  for (const raw of [
    '{',
    ' '.repeat(1024 * 1024 + 1),
    JSON.stringify({
      format_version: 1,
      sources: states().map((row) => ({
        ...row,
        succeeded_at: new Date(at + 120000).toISOString(),
      })),
    }),
  ]) {
    const service = createNewsService({
      clock: () => now,
      read: async () => raw,
      write: async () => {
        throw new Error('readonly');
      },
      transport: async (url) => response(url.includes('coindesk') ? 'coindesk' : 'cointelegraph'),
    });
    await service.read();
    await service.settled();
    const data = await service.read();
    assert.equal(data.persistence, 'session');
    assert.ok(data.items.length > 0);
  }
});
test('disabled collection reads only persisted news; malformed responses never replace valid old stories', async () => {
  const stored = JSON.stringify({ format_version: 1, sources: states() });
  let calls = 0;
  const disabled = createNewsService({
    enabled: false,
    clock: () => now,
    read: async () => stored,
    write: async () => {
      throw new Error('no writes');
    },
    transport: () => {
      calls++;
      throw new Error('no requests');
    },
  });
  assert.equal((await disabled.read()).items.length, 2);
  assert.equal(calls, 0);
  const broken = createNewsService({
    clock: () => now,
    read: async () => stored,
    write: async () => {},
    transport: async () =>
      new Response('<rss><channel>', { headers: { 'Content-Type': 'application/xml' } }),
  });
  await broken.read();
  await broken.settled();
  assert.equal((await broken.read()).items.length, 2);
  assert.ok((await broken.read()).sources.every((row) => row.error === 'invalid_feed'));
});
test('news response body is bounded before parsing and non-XML pages are rejected', async () => {
  const service = createNewsService({
    clock: () => now,
    read: async () => null,
    write: async () => {},
    transport: async (url) =>
      url.includes('coindesk')
        ? new Response(' '.repeat(1024 * 1024 + 1), {
            headers: { 'Content-Type': 'application/xml' },
          })
        : new Response('<html>login</html>', { headers: { 'Content-Type': 'text/html' } }),
  });
  await service.read();
  await service.settled();
  const data = await service.read();
  assert.equal(data.items.length, 0);
  assert.equal(data.sources[0].error, 'request_failed');
  assert.equal(data.sources[1].error, 'invalid_feed');
});
test('local read guard rejects foreign origins and hosts; news disablement is independent of storage and market keys', () => {
  assert.equal(validLocalRead(new Request('http://127.0.0.1:3000/api/news')), true);
  for (const headers of [
    { origin: 'https://evil.test' },
    { host: 'evil.test' },
    { host: '%invalid' },
    { 'sec-fetch-site': 'cross-site' },
  ])
    assert.equal(validLocalRead(new Request('http://127.0.0.1:3000/api/news', { headers })), false);
  assert.equal(validLocalRead(new Request('https://evil.test/api/news')), false);
  assert.equal(readNewsConfig({ NORTHSTAR_DISABLE_NEWS: '1' }).enabled, false);
  assert.equal(readNewsConfig({ NORTHSTAR_DISABLE_WORKER: '1' }).enabled, false);
  assert.equal(readNewsConfig({}).enabled, true);
});
