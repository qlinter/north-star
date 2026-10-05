import type { AssetSlug } from './market-catalog.ts';

export type AssetDevelopment = {
  summary: string;
  links: { label: string; url: string; note: string }[];
};

// Editorial entry points; discussion, specification and deployment have different states.
export const assetDevelopment: Record<AssetSlug, AssetDevelopment> = {
  btc: {
    summary: '协议修改通过开放讨论、实现与节点采用推进；BIP 收录和客户端发布各有自己的状态。',
    links: [
      {
        label: 'Bitcoin · BIP 提案',
        url: 'https://github.com/bitcoin/bips',
        note: '查看提案文本与状态；收录不代表网络已采用。',
      },
      {
        label: 'Bitcoin Core · 版本发布',
        url: 'https://github.com/bitcoin/bitcoin/releases',
        note: '查看节点客户端代码和发布说明；版本发布不等于硬分叉。',
      },
    ],
  },
  eth: {
    summary: '协议治理通过社区与开发者协调推进，EIP、客户端实现和网络启用需要分别核对。',
    links: [
      {
        label: 'Ethereum · 治理说明',
        url: 'https://ethereum.org/governance/',
        note: '了解协议修改的参与者与流程。',
      },
      {
        label: 'Ethereum · EIP 提案',
        url: 'https://eips.ethereum.org/',
        note: '查看提案内容与状态；Final 不单独证明已在主网启用。',
      },
      {
        label: 'Geth · 版本发布',
        url: 'https://github.com/ethereum/go-ethereum/releases',
        note: '执行层客户端之一，不能代表所有执行层与共识层实现。',
      },
    ],
  },
  bnb: {
    summary: 'BEP 描述网络改进，部分修改通过治理投票与链上执行推进；提案与节点版本分别核对。',
    links: [
      {
        label: 'BNB Chain · 治理流程',
        url: 'https://www.bnbchain.org/en/bnb-chain-governance',
        note: '查看讨论、正式提案、投票与执行流程。',
      },
      {
        label: 'BNB Chain · BEP 提案',
        url: 'https://github.com/bnb-chain/BEPs',
        note: '查看改进规范与状态，区分 BSC、opBNB 等适用网络。',
      },
      {
        label: 'BSC · 版本发布',
        url: 'https://github.com/bnb-chain/bsc/releases',
        note: '查看 BSC 节点代码与发布说明。',
      },
    ],
  },
  sol: {
    summary: 'SIMD 描述协议改进，客户端实现与主网功能启用各有进度，按提案及升级记录核对。',
    links: [
      {
        label: 'Solana · SIMD 提案',
        url: 'https://github.com/solana-foundation/solana-improvement-documents',
        note: '查看提案、讨论和接受状态；接受不等于主网已启用。',
      },
      {
        label: 'Agave · 版本发布',
        url: 'https://github.com/anza-xyz/agave/releases',
        note: 'Anza 维护的验证者客户端；发布版本与主网采用情况分开阅读。',
      },
    ],
  },
  hype: {
    summary: 'HIP 文档描述 Hyperliquid 的协议功能；功能规范、节点更新与验证者决定需分别核对。',
    links: [
      {
        label: 'Hyperliquid · HIP 文档',
        url: 'https://hyperliquid.gitbook.io/hyperliquid-docs/hyperliquid-improvement-proposals-hips',
        note: '查看 HIP 功能规范；该目录不是统一治理投票记录。',
      },
      {
        label: 'Hyperliquid · 节点运行仓库',
        url: 'https://github.com/hyperliquid-dex/node',
        note: '查看节点运行说明与发布包；此仓库不代表完整协议源码。',
      },
    ],
  },
  aave: {
    summary: '治理机制见下方指标卡；讨论、投票结果与链上执行状态可通过这些入口进一步核对。',
    links: [
      {
        label: 'Aave · 治理讨论',
        url: 'https://governance.aave.com/',
        note: '查看风险参数、部署和协议改进讨论。',
      },
      {
        label: 'Aave · 提案状态',
        url: 'https://app.aave.com/governance/',
        note: '查看治理提案；投票通过与执行完成分别确认。',
      },
      {
        label: 'Aave V3 · 实现仓库',
        url: 'https://github.com/aave/aave-v3-origin',
        note: 'V3 实现与发布记录，范围不包含全部 V4 部署。',
      },
    ],
  },
};
