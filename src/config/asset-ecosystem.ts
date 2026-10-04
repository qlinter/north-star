import type { AssetConfig } from './assets.ts';

export type EcosystemEntry = {
  id: string;
  name: string;
  category: string;
  purpose: string;
  url: string;
};

// Selected official entry points, not a ranking or a complete ecosystem directory.
// Domain and purpose evidence: docs/validation/asset-ecosystem-sources.md.
export const assetEcosystem: Record<AssetConfig['slug'], EcosystemEntry[]> = {
  btc: [
    {
      id: 'btcpay',
      name: 'BTCPay Server',
      category: '支付',
      purpose: '开源比特币收款工具，支持商户发票、店铺支付与自托管收款。',
      url: 'https://btcpayserver.org/',
    },
    {
      id: 'sparrow',
      name: 'Sparrow Wallet',
      category: '桌面钱包',
      purpose: '管理 Bitcoin 交易与 UTXO，支持硬件钱包和多签。',
      url: 'https://sparrowwallet.com/',
    },
  ],
  eth: [
    {
      id: 'uniswap',
      name: 'Uniswap',
      category: '去中心化交易',
      purpose: '在 Ethereum 等网络提供代币兑换与流动性池。',
      url: 'https://app.uniswap.org/',
    },
    {
      id: 'lido',
      name: 'Lido',
      category: '流动性质押',
      purpose: '提供 ETH 流动性质押及 stETH，连接 Ethereum 质押与 DeFi。',
      url: 'https://lido.fi/',
    },
    {
      id: 'aave',
      name: 'Aave',
      category: '借贷',
      purpose: '在 Ethereum 等网络提供资产存入、抵押借款与流动性市场。',
      url: 'https://aave.com/',
    },
  ],
  bnb: [
    {
      id: 'pancakeswap',
      name: 'PancakeSwap',
      category: '去中心化交易',
      purpose: '在 BNB Chain 等网络提供代币兑换与流动性池。',
      url: 'https://pancakeswap.finance/',
    },
    {
      id: 'venus',
      name: 'Venus',
      category: '借贷',
      purpose: '在 BNB Chain 提供资产存入与抵押借贷市场。',
      url: 'https://venus.io/',
    },
  ],
  sol: [
    {
      id: 'jupiter',
      name: 'Jupiter',
      category: '交易聚合',
      purpose: '聚合 Solana 代币兑换路线，并提供链上交易入口。',
      url: 'https://jup.ag/',
    },
    {
      id: 'raydium',
      name: 'Raydium',
      category: '去中心化交易',
      purpose: '在 Solana 提供代币兑换与流动性池。',
      url: 'https://raydium.io/',
    },
    {
      id: 'marinade',
      name: 'Marinade',
      category: '质押',
      purpose: '提供 SOL 原生与流动性质押，支持验证者委托管理。',
      url: 'https://marinade.finance/',
    },
  ],
  hype: [
    {
      id: 'hyperlend',
      name: 'HyperLend',
      category: '借贷',
      purpose: '为 Hyperliquid 生态提供资产存入与抵押借贷市场。',
      url: 'https://hyperlend.finance/',
    },
    {
      id: 'hyperbeat',
      name: 'Hyperbeat',
      category: '资产管理',
      purpose: '基于 HyperEVM 提供链上账户、资产管理与支付等功能。',
      url: 'https://hyperbeat.org/',
    },
    {
      id: 'felix',
      name: 'Felix',
      category: '借贷',
      purpose: '在 HyperEVM 提供抵押借贷与 feUSD 稳定币相关产品。',
      url: 'https://www.usefelix.xyz/',
    },
  ],
  aave: [
    {
      id: 'gho',
      name: 'GHO',
      category: '稳定币',
      purpose: 'Aave 生态的美元锚定稳定币，支持抵押借款与链上支付。',
      url: 'https://aave.com/gho',
    },
    {
      id: 'umbrella',
      name: 'Umbrella',
      category: '安全模块',
      purpose: '通过质押 aToken 或 GHO，为对应 Aave V3 市场提供坏账覆盖。',
      url: 'https://aave.com/docs/aave-v3/umbrella',
    },
    {
      id: 'aave-pro',
      name: 'Aave Pro',
      category: '借贷界面',
      purpose: '提供 Aave V4 市场的资产存入、借款与仓位管理界面。',
      url: 'https://pro.aave.com/',
    },
  ],
};
