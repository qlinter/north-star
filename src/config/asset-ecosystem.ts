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
      id: 'phoenix',
      name: 'Phoenix',
      category: '闪电网络钱包',
      purpose: 'ACINQ 开发的自托管 Bitcoin 钱包，支持通过闪电网络发送与接收比特币。',
      url: 'https://phoenix.acinq.co/',
    },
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
    {
      id: 'umbrel',
      name: 'umbrelOS',
      category: '节点运行',
      purpose: '在自己的设备上运行 Bitcoin 节点、验证区块并连接钱包的自托管系统。',
      url: 'https://umbrel.com/umbrelos',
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
    {
      id: 'safe',
      name: 'Safe',
      category: '多签账户',
      purpose: '为 Ethereum 等网络提供智能账户与多签资产管理，支持团队财库等协作场景。',
      url: 'https://safe.global/',
    },
    {
      id: 'ens',
      name: 'ENS',
      category: '域名与身份',
      purpose: 'Ethereum 域名服务，将可读名称关联到地址与资料，方便识别账户和接收转账。',
      url: 'https://ens.domains/',
    },
  ],
  bnb: [
    {
      id: 'pancakeswap',
      name: 'Pancake（原 PancakeSwap）',
      category: '去中心化交易',
      purpose: '在 BNB Chain 等网络提供代币兑换与流动性池。',
      url: 'https://pancake.xyz/',
    },
    {
      id: 'venus',
      name: 'Venus',
      category: '借贷',
      purpose: '在 BNB Chain 提供资产存入与抵押借贷市场。',
      url: 'https://venus.io/',
    },
    {
      id: 'lista',
      name: 'Lista DAO',
      category: '流动性质押 / 稳定币',
      purpose: '提供 BNB 流动性质押代币 slisBNB，以及抵押借出 lisUSD 的稳定币产品。',
      url: 'https://lista.org/',
    },
    {
      id: 'bnb-staking',
      name: 'BNB Chain Staking',
      category: '原生质押',
      purpose: '查看 BSC 验证者及 BNB 质押信息，了解原生委托；与流动性质押产品分开。',
      url: 'https://www.bnbchain.org/en/bnb-staking',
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
      url: 'https://raydium.io/swap/',
    },
    {
      id: 'marinade',
      name: 'Marinade',
      category: '质押',
      purpose: '提供 SOL 原生与流动性质押，支持验证者委托管理。',
      url: 'https://marinade.finance/',
    },
    {
      id: 'kamino',
      name: 'Kamino',
      category: '借贷',
      purpose: '在 Solana 提供资产存入、抵押借款与借贷金库，补充交易之外的资金使用场景。',
      url: 'https://kamino.com/',
    },
    {
      id: 'jito',
      name: 'Jito',
      category: '流动性质押 / MEV',
      purpose: '提供 JitoSOL 流动性质押及 Solana 交易执行相关基础设施，连接质押与 MEV 生态。',
      url: 'https://www.jito.network/',
    },
  ],
  hype: [
    {
      id: 'hyperliquid',
      name: 'Hyperliquid',
      category: 'HyperCore 原生交易',
      purpose: 'Hyperliquid 原生交易界面，查看现货与永续市场；与 HyperEVM 上的应用区分。',
      url: 'https://app.hyperliquid.xyz/',
    },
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
    {
      id: 'kinetiq',
      name: 'Kinetiq',
      category: '流动性质押',
      purpose: '为 HYPE 提供 kHYPE 流动性质押，将 HyperCore 质押与 HyperEVM 应用使用连接起来。',
      url: 'https://kinetiq.xyz/',
    },
  ],
  aave: [
    {
      id: 'aave-v3',
      name: 'Aave V3',
      category: '借贷界面',
      purpose: '查看 Aave V3 各网络市场的资产存入与借款信息，使用前核对网络、版本及资产池。',
      url: 'https://app.aave.com/',
    },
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
