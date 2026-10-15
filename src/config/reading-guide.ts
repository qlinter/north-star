import type { AssetSlug } from './market-catalog.ts';
import type { GuideTerm } from './guide-glossary.ts';

type ReadingStep = { key: string; label: string; reason: string };
type MetricReading = { related: readonly string[]; terms: readonly GuideTerm[] };
type ReadingGuide = {
  priority: readonly ReadingStep[];
  metrics: Readonly<Record<string, MetricReading>>;
};
const read = (related: readonly string[], terms: readonly GuideTerm[]): MetricReading => ({
  related,
  terms,
});

// Editorial reading paths, not importance rankings or trading signals.
// References are metric keys within the same asset; tests validate every target.
export const readingGuides: Record<AssetSlug, ReadingGuide> = {
  btc: {
    priority: [
      { key: 'etf', label: 'ETF 需求', reason: '先看证券渠道的需求变化' },
      { key: 'blockspace', label: '结算需求', reason: '再看链上空间是否被使用' },
      { key: 'rc', label: '成本基础', reason: '建立链上成本的参考' },
      { key: 'mvrv', label: '估值偏离', reason: '对照市值与成本代理' },
      { key: 'rewards', label: '矿工经济', reason: '核对安全投入的收入基础' },
    ],
    metrics: {
      etf: read(['rc', 'mvrv'], ['etf', 'aum']),
      blockspace: read(['rewards', 'hashrate'], ['utxo', 'subsidy']),
      rc: read(['hodl', 'mvrv'], ['realized-cap', 'utxo']),
      mvrv: read(['rc', 'hodl', 'etf'], ['mvrv', 'realized-cap']),
      hodl: read(['rc', 'mvrv'], ['hodl', 'utxo']),
      hashrate: read(['rewards', 'pools'], ['hashrate', 'pool']),
      pools: read(['hashrate', 'rewards'], ['pool', 'hashrate']),
      rewards: read(['blockspace', 'hashrate'], ['subsidy', 'hashrate']),
    },
  },
  eth: {
    priority: [
      { key: 'stables', label: '资金基础', reason: '先看链上资金存量' },
      { key: 'dex', label: '实际使用', reason: '再看资金是否参与交易' },
      { key: 'chain-fees', label: '主网付费', reason: '核对使用产生的费用' },
      { key: 'blob', label: '扩容需求', reason: '观察 L2 对主网的付费' },
      { key: 'issuance-burn', label: '净供给', reason: '理解发行与销毁的结果' },
    ],
    metrics: {
      etf: read(['stables', 'issuance-burn'], ['etf', 'aum']),
      stables: read(['tvl', 'dex', 'chain-fees'], ['stablecoin', 'dex']),
      tvl: read(['stables', 'dex', 'chain-fees'], ['tvl', 'stablecoin']),
      dex: read(['activity', 'chain-fees', 'stables'], ['dex', 'activity']),
      activity: read(['dex', 'chain-fees'], ['activity', 'dex']),
      'chain-fees': read(['activity', 'issuance-burn', 'blob'], ['fees', 'rev', 'mev']),
      blob: read(['l2', 'issuance-burn'], ['blob', 'l2']),
      'issuance-burn': read(['chain-fees', 'blob', 'staking'], ['supply', 'blob', 'staking']),
      staking: read(['issuance-burn', 'chain-fees'], ['staking', 'apr', 'apy']),
      l2: read(['blob', 'chain-fees'], ['l2', 'tvl', 'blob']),
    },
  },
  bnb: {
    priority: [
      { key: 'stables', label: '资金基础', reason: '先看 BSC 的资金存量' },
      { key: 'dex', label: '交易需求', reason: '再看链上现货换手' },
      { key: 'chain-fees', label: '链上付费', reason: '核对使用带来的费用' },
      { key: 'real-time-burn', label: '实时销毁', reason: '追踪手续费的销毁部分' },
      { key: 'auto-burn', label: '季度销毁', reason: '另看规则化销毁的执行' },
    ],
    metrics: {
      stables: read(['tvl', 'dex'], ['stablecoin', 'tvl']),
      tvl: read(['stables', 'app-fees'], ['tvl', 'fees']),
      dex: read(['activity', 'chain-fees', 'stables'], ['dex', 'activity']),
      activity: read(['dex', 'chain-fees'], ['activity', 'dex']),
      'chain-fees': read(['real-time-burn', 'activity', 'staking'], ['fees', 'rev', 'bep95']),
      'app-fees': read(['dex', 'tvl', 'chain-fees'], ['fees', 'tvl']),
      'auto-burn': read(['real-time-burn', 'chain-fees'], ['auto-burn', 'bep95', 'supply']),
      staking: read(['chain-fees', 'activity'], ['staking', 'fees']),
      'real-time-burn': read(['chain-fees', 'auto-burn'], ['bep95', 'auto-burn']),
    },
  },
  sol: {
    priority: [
      { key: 'stables', label: '资金基础', reason: '先看生态中的资金存量' },
      { key: 'dex', label: '交易需求', reason: '再看链上交易是否持续' },
      { key: 'activity', label: '使用范围', reason: '区分地址扩散与高频换手' },
      { key: 'chain-fees', label: '实际付费', reason: '核对活动对应的经济产出' },
      { key: 'health', label: '网络质量', reason: '结合异常记录判断可用性' },
    ],
    metrics: {
      stables: read(['tvl', 'dex'], ['stablecoin', 'tvl']),
      tvl: read(['stables', 'chain-fees'], ['tvl', 'fees']),
      dex: read(['activity', 'chain-fees', 'stables'], ['dex', 'activity']),
      activity: read(['dex', 'chain-fees', 'health'], ['activity', 'tps']),
      'chain-fees': read(['activity', 'dex', 'supply'], ['fees', 'rev', 'mev']),
      supply: read(['chain-fees', 'validators'], ['supply', 'fdv', 'staking']),
      validators: read(['health', 'supply'], ['staking', 'tps']),
      health: read(['validators', 'activity', 'chain-fees'], ['tps', 'staking']),
    },
  },
  hype: {
    priority: [
      { key: 'perps-volume', label: '交易需求', reason: '先看永续交易的持续性' },
      { key: 'open-interest', label: '仓位风险', reason: '配合清算识别杠杆变化' },
      { key: 'fees-revenue', label: '费用收入', reason: '核对交易产生的经济产出' },
      { key: 'af', label: '实际买入', reason: '追踪收入与买入的差别' },
      { key: 'supply', label: '供给约束', reason: '再结合流通与释放规则' },
    ],
    metrics: {
      'perps-volume': read(['open-interest', 'liquidations', 'fees-revenue'], ['perpetual', 'oi']),
      'open-interest': read(['liquidations', 'perps-volume'], ['oi', 'perpetual']),
      liquidations: read(['open-interest', 'perps-volume'], ['perp-liquidation', 'oi']),
      'fees-revenue': read(['af', 'perps-volume'], ['fees', 'af']),
      af: read(['fees-revenue', 'supply'], ['af', 'supply']),
      stables: read(['dex', 'tvl', 'perps-volume'], ['stablecoin', 'dex']),
      tvl: read(['stables', 'dex'], ['tvl', 'dex']),
      dex: read(['stables', 'tvl', 'perps-volume'], ['dex', 'perpetual']),
      supply: read(['af', 'staking'], ['supply', 'fdv']),
      staking: read(['supply', 'af'], ['staking', 'supply']),
    },
  },
  aave: {
    priority: [
      { key: 'loans', label: '借贷需求', reason: '先看未偿借款的规模' },
      { key: 'reserve-liquidity', label: '池内流动性', reason: '再看单池资金是否紧张' },
      { key: 'reserve-rates', label: '存借利率', reason: '解释资金成本如何变化' },
      { key: 'fees-revenue', label: '协议收入', reason: '核对需求形成的收入' },
      { key: 'buyback', label: '代币去向', reason: '理解回购如何执行与使用' },
    ],
    metrics: {
      tvl: read(['loans', 'fees-revenue', 'reserve-liquidity'], ['tvl', 'utilization']),
      'reserve-liquidity': read(['reserve-rates', 'loans'], ['utilization', 'tvl']),
      'reserve-rates': read(['reserve-liquidity', 'loans'], ['apr', 'apy', 'utilization']),
      loans: read(['fees-revenue', 'reserve-liquidity', 'liquidations'], ['tvl', 'utilization']),
      liquidations: read(['loans', 'reserve-liquidity'], ['lending-liquidation', 'health-factor']),
      'fees-revenue': read(['loans', 'treasury', 'buyback'], ['fees', 'treasury']),
      treasury: read(['fees-revenue', 'buyback', 'supply'], ['treasury', 'supply']),
      buyback: read(['fees-revenue', 'treasury', 'governance'], ['governance', 'treasury']),
      supply: read(['buyback', 'governance'], ['supply', 'fdv']),
      governance: read(['buyback', 'supply', 'reserve-liquidity'], ['governance', 'utilization']),
    },
  },
};
