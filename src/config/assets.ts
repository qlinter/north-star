import { z } from 'zod';

const Asset = z.strictObject({
  id: z.string(),
  slug: z.string(),
  symbol: z.string(),
  name: z.string(),
  category: z.string(),
  question: z.string(),
  groups: z.array(z.string()).length(3),
});

// Display configuration, not database seeds or evidence that collection is enabled.
export const assets = z.array(Asset).parse([
  {
    id: 'asset:btc',
    slug: 'btc',
    symbol: 'BTC',
    name: 'Bitcoin',
    category: '货币资产',
    question: '需求与持有结构，是否支持长期价值？',
    groups: ['资金与结算需求', '成本、估值与持有结构', '网络安全与矿工经济'],
  },
  {
    id: 'asset:eth',
    slug: 'eth',
    symbol: 'ETH',
    name: 'Ethereum',
    category: '智能合约',
    question: '链上需求能否转化为 ETH 的价值捕获？',
    groups: ['资金与应用基础', '使用与付费需求', '供给、安全与扩容'],
  },
  {
    id: 'asset:bnb',
    slug: 'bnb',
    symbol: 'BNB',
    name: 'BNB',
    category: '智能合约',
    question: '生态使用与实际销毁，如何影响供需？',
    groups: ['生态资金基础', '使用与经济产出', '供给缩减机制'],
  },
  {
    id: 'asset:sol',
    slug: 'sol',
    symbol: 'SOL',
    name: 'Solana',
    category: '智能合约',
    question: '活跃交易是否形成持续的付费需求？',
    groups: ['生态资金基础', '使用与付费需求', '供给与网络质量'],
  },
  {
    id: 'asset:hype',
    slug: 'hype',
    symbol: 'HYPE',
    name: 'Hyperliquid',
    category: '应用协议',
    question: '交易需求与生态发展，能否支撑持续价值捕获？',
    groups: ['交易需求与风险', '收入与实际买入', '生态与供给结构'],
  },
]);
export type AssetConfig = z.infer<typeof Asset>;
export function findAsset(slug: string) {
  return assets.find((asset) => asset.slug === slug);
}
