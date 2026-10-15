// Short reading aids. Metric-specific definitions and source scopes remain authoritative.
export const guideGlossary = {
  tvl: {
    label: 'TVL · 锁仓总价值',
    definition:
      '统计范围内合约持有资产的估值，通常以美元表示。币价变化也会改变 TVL；比较前固定网络、协议版本和统计开关。',
  },
  stablecoin: {
    label: '稳定币',
    definition:
      '以维持某种参考价值为目标的代币。参考对象可能是美元或其他资产，价格仍可能偏离锚定；链上存量增加不等于新增外部资金。',
  },
  dex: {
    label: 'DEX · 去中心化交易所',
    definition:
      '通过链上协议进行兑换的交易场所。本指南的 DEX 成交卡采用现货范围；成交额是换手流量，不是净流入或收入。',
  },
  activity: {
    label: '活跃地址',
    definition:
      '在指定窗口内符合来源活动规则的去重地址。一个人可有多个地址，自动化程序也可活动，因此不能直接当作用户人数。',
  },
  fees: {
    label: 'Fees / Revenue · 费用与收入',
    definition:
      'Fees 是用户支付的费用，Revenue 是按来源规则归协议或网络的部分。收入未必已扣除全部开支，也未必归代币持有人；先读对应方法。',
  },
  mev: {
    label: 'MEV · 最大可提取价值',
    definition:
      '通过调整交易的纳入、排除或排序所能提取的价值。它可能影响验证者收益和交易执行，不能与手续费不加区分地相加。',
  },
  rev: {
    label: 'REV · 链的实际经济价值',
    definition:
      '来源用于描述链上经济价值的指标，可能纳入交易费用与 MEV。各链和来源的覆盖不同，不能默认等于 Revenue 或全部归持币人。',
  },
  etf: {
    label: 'ETF · 交易所交易基金',
    definition:
      '可在证券交易所买卖的基金。本指南观察美国现货产品的净申购与赎回；该渠道不代表全球全部资金需求。',
  },
  aum: {
    label: 'AUM · 管理资产规模',
    definition:
      '基金等产品所管理资产的估值余额，受申赎与价格共同影响。AUM 的增加不能直接当作同额资金净流入。',
  },
  utxo: {
    label: 'UTXO · 未花费交易输出',
    definition:
      'Bitcoin 中尚未被后续交易花费的输出，是链上余额和币龄分析的基础。同一钱包可能控制多个 UTXO，输出数量不等于持有人数量。',
  },
  'realized-cap': {
    label: '已实现市值',
    definition:
      '按各币最后在链上移动时的价格估值并汇总，是成本基础的代理。自转账或托管迁移也会重置价格，不能等同真实购币成本。',
  },
  mvrv: {
    label: 'MVRV · 市值与已实现市值之比',
    definition:
      '通常为流通市值除以已实现市值，表示市场估值相对链上成本代理的偏离。MVRV 比率与 MVRV Z-Score 不同，也不是固定买卖阈值。',
  },
  hodl: {
    label: 'HODL Waves · 币龄分布',
    definition:
      '按最后一次链上移动距今的时间，将供给划入不同年龄带。它描述币的移动历史，不能直接识别实际持有人或其买卖意图。',
  },
  hashrate: {
    label: '算力与难度',
    definition:
      '算力是全网哈希计算能力的估计，难度是出块条件的协议参数。算力短期估计受随机出块影响，两者不是即时同步变化。',
  },
  subsidy: {
    label: '区块补贴',
    definition:
      '按协议规则随新区块发行的 BTC；矿工区块奖励还包含交易手续费。补贴、手续费与扣除电力设备成本后的利润需分开。',
  },
  pool: {
    label: '矿池',
    definition:
      '协调矿工出块并分配收益的协作方式。矿池出块份额不等于独立矿工、硬件所有权或最终控制实体的完整分布。',
  },
  blob: {
    label: 'Blob · 数据块',
    definition:
      'Ethereum 为数据可用性提供的数据载体，常用于 L2 发布数据。使用量与单价分别变化，更多 blob 不一定带来同比例付费或销毁。',
  },
  l2: {
    label: 'L2 · 二层网络',
    definition:
      '在 Ethereum 等基础层之上扩展执行的网络，不同方案依赖的安全与数据可用性条件不同。L2 活跃增长不一定同比增加主网收入。',
  },
  staking: {
    label: '质押与验证者',
    definition:
      '按协议规则委托或投入原生代币参与网络验证。登记节点、活跃验证者、服务商和独立控制实体是不同集合，需按各网络口径阅读。',
  },
  'auto-burn': {
    label: 'Auto-Burn · 季度销毁',
    definition:
      'BNB 按规则计算并按季度执行的销毁机制。测算、等待执行和已执行是不同状态，估计数量不能计入实际供给缩减。',
  },
  bep95: {
    label: 'BEP-95 · 实时销毁',
    definition:
      '从 BSC 的 gas 费用中销毁一部分 BNB 的机制，独立于季度 Auto-Burn。不是全部手续费，也不能将两种销毁记录重复计算。',
  },
  supply: {
    label: '流通量 / 总供给',
    definition:
      '流通量由来源按其规则认定；总供给通常是已发行减已销毁。二者之差不直接等于下期解锁、可出售数量或卖压。',
  },
  fdv: {
    label: 'FDV · 完全稀释估值',
    definition:
      '按当前价格乘以来源采用的供给基数推算的估值。先核对基数为总量还是最大量；它不代表未来实际投入资金，也不承诺该价格不变。',
  },
  tps: {
    label: 'TPS · 每秒交易数',
    definition:
      '每秒被统计的交易数量。是否包含投票、失败或系统交易取决于来源和网络，不能直接代表用户交易或跨链性能高低。',
  },
  perpetual: {
    label: '永续合约',
    definition:
      '没有固定到期日的衍生品，仓位通常涉及保证金、资金费率和清算。名义成交额包含杠杆敞口，不能当作现货买入或新增资金。',
  },
  oi: {
    label: 'OI · 未平仓合约规模',
    definition:
      '尚未平掉的合约仓位规模，常按名义美元价值统计。每份合约都有多空双方，OI 增加本身不能说明市场净看多或净流入。',
  },
  'perp-liquidation': {
    label: '永续清算',
    definition:
      '仓位触发保证金条件后被强制减仓或平仓。此处清算额采用合约名义价值，不等于用户保证金损失或平台坏账。',
  },
  af: {
    label: 'AF · Assistance Fund',
    definition:
      'Hyperliquid 的 Assistance Fund。本指南区分按方法归属的收入、地址实际买入 HYPE 和后续去向；分配比例不是已执行买入记录。',
  },
  utilization: {
    label: '资金利用率',
    definition:
      '描述单个资产池有多少资金被借用。简化口径为借款除以可用流动性加借款，实际计息与分母按版本规则；不能用全协议借款/TVL 替代。',
  },
  apr: {
    label: 'APR · 年化利率',
    definition:
      '按年表示、未包含复利效果的利率。借贷利率可能随时间变化，今天的 APR 不能直接预测全年实际利息。',
  },
  apy: {
    label: 'APY · 年化收益率',
    definition:
      '包含特定复利假设的年化比率。与 APR 比较时固定复利与奖励口径；显示的年化数值不保证未来收益。',
  },
  'health-factor': {
    label: 'HF · 健康因子',
    definition:
      'Aave 用于衡量借贷头寸抵押保障的比率，简化为抵押价值乘加权清算阈值再除以债务。低于 1 时可能触发清算，需按市场规则核对。',
  },
  'lending-liquidation': {
    label: '借贷清算',
    definition:
      '抵押借贷头寸不再满足条件时，按规则偿还债务并处置抵押品。本卡采用被收取抵押品的美元额，不等于偿还债务或协议损失。',
  },
  treasury: {
    label: '财库',
    definition:
      '协议或组织所管理的资产储备。估值可能包含自有代币、锁定或用途受限资产，不能全部视为现金或可立即支出的资金。',
  },
  governance: {
    label: '治理与执行',
    definition:
      '参与者按协议流程提出和决定参数、预算等事项。讨论、投票通过、排队与链上执行是不同阶段，需检查最终执行状态。',
  },
} as const;

export type GuideTerm = keyof typeof guideGlossary;
