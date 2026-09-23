import type { Binding } from '../shared/dashboard.ts';
import { historyBindings, historyJobs } from './history.ts';
import { btcCoreBindings, BTC_CORE_JOB } from './btc-core.ts';

export const feedAssets = [
  { slug: 'btc', symbol: 'BTC', cmc: '1', gecko: 'bitcoin', cmcSlug: 'bitcoin', chain: null },
  {
    slug: 'eth',
    symbol: 'ETH',
    cmc: '1027',
    gecko: 'ethereum',
    cmcSlug: 'ethereum',
    chain: 'Ethereum',
  },
  { slug: 'bnb', symbol: 'BNB', cmc: '1839', gecko: 'binancecoin', cmcSlug: 'bnb', chain: 'BSC' },
  { slug: 'sol', symbol: 'SOL', cmc: '5426', gecko: 'solana', cmcSlug: 'solana', chain: 'Solana' },
  {
    slug: 'hype',
    symbol: 'HYPE',
    cmc: '32196',
    gecko: 'hyperliquid',
    cmcSlug: 'hyperliquid',
    chain: 'Hyperliquid L1',
  },
] as const;
export const sources = [
  {
    id: 'bgeometrics',
    name: 'BGeometrics',
    url: 'https://charts.bgeometrics.com/capitalization.html',
    description: 'BTC 日成本数据；免费 MVRV/市值延迟七天，RC 与分子按同源同日核对。',
  },
  {
    id: 'coinbase',
    name: 'Coinbase Exchange',
    url: 'https://www.coinbase.com/',
    description: 'BTC-USD 完整日收盘价，聚合历史价格缺口的独立参考。',
  },
  {
    id: 'coinmarketcap',
    name: 'CoinMarketCap',
    url: 'https://coinmarketcap.com/',
    description: '五币行情、市场规模与情绪指数；公开接口优先。',
  },
  {
    id: 'coinglass',
    name: 'CoinGlass',
    url: 'https://www.coinglass.com/',
    description: '全市场合约持仓与清算；聚合接口需要对应 API 权限。',
  },
  {
    id: 'defillama',
    name: 'DefiLlama',
    url: 'https://defillama.com/',
    description: '链 TVL、美元锚定稳定币、DEX 成交额与协议费用。',
  },
  {
    id: 'hyperliquid',
    name: 'Hyperliquid',
    url: 'https://app.hyperliquid.xyz/',
    description: '免费补充该场所的持仓、资金费率与永续成交额。',
  },
  {
    id: 'coingecko',
    name: 'CoinGecko',
    url: 'https://www.coingecko.com/',
    description: 'CoinMarketCap 最新行情的备用来源，以及 BTC 日频量价历史主源。',
  },
] as const;
export type JobSpec = { id: string; source: string; seconds: number };
export const jobs: JobSpec[] = [
  { id: BTC_CORE_JOB, source: 'bgeometrics', seconds: 86400 },
  ...historyJobs,
  { id: 'cmc-quotes', source: 'coinmarketcap', seconds: 300 },
  { id: 'cmc-global', source: 'coinmarketcap', seconds: 300 },
  { id: 'cmc-fear', source: 'coinmarketcap', seconds: 3600 },
  { id: 'cg-quotes', source: 'coingecko', seconds: 300 },
  { id: 'glass-markets', source: 'coinglass', seconds: 300 },
  { id: 'hl-perps', source: 'hyperliquid', seconds: 300 },
  { id: 'llama-tvl', source: 'defillama', seconds: 3600 },
  { id: 'llama-stables', source: 'defillama', seconds: 3600 },
  ...['eth', 'bnb', 'sol'].map((asset) => ({
    id: `llama-dex-${asset}`,
    source: 'defillama',
    seconds: 3600,
  })),
  ...['eth', 'bnb', 'sol', 'hype'].map((asset) => ({
    id: `llama-fees-${asset}`,
    source: 'defillama',
    seconds: 3600,
  })),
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
  add(
    asset.slug,
    'coinglass',
    'glass-markets',
    'derivatives',
    `market:coinglass:${asset.symbol}`,
    'CoinGlass 覆盖的合约市场聚合；不是单一交易所',
    `https://www.coinglass.com/currencies/${asset.symbol}`,
    [
      ['openInterest', '全市场合约持仓', 'USD'],
      ['liquidation24h', '24h 清算金额', 'USD'],
      ['longLiquidation24h', '24h 多头清算', 'USD'],
      ['shortLiquidation24h', '24h 空头清算', 'USD'],
    ],
  );
  add(
    asset.slug,
    'hyperliquid',
    'hl-perps',
    'derivatives',
    `market:hyperliquid:${asset.symbol}`,
    '仅 Hyperliquid 主永续市场；持仓按标记价折算，资金费率为当前小时费率',
    `https://app.hyperliquid.xyz/trade/${asset.symbol}`,
    [
      ['openInterest', 'Hyperliquid 持仓', 'USD'],
      ['funding', 'Hyperliquid 当前小时资金费率', 'ratio'],
      ['volume24h', 'Hyperliquid 24h 永续成交额', 'USD'],
    ],
  );
  if (asset.chain) {
    const url = `https://defillama.com/chain/${encodeURIComponent(asset.chain)}`;
    add(
      asset.slug,
      'defillama',
      'llama-tvl',
      'chain',
      `chain:${asset.chain}`,
      `${asset.chain} 链 TVL；不等于代币收入，供应商未提供更新时间`,
      url,
      [['tvl', '链 TVL', 'USD']],
      10800,
    );
    add(
      asset.slug,
      'defillama',
      'llama-stables',
      'chain',
      `chain:${asset.chain}`,
      `${asset.chain} 的美元锚定稳定币美元估值（peggedUSD）；不含其他锚定币种`,
      `https://defillama.com/stablecoins/${encodeURIComponent(asset.chain)}`,
      [['stablecoins', '美元锚定稳定币', 'USD']],
      10800,
    );
  }
  if (['eth', 'bnb', 'sol'].includes(asset.slug))
    add(
      asset.slug,
      'defillama',
      `llama-dex-${asset.slug}`,
      'chain',
      `chain:${asset.chain}`,
      `${asset.chain} DEX 成交额；采用来源最近已结束 UTC 日期桶，覆盖随来源变化`,
      `https://defillama.com/dexs/chain/${asset.chain}`,
      [['dexVolume', 'DEX 成交额 · 最近完整日', 'USD']],
      259200,
    );
  if (asset.slug !== 'btc')
    add(
      asset.slug,
      'defillama',
      `llama-fees-${asset.slug}`,
      'chain',
      asset.slug === 'hype' ? 'protocol:hyperliquid-perps' : `chain:${asset.chain}`,
      asset.slug === 'hype'
        ? 'Hyperliquid Perps 实付费用；不代表 AF 实际买入或销毁'
        : `${asset.chain} 来源报告的美元费用合计；不代替原生费用分项`,
      asset.slug === 'hype'
        ? 'https://defillama.com/protocol/hyperliquid-perps'
        : `https://defillama.com/chain/${asset.chain}`,
      [['fees', '费用 · 最近完整日', 'USD']],
      259200,
    );
}
add(
  'global',
  'coinmarketcap',
  'cmc-global',
  'background',
  'market:crypto',
  'CoinMarketCap 覆盖市场，USD；占比为市值占比',
  'https://coinmarketcap.com/charts/',
  [
    ['marketCap', '总市值', 'USD'],
    ['volume24h', '24h 成交额', 'USD'],
    ['btcDominance', 'BTC 市值占比', 'ratio'],
    ['ethDominance', 'ETH 市值占比', 'ratio'],
  ],
);
add(
  'global',
  'coinmarketcap',
  'cmc-fear',
  'background',
  'index:cmc-fear-greed',
  'CoinMarketCap 专属恐惧与贪婪指数，0–100；不构成交易建议',
  'https://coinmarketcap.com/charts/fear-and-greed-index/',
  [['fearGreed', '恐惧与贪婪', 'index']],
  86400,
);
export const feedBindings = [...bindings, ...historyBindings, ...btcCoreBindings];
