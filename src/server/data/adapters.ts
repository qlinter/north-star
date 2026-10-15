import 'server-only';
import { createHash } from 'node:crypto';
import { feedAssets, feedBindings } from '../../config/feeds.ts';
import type { ReadingValue } from '../../shared/dashboard.ts';
import { decimal, multiply, parseExactJson, shift } from './decimal.ts';

type ObjectValue = Record<string, unknown>;
const object = (value: unknown): ObjectValue =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as ObjectValue)
    : {};
const array = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const timestamp = (value: unknown): string | null => {
  if (typeof value !== 'string' || !value.includes('T') || !Number.isFinite(Date.parse(value)))
    return null;
  return new Date(value).toISOString();
};
export class SourceError extends Error {
  state: 'blocked' | 'failed';
  sourceBackoffSeconds?: number;
  constructor(state: 'blocked' | 'failed', message: string) {
    super(message);
    this.state = state;
  }
}
export type DataKeys = { cmc: string; glass: string; gecko: string };
export function sourceFailureMessage(error: unknown): string {
  const cause = error instanceof Error ? error.cause : undefined;
  const code = cause && typeof cause === 'object' && 'code' in cause ? cause.code : '';
  if (['ENOTFOUND', 'EAI_AGAIN'].includes(String(code)))
    return '来源域名解析失败；请检查网络或代理，后台将自动重试';
  if (
    ['ECONNREFUSED', 'ECONNRESET', 'UND_ERR_CONNECT_TIMEOUT', 'EACCES'].includes(String(code)) ||
    (error instanceof Error && ['TimeoutError', 'AbortError'].includes(error.name))
  )
    return '行情连接失败或超时；请检查网络及系统代理是否可用，后台将自动重试';
  return '来源请求失败或响应格式不兼容；保留旧值并自动重试';
}
export function sourceRequest(job: string, keys: DataKeys) {
  const headers: Record<string, string> = { accept: 'application/json' };
  let url = '',
    body: string | undefined;
  if (job.startsWith('cmc-')) {
    const base = `https://pro-api.coinmarketcap.com${keys.cmc ? '' : '/public-api'}`;
    if (keys.cmc) headers['X-CMC_PRO_API_KEY'] = keys.cmc;
    const endpoint = {
      'cmc-quotes': `/v3/cryptocurrency/quotes/latest?id=${feedAssets.map((asset) => asset.cmc).join(',')}&convert=USD`,
      'cmc-global': '/v1/global-metrics/quotes/latest?convert=USD',
      'cmc-fear': '/v3/fear-and-greed/latest',
    }[job];
    if (endpoint) url = base + endpoint;
  } else if (job === 'cg-quotes') {
    url = `https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=${feedAssets.map((asset) => asset.gecko).join(',')}&sparkline=false&price_change_percentage=7d`;
    if (keys.gecko) headers['x-cg-demo-api-key'] = keys.gecko;
  } else if (job === 'glass-markets') {
    if (!keys.glass)
      throw new SourceError(
        'blocked',
        '未配置 CoinGlass API Key；聚合接口需 Standard 或以上权限，可前往原站查看',
      );
    headers['CG-API-KEY'] = keys.glass;
    url = 'https://open-api-v4.coinglass.com/api/futures/coins-markets';
  } else if (job === 'hl-perps') {
    url = 'https://api.hyperliquid.xyz/info';
    headers['content-type'] = 'application/json';
    body = JSON.stringify({ type: 'metaAndAssetCtxs' });
  } else if (job === 'llama-tvl') url = 'https://api.llama.fi/v2/chains';
  else if (job === 'llama-stables') url = 'https://stablecoins.llama.fi/stablecoinchains';
  else if (job.startsWith('llama-dex-')) {
    const asset = feedAssets.find((asset) => asset.slug === job.slice(10));
    if (asset?.chain && ['eth', 'bnb', 'sol'].includes(asset.slug))
      url = `https://api.llama.fi/overview/dexs/${asset.chain}?excludeTotalDataChart=false&excludeTotalDataChartBreakdown=true`;
  } else if (job.startsWith('llama-fees-')) {
    const protocols: Record<string, string> = {
      eth: 'ethereum',
      bnb: 'bsc',
      sol: 'solana',
      hype: 'hyperliquid-perps',
    };
    const protocol = protocols[job.slice(11)];
    if (protocol) url = `https://api.llama.fi/summary/fees/${protocol}?dataType=dailyFees`;
  }
  if (!url) throw new SourceError('failed', '未注册的数据任务');
  return { url, headers, body };
}
export function parseFeed(job: string, input: unknown, fetchedAt: string): ReadingValue[] {
  const root = object(input),
    readings: ReadingValue[] = [];
  function emit(
    asset: string,
    metric: string,
    value: unknown,
    sourceTime: string | null = null,
    period: [string, string] | null = null,
  ) {
    const binding = feedBindings.find(
      (binding) => binding.job === job && binding.asset === asset && binding.metric === metric,
    );
    const number = decimal(value);
    if (!binding || number === null) return;
    if (number.startsWith('-') && !['change24h', 'change7d', 'funding'].includes(metric)) return;
    if (metric === 'fearGreed' && Number(number) > 100) return;
    readings.push({
      binding_id: binding.id,
      value: number,
      observed_at: sourceTime ?? period?.[1] ?? fetchedAt,
      source_published_at: sourceTime,
      period_start: period?.[0] ?? null,
      period_end: period?.[1] ?? null,
    });
  }
  if (job.startsWith('cmc-')) {
    const status = object(root.status);
    if (String(status.error_code) !== '0')
      throw new SourceError('failed', 'CoinMarketCap 返回错误或不兼容的响应');
    if (job === 'cmc-quotes') {
      for (const asset of feedAssets) {
        const matches = array(root.data)
          .map(object)
          .filter(
            (row) =>
              String(row.id) === asset.cmc &&
              row.symbol === asset.symbol &&
              row.slug === asset.cmcSlug,
          );
        if (matches.length !== 1) continue;
        const row = matches[0],
          quote = object(array(row.quote).find((value) => object(value).symbol === 'USD'));
        const at = timestamp(quote.last_updated);
        if (!at) continue;
        emit(asset.slug, 'price', quote.price, at);
        emit(asset.slug, 'marketCap', quote.market_cap, at);
        emit(asset.slug, 'volume24h', quote.volume_24h, at);
        emit(asset.slug, 'change24h', shift(quote.percent_change_24h, -2), at);
        emit(asset.slug, 'change7d', shift(quote.percent_change_7d, -2), at);
        const supplyAt = timestamp(row.last_updated);
        if (supplyAt) {
          emit(asset.slug, 'circulating', row.circulating_supply, supplyAt);
          emit(asset.slug, 'totalSupply', row.total_supply, supplyAt);
        }
      }
    } else if (job === 'cmc-global') {
      const data = object(root.data),
        quote = object(object(data.quote).USD),
        at = timestamp(quote.last_updated ?? data.last_updated);
      if (at) {
        emit('global', 'marketCap', quote.total_market_cap, at);
        emit('global', 'volume24h', quote.total_volume_24h, at);
        emit('global', 'btcDominance', shift(data.btc_dominance, -2), at);
        emit('global', 'ethDominance', shift(data.eth_dominance, -2), at);
      }
    } else {
      const data = object(root.data),
        at = timestamp(data.update_time);
      if (at) emit('global', 'fearGreed', data.value, at);
    }
  } else if (job === 'cg-quotes') {
    for (const asset of feedAssets) {
      const row = object(array(input).find((value) => object(value).id === asset.gecko));
      if (typeof row.symbol !== 'string' || row.symbol.toUpperCase() !== asset.symbol) continue;
      const at = timestamp(row.last_updated);
      if (!at) continue;
      for (const [metric, field] of Object.entries({
        price: 'current_price',
        marketCap: 'market_cap',
        volume24h: 'total_volume',
        circulating: 'circulating_supply',
        totalSupply: 'total_supply',
      }))
        emit(asset.slug, metric, row[field], at);
      emit(asset.slug, 'change24h', shift(row.price_change_percentage_24h, -2), at);
      emit(asset.slug, 'change7d', shift(row.price_change_percentage_7d_in_currency, -2), at);
    }
  } else if (job === 'glass-markets') {
    if (String(root.code) !== '0')
      throw new SourceError('blocked', 'CoinGlass 拒绝访问；请检查 Key 与接口套餐权限');
    for (const asset of feedAssets) {
      const matches = array(root.data)
        .map(object)
        .filter((row) => row.symbol === asset.symbol);
      if (matches.length !== 1) continue;
      for (const [metric, field] of Object.entries({
        openInterest: 'open_interest_usd',
        liquidation24h: 'liquidation_usd_24h',
        longLiquidation24h: 'long_liquidation_usd_24h',
        shortLiquidation24h: 'short_liquidation_usd_24h',
      }))
        emit(asset.slug, metric, matches[0][field]);
    }
  } else if (job === 'hl-perps') {
    const pair = array(input),
      universe = array(object(pair[0]).universe),
      contexts = array(pair[1]);
    if (universe.length !== contexts.length)
      throw new SourceError('failed', 'Hyperliquid 对象与上下文不匹配');
    for (const asset of feedAssets) {
      const index = universe.findIndex(
        (value) => object(value).name === asset.symbol && object(value).isDelisted !== true,
      );
      if (index < 0) continue;
      const context = object(contexts[index]);
      emit(asset.slug, 'openInterest', multiply(context.openInterest, context.markPx));
      emit(asset.slug, 'funding', context.funding);
      emit(asset.slug, 'volume24h', context.dayNtlVlm);
    }
  } else if (['llama-tvl', 'llama-stables'].includes(job)) {
    for (const asset of feedAssets.filter((asset) => asset.chain)) {
      const row = object(array(input).find((value) => object(value).name === asset.chain));
      emit(
        asset.slug,
        job === 'llama-tvl' ? 'tvl' : 'stablecoins',
        job === 'llama-tvl' ? row.tvl : object(row.totalCirculatingUSD).peggedUSD,
      );
    }
  } else if (job.startsWith('llama-dex-') || job.startsWith('llama-fees-')) {
    const points = array(root.totalDataChart)
      .map(array)
      .filter(
        (point) =>
          point.length === 2 &&
          /^\d+$/.test(String(point[0])) &&
          Number(point[0]) % 86400 === 0 &&
          Number(point[0]) * 1000 + 86400000 <= Date.parse(fetchedAt) &&
          decimal(point[1]) !== null,
      )
      .sort((a, b) => Number(b[0]) - Number(a[0]));
    const point = points[0];
    if (point) {
      const start = new Date(Number(point[0]) * 1000).toISOString(),
        end = new Date(Number(point[0]) * 1000 + 86400000).toISOString();
      emit(job.split('-').at(-1)!, job.includes('-dex-') ? 'dexVolume' : 'fees', point[1], null, [
        start,
        end,
      ]);
    }
  }
  return readings;
}
export async function fetchSourceText(
  spec: { url: string; headers: Record<string, string>; body?: string },
  transport: typeof fetch = fetch,
) {
  const response = await transport(spec.url, {
    headers: spec.headers,
    body: spec.body,
    method: spec.body ? 'POST' : 'GET',
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    const error = new SourceError(
      [401, 402, 403].includes(response.status) ? 'blocked' : 'failed',
      `来源请求失败（HTTP ${response.status}）；保留旧值，稍后重试`,
    );
    if (response.status === 429) {
      const retry = response.headers.get('retry-after')?.trim();
      const now = Date.now();
      const seconds =
        retry && /^\d+$/.test(retry)
          ? Number(retry)
          : retry
            ? Math.ceil((Date.parse(retry) - now) / 1000)
            : 300;
      // The exponential backoff cap must not shorten a valid provider wait.
      error.sourceBackoffSeconds =
        Number.isSafeInteger(seconds) &&
        seconds >= 0 &&
        Number.isFinite(new Date(now + seconds * 1000).getTime())
          ? Math.max(300, seconds)
          : 300;
    }
    throw error;
  }
  const reader = response.body?.getReader();
  if (!reader) throw new SourceError('failed', '来源返回空响应');
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  while (true) {
    const next = await reader.read();
    if (next.done) break;
    bytes += next.value.byteLength;
    if (bytes > 8 * 1024 * 1024) {
      await reader.cancel();
      throw new SourceError('failed', '来源响应超出大小限制');
    }
    chunks.push(next.value);
  }
  return Buffer.concat(chunks).toString('utf8');
}
export async function fetchFeed(job: string, keys: DataKeys, transport: typeof fetch = fetch) {
  const raw = await fetchSourceText(sourceRequest(job, keys), transport);
  const fetchedAt = new Date().toISOString();
  const readings = parseFeed(job, parseExactJson(raw), fetchedAt);
  if (!readings.length) throw new SourceError('failed', '未取得符合身份、时间与数值要求的数据');
  const expected = feedBindings.filter((binding) => binding.job === job).length;
  return {
    readings,
    hash: createHash('sha256').update(raw).digest('hex'),
    state: readings.length === expected ? ('succeeded' as const) : ('partial' as const),
    error:
      readings.length === expected
        ? null
        : `本轮 ${readings.length}/${expected} 项有值；缺失项保留为空或旧值`,
  };
}
