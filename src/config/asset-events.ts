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
      reviewedAt: '2026-11-09',
    },
  ],
  eth: [
    {
      id: 'glamsterdam-hoodi',
      title: 'Hoodi 测试网重新安排 Glamsterdam 升级',
      date: '2026-12-16',
      dateKind: 'expected',
      status: 'planned',
      summary:
        '原计划延期后，基金会重新排定 Hoodi 测试网升级，预计北京时间 12 月 16 日 03:12:24（12 月 15 日 19:12:24 UTC），epoch 143616。主网时间待定。',
      source: {
        label: 'Ethereum Foundation · 重新排期公告',
        url: 'https://blog.ethereum.org/2026/12/01/glamsterdam-hoodi-reschedule',
      },
      reviewedAt: '2026-12-14',
    },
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
      reviewedAt: '2026-11-09',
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
      reviewedAt: '2026-11-09',
    },
  ],
  bnb: [
    {
      id: 'burn-37',
      title: '第 37 次季度 BNB 销毁',
      date: '2026-10-19',
      dateKind: 'occurred',
      status: 'confirmed',
      summary:
        '官方确认完成本次季度销毁，共 1,646,196.44 BNB；公告中的美元估值不等于回购买单，也不代表当前供给。',
      source: {
        label: 'BNB Chain · 销毁公告',
        url: 'https://www.bnbchain.org/en/blog/37th-bnb-burn',
      },
      reviewedAt: '2026-10-28',
    },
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
      reviewedAt: '2026-11-09',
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
      reviewedAt: '2026-11-09',
    },
  ],
  sol: [
    {
      id: 'alpenglow',
      title: 'Alpenglow · Votor 主网上线',
      date: '2026-10-21',
      dateKind: 'occurred',
      status: 'confirmed',
      summary:
        '官方确认 epoch 1064、10 月 21 日约 13:36 UTC 启用 Votor；投票交易移出区块，交易统计需核对升级前后口径，Rotor 尚未排期。',
      source: {
        label: 'Solana · 升级状态',
        url: 'https://solana.com/upgrades/alpenglow',
      },
      reviewedAt: '2026-12-14',
    },
    {
      id: 'alpenglow-rotor',
      title: 'Alpenglow · Rotor 后续阶段',
      date: null,
      dateKind: 'expected',
      status: 'planned',
      summary:
        'Rotor 负责后续区块数据传播改进；官方尚未给出时间表，不能由 Votor 上线推断 Rotor 已启用。',
      source: {
        label: 'Solana · 升级状态',
        url: 'https://solana.com/upgrades/alpenglow',
      },
      reviewedAt: '2026-12-14',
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
      reviewedAt: '2026-11-09',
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
      reviewedAt: '2026-11-09',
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
