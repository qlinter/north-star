import { feedBindings } from './feeds.ts';

// Frozen identities and copy from the published v1 workspace. Current guide
// headings must never change a persisted profile under the same version.
const legacyAssets = [
  { slug: 'btc', question: '需求与持有结构，是否支持长期价值？' },
  { slug: 'eth', question: '链上需求能否转化为 ETH 的价值捕获？' },
  { slug: 'bnb', question: '生态使用与实际销毁，如何影响供需？' },
  { slug: 'sol', question: '活跃交易是否形成持续的付费需求？' },
  { slug: 'hype', question: '协议使用、实际回购与供给释放是否匹配？' },
];

export type ModuleDefinition = {
  id: string;
  asset: string;
  label: string;
  metric_id: string;
  dimensions: Record<string, string>;
  group: 'market' | 'g1' | 'g2' | 'g3' | 'context';
  kind: 'metric' | 'history' | 'question';
  binding_ids: string[];
  market_metric?: string;
  status: 'connected' | 'unverified' | 'external' | 'accumulating';
  description: string;
  link?: { url: string; label: string; checked_at: string };
  views: ('card' | 'detail' | 'chart')[];
  sizes: ('half' | 'full')[];
};
export type AssetProfile = {
  asset: string;
  version: number;
  modules: ModuleDefinition[];
  default_modules: string[];
};

const core: Record<string, [string, string, ModuleDefinition['group'], string, string?][]> = {
  btc: [
    ['etf', 'ETF 净流量', 'g1', 'btc.etf_net_flow_usd'],
    ['rc', '已实现市值', 'g2', 'btc.realized_cap_usd'],
    ['mvrv', '同口径 MVRV', 'g2', 'btc.mvrv'],
    ['lth', '长期持有者供给', 'g3', 'btc.long_term_holder_supply'],
  ],
  eth: [
    ['stables', 'L1 美元锚定稳定币', 'g1', 'chain.stablecoin_supply_usd', 'stablecoins'],
    ['execution-fees', '原生执行费用', 'g2', 'chain.transaction_fees_native'],
    ['blob-fees', '原生 blob 费用', 'g2', 'chain.transaction_fees_native'],
    ['issuance', '共识发行', 'g3', 'eth.issuance_and_burn'],
    ['execution-burn', '执行费用销毁', 'g3', 'eth.issuance_and_burn'],
    ['blob-burn', 'blob 费用销毁', 'g3', 'eth.issuance_and_burn'],
  ],
  bnb: [
    ['stables', 'BSC 美元锚定稳定币', 'g1', 'chain.stablecoin_supply_usd', 'stablecoins'],
    ['dex', 'BSC DEX 日成交额', 'g2', 'chain.dex_volume_usd', 'dexVolume'],
    ['native-fees', 'BSC 原生链费用', 'g2', 'chain.transaction_fees_native'],
    ['burn', '已执行季度 Auto-Burn', 'g3', 'bnb.auto_burn'],
  ],
  sol: [
    ['stables', 'Solana 美元锚定稳定币', 'g1', 'chain.stablecoin_supply_usd', 'stablecoins'],
    ['dex', 'Solana DEX 日成交额', 'g2', 'chain.dex_volume_usd', 'dexVolume'],
    ['native-fees', 'Solana 原生链费用', 'g2', 'chain.transaction_fees_native'],
    ['supply-change', '7 日总供给变化', 'g3', 'token.supply_change_native'],
  ],
  hype: [
    ['perps', '平台永续完整日成交额', 'g1', 'hyperliquid.perp_volume_usd'],
    ['fees', 'Perps 实付日费用', 'g2', 'protocol.fees_usd', 'fees'],
    ['af-buy', 'AF 实际买入', 'g2', 'hype.af_buyback_and_burn'],
    ['af-burn', 'AF 确认销毁', 'g2', 'hype.af_buyback_and_burn'],
    ['plan', '未来 30 日释放计划', 'g3', 'hype.unlock_next_30d'],
    ['supply-change', '7 日流通供给变化', 'g3', 'token.supply_change_native'],
  ],
};

// IDs include the presentation/semantic version. Registry edits require a profile version bump.
export const legacyAssetProfiles: AssetProfile[] = legacyAssets.map((asset) => {
  const modules: ModuleDefinition[] = [];
  const add = (
    key: string,
    input: Omit<ModuleDefinition, 'id' | 'asset' | 'views' | 'sizes' | 'dimensions'> & {
      dimensions?: Record<string, string>;
    },
  ) => {
    modules.push({
      id: `${asset.slug}:${key}:v1`,
      asset: asset.slug,
      dimensions: {},
      views: ['card', 'detail'],
      sizes: ['half', 'full'],
      ...input,
    });
  };
  for (const [key, label, metricId, field] of [
    ['price', '参考价格', 'market.price_usd', 'price'],
    ['cap', '流通市值', 'market.cap_usd', 'marketCap'],
    ['volume', '滚动 24h 成交额', 'market.volume_24h_usd', 'volume24h'],
    ['total', '最新总供给', 'token.supply', 'totalSupply'],
    ['circulating', '最新流通供给', 'token.supply', 'circulating'],
  ]) {
    add(key, {
      label,
      metric_id: metricId,
      market_metric: field,
      group: 'market',
      kind: 'metric',
      dimensions:
        field === 'totalSupply' || field === 'circulating'
          ? { kind: field === 'totalSupply' ? 'total' : 'circulating', basis: 'snapshot' }
          : { basis: 'snapshot' },
      binding_ids: feedBindings
        .filter(
          (b) =>
            b.asset === asset.slug &&
            ['coinmarketcap', 'coingecko'].includes(b.source) &&
            b.metric === field,
        )
        .map((b) => b.id),
      status: 'connected',
      description: '沿用行情整行主备策略；最新快照不代表完整日历史或本地可复算收益。',
    });
  }
  for (const [key, label, group, metricId, field] of core[asset.slug]) {
    const bindings = feedBindings.filter(
      (b) => b.asset === asset.slug && b.source === 'defillama' && b.metric === field,
    );
    const etf = asset.slug === 'btc' && key === 'etf';
    add(key, {
      label,
      metric_id: metricId,
      group,
      kind: 'metric',
      binding_ids: bindings.map((b) => b.id),
      dimensions:
        key === 'supply-change'
          ? { kind: asset.slug === 'sol' ? 'total' : 'circulating', window_days: '7' }
          : { component: key, ...(field === 'stablecoins' ? { peg: 'USD' } : {}) },
      status: bindings.length ? 'connected' : etf ? 'external' : 'unverified',
      description: bindings.length
        ? bindings[0].scope
        : key === 'supply-change'
          ? '尚未接入合格的同源日供给端点与差分计算；最新供给快照不能代替 7 日变化。'
          : etf
            ? '首轮已核验公开交易日记录，自动 API 与替代来源仍需继续验证；公开页面不计本地数值覆盖。'
            : '尚无合格数值绑定；需继续核验标准 API 与替代来源。已有行情、美元费用或机制说明不替代此项。',
      ...(etf
        ? {
            link: {
              url: 'https://farside.co.uk/bitcoin-etf-flow-all-data/',
              label: 'Farside ETF 日流量',
              checked_at: '2026-09-21',
            },
          }
        : {}),
    });
  }
  if (['eth', 'bnb', 'sol'].includes(asset.slug))
    add('usd-fees', {
      label: '美元费用合计（补充）',
      metric_id: 'source.defillama.fees_usd',
      group: 'context',
      kind: 'metric',
      binding_ids: [`defillama:${asset.slug}:fees:v1`],
      status: 'connected',
      description: '供应商报告的美元费用合计，仅作补充；不填入原生费分项，也不计作该核心组完整。',
    });
  const btc = asset.slug === 'btc';
  add('history', {
    label: btc ? 'BTC 历史与量价比较' : '日频历史与量价比较',
    metric_id: 'market.price_usd',
    group: 'market',
    kind: btc ? 'history' : 'metric',
    status: btc ? 'connected' : 'unverified',
    binding_ids: btc
      ? feedBindings
          .filter((b) => b.asset === 'btc' && b.job.startsWith('history-'))
          .map((b) => b.id)
      : [],
    description: btc
      ? '7/30/90/365 日固定图表与输入可追溯比较。'
      : '最新行情已可观察，日频历史适配和可复算窗口尚未接入。',
  });
  if (btc) {
    modules.at(-1)!.views = ['chart'];
    modules.at(-1)!.sizes = ['full'];
  }
  add('question', {
    label: '待验证的问题',
    metric_id: 'research.question',
    group: 'context',
    kind: 'question',
    binding_ids: [],
    status: 'unverified',
    description: asset.question,
  });
  return {
    asset: asset.slug,
    version: 1,
    modules,
    default_modules: ['price', core[asset.slug][0][0], 'question', 'history'].map(
      (key) => `${asset.slug}:${key}:v1`,
    ),
  };
});
export const assetProfiles: AssetProfile[] = legacyAssetProfiles.map((profile) =>
  profile.asset !== 'btc'
    ? profile
    : {
        ...profile,
        version: 2,
        modules: profile.modules.map((definition) => {
          const field =
            definition.id === 'btc:rc:v1'
              ? 'realizedCap'
              : definition.id === 'btc:mvrv:v1'
                ? 'mvrv'
                : null;
          if (!field) return definition;
          return {
            ...definition,
            binding_ids: [`bgeometrics:btc:${field}:v1`],
            status: 'connected' as const,
            dimensions: { ...definition.dimensions, method: 'bgeometrics-utxo-daily-v1' },
            description:
              field === 'realizedCap'
                ? 'BGeometrics 日参考已实现市值；链上成本代理，不是美元净流入。30 日变化与成本历史图仍待扩展。'
                : 'BGeometrics 同日市场市值/已实现市值校验后的比值，单位为倍。免费数据延迟七天；不与其他供应商市值或不同日期 RC 混算。',
          };
        }),
      },
);
export const getAssetProfile = (asset: string) => assetProfiles.find((p) => p.asset === asset);
