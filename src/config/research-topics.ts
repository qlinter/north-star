// A metric can inform several questions. Only compare like-for-like definitions.
export const researchTopics = [
  {
    id: 'etf',
    name: 'ETF 与机构资金',
    question: '现货 ETF 的需求在持续吗？',
    focus: '对齐交易日与币种，分开看单日净流入和多日累计，留意资金是否集中在一只基金。',
    keys: ['etf'],
  },
  {
    id: 'capital',
    name: '链上资金与稳定币',
    question: '资金停留在哪些链上，进入了哪些应用？',
    focus: '用相同日期和相同统计选项观察稳定币存量与 TVL，检查币价变化和重复计算。',
    keys: ['stables', 'tvl'],
  },
  {
    id: 'demand',
    name: '链上交易与用户需求',
    question: '活跃度增加，付费需求也在增长吗？',
    focus: '对照活跃地址、成交量和区块空间需求，区分现货、永续与扩容网络。',
    keys: ['activity', 'dex', 'blockspace', 'blob', 'l2', 'perps-volume'],
  },
  {
    id: 'fees',
    name: '协议费用与收入',
    question: '用户付出的费用，最终由谁获得？',
    focus: '分别核对链费用、应用费用和协议留存收入。跨项目比较前先确认收入归属。',
    keys: ['chain-fees', 'app-fees', 'fees-revenue', 'treasury'],
  },
  {
    id: 'valuation',
    name: '估值与持有成本',
    question: '当前估值与持有者成本相距多远？',
    focus: '把已实现市值、MVRV 和持币年龄放在同一周期看，检查成本基础与持有结构是否同步变化。',
    keys: ['rc', 'mvrv', 'hodl'],
  },
  {
    id: 'supply',
    name: '代币供给与价值捕获',
    question: '使用需求如何传导到代币持有者？',
    focus:
      '把发行、销毁、回购与分配分开记录，区分治理提案和实际执行。BTC 可从矿工奖励观察新增供给。',
    keys: [
      'rewards',
      'issuance-burn',
      'auto-burn',
      'real-time-burn',
      'supply',
      'buyback',
      'governance',
      'af',
    ],
  },
  {
    id: 'risk',
    name: '杠杆与市场风险',
    question: '杠杆是否集中，流动性能否承受压力？',
    focus: '对照持仓或借款规模、可用流动性与清算记录。借贷和永续的清算口径不同。',
    keys: [
      'reserve-liquidity',
      'reserve-rates',
      'loans',
      'liquidations',
      'open-interest',
      'aave/tvl',
    ],
  },
  {
    id: 'security',
    name: '网络安全与经济性',
    question: '谁在维护网络，激励能否持续？',
    focus: '先区分工作量证明和权益证明，再核对算力或质押集中度、验证者表现与网络运行情况。',
    keys: ['hashrate', 'pools', 'rewards', 'staking', 'validators', 'health'],
  },
];
export function topicsFor(slug: string, key: string) {
  const id = slug === 'aave' && key === 'tvl' ? 'aave/tvl' : key;
  return researchTopics.filter((t) => t.keys.includes(id)).map((t) => t.id);
}
