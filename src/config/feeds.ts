import { registerResearchBindings, researchJobs } from './legacy/research-bindings.ts';
import type { Binding } from '../shared/dashboard.ts';
import { historyBindings, historyJobs } from './history.ts';
import { btcCoreBindings, BTC_CORE_JOB } from './btc-core.ts';
import { feedAssets } from './market-catalog.ts';
import { isGuideJob } from './guide-policy.ts';
export { feedAssets, sources } from './market-catalog.ts';
export type JobSpec = { id: string; source: string; seconds: number };
export const jobs: JobSpec[] = [
  { id: BTC_CORE_JOB, source: 'bgeometrics', seconds: 86400 },
  ...historyJobs,
  { id: 'cmc-quotes', source: 'coinmarketcap', seconds: 300 },
  { id: 'cg-quotes', source: 'coingecko', seconds: 300 },
  ...researchJobs,
];
const bindings: Binding[] = [];
function add(
  asset: string,
  source: string,
  job: string,
  group: Binding['group'],
  subject: string,
  scope: string,
  url: string,
  metrics: [string, string, Binding['unit']][],
  maxAgeSeconds = 900,
) {
  for (const [metric, label, unit] of metrics)
    bindings.push({
      id: `${source}:${asset}:${metric}:v1`,
      asset,
      source,
      job,
      group,
      subject,
      scope,
      url,
      metric,
      label,
      unit,
      maxAgeSeconds,
    });
}
for (const asset of feedAssets) {
  const market: [string, string, Binding['unit']][] = [
    ['price', '价格', 'USD'],
    ['change24h', '24h 涨跌', 'ratio'],
    ['change7d', '7d 涨跌（来源统计）', 'ratio'],
    ['marketCap', '流通市值', 'USD'],
    ['volume24h', '滚动 24h 成交额', 'USD'],
    ['circulating', '流通供给', 'token'],
    ['totalSupply', '总供给', 'token'],
  ];
  add(
    asset.slug,
    'coinmarketcap',
    'cmc-quotes',
    'market',
    `token:${asset.slug}`,
    'CoinMarketCap 聚合现货行情；涨跌幅为供应商统计',
    `https://coinmarketcap.com/currencies/${asset.cmcSlug}/`,
    market,
  );
  add(
    asset.slug,
    'coingecko',
    'cg-quotes',
    'market',
    `token:${asset.slug}`,
    'CoinGecko 备用行情；不与主源拼接计算收益',
    `https://www.coingecko.com/en/coins/${asset.gecko}`,
    market,
  );
}
export type RegisterBinding = typeof add;
registerResearchBindings(add);
export const feedBindings = [...bindings, ...historyBindings, ...btcCoreBindings];
export const marketBindings = feedBindings.filter((binding) => isGuideJob(binding.job));
