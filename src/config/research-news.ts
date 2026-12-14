import type { AssetConfig } from './assets.ts';

export type ResearchNews = {
  id: string;
  assets: AssetConfig['slug'][];
  title: string;
  summary: string;
  kind: 'official' | 'industry';
  publishedAt: string;
  reviewedAt: string;
  source: { label: string; url: string };
};

// Manually verified excerpts, not a live feed. Evidence: docs/validation/asset-event-sources.md#人工精选新闻.
export const researchNews: ResearchNews[] = [
  {
    id: 'aave-sentora-markets',
    assets: ['aave', 'eth'],
    title: 'Sentora 在 Aave V4 推出独立策展市场',
    summary:
      'Aave 公告介绍 Ethereum 上的三个新市场及外部风险管理角色；阅读时区分具体市场、抵押规则与协议整体。',
    kind: 'official',
    publishedAt: '2026-10-22',
    reviewedAt: '2026-10-28',
    source: { label: 'Aave Labs', url: 'https://aave.com/blog/sentora-aave-launch' },
  },
  {
    id: 'ethereum-transaction-assertions',
    assets: ['eth'],
    title: 'Ethereum Foundation 讨论原生交易断言',
    summary:
      '研究文章讨论如何约束交易执行后的状态变化；EIP-7906 是候选方案，不代表已在主网启用或已确定纳入升级。',
    kind: 'official',
    publishedAt: '2026-10-05',
    reviewedAt: '2026-10-28',
    source: {
      label: 'Ethereum Foundation',
      url: 'https://blog.ethereum.org/2026/10/05/transaction-assertions',
    },
  },
];
