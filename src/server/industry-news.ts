import 'server-only';
import path from 'node:path';
import { readFile, stat } from 'node:fs/promises';
import { z } from 'zod';
import { newsFeeds } from '../config/news-feeds.ts';
import {
  NewsSourceState,
  NewsResponse,
  mergeNews,
  newsIntervalMs,
} from '../shared/industry-news.ts';
import { parseNewsRss } from './news-parser.ts';
import { readNewsConfig } from './config.ts';
import { writeJsonAtomic } from '../../scripts/lib/json-file.mjs';
import { configureNetworkProxy } from '../../scripts/network-proxy.mjs';

const Cache = z
  .strictObject({
    format_version: z.literal(1),
    sources: z.array(NewsSourceState).length(newsFeeds.length),
  })
  .refine((value) => new Set(value.sources.map((row) => row.id)).size === newsFeeds.length);
const freshState = (): NewsSourceState[] =>
  newsFeeds.map((source) => ({
    id: source.id,
    attempted_at: null,
    succeeded_at: null,
    next_attempt_at: null,
    error: null,
    etag: null,
    modified: null,
    items: [],
  }));
type Options = {
  read: () => Promise<string | null>;
  write: (value: unknown) => Promise<void>;
  transport?: typeof fetch;
  prepare?: () => Promise<void>;
  clock?: () => Date;
  enabled?: boolean;
};
async function limitedBody(response: Response) {
  const reader = response.body?.getReader();
  if (!reader) throw new Error('Invalid RSS');
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const result = await reader.read();
      if (result.done) break;
      size += result.value.byteLength;
      if (size > 1024 * 1024) {
        await reader.cancel();
        throw new Error('Invalid RSS');
      }
      chunks.push(result.value);
    }
    return new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks));
  } finally {
    reader.releaseLock();
  }
}
function retryAt(header: string | null, now: number) {
  const parsed =
    header && /^\d+$/.test(header.trim()) ? now + Number(header) * 1000 : Date.parse(header ?? '');
  return new Date(
    Number.isFinite(parsed) && parsed <= 8640000000000000
      ? Math.max(now + newsIntervalMs, parsed)
      : now + newsIntervalMs,
  ).toISOString();
}
export function createNewsService(options: Options) {
  const clock = options.clock ?? (() => new Date()),
    transport = options.transport ?? fetch;
  let sources = freshState(),
    loading: Promise<void> | null = null,
    initialized = false;
  let pending: Promise<void> | null = null,
    persistence: 'saved' | 'session' = 'saved';
  const initialize = () => {
    if (initialized) return Promise.resolve();
    return (loading ??= (async () => {
      try {
        const raw = await options.read();
        if (raw) {
          if (raw.length > 1024 * 1024) throw new Error('Oversize cache');
          const parsed = Cache.parse(JSON.parse(raw));
          if (
            parsed.sources.some((row) =>
              [row.attempted_at, row.succeeded_at].some(
                (at) => at && Date.parse(at) > clock().getTime() + 60000,
              ),
            )
          )
            throw new Error('Future cache');
          sources = parsed.sources;
        }
      } catch {
        persistence = 'session';
      }
      initialized = true;
    })());
  };
  const update = async () => {
    const now = clock(),
      due = sources.filter(
        (source) => !source.next_attempt_at || Date.parse(source.next_attempt_at) <= now.getTime(),
      );
    const ready = options.prepare ? options.prepare() : Promise.resolve();
    await Promise.all(
      due.map(async (source) => {
        const attempted = now.toISOString();
        let next: NewsSourceState = {
          ...source,
          attempted_at: attempted,
          next_attempt_at: new Date(now.getTime() + newsIntervalMs).toISOString(),
        };
        try {
          await ready;
          const headers: Record<string, string> = {
            Accept: 'application/rss+xml,application/xml,text/xml',
            'User-Agent': 'NorthStar/0.1.5 (local RSS reader)',
          };
          if (source.etag) headers['If-None-Match'] = source.etag;
          if (source.modified) headers['If-Modified-Since'] = source.modified;
          const response = await transport(newsFeeds.find((row) => row.id === source.id)!.url, {
            signal: AbortSignal.timeout(8000),
            redirect: 'manual',
            credentials: 'omit',
            cache: 'no-store',
            headers,
          });
          if (response.status === 429) {
            await response.body?.cancel();
            next = {
              ...next,
              error: 'rate_limited',
              next_attempt_at: retryAt(response.headers.get('retry-after'), now.getTime()),
            };
          } else if (response.status === 304 && source.succeeded_at) {
            await response.body?.cancel();
            next = { ...next, error: null, succeeded_at: attempted };
          } else if (
            response.ok &&
            /(?:xml|rss)/i.test(response.headers.get('content-type') ?? '')
          ) {
            try {
              const items = parseNewsRss(await limitedBody(response), source.id, now);
              next = {
                ...next,
                error: null,
                succeeded_at: attempted,
                items,
                etag: response.headers.get('etag')?.slice(0, 512) ?? null,
                modified: response.headers.get('last-modified')?.slice(0, 200) ?? null,
              };
            } catch {
              next = { ...next, error: 'invalid_feed' };
            }
          } else {
            await response.body?.cancel();
            next = { ...next, error: 'request_failed' };
          }
        } catch {
          next = { ...next, error: 'request_failed' };
        }
        sources = sources.map((row) => (row.id === source.id ? next : row));
      }),
    );
    try {
      await options.write({ format_version: 1, sources });
      persistence = 'saved';
    } catch {
      persistence = 'session';
    }
  };
  return {
    async read(): Promise<NewsResponse> {
      await initialize();
      if (
        options.enabled !== false &&
        !pending &&
        sources.some(
          (source) =>
            !source.next_attempt_at || Date.parse(source.next_attempt_at) <= clock().getTime(),
        )
      ) {
        pending = update()
          .catch(() => {
            const at = clock();
            sources = sources.map((source) =>
              source.next_attempt_at && Date.parse(source.next_attempt_at) > at.getTime()
                ? source
                : {
                    ...source,
                    attempted_at: at.toISOString(),
                    next_attempt_at: new Date(at.getTime() + newsIntervalMs).toISOString(),
                    error: 'request_failed',
                  },
            );
            persistence = 'session';
          })
          .finally(() => {
            pending = null;
          });
      }
      return NewsResponse.parse({
        as_of: clock().toISOString(),
        enabled: options.enabled !== false,
        updating: pending !== null,
        persistence,
        sources: sources.map(({ id, attempted_at, succeeded_at, next_attempt_at, error }) => ({
          id,
          attempted_at,
          succeeded_at,
          next_attempt_at,
          error,
        })),
        items: mergeNews(sources, clock()),
      });
    },
    async settled() {
      await pending;
    },
  };
}
type Service = ReturnType<typeof createNewsService>;
const runtime = globalThis as typeof globalThis & {
  northstarNews?: { key: string; service: Service };
  northstarNewsProxy?: Promise<void>;
};
export function newsService() {
  const config = readNewsConfig();
  const key = `${config.dataDirectory}/${config.enabled}`;
  if (runtime.northstarNews?.key === key) return runtime.northstarNews.service;
  const filename = path.join(config.dataDirectory, 'news-cache.v1.json');
  const service = createNewsService({
    enabled: config.enabled,
    read: async () => {
      try {
        if ((await stat(/*turbopackIgnore: true*/ filename)).size > 1024 * 1024)
          throw new Error('Oversize cache');
        return await readFile(/*turbopackIgnore: true*/ filename, 'utf8');
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
        throw error;
      }
    },
    write: (value) => writeJsonAtomic(filename, value),
    prepare: () =>
      (runtime.northstarNewsProxy ??= configureNetworkProxy().catch((error) => {
        runtime.northstarNewsProxy = undefined;
        throw error;
      })),
  });
  runtime.northstarNews = { key, service };
  return service;
}
