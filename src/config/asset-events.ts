import type { AssetConfig } from './assets.ts';

export type AssetEvent = {
  id: string;
  title: string;
  summary: string;
  source: { label: string; url: string };
  reviewedAt: string;
} & (
  | { status: 'confirmed'; dateKind: 'occurred'; date: string }
  | { status: 'announced'; dateKind: 'announcement'; date: string }
  | {
      status: 'planned' | 'postponed' | 'cancelled';
      dateKind: 'expected';
      date: string | null;
    }
);

// Selected editorial records, not a live calendar or a complete event history.
// Dates and status evidence: docs/validation/asset-event-sources.md.
export const assetEvents: Record<AssetConfig['slug'], AssetEvent[]> = {
  btc: [
    {
      id: 'core-31',
      title: 'Bitcoin Core 31.0 发布',
      date: '2026-04-19',
      dateKind: 'occurred',
      status: 'confirmed',
      summary: '节点客户端主要版本发布，包含功能、修复与性能改进；客户端发布不等同于协议硬分叉。',
      source: {
        label: 'Bitcoin Core · 发布公告',
        url: 'https://bitcoincore.org/en/2026/04/19/release-31.0/',
      },
      reviewedAt: '2026-10-05',
    },
  ],
  eth: [
    {
      id: 'fusaka',
      title: 'Fusaka 主网升级',
      date: '2025-12-03',
      dateKind: 'occurred',
      status: 'confirmed',
      summary: '主网在 epoch 411392 启用 Fusaka；引入 PeerDAS，为后续 blob 扩容提供基础。',
      source: {
        label: 'Ethereum · 升级记录',
        url: 'https://ethereum.org/ethereum-forks/',
      },
      reviewedAt: '2026-10-05',
    },
    {
      id: 'pectra',
      title: 'Pectra 主网升级',
      date: '2025-05-07',
      dateKind: 'occurred',
      status: 'confirmed',
      summary: '主网在 epoch 364032 启用 Pectra，涉及账户能力、验证者体验及 L2 数据容量。',
      source: {
        label: 'Ethereum · 升级记录',
        url: 'https://ethereum.org/ethereum-forks/',
      },
      reviewedAt: '2026-10-05',
    },
  ],
  bnb: [
    {
      id: 'pasteur',
      title: 'Pasteur 主网升级',
      date: '2026-08-25',
      dateKind: 'occurred',
      status: 'confirmed',
      summary: 'BSC 已启用 Pasteur，改进区块构建路径；后续主网观察与测试网吞吐数字分开阅读。',
      source: {
        label: 'BNB Chain · 升级后报告',
        url: 'https://www.bnbchain.org/en/blog/post-pasteur-hard-fork-bsc-packs-28-more-gas-per-block-with-more-scale-ahead',
      },
      reviewedAt: '2026-10-05',
    },
    {
      id: 'burn-36',
      title: '第 36 次季度 BNB 销毁',
      date: '2026-07-15',
      dateKind: 'occurred',
      status: 'confirmed',
      summary:
        '官方确认销毁 1,615,827.795 BNB；这是该次季度记录，不能当作当前供给或下一次销毁预估。',
      source: {
        label: 'BNB Chain · 销毁公告',
        url: 'https://www.bnbchain.org/en/blog/36th-bnb-burn',
      },
      reviewedAt: '2026-10-05',
    },
  ],
  sol: [
    {
      id: 'alpenglow',
      title: 'Alpenglow 共识升级',
      date: '2026-10-21',
      dateKind: 'expected',
      status: 'planned',
      summary:
        '官方计划在 epoch 1064、约 10 月 21 日 15:00 UTC 启用 Votor；核对时主网仍未启用，Rotor 另行推进。计划日期不代表已经完成。',
      source: {
        label: 'Solana · 升级状态',
        url: 'https://solana.com/upgrades/alpenglow',
      },
      reviewedAt: '2026-10-15',
    },
    {
      id: 'transaction-v1',
      title: 'V1 交易格式与更大交易容量',
      date: '2026-09-15',
      dateKind: 'occurred',
      status: 'confirmed',
      summary: '主网 epoch 1035 启用 txv1，最大交易尺寸增至 4096 字节；旧交易格式继续可用。',
      source: {
        label: 'Solana · 主网启用说明',
        url: 'https://solana.com/upgrades/larger-transaction-sizes',
      },
      reviewedAt: '2026-10-05',
    },
  ],
  hype: [
    {
      id: 'permissionless-validators',
      title: '验证者集合开放注册',
      date: '2025-04-21',
      dateKind: 'occurred',
      status: 'confirmed',
      summary:
        '官方回顾确认主网验证者开放注册，活跃集合仍按质押选择；开放注册不等于所有节点同时参与共识。',
      source: {
        label: 'Hyper Foundation · 验证者回顾',
        url: 'https://hyperfnd.medium.com/hyperliquids-permissionless-validator-network-secured-by-the-community-ad0057cfad71',
      },
      reviewedAt: '2026-10-15',
    },
    {
      id: 'genesis-announcement',
      title: 'HYPE 创世分配公告',
      date: '2024-11-28',
      dateKind: 'announcement',
      status: 'announced',
      summary: '公告说明创世分配及贡献者锁定安排；此处记录公告日期，不据此编造逐月释放日期或数量。',
      source: {
        label: 'Hyper Foundation · 创世公告',
        url: 'https://hyperfnd.medium.com/hype-genesis-1830a4dc2e3f',
      },
      reviewedAt: '2026-10-15',
    },
  ],
  aave: [
    {
      id: 'v4-avalanche',
      title: 'Aave V4 上线 Avalanche',
      date: '2026-07-15',
      dateKind: 'occurred',
      status: 'confirmed',
      summary: '官方确认 V4 首次扩展至 Ethereum 之外的网络，共享流动性 Hub 连接多个借贷市场。',
      source: {
        label: 'Aave · 上线公告',
        url: 'https://aave.com/blog/aave-v4-live-avalanche',
      },
      reviewedAt: '2026-10-05',
    },
    {
      id: 'v4-ethereum',
      title: 'Aave V4 上线 Ethereum',
      date: '2026-03-30',
      dateKind: 'occurred',
      status: 'confirmed',
      summary:
        '官方确认 V4 已在 Ethereum 主网上线，采用 Hub / Spoke 架构；不表示所有 V3 市场已经迁移。',
      source: {
        label: 'Aave · 上线公告',
        url: 'https://aave.com/blog/aave-v4-live-ethereum',
      },
      reviewedAt: '2026-10-15',
    },
  ],
};
