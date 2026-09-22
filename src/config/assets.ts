import { z } from 'zod';

const Asset = z.strictObject({
  id: z.string(),
  slug: z.string(),
  symbol: z.string(),
  name: z.string(),
  category: z.string(),
  color: z.string(),
  question: z.string(),
  longFocus: z.string(),
  groups: z.array(z.strictObject({ title: z.string(), description: z.string() })).length(3),
});

// Display configuration, not database seeds or evidence that collection is enabled.
export const assets = z.array(Asset).parse([
  {
    id: 'asset:btc',
    slug: 'btc',
    symbol: 'BTC',
    name: 'Bitcoin',
    category: '货币资产',
    color: 'orange',
    question: '需求与持有结构，是否支持长期价值？',
    longFocus: 'ETF 资金流 · 最近完整交易周',
    groups: [
      { title: 'ETF 资金流', description: '最近完整 5 个交易日的基金净流量。' },
      { title: '链上成本与估值', description: '已实现市值与同口径 MVRV。' },
      { title: '长期持有结构', description: '方法明确的长期持有者供给。' },
    ],
  },
  {
    id: 'asset:eth',
    slug: 'eth',
    symbol: 'ETH',
    name: 'Ethereum',
    category: '智能合约平台',
    color: 'blue',
    question: '链上需求能否转化为 ETH 的价值捕获？',
    longFocus: '发行与销毁 · 7 日',
    groups: [
      { title: '稳定币需求', description: 'Ethereum L1 的稳定币美元存量。' },
      { title: '执行与 blob 费用', description: '相同区间的原生执行费与 blob 费用。' },
      { title: '发行与销毁', description: '同区间发行、执行销毁与 blob 销毁。' },
    ],
  },
  {
    id: 'asset:bnb',
    slug: 'bnb',
    symbol: 'BNB',
    name: 'BNB',
    category: '智能合约平台',
    color: 'gold',
    question: '生态使用与实际销毁，如何影响供需？',
    longFocus: 'Auto-Burn · 最近季度',
    groups: [
      { title: '稳定币需求', description: 'BSC 稳定币美元存量与变化。' },
      { title: '交易与链上费用', description: 'DEX 成交额和 BSC 原生链费用。' },
      { title: '季度 Auto-Burn', description: '最近实际执行的季度销毁及链上证据。' },
    ],
  },
  {
    id: 'asset:sol',
    slug: 'sol',
    symbol: 'SOL',
    name: 'Solana',
    category: '智能合约平台',
    color: 'violet',
    question: '活跃交易是否形成持续的付费需求？',
    longFocus: 'DEX 与链上费用 · 7 日',
    groups: [
      { title: '稳定币需求', description: 'Solana 稳定币美元存量与变化。' },
      { title: '交易与链上费用', description: 'DEX 成交额和明确范围的原生链费用。' },
      { title: '总供给变化', description: '同源、同采样时刻的 7 日总供给差分。' },
    ],
  },
  {
    id: 'asset:hype',
    slug: 'hype',
    symbol: 'HYPE',
    name: 'Hyperliquid',
    category: '应用协议',
    color: 'green',
    question: '协议使用、实际回购与供给释放是否匹配？',
    longFocus: '实付费用与 AF · 7 日',
    groups: [
      { title: '永续市场使用', description: '固定市场范围的完整日永续成交额。' },
      { title: '费用与实际捕获', description: '实际协议费用及 AF 买入或确认销毁。' },
      { title: '供给与释放', description: '已核验的未来计划及 7 日流通量变化。' },
    ],
  },
]);
export type AssetConfig = z.infer<typeof Asset>;
export function findAsset(slug: string) {
  return assets.find((asset) => asset.slug === slug);
}
