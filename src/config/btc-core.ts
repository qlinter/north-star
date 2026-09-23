import type { Binding } from '../shared/dashboard.ts';

export const BTC_CORE_JOB = 'bgeo-btc-cost';
export const coreFields = [
  ['realized-cap', 'realizedCap', '已实现市值', 'USD', 'capitalization.html'],
  ['market-cap', 'marketCap', '成本组同源市值', 'USD', 'capitalization.html'],
  ['mvrv', 'mvrv', 'MVRV', 'multiple', 'mvrv_ratio.html'],
] as const;
export const btcCoreBindings: Binding[] = coreFields.map(
  ([endpoint, metric, label, unit, page]) => ({
    id: `bgeometrics:btc:${metric}:v1`,
    asset: 'btc',
    subject: 'network:bitcoin',
    metric,
    label,
    unit,
    source: 'bgeometrics',
    job: BTC_CORE_JOB,
    group: 'chain',
    scope: `BGeometrics BTC 日参考 ${endpoint}；保留供应商日期，未声明盘中/精确收盘。RC 为 UTXO 最后移动价格计值代理；MVRV 仅接受同源同日市值/RC 可核对的比值。免费市值与 MVRV 延迟七天，不混用 CMC/Coin Metrics，不能解释为真实资金净流入。`,
    url: `https://charts.bgeometrics.com/${page}`,
    maxAgeSeconds: 172800,
  }),
);
