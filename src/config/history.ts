import { dayMs } from '../shared/calendar.ts';
import type { Binding } from '../shared/dashboard.ts';

export const historyJobs = [
  { id: 'history-cg-btc', source: 'coingecko', seconds: 86400 },
  { id: 'history-cb-btc-recent', source: 'coinbase', seconds: 86400 },
  { id: 'history-cb-btc-older', source: 'coinbase', seconds: 86400 },
];
export const historyBindings: Binding[] = [
  ...[
    ['dailyPrice', '日参考价格'],
    ['dailyMarketCap', '日参考市值'],
    ['dailyVolume24h', '滚动 24h 成交额日样本'],
  ].map(([metric, label]) => ({
    id: `coingecko:btc:${metric}:v1`,
    asset: 'btc',
    subject: 'asset:btc',
    metric,
    label,
    source: 'coingecko',
    job: 'history-cg-btc',
    group: 'market' as const,
    unit: 'USD' as const,
    scope:
      'CoinGecko 聚合市场；UTC 00:00 日参考样本。成交额为该时点前 24h 滚动值，不可累加为周/月成交额。',
    url: 'https://www.coingecko.com/en/coins/bitcoin/historical_data',
    maxAgeSeconds: 172800,
  })),
  {
    id: 'coinbase:btc:dailyClose:v1',
    asset: 'btc',
    subject: 'market:coinbase:BTC-USD',
    metric: 'dailyClose',
    label: 'Coinbase BTC-USD 日收盘价',
    source: 'coinbase',
    job: 'history-cb-btc-recent',
    group: 'market',
    unit: 'USD',
    scope:
      'Coinbase Exchange BTC-USD 单一交易所；完整 UTC 日最后成交价，日期标记为区间结束边界。与聚合日参考价分开显示，不拼接或代替全市场市值/成交额。',
    url: 'https://www.coinbase.com/advanced-trade/spot/BTC-USD',
    maxAgeSeconds: 172800,
  },
];
export const isHistoryJob = (job: string) => historyJobs.some((value) => value.id === job);
// A ten-minute publication allowance also avoids requesting the forming candle.
export function historyEnd(now: string) {
  return Math.floor((Date.parse(now) - 600000) / dayMs) * dayMs;
}
