import 'server-only';
import { createHash } from 'node:crypto';
import type Database from 'better-sqlite3';
import { coreFields } from '../../config/btc-core.ts';
import type { ReadingValue } from '../../shared/dashboard.ts';
import { decimal, parseExactJson } from './decimal.ts';
import { fetchSourceText, SourceError } from './adapters.ts';

const DAY = 86400000;
export function reserveCoreRequest(db: Database.Database, now = Date.now()) {
  db.transaction(() => {
    const row = db.prepare("SELECT value FROM feed_meta WHERE key='bgeo_request_budget'").get() as
      { value: string } | undefined;
    const times: number[] = (row ? JSON.parse(row.value) : []).filter((t: number) => t > now - DAY);
    if (times.length >= 15 || times.filter((t) => t > now - 3600000).length >= 8) {
      const error = new SourceError(
        'blocked',
        'BGeometrics 免费请求预算已用完；保留旧值，次日再检查。',
      );
      error.sourceBackoffSeconds = 86400;
      throw error;
    }
    times.push(now);
    db.prepare(
      "INSERT INTO feed_meta VALUES ('bgeo_request_budget', ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
    ).run(JSON.stringify(times));
  }).immediate();
}

export function parseBtcCost(raw: Record<string, string>, now: string) {
  const start = Date.parse(now.slice(0, 10)) - 40 * DAY;
  const end = Date.parse(now.slice(0, 10));
  const maps = new Map<string, Map<string, string>>();
  let rejected = 0;
  for (const [endpoint, field] of coreFields) {
    const rows = parseExactJson(raw[endpoint]);
    if (!Array.isArray(rows))
      throw new SourceError('failed', '成本接口返回非序列响应，未写入本批次。');
    const values = new Map<string, string>();
    for (const item of rows) {
      const row = item as Record<string, unknown> | null;
      if (!row || typeof row.d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(row.d)) {
        rejected++;
        continue;
      }
      const at = Date.parse(row.d),
        value = decimal(row[field]);
      if (
        !Number.isFinite(at) ||
        new Date(at).toISOString().slice(0, 10) !== row.d ||
        Number(decimal(row.unixTs)) * 1000 !== at ||
        !value ||
        value.startsWith('-') ||
        value === '0' ||
        !Number.isFinite(Number(value))
      ) {
        rejected++;
        continue;
      }
      if (at < start || at >= end) continue;
      if (values.has(row.d) && values.get(row.d) !== value)
        throw new SourceError('failed', '成本响应同日数值冲突，未写入本批次。');
      values.set(row.d, value);
    }
    maps.set(field, values);
  }
  const readings: ReadingValue[] = [];
  for (const [, field] of coreFields) {
    for (const [day, value] of maps.get(field)!) {
      if (field === 'mvrv') {
        const cap = maps.get('marketCap')!.get(day),
          rc = maps.get('realizedCap')!.get(day);
        // Provider MVRV is rounded to four decimals. Only tolerance comparison uses floats.
        if (!cap || !rc || Math.abs(Number(cap) / Number(rc) - Number(value)) > 0.000051) {
          rejected++;
          continue;
        }
      }
      readings.push({
        binding_id: `bgeometrics:btc:${field}:v1`,
        value,
        observed_at: `${day}T00:00:00.000Z`,
        source_published_at: null,
        period_start: null,
        period_end: null,
      });
    }
  }
  if (!readings.length) throw new SourceError('failed', '未取得合格成本观测；缺失不补零。');
  const latest = maps.get('mvrv')!;
  const validMvrv = readings.filter((r) => r.binding_id.endsWith(':mvrv:v1'));
  const fresh = validMvrv.some((r) => Date.parse(now) - Date.parse(r.observed_at) <= 2 * DAY);
  const complete = !rejected && validMvrv.length === latest.size && fresh;
  return {
    readings,
    hash: createHash('sha256').update(JSON.stringify(raw)).digest('hex'),
    state: complete ? ('succeeded' as const) : ('partial' as const),
    error: complete
      ? null
      : `免费 MVRV/市值可能延迟七天；保留实际日期。${rejected} 条不合格或无法同日核对的记录未入库。`,
  };
}

export async function fetchBtcCost(
  db: Database.Database,
  transport: typeof fetch = fetch,
  now = new Date().toISOString(),
) {
  const start = new Date(Date.parse(now.slice(0, 10)) - 40 * DAY).toISOString().slice(0, 10);
  const raw: Record<string, string> = {};
  try {
    for (const [endpoint] of coreFields) {
      reserveCoreRequest(db);
      raw[endpoint] = await fetchSourceText(
        {
          url: `https://bitcoin-data.com/v1/${endpoint}?startday=${start}`,
          headers: { accept: 'application/json' },
        },
        transport,
      );
    }
    return parseBtcCost(raw, now);
  } catch (error) {
    if (error instanceof SourceError)
      error.sourceBackoffSeconds = Math.max(86400, error.sourceBackoffSeconds ?? 0);
    throw error;
  }
}
