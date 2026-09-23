export type GuideLink = {
  label: string;
  url: string;
  note: string;
};
export type GuideMetric = {
  key: string;
  group: 1 | 2 | 3;
  title: string;
  purpose: string;
  definition: string;
  reading: string;
  caution: string;
  links: GuideLink[];
};

// Editorial review date, not a promise of live availability or data freshness.
export const guideReviewedAt = '2026-09-23';
const link = (label: string, url: string, note: string): GuideLink => ({ label, url, note });
const ultrasound = link(
  'ultrasound.money · 供给与费用',
  'https://ultrasound.money/',
  '选择 ETH 单位与相同时间窗口；部分分项需要在站内切换。',
);
const blobscan = link(
  'Blobscan · blob 浏览器',
  'https://blobscan.com/',
  '动态页面；按站内统计区间查看 blob 付费，不用 blob 数量代替费用。',
);
const perps = link(
  'DefiLlama · Hyperliquid Perps',
  'https://defillama.com/protocol/hyperliquid-perps',
  '切换 Perp Volume / Fees 和日频图；先核对 Methodology 与市场覆盖集合。',
);
const hypurr = link(
  'HypurrScan · Assistance Fund',
  'https://hypurrscan.io/address/0xfefefefefefefefefefefefefefefefefefefefe',
  '地址来自官方费用文档；动态浏览器内核对成交及余额，未确认提供完整日买入或销毁汇总。',
);
const hyperFees = link(
  'Hyperliquid · 费用机制',
  'https://hyperliquid.gitbook.io/hyperliquid-docs/trading/fees',
  '官方说明 AF 地址、费用转换与销毁机制；不提供某日已执行买入或销毁总额。',
);
const stable = (chain: string, slug: string): GuideMetric => ({
  key: 'stables',
  group: 1,
  title: `${chain} 美元锚定稳定币`,
  purpose: '观察生态内可用于支付、交易和抵押的美元资金基础。',
  definition: `${chain} 范围内美元锚定稳定币的期末美元存量。关注 7 日、30 日变化及较长趋势，跨链资产按来源的桥接计数规则处理。`,
  reading:
    '进入页面先筛选美元锚定币种，查看总量变化由哪些币种贡献，再与本链交易和费用比较。存量扩大但使用不增，可能只是资金停留。',
  caution:
    '页面可能包含非美元稳定币，全部币种合计不直接等于本指标。存量变化还受脱锚、发行赎回与桥接影响，不能直接称为净流入；不重复合并 L1 与 L2。',
  links: [
    link(
      `DefiLlama · ${chain} 稳定币`,
      `https://defillama.com/stablecoins/${slug}`,
      '已核对链级页面；检查币种锚定范围、日期和供应商统计说明。',
    ),
  ],
});
const dex = (chain: string, slug: string): GuideMetric => ({
  key: 'dex',
  group: 2,
  title: `${chain} DEX 日成交额`,
  purpose: '观察链上现货交易需求及应用活跃度。',
  definition: `${chain} 已覆盖现货 DEX 的交易名义额，单位 USD。研究时优先比较完整日及完整 7 / 30 日区间，而非把滚动 24 小时快照相加。`,
  reading:
    '先看日频趋势，再查看成交额集中在哪些协议，结合原生链费用判断交易活跃是否转化为区块空间付费。',
  caution:
    '成交额不是收入或净买入，刷量与短期激励也会推高数值。排除永续市场和中心化交易所，注意聚合器与底层池重复计数。',
  links: [
    link(
      `DefiLlama · ${chain} DEX`,
      `https://defillama.com/dexs/chain/${slug}`,
      '已核对链级页面；选择日频、完整日期与一致的协议集合。',
    ),
  ],
});

export const metricGuides: Record<string, GuideMetric[]> = {
  btc: [
    {
      key: 'etf',
      group: 1,
      title: '现货 ETF 净流量',
      purpose: '观察美国现货 ETF 渠道的持续申购与赎回需求。',
      definition:
        '固定美国现货 BTC ETF 集合在交易日内的净申购减净赎回金额。Farside 表使用百万美元，关注最近完整 5 / 20 个交易日。',
      reading:
        '先确认所有基金已报齐，再观察净流入是否持续、是否集中于少数基金。结合价格和链上成本变化判断需求的持续性。',
      caution:
        '休市不是数据丢失，未披露不是零。基金资产规模也随币价变化，不能用 AUM 增减替代净流量；ETF 也不代表全部机构需求。',
      links: [
        link(
          'Farside · BTC ETF 日流量',
          'https://farside.co.uk/bitcoin-etf-flow-all-data/',
          '已核对公开表；单位 US$m，核对最新披露日期与空白项。',
        ),
      ],
    },
    {
      key: 'rc',
      group: 2,
      title: '已实现市值（Realized Cap）',
      purpose: '观察链上持有成本基础及其变化。',
      definition:
        '将每个 UTXO 按最后移动时的 BTC 价格估值后汇总，单位 USD。它是链上成本代理，关注同来源的水平和 30 日变化。',
      reading:
        '与市场市值并看：价格上涨时成本基础是否同步扩大，价格下跌时是否发生较大规模的成本重置。跨周期比较保持供应商和供应范围一致。',
      caution:
        '币的移动不一定是买卖，自转账也会改变成本记录。已实现市值增长不是等额美元净流入，也不是所有持有者的真实购入成本。',
      links: [
        link(
          'BGeometrics · 市值与已实现市值',
          'https://charts.bgeometrics.com/capitalization.html',
          '已核对图表入口；查看 Realized Cap 序列和最近有效日期。',
        ),
      ],
    },
    {
      key: 'mvrv',
      group: 2,
      title: '同口径 MVRV',
      purpose: '观察市场估值相对链上成本基础的位置。',
      definition:
        '同一供应商、同一日期和供应范围的市场市值除以已实现市值，单位为倍。分母必须有效，不能将另一来源的流通市值直接拼入公式。',
      reading:
        '比值上升表示市场估值相对成本基础扩大，下降则相反。结合历史区间和需求、持有结构观察，避免孤立解读一个点位。',
      caution:
        '它与 Realized Cap 共享成本信息，不是第二组独立证据。没有适用于所有周期的固定买卖阈值；数据延迟会影响当日判断。',
      links: [
        link(
          'BGeometrics · MVRV Ratio',
          'https://charts.bgeometrics.com/mvrv_ratio.html',
          '已核对图表入口；以图上最近有效日期为准，不将延迟值当作即时数据。',
        ),
      ],
    },
    {
      key: 'lth',
      group: 3,
      title: '长期持有者供给',
      purpose: '观察较长期持有群体的供应结构。',
      definition:
        '按照供应商固定的实体、币龄及分类方法归入长期持有者的 BTC 数量；重点观察同口径 30 日绝对变化。',
      reading:
        '供给增加可能意味着更多币进入长期持有类别，减少可能反映老币移动。配合价格与成本变化观察，而不是直接推断“聪明钱”行为。',
      caution:
        '自然老化也会使币进入 LTH，增加不等于主动买入。实体方法与简单 UTXO 币龄阈值不同，跨供应商序列不能直接拼接。',
      links: [
        link(
          'Glassnode · Long-Term Holder Supply',
          'https://studio.glassnode.com/charts/supply.LthSum?a=BTC',
          '已核对图表入口；完整历史或分辨率可能需要登录、订阅。',
        ),
      ],
    },
  ],
  eth: [
    stable('Ethereum L1', 'ethereum'),
    {
      key: 'execution-fees',
      group: 2,
      title: '原生执行费用',
      purpose: '观察用户为 Ethereum L1 执行服务实际支付的 ETH。',
      definition:
        '完整日内执行基础费与优先费之和，单位 ETH；与 blob 费用分开，不含共识发行和链外 MEV 支付。',
      reading:
        '在来源切换 ETH 单位与完整日期，并区分费用数量、gas 用量与单价。结合稳定币资金基础，观察生态使用是否带来持续付费。',
      caution:
        '费用总额不等于销毁量或持币人收入。gas 单价也不等于总费用；仅有 USD 费用时不能直接当作本指标的原生数量。',
      links: [
        link(
          'Etherscan · 每日交易费用',
          'https://etherscan.io/chart/transactionfee',
          '图表地址人工复核待完成：本轮读取受限；若无法访问，可查看下方费用看板。',
        ),
        ultrasound,
      ],
    },
    {
      key: 'blob-fees',
      group: 2,
      title: '原生 blob 费用',
      purpose: '观察数据可用性服务给 Ethereum 带来的实际付费。',
      definition:
        '提交 blob 时实际支付的 blob gas 费用，按完整日汇总为 ETH。与普通执行 gas 独立计价，不能用 blob 数量直接替代。',
      reading:
        '同时看 blob 使用量、单价和费用，区分需求变化与容量升级带来的降价。与执行费比较时使用相同日期与单位。',
      caution:
        'L2 用户支付的总费不是 L2 向 L1 支付的费。容量与参数会变，低费用未必意味着使用量低；此费用与 blob 销毁是同一机制的不同观察角度。',
      links: [blobscan, ultrasound],
    },
    {
      key: 'issuance',
      group: 3,
      title: '共识发行',
      purpose: '观察网络安全激励带来的新增 ETH 供给。',
      definition:
        '共识层在完整日或周内产生的发行数量，单位 ETH；来源若已扣除惩罚，需要保留其净额处理口径。',
      reading:
        '与相同区间的执行销毁、blob 销毁一起看。发行减两类销毁才形成该口径下的净发行，比较时保持区间一致。',
      caution:
        '质押提现和存量代币流转不是新发行。不可把已经净入发行的惩罚再减一次，不能只凭某一天的发行推算未来供给。',
      links: [ultrasound],
    },
    {
      key: 'execution-burn',
      group: 3,
      title: '执行费用销毁',
      purpose: '观察 L1 执行需求对 ETH 供给的消减。',
      definition:
        '执行交易基础费按协议规则销毁的 ETH，完整日或周流量；优先费不计入此项，blob 销毁另列。',
      reading:
        '在看板选择与发行相同的时间窗口，观察销毁是否覆盖新增发行，并分辨持续使用与短时拥堵造成的变化。',
      caution:
        '销毁不是给持币人的现金分红，也不能与执行费相加当作两份收入。费用变低可能来自效率提升，需要结合用量解释。',
      links: [ultrasound],
    },
    {
      key: 'blob-burn',
      group: 3,
      title: 'blob 费用销毁',
      purpose: '观察数据可用性付费对 ETH 供给的直接影响。',
      definition:
        '按照 blob 费用机制销毁的 ETH，使用与共识发行、执行销毁相同的完整区间。这里关注供给侧影响。',
      reading:
        '查看 blob 费用分项，确认与总销毁的包含关系，再与执行销毁比较贡献。若来源只显示总销毁，仍需单独核实 blob 部分。',
      caution:
        'blob 费用与其销毁不能重复加进总费用；总销毁也不能直接充当 blob 销毁。缺少拆分数据时，不根据占比猜测。',
      links: [blobscan, ultrasound],
    },
  ],
  bnb: [
    stable('BSC', 'bsc'),
    dex('BSC', 'bsc'),
    {
      key: 'native-fees',
      group: 2,
      title: 'BSC 原生链费用',
      purpose: '观察链上活动转化为 BNB gas 付费的程度。',
      definition:
        'BSC 上完整日内实际支付的交易费用，单位 BNB。范围为 BSC，不混入 opBNB 或中心化交易所业务。',
      reading:
        '与相同日期的 DEX 成交额结合看，区分活跃交易增加和 gas 定价变化。需要时打开具体交易核对 fee 字段与原生单位。',
      caution:
        'USD 费用也受 BNB 价格影响，不能替代原生费；链费用不是 Binance 公司收入。实时销毁只与相应费用机制相关，不等于全部费用。',
      links: [
        link(
          'BscScan · 每日交易费用',
          'https://bscscan.com/chart/transactionfee',
          '本轮页面读取受限，需手动核对单位与可用性。',
        ),
        link(
          'BscScan · 交易费用字段说明',
          'https://info.bscscan.com/txs/',
          '官方浏览器说明与站内入口；用于查单笔费用，不替代完整日汇总。',
        ),
      ],
    },
    {
      key: 'burn',
      group: 3,
      title: '已执行季度 Auto-Burn',
      purpose: '观察季度供给收缩机制的实际执行。',
      definition:
        '已完成的季度 Auto-Burn 数量，单位 BNB，须对应执行季度、公告和链上证据。它与按区块发生的实时费用销毁分开。',
      reading:
        '查看历史已执行记录，再沿交易链接核对数量和日期。比较季度变化时同时检查价格、区块数及机制参数变化。',
      caution:
        '下一次销毁估算和等待执行数量都不算已执行。季度事件不能伪造成每日新增值，也不能用来代替短期使用热度。',
      links: [
        link(
          'BNBBurn · Auto-Burn 历史与计划',
          'https://bnbburn.info/',
          '动态看板；选择历史与已执行记录。加载占位零或预计数量不可作为实际销毁证据。',
        ),
      ],
    },
  ],
  sol: [
    stable('Solana', 'solana'),
    dex('Solana', 'solana'),
    {
      key: 'native-fees',
      group: 2,
      title: 'Solana 原生链费用',
      purpose: '观察网络使用与区块空间竞争带来的 SOL 付费。',
      definition:
        '完整日的链上基础费和优先费，单位 SOL；明确投票交易是否计入，Jito tips 等额外支付单独观察。',
      reading:
        '进入分析页的费用统计，检查原生单位、日期及费用构成，与交易需求一起观察。优先费上升可能反映拥堵或特定应用的竞争。',
      caution:
        '总费、非投票费与 tips 的范围不同，不能无条件相加。SOL 价格会影响美元费用，验证者收入也不能直接视为所有持币人的收入。',
      links: [
        link(
          'Solscan · 网络分析',
          'https://solscan.io/analytics',
          '已核对分析页；从 Analytics 选择费用相关统计，核对 SOL 单位和组成。',
        ),
      ],
    },
    {
      key: 'supply-change',
      group: 3,
      title: '7 日总供给变化',
      purpose: '观察发行与供给消减共同造成的 SOL 数量变化。',
      definition:
        '同一来源当前总供给减七日前总供给，单位 SOL。两端必须采用一致的 total supply 口径与对齐时间。',
      reading:
        '先查看来源的总供给定义，再寻找同口径历史端点，与费用和发行背景对照。只有一个最新供给值时，无法确认七日变化。',
      caution:
        '总供给与流通供给不同，质押解锁也不自动等于新增发行。不能用流通供给差分、年度通胀率或两家供应商的端点代替。',
      links: [
        link(
          'Solscan · SOL Supply',
          'https://solscan.io/',
          '已核对首页 SOL Supply 入口；提供供给参考，未确认可直接取得完整 7 日差分。',
        ),
      ],
    },
  ],
  hype: [
    {
      key: 'perps',
      group: 1,
      title: '平台永续完整日成交额',
      purpose: '观察 Hyperliquid 永续业务的使用强度。',
      definition:
        '平台固定市场集合内全部永续交易的名义成交额，单位 USD / 完整日。不是 HYPE 代币自身的成交额，也不包括现货交易。',
      reading:
        '选择 Perp Volume 的日频图，确认传统市场与 HIP-3 等覆盖范围及其变更，再比较 7 / 30 日完整区间。',
      caution:
        '含杠杆的名义额不是净资金流入，单币合约不代表整个平台。市场集合扩展、激励和高频交易均可能影响可比性。',
      links: [perps],
    },
    {
      key: 'fees',
      group: 2,
      title: 'Perps 实付日费用',
      purpose: '观察永续交易使用产生的真实付费。',
      definition:
        '永续业务使用者实际支付的完整日费用，单位 USD。记录返佣、builder fees 和市场覆盖规则，现货费用分开。',
      reading:
        '在看板选择 Fees，与同区间成交额观察费率与业务结构变化；再对照 AF 实际买入，检查价值传导。',
      caution:
        'Fees、Revenue 与 Holders Revenue 不同。按规则计算的收入分配不能代替已执行回购记录，交易额增加也不必然带来同比例费用。',
      links: [perps],
    },
    {
      key: 'af-buy',
      group: 2,
      title: 'AF 实际买入',
      purpose: '观察业务收入是否转化为已执行的 HYPE 买入。',
      definition:
        'Assistance Fund 在完整区间内实际成交购入的 HYPE 数量，并可附对应成交金额。以交易记录为证据，而非按收入比例估算。',
      reading:
        '在浏览器核实 AF 地址身份和买入成交，区分外部转入、成交与余额变化，再与同期费用进行对照。',
      caution:
        '余额增加不一定来自买入，预定收入分配不等于已成交。买入与确认销毁是两项不同事实，不能自动互相推定。',
      links: [hypurr, hyperFees],
    },
    {
      key: 'af-burn',
      group: 2,
      title: 'AF 确认销毁',
      purpose: '观察 HYPE 供给是否发生可验证的永久消减。',
      definition:
        '按当前官方说明，AF 中的 HYPE 被销毁并移出流通及总供给。本指标跟踪经机制与链上证据确认的 HYPE 数量，保留确认时点、地址及规则版本。',
      reading:
        '核对协议说明和具体链上事件，区分回购持仓、锁定与销毁。确认发生的区间与实际买入区间可能不同。',
      caution:
        '官方销毁规则说明的是机制，完整日数量仍需核对执行记录和生效时点。不能将任意基金持仓视为销毁，也不能将累计余额误当当日新增销毁。',
      links: [hypurr, hyperFees],
    },
    {
      key: 'plan',
      group: 3,
      title: '未来 30 日释放计划',
      purpose: '了解可预见的流通供给压力和潜在释放事件。',
      definition:
        '以当前观察日为起点，未来 30 日计划解锁或释放的 HYPE 数量，区分团队、投资者、生态等类别并标注计划版本。',
      reading:
        '在归属时间表中查看下一批事件、受益类别、日期与数量；计划更新时重新核对，并与实际流通变化并列观察。',
      caution:
        '计划解锁不等于已经进入流通，也不等于立即卖出。估计日期、线性释放和一次性释放不可混淆，已释放数据不能充当未来计划。',
      links: [
        link(
          'Tokenomist · HYPE 释放时间表',
          'https://tokenomist.ai/hyperliquid',
          '已核对项目页面；部分明细可能需登录或订阅，注意估算与确认事件的区别。',
        ),
      ],
    },
    {
      key: 'supply-change',
      group: 3,
      title: '7 日流通供给变化',
      purpose: '观察实际流通量是否随释放、回购或其他事件改变。',
      definition:
        '同一来源当前流通 HYPE 数量减七日前流通数量，单位 HYPE。需明确基金、团队、锁定账户是否计入流通。',
      reading:
        '先核对 circulating supply 定义，再取得同源历史端点；结合未来释放计划与已确认链上事件解释变化。',
      caution:
        '流通量是供应商定义，口径调整也会产生跳变。总供给、解锁计划或单个基金余额都不能代替七日流通量差分。',
      links: [
        link(
          'Tokenomist · HYPE 供给与归属',
          'https://tokenomist.ai/hyperliquid',
          '供给与释放参考入口；未确认公开页能直接提供同口径 7 日流通量差分。',
        ),
        link(
          'HypurrScan · 代币浏览器',
          'https://hypurrscan.io/',
          '浏览器入口；需站内定位 HYPE 并核对供给定义，不保证提供可比较的七日流通供给端点。',
        ),
      ],
    },
  ],
};
