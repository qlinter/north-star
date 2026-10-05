import type { AssetSlug } from './market-catalog.ts';

export type GuideLink = { label: string; url: string; note: string };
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

// Anonymous access review, not the data timestamp or an uptime guarantee.
// Each URL is recorded in docs/validation/public-guide-links.json.
export const guideReviewedAt = '2026-09-24';
const link = (label: string, url: string, note: string): GuideLink => ({ label, url, note });
const chainPage = (chain: string, slug: string) =>
  link(
    `DefiLlama · ${chain} TVL 与排名`,
    `https://defillama.com/chain/${slug}`,
    '查看链级 TVL 与协议排名；先核对日期、统计选项和协议覆盖范围。',
  );
const stable = (chain: string, slug: string, group: 1 | 3 = 1): GuideMetric => ({
  key: 'stables',
  group,
  title: `${chain} 稳定币存量`,
  purpose: '观察生态中交易、支付与抵押的资金基础。',
  definition:
    '本链已覆盖稳定币的美元估值存量，按币种与锚定类型分解；页面提供当前规模及 7 / 30 日变化。',
  reading:
    '查看增长是否持续、由哪些币种贡献。结合 TVL、成交和费用，区分资金停留与实际使用；研究美元资金时只比较美元锚定币。',
  caution:
    '合计可能包含非美元稳定币。存量变化受币价、发行赎回和桥接影响，不等于净流入；跨链资产不可重复相加。',
  links: [
    link(
      `DefiLlama · ${chain} 稳定币`,
      `https://defillama.com/stablecoins/${slug}`,
      '直接查看链级总量、变化与币种构成；不是资金净流入表。',
    ),
  ],
});
const tvl = (chain: string, slug: string, group: 1 | 3 = 1): GuideMetric => ({
  key: 'tvl',
  group,
  title: `${chain} DeFi 锁仓规模`,
  purpose: '观察资金是否进入应用，以及生态是否依赖少数协议。',
  definition:
    'DefiLlama 覆盖协议的链级 TVL，单位 USD；协议排名提供规模与变化，借款和重复计数取决于页面选项。',
  reading:
    '比较 7 / 30 日方向、头部集中度及应用类型。与稳定币存量一起看，区分币价上涨带来的估值变化和新增资产。',
  caution:
    'TVL 不是收入、用户数或净流入，借贷循环与流动性质押可能重复计数。' +
    (slug === 'hyperliquid-l1'
      ? '链级口径不能代替 HyperCore 保证金或纯 HyperEVM TVL。'
      : '比较时保持同一统计选项与协议范围。'),
  links: [chainPage(chain, slug)],
});
const dex = (chain: string, slug: string, group: 2 | 3 = 2): GuideMetric => ({
  key: 'dex',
  group,
  title: `${chain} DEX 成交与集中度`,
  purpose: '观察链上现货交易需求及其持续性。',
  definition:
    '本链已覆盖现货 DEX 的名义成交额，单位 USD；查看 24 小时、7 日与协议排名，与永续成交分开。',
  reading:
    '观察多个完整区间是否持续增长、交易是否集中于单一协议，再与链费用比较。不叠加重叠的滚动 24 小时快照。',
  caution:
    '成交不是收入或净买入；机器人、刷量和激励会放大数值。注意聚合器与底层池重复计数，覆盖以供应商说明为准。',
  links: [
    link(
      `DefiLlama · ${chain} DEX`,
      `https://defillama.com/dexs/chain/${slug}`,
      slug === 'hyperliquid-l1'
        ? '公开链级成交与排名，不代表全部 HyperCore 现货。'
        : '公开链级成交总量与协议排名，核对时间窗口和覆盖协议。',
    ),
  ],
});
const activity = (chain: string, slug: string): GuideMetric => ({
  key: 'activity',
  group: 2,
  title: '活跃地址与交易次数',
  purpose: '判断使用是否扩散，而非只由成交金额增长驱动。',
  definition: '链总览的 Active Addresses 与 Transactions 计数，优先在相同时间窗口内比较趋势。',
  reading:
    '结合地址交易频率、费用与 DEX 成交，识别使用规模和强度是否同时增长；先核对字段的更新时间和缺口。',
  caution:
    '地址不是独立用户，交易不等于经济活动。机器人、自转账和失败交易的纳入规则会影响比较，不跨链直接排名。' +
    (slug === 'solana' ? '另需核对是否包含投票交易。' : ''),
  links: [
    link(
      `DefiLlama · ${chain} 活跃与交易`,
      `https://defillama.com/chain/${slug}`,
      '在 Key Metrics 查看 Active Addresses / Transactions；核对 24h 窗口及更新时间。',
    ),
  ],
});
const chainFees = (chain: string, slug: string): GuideMetric => ({
  key: 'chain-fees',
  group: 2,
  title: '链手续费与收入',
  purpose: '观察区块空间需求是否形成持续付费。',
  definition:
    '总览的 Chain Fees / Chain Revenue，单位 USD；若提供 Chain REV 则单独阅读，不与费用相加。它们采用不同分配口径。',
  reading:
    '对照交易与币价，区分使用增长和美元估值上涨；按方法说明区分用户付费、链收入与验证者所得。',
  caution:
    '链费用不等于应用费用、持币人收入或原生币数量。' +
    (slug === 'solana'
      ? '含 MEV 的 REV 与费用不可互换。'
      : slug === 'ethereum'
        ? '执行与 blob 的原生数量另行核对。'
        : '不要用美元估值变化直接推断 BNB 付费数量。'),
  links: [
    link(
      `DefiLlama · ${chain} 链费用`,
      `https://defillama.com/chain/${slug}?chainFees=true&events=false&tvl=false`,
      '链费用入口；顶部核对 Chain Fees / Chain Revenue 的 USD 数值，应用协议费用排名不代替链手续费。',
    ),
  ],
});
const etf = (symbol: string, url: string): GuideMetric => ({
  key: 'etf',
  group: 1,
  title: '美国现货 ETF 净流量',
  purpose: '观察证券渠道持续申购与赎回的需求。',
  definition: `美国现货 ${symbol} ETF 交易日净流量；Farside 表以百万美元（US$m）列出单只基金与合计。`,
  reading: '确认基金报齐后比较最近完整 5 / 20 个交易日及基金贡献，不只看某一天的大额流入。',
  caution: '休市不是缺数据，空白不是零；AUM 随币价变化，不能代替净流量。ETF 不代表全部机构需求。',
  links: [
    link(`Farside · ${symbol} ETF`, url, '无需账户查看日流量表；核对单位、完整交易日与未披露项。'),
  ],
});
const supply = (symbol: string, slug: string): GuideMetric => ({
  key: 'supply',
  group: 3,
  title: `${symbol} 流通与总供给`,
  purpose: '观察已流通规模、总量及潜在稀释空间。',
  definition:
    'CoinGecko 公开概览的 Circulating Supply、Total Supply，以及可用时的 Max Supply、FDV；数量和美元估值分别阅读。',
  reading:
    '比较流通与总量差距，再核对锁仓和未流通代币的处理。市值与 FDV 差距只提示潜在稀释，不给出释放日期。',
  caution:
    '这是当前快照，不是已核验的 7 日供给差分或未来 30 日解锁表。总量不等于流通量，释放也不等于立即卖出。',
  links: [
    link(
      `CoinGecko · ${symbol} 供给概览`,
      `https://www.coingecko.com/en/coins/${slug}`,
      '公开概览中查看流通、总量与 FDV；不需要购买 API 或订阅。',
    ),
  ],
});
const ultrasound = link(
  'ultrasound.money · 供给与销毁',
  'https://ultrasound.money/',
  '等待动态面板加载，选择相同区间与 ETH 单位，查看发行、销毁和净变化。',
);
const perps = link(
  'DefiLlama · Hyperliquid Perps',
  'https://defillama.com/protocol/hyperliquid-perps',
  '公开查看 Perp Volume、Open Interest、Liquidations、Fees / Revenue；核对各项 Methodology。',
);
const burn = link(
  'BNB Burn · 销毁看板',
  'https://bnbburn.info/',
  '等待面板加载；季度已执行值、下一季度估计与实时销毁分别显示。',
);
const mining = link(
  'mempool · 挖矿看板',
  'https://mempool.space/mining',
  '公开动态看板；分别查看奖励统计、矿池分布、算力与难度。',
);
const valuation = link(
  'Look Into Bitcoin · 成本与估值',
  'https://www.lookintobitcoin.com/charts/mvrv-zscore/',
  '基础图公开；通过图例查看 Realized Cap / MVRV / Z-Score，勿将比率与 Z 分数混用。',
);
const aaveProtocol = link(
  'DefiLlama · Aave 协议总览',
  'https://defillama.com/protocol/aave',
  'Aave (Combined) 汇总来源覆盖的版本与网络；查看字段、时间窗口及 Methodology，不与单版本重复相加。',
);

export const metricGuides: Record<AssetSlug, GuideMetric[]> = {
  aave: [
    {
      key: 'tvl',
      group: 1,
      title: '协议锁仓规模与网络分布',
      purpose: '观察借贷资金基础及网络集中度。',
      definition: '协议合约持有资产的美元估值 TVL，按网络拆分；采用来源 Combined 覆盖范围。',
      reading: '保持版本与统计选项一致，结合币价及借款规模观察变化。',
      caution: '不是 AAVE 代币质押量、全部存款或净流入；不叠加 Combined 与其子版本。',
      links: [aaveProtocol],
    },
    {
      key: 'reserve-liquidity',
      group: 1,
      title: '资金利用率与可用流动性',
      purpose: '观察具体资产池的借贷需求与即时资金余量。',
      definition:
        'Aave V3 Ethereum Core 资产池的 Utilization rate 与 Available liquidity；比例和资产数量 / USD 估值分别阅读。',
      reading:
        '以 USDC 池为入口，先核对网络、版本和资产。结合总存入与总借款观察利用率，并核对可用流动性及供给 / 借款上限。',
      caution:
        '单池利用率不代表整个协议；达到借款上限与流动性不足不同。可用流动性不保证个人一定可提取或借入，仍受资产状态与抵押限制影响。',
      links: [
        link(
          'Aave · Ethereum V3 USDC 池',
          'https://app.aave.com/reserve-overview/?underlyingAsset=0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48&marketName=proto_mainnet_v3',
          '顶部查看 Available liquidity / Utilization rate；当前入口限定 Ethereum V3 Core 的 USDC 池，无需连接钱包查看公共字段。',
        ),
        link(
          'Aave · 市场数据说明',
          'https://aave.com/docs/aave-v3/markets/data',
          '字段和市场范围说明，非实时报表。',
        ),
      ],
    },
    {
      key: 'reserve-rates',
      group: 1,
      title: '存借利率与利率曲线',
      purpose: '观察资金使用成本及利率对借贷需求的响应。',
      definition:
        '具体资产池的 Supply APY、Variable Borrow APY 与 Interest rate model；历史图可使用 APR，需区分年化与复利口径。',
      reading:
        '以 Ethereum V3 Core 的 USDC 池为例，同池比较存入和借入利率，再查看当前与目标利用率在利率曲线中的位置。',
      caution:
        '当前年化率会变化，不能推算固定未来收益；APY、APR 与激励奖励不可直接混用，不跨网络、版本或资产简单比较。',
      links: [
        link(
          'Aave · USDC 池利率与模型',
          'https://app.aave.com/reserve-overview/?underlyingAsset=0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48&marketName=proto_mainnet_v3',
          'Supply Info / Borrow info 查看 APY，历史图标注 APR，页面底部查看 Interest rate model。',
        ),
        link(
          'Aave · 存入利率机制',
          'https://aave.com/help/supplying/supply-tokens',
          '说明利用率和治理参数如何影响存入利率，非收益承诺或操作推荐。',
        ),
      ],
    },
    {
      key: 'loans',
      group: 1,
      title: '未偿借款规模',
      purpose: '观察实际借贷需求。',
      definition: 'Active Loans 为来源覆盖市场的当前借款美元余额。',
      reading: '与同范围 TVL、费用趋势一起看，区分借款需求和资产价格影响。',
      caution: '余额不是新增放款或独立借款人数；Active Loans / TVL 不能直接当作单个资金池利用率。',
      links: [aaveProtocol],
    },
    {
      key: 'liquidations',
      group: 1,
      title: '抵押资产清算规模',
      purpose: '观察抵押借贷的市场压力。',
      definition: 'Collateral Liquidated 是清算中被收取抵押品的美元价值，按 24h / 7d / 30d 阅读。',
      reading: '结合同期价格与借款余额，观察清算放量后借贷规模能否稳定。',
      caution: '不等于永续爆仓、净损失或协议坏账；零与缺失分开，不累加重叠窗口。',
      links: [aaveProtocol],
    },
    {
      key: 'fees-revenue',
      group: 2,
      title: '借贷费用与协议收入',
      purpose: '观察业务需求如何形成经济产出。',
      definition: 'Fees 与 Revenue 分别对应用户付费及协议所得；借款利息等分项随版本方法不同。',
      reading: '比较相同 7 / 30 日窗口，核对 Methodology 和网络贡献。',
      caution: '两者不相加；协议收入不等于持币人分红、净利润或已执行回购。',
      links: [aaveProtocol],
    },
    {
      key: 'treasury',
      group: 2,
      title: '财库规模与资产构成',
      purpose: '观察协议储备的构成。',
      definition: 'Treasury 按主要资产、稳定币、自有代币和其他资产展示美元估值。',
      reading: '区分自有 AAVE 与外部资产，留意价格变化对储备估值的影响。',
      caution: '财库不是可自由支配现金或持币人收益，不从余额推算日收入。',
      links: [aaveProtocol],
    },
    {
      key: 'buyback',
      group: 3,
      title: '回购机制与代币去向',
      purpose: '了解收入与代币之间的治理安排。',
      definition:
        '官方文档说明 DAO 使用协议收入回购 AAVE，购得代币进入生态储备，用于治理批准的计划。',
      reading: '区分预算、执行成交和储备用途；实际金额与时间另查原始执行记录。',
      caution: '本入口为机制文档，不是实时成交表；回购不自动销毁，也不保证固定预算或分红。',
      links: [
        link(
          'Aave · 代币与回购文档',
          'https://aave.com/docs/ecosystem/aave',
          '阅读 AAVE Buyback Program；不将文档预算当作实际回购数量。',
        ),
      ],
    },
    supply('AAVE', 'aave'),
    {
      key: 'governance',
      group: 3,
      title: '治理权与提案执行流程',
      purpose: '了解部署与参数变更的决策方式。',
      definition: '官方 Governance 文档说明提案权、投票权、委托和链上执行流程。',
      reading: '核对治理范围，实际变更以提案状态及执行证据为准。',
      caution: '治理文档不是参与率报表；论坛讨论、投票通过与链上执行属于不同阶段。',
      links: [
        link(
          'Aave · 治理文档',
          'https://aave.com/docs/ecosystem/governance',
          '公开机制说明；不要求连接钱包阅读，不提供未经核验的投票统计。',
        ),
      ],
    },
  ],
  btc: [
    etf('BTC', 'https://farside.co.uk/bitcoin-etf-flow-all-data/'),
    {
      key: 'blockspace',
      group: 1,
      title: '区块空间需求与交易费率',
      purpose: '观察网络结算需求与短期拥堵程度。',
      definition:
        'mempool 公开显示待确认交易、预估区块、近期已确认区块及费率分布，费率以 sat/vB 表示。',
      reading:
        '结合积压规模、确认节奏与费率观察需求，分清预估待打包区块与已经确认区块。连续观察比单个高费交易更有意义。',
      caution:
        '推荐费率不是全网手续费收入或真实用户数；单次拥堵可能由批量操作推动，估计确认时间不是承诺。',
      links: [
        link(
          'mempool · 交易与区块',
          'https://mempool.space/',
          '无需账户查看实时内存池、区块与交易费率。',
        ),
      ],
    },
    {
      key: 'rc',
      group: 2,
      title: '已实现市值与成本基础',
      purpose: '观察链上持有成本基础及其变化。',
      definition:
        '每个 UTXO 按最后移动时的价格估值后汇总为 Realized Cap（USD），属于链上成本代理。',
      reading:
        '在图例查看 Realized Cap，与 Market Cap 同源比较，观察上涨时成本基础是否扩大、下跌时是否明显重置。',
      caution:
        '自转账也会改变成本记录，增长不是等额现金流入或所有持有者真实购入成本；与 MVRV 共享信息，不能当作两组独立证据。',
      links: [valuation],
    },
    {
      key: 'mvrv',
      group: 2,
      title: 'MVRV 与估值偏离',
      purpose: '观察市场估值相对链上成本的偏离程度。',
      definition:
        'MVRV 是市场市值除以已实现市值；页面默认 Z-Score 则是市值与已实现市值之差除以市值标准差，二者不同。',
      reading:
        '点击图例启用 MVRV 并关闭 Z-Score 可看比率；或单独观察 Z-Score 的周期位置，始终保持同一口径。',
      caution:
        '没有跨周期永久有效的买卖阈值，历史极值不保证重现；数据更新有延迟，不能把比率与 Z 分数的阈值互用。',
      links: [valuation],
    },
    {
      key: 'hodl',
      group: 2,
      title: '币龄分布（HODL Waves）',
      purpose: '观察供应沉淀与老币重新移动的结构。',
      definition: '按照 UTXO 距离最后移动的时间，将 BTC 供应划分为不同币龄区间，展示各组比例。',
      reading:
        '观察长币龄占比的持续变化，并结合价格与已实现市值。老币移动时，查看短币龄占比是否对应上升。',
      caution:
        '自然老化会改变分组，长币龄增长不等于主动买入。它替代持有结构观察，但不等同于 Glassnode 实体调整后的 LTH 供给。',
      links: [
        link(
          'Look Into Bitcoin · HODL Waves',
          'https://www.lookintobitcoin.com/charts/hodl-waves/',
          '公开币龄分层图；图例可切换区间，口径为未花费输出币龄。',
        ),
      ],
    },
    {
      key: 'hashrate',
      group: 3,
      title: '算力与挖矿难度',
      purpose: '观察工作量证明安全投入与矿工参与趋势。',
      definition: '挖矿看板的估算哈希率、当前难度、历史调整与下次调整估计；哈希率由出块表现推算。',
      reading: '优先看多周趋势，结合已发生的难度调整和奖励变化，区分短期出块运气与持续算力变化。',
      caution:
        '算力是估计值；下一次难度调整尚未执行。硬件效率变化使算力不等于能耗、成本或市场价格。',
      links: [mining],
    },
    {
      key: 'pools',
      group: 3,
      title: '矿池出块集中度',
      purpose: '跟踪区块生产在矿池之间的分布。',
      definition:
        '按已识别矿池归属统计一定区间内出块数量及占比，mempool 挖矿看板默认提供近期分布。',
      reading: '比较头部矿池份额及多周持续性，留意未识别部分和样本区间，结合总算力观察结构变化。',
      caution:
        '矿池并非矿机所有者或同一控制实体，矿工可切换矿池；短窗口有随机性，不将某次份额直接当成固定控制力。',
      links: [mining],
    },
    {
      key: 'rewards',
      group: 3,
      title: '矿工奖励与手续费贡献',
      purpose: '观察维持网络安全的经济激励。',
      definition:
        '挖矿面板的近 144 个区块奖励统计、平均区块费用与近期区块奖励，分别区分补贴和交易费用。',
      reading:
        '对比原生 BTC 奖励、手续费与难度，识别减半后手续费是否补充补贴下降，避免只看美元估值。',
      caution:
        '144 个区块不精确等于一个自然日；奖励不是扣除电力和设备成本后的利润，也不是矿工实际卖出金额。',
      links: [mining],
    },
  ],
  eth: [
    etf('ETH', 'https://farside.co.uk/eth/'),
    stable('Ethereum L1', 'ethereum'),
    tvl('Ethereum L1', 'ethereum'),
    dex('Ethereum L1', 'ethereum'),
    activity('Ethereum L1', 'ethereum'),
    chainFees('Ethereum L1', 'ethereum'),
    {
      key: 'blob',
      group: 2,
      title: 'Blob 使用与付费',
      purpose: '观察 L2 对 Ethereum 数据可用性服务的实际需求。',
      definition:
        'Blobscan 展示 blob 数量、使用、gas 价格及交易费用；ultrasound.money 提供相关销毁。用量、单价与总付费分开衡量。',
      reading:
        '先看使用是否持续，再看费用和销毁是否同步变化；结合 L2 规模，判断扩容需求是否转化为主网付费。',
      caution:
        '数量不能代替付费，升级会改变容量和单价。最近区块与交易不是完整日汇总，不与不同区间销毁相加。',
      links: [
        link(
          'Blobscan · Blob 浏览器',
          'https://blobscan.com/',
          '公开动态面板与最近区块、交易；区分 blob gas 单价与总费用。',
        ),
        ultrasound,
      ],
    },
    {
      key: 'issuance-burn',
      group: 3,
      title: 'ETH 发行、销毁与净供给',
      purpose: '衡量网络使用与发行共同作用下的供给方向。',
      definition:
        '相同区间新增发行减去执行基础费和 blob 费销毁，得到 ETH 净供给变化；三项作为一组阅读。',
      reading:
        '对照 7 日、30 日及更长区间，观察变化由发行还是付费需求推动，避免把短期拥堵外推为长期通缩。',
      caution: '净供给不等于流通量或卖压，质押退出另有过程；不要将总销毁已包含的 blob 再加一次。',
      links: [ultrasound],
    },
    {
      key: 'staking',
      group: 3,
      title: '质押规模与进出队列',
      purpose: '观察经济安全参与度及质押流动性压力。',
      definition:
        'Validator Queue 的入场、退出等待量和时间，以及活跃验证者、质押 ETH 和估算收益率。',
      reading: '结合多日进出方向、总质押与等待时间，不只看队列峰值；将升级和机构迁移纳入解释。',
      caution:
        '验证者数量不等于独立运营者；退出可能是迁移或再质押，不一定卖出。估算收益率不是扣除费用与风险后的实际收益。',
      links: [
        link(
          'Validator Queue · Ethereum 质押',
          'https://www.validatorqueue.com/',
          '公开 Entry / Exit Queue、Staked ETH 与等待时间。',
        ),
      ],
    },
    {
      key: 'l2',
      group: 3,
      title: 'L2 规模、使用与安全成熟度',
      purpose: '在整个扩容生态中观察主网的价值捕获。',
      definition:
        'L2BEAT 列出扩容网络的 Value Secured、活动、Stage 与风险信息；不同分类的安全假设不同。',
      reading:
        '先选择 Rollups 比较规模、活动及 Stage，再打开项目了解证明、数据可用性与升级权限，并与 blob 付费对照。',
      caution:
        'TVS 不是 DeFi TVL，不能与 L1 TVL 直接相加；Stage 不是收益评级，L2 活跃也不必然同步提升 ETH 销毁。',
      links: [
        link(
          'L2BEAT · 扩容总览',
          'https://l2beat.com/layer2s/summary',
          '公开规模、活动与 Stage 列表，等待动态加载完成。',
        ),
      ],
    },
  ],
  bnb: [
    stable('BSC', 'bsc'),
    tvl('BSC', 'bsc'),
    dex('BSC', 'bsc'),
    activity('BSC', 'bsc'),
    chainFees('BSC', 'bsc'),
    {
      key: 'app-fees',
      group: 2,
      title: '应用费用与收入',
      purpose: '观察使用是否形成持续的应用商业需求。',
      definition:
        '总览的 App Fees / App Revenue 是已覆盖应用的用户付费及收入，与 BSC 验证者收取的链费用分开。',
      reading: '结合协议排名、成交与 TVL，观察收入增长是否集中于交易应用，还是扩散到更多应用类别。',
      caution:
        '应用收入不自动流向 BNB 持币人；覆盖、激励和分配定义可能变化，不将 App Fees 与 Chain Fees 当作无重复总额。',
      links: [
        link(
          'DefiLlama · BSC 应用费用与收入',
          'https://defillama.com/chain/bsc',
          '在 Key Metrics 查看 App Fees / App Revenue；与 Chain Fees / Chain Revenue 分开阅读。',
        ),
      ],
    },
    {
      key: 'auto-burn',
      group: 3,
      title: '季度 Auto-Burn',
      purpose: '跟踪规则化供给缩减的实际执行。',
      definition: 'BNB Burn 显示最近季度已执行 Auto-Burn 和下一季度估计数量，二者必须分开。',
      reading:
        '核对季度、实际 BNB 数量与记录，再比较多季度变化。原生数量比按当前币价换算的美元金额更能说明供给变化。',
      caution: '估计不是已执行销毁，Auto-Burn 不等于当季收入回购；与 BEP-95 实时销毁不可重复记账。',
      links: [burn],
    },
    {
      key: 'staking',
      group: 3,
      title: 'BSC 质押规模与验证者参与',
      purpose: '观察参与网络安全的 BNB 规模与验证者集合变化。',
      definition:
        'BNB Chain 主网质押总览的 Total BNB Staked（BNB）与 Validators 计数；活跃集合和登记数量分别阅读。',
      reading:
        '确认 MAINNET 与更新时间，持续观察原生 BNB 质押量和活跃集合变化；个体验证者的委托、自委托和佣金另行核对。机制说明用于理解选举与奖励，不作为实时数据。',
      caution:
        '登记验证者数量不等于每轮实际出块集合，也不等于独立运营者数。总览计数不能代替质押集中度；质押不是新增发行、销毁或卖出，APY 不是保证收益。',
      links: [
        link(
          'BNB Chain · 主网质押总览',
          'https://www.bnbchain.org/en/bnb-staking',
          '公开查看 Total BNB Staked 与 Validators；无需连接钱包读取总览。委托操作另需钱包，列表加载未完成时不将空表当作零。',
        ),
        link(
          'BNB Chain Docs · 质押机制',
          'https://docs.bnbchain.org/bnb-smart-chain/staking/overview/',
          '官方说明选举、委托和交易费奖励；用于核对规则，不是实时质押报表。',
        ),
      ],
    },
    {
      key: 'real-time-burn',
      group: 3,
      title: 'BEP-95 实时销毁',
      purpose: '观察网络使用带来的持续供给缩减。',
      definition:
        '实时销毁累计、近期变化与区块记录，来自 gas 费中的销毁部分，独立于季度 Auto-Burn。',
      reading: '对比固定区间 BNB 销毁、链费用与交易活跃，勿将累计数规模误读成近期需求。',
      caution: '销毁不等于全额手续费，不能单独解释价格；区间、区块高度和季度销毁分别核对。',
      links: [burn],
    },
  ],
  sol: [
    stable('Solana', 'solana'),
    tvl('Solana', 'solana'),
    dex('Solana', 'solana'),
    activity('Solana', 'solana'),
    chainFees('Solana', 'solana'),
    supply('SOL', 'solana'),
    {
      key: 'validators',
      group: 3,
      title: '验证者与质押分布',
      purpose: '跟踪网络运行质量和经济安全集中度。',
      definition: 'Validators.app 主网列表的活跃质押及占比、佣金、客户端版本、跳槽率等验证者指标。',
      reading:
        '观察头部质押集中度、版本分布与持续异常；比较同一时间范围的运行表现，不只依据某次评分。',
      caution:
        '节点不等于独立控制主体，低跳槽率不保证未来可靠；数据中心和运营者关联需要进一步核对。',
      links: [
        link(
          'Validators.app · 主网验证者',
          'https://www.validators.app/validators?locale=en&network=mainnet',
          '公开主网列表，查看 Active Stake、佣金、版本与运行表现。',
        ),
      ],
    },
    {
      key: 'health',
      group: 3,
      title: '网络可用性与事件',
      purpose: '把生态增长与网络可靠性一起评估。',
      definition: 'Solana 官方状态页的组件可用性、事故时间线和恢复说明，反映已披露的网络事件。',
      reading:
        '查看最近事件、持续时间与复盘，并与验证者指标对照；异常期间的交易、费用和活跃应单独解释。',
      caution: '状态正常不代表所有 RPC、应用和交易正常；它依赖运营方披露，不是逐笔成功率。',
      links: [
        link(
          'Solana Status · 网络状态',
          'https://status.solana.com/',
          '公开状态、历史事件与维护说明。',
        ),
      ],
    },
  ],
  hype: [
    {
      key: 'perps-volume',
      group: 1,
      title: '永续成交额',
      purpose: '跟踪主要交易需求及其持续性。',
      definition:
        'Hyperliquid Perps 已覆盖市场的永续名义成交额，USD；核对区间及 HIP-3 等市场的纳入范围。',
      reading: '结合未平仓量、清算与费用，区分持续需求、快速换手与剧烈行情造成的放量。',
      caution: '成交不是收入或净流入，同一资金可反复换手；市场覆盖调整可能造成跳升，不与现货混合。',
      links: [perps],
    },
    {
      key: 'open-interest',
      group: 1,
      title: '未平仓合约规模',
      purpose: '观察衍生品参与程度和杠杆风险。',
      definition: 'Open Interest 是尚未平仓合约的名义规模，通常以 USD 表示，是时点存量。',
      reading: '结合价格、成交与清算看仓位积累或去杠杆；OI 增长但成交停滞时留意风险集中。',
      caution:
        '合约同时有多空双方，OI 上升不直接代表看多；美元数值随标的价格变化，也不是实际保证金。',
      links: [perps],
    },
    {
      key: 'liquidations',
      group: 1,
      title: '清算成交额',
      purpose: '识别市场压力及被动平仓驱动的成交。',
      definition:
        'Liquidations / Liquidation Volume 是已覆盖区间内的清算名义额，USD，与普通成交及 OI 分开。',
      reading: '把清算放量与同期成交、OI 下滑结合看；冲击后观察仓位和费用能否恢复。',
      caution: '清算名义额不等于净损失或协议坏账，覆盖和方向拆分以页面为准；未披露的字段不视为零。',
      links: [perps],
    },
    {
      key: 'fees-revenue',
      group: 2,
      title: '协议费用与收入',
      purpose: '判断交易使用是否形成持续的经济产出。',
      definition: 'Fees、Revenue 与 Holders Revenue 对应不同分配口径；按方法说明区分永续与现货。',
      reading: '对照成交与费率结构，看相同 7 / 30 日区间，区分用户增长与收费或市场范围变化。',
      caution:
        '归属持币人的模型收入不能代替 AF 已执行成交；不将不同分配口径相加，也不假设某个分配比例永远不变。',
      links: [perps],
    },
    {
      key: 'af',
      group: 2,
      title: 'Assistance Fund 实际买入',
      purpose: '核对经济活动是否转化为真实 HYPE 买入。',
      definition:
        '官方 AF 地址在 HypurrScan 的交易历史展示已执行 Buy 成交、数量与价格；余额另为时点存量。',
      reading: '核对时间、方向及 HYPE 数量，区分执行记录与预期分配，再与协议收入对照。',
      caution:
        '余额变化不是买入总量，已买入不自动等于已销毁；页面未承诺完整日买入汇总，不以最近几笔估算全天。',
      links: [
        link(
          'HypurrScan · AF 成交历史',
          'https://hypurrscan.io/address/0xfefefefefefefefefefefefefefefefefefefefe',
          '无需连接钱包查看 Trades；核对 Buy 记录、数量与时间。',
        ),
      ],
    },
    stable('Hyperliquid', 'hyperliquid-l1', 3),
    tvl('Hyperliquid', 'hyperliquid-l1', 3),
    dex('Hyperliquid', 'hyperliquid-l1', 3),
    supply('HYPE', 'hyperliquid'),
    {
      key: 'staking',
      group: 3,
      title: 'HYPE 质押规模与服务商分布',
      purpose: '观察经济安全参与规模及已覆盖服务商的质押分布。',
      definition:
        'Staking Rewards 的 Total Staked（HYPE）、Active Validators，以及 Providers 列表的 Staked Tokens、Fee；服务商可能合并多个验证者。',
      reading:
        '优先比较 HYPE 数量，核对各字段更新时间与列表覆盖；USD 估值和原生数量分开。阅读官方 HyperCore 机制，区分已委托、解除委托和转回现货的过程。',
      caution:
        'Providers 不是完整的共识投票权分布，服务商、验证者和独立控制实体不能互换；不将列表求和当全网总量。Staking Ratio 的分母需另查方法，不拼接本地流通量计算比例。奖励来自预留发行，退出不等于卖出，估算收益率不保证实际收益。',
      links: [
        link(
          'Staking Rewards · HYPE 质押总览',
          'https://www.stakingrewards.com/asset/hyperliquid',
          '公开查看 Total Staked、Active Validators 与字段更新时间；未采集项显示缺失，不当作零。',
        ),
        link(
          'Staking Rewards · 服务商列表',
          'https://www.stakingrewards.com/asset/hyperliquid/providers',
          '查看 Staked Tokens、Fee 和合并验证者标注；该列表不承诺完整的网络控制分布。',
        ),
        link(
          'Hyperliquid Docs · HyperCore 质押',
          'https://hyperliquid.gitbook.io/hyperliquid-docs/hypercore/staking',
          '官方机制说明：委托锁定与转回现货的队列不同；不是实时质押数量报表。',
        ),
      ],
    },
  ],
};
