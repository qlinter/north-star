import 'server-only';
import { createHash } from 'node:crypto';
import type Database from 'better-sqlite3';
import { DAY, historyEnd, isHistoryJob } from '../../config/history.ts';
import type { ReadingValue } from '../../shared/dashboard.ts';
import { decimal, parseExactJson } from './decimal.ts';
import { fetchSourceText, SourceError, type DataKeys } from './adapters.ts';

export function needsHistoryFallback(db: Database.Database, now: string) {
  const end = historyEnd(now);
  const count = db
    .prepare(
      `SELECT count(DISTINCT observed_at) AS n FROM feed_observations
    WHERE binding_id='coingecko:btc:dailyPrice:v1' AND observed_at BETWEEN ? AND ? AND available_at<=?`,
    )
    .get(new Date(end - 364 * DAY).toISOString(), new Date(end).toISOString(), now) as {
    n: number;
  };
  return count.n < 365;
}

export function parseHistory(job: string, raw: string, now: string): ReadingValue[] {
  const input = parseExactJson(raw);
  const end = historyEnd(now),
    start = end - 364 * DAY;
  const readings = new Map<string, ReadingValue>();
  function emit(binding: string, timestamp: unknown, value: unknown, candle = false) {
    const n = typeof timestamp === 'string' && /^\d+$/.test(timestamp) ? Number(timestamp) : NaN;
    const at = candle ? n * 1000 + DAY : n;
    const number = decimal(value);
    if (
      !Number.isSafeInteger(at) ||
      at % DAY !== 0 ||
      at < start ||
      at > end ||
      number === null ||
      number.startsWith('-') ||
      (number === '0' && !binding.includes('Volume'))
    )
      return;
    const iso = new Date(at).toISOString(),
      key = `${binding}:${iso}`;
    const row = {
      binding_id: binding,
      value: number,
      observed_at: iso,
      source_published_at: null,
      period_start: candle ? new Date(at - DAY).toISOString() : null,
      period_end: candle ? iso : null,
    };
    if (readings.has(key) && readings.get(key)!.value !== number)
      throw new SourceError('failed', '历史响应包含相同日的冲突数值，未写入本批次');
    readings.set(key, row);
  }
  if (job === 'history-cg-btc' && input && typeof input === 'object' && !Array.isArray(input)) {
    const root = input as Record<string, unknown>;
    for (const [field, metric] of [
      ['prices', 'dailyPrice'],
      ['market_caps', 'dailyMarketCap'],
      ['total_volumes', 'dailyVolume24h'],
    ]) {
      const rows = root[field];
      if (!Array.isArray(rows)) continue;
      for (const row of rows)
        if (Array.isArray(row) && row.length === 2)
          emit(`coingecko:btc:${metric}:v1`, row[0], row[1]);
    }
  } else if (job.startsWith('history-cb-btc-') && Array.isArray(input)) {
    const boundary = end - 90 * DAY;
    for (const row of input) {
      if (!Array.isArray(row) || row.length !== 6) continue;
      const candleEnd = Number(row[0]) * 1000 + DAY;
      if (job.endsWith('recent') ? candleEnd <= boundary : candleEnd > boundary) continue;
      emit('coinbase:btc:dailyClose:v1', row[0], row[4], true);
    }
  }
  return [...readings.values()].sort((a, b) => a.observed_at.localeCompare(b.observed_at));
}

export async function fetchHistory(
  job: string,
  keys: DataKeys,
  transport: typeof fetch = fetch,
  now = new Date().toISOString(),
) {
  if (!isHistoryJob(job)) throw new SourceError('failed', '未注册的历史任务');
  const headers: Record<string, string> = { accept: 'application/json' };
  let url: string, expected: number;
  if (job === 'history-cg-btc') {
    url =
      'https://api.coingecko.com/api/v3/coins/bitcoin/market_chart?vs_currency=usd&days=365&interval=daily&precision=full';
    if (keys.gecko) headers['x-cg-demo-api-key'] = keys.gecko;
    expected = 365 * 3;
  } else {
    const end = historyEnd(now);
    const recent = job === 'history-cb-btc-recent';
    expected = recent ? 90 : 275;
    const from = new Date(end - (recent ? 90 : 365) * DAY).toISOString();
    const to = new Date(end - (recent ? 0 : 90) * DAY).toISOString();
    url = `https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=86400&start=${from}&end=${to}`;
  }
  const raw = await fetchSourceText({ url, headers }, transport);
  const readings = parseHistory(job, raw, now);
  if (!readings.length)
    throw new SourceError('failed', '历史来源未返回合格的完整 UTC 日样本；保留缓存并提供原站入口');
  return {
    readings,
    hash: createHash('sha256').update(raw).digest('hex'),
    state: readings.length === expected ? ('succeeded' as const) : ('partial' as const),
    error:
      readings.length === expected
        ? null
        : `历史覆盖 ${readings.length}/${expected} 个观测；缺口不插值`,
  };
}
