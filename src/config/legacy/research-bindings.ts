import { feedAssets } from '../market-catalog.ts';
import type { RegisterBinding, JobSpec } from '../feeds.ts';

export function registerResearchBindings(add: RegisterBinding) {
  // Paused research bindings belong to the original workspace profiles. Adding a
  // display asset must not implicitly create unsupported chain or derivatives jobs.
  for (const asset of feedAssets.filter((asset) =>
    ['btc', 'eth', 'bnb', 'sol', 'hype'].includes(asset.slug),
  )) {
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
}

export const researchJobs: JobSpec[] = [
  { id: 'cmc-global', source: 'coinmarketcap', seconds: 300 },
  { id: 'cmc-fear', source: 'coinmarketcap', seconds: 3600 },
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
