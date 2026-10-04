// Lightweight catalog shared by the market UI and feed registration.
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
  { slug: 'aave', symbol: 'AAVE', cmc: '7278', gecko: 'aave', cmcSlug: 'aave', chain: null },
] as const;

export type AssetSlug = (typeof feedAssets)[number]['slug'];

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
    description: '标的行情、市场规模与情绪指数；公开接口优先。',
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

export const sourceById = new Map<string, (typeof sources)[number]>(
  sources.map((source) => [source.id, source]),
);
