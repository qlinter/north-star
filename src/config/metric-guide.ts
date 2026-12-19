import type { AssetSlug } from './market-catalog.ts';

export type GuideLink = { label: string; url: string; note: string; steps?: readonly string[] };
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
export const guideReviewedAt = '2026-12-19';
const link = (label: string, url: string, note: string, steps?: readonly string[]): GuideLink => ({
  label,
  url,
  note,
  steps,
});
const chainPage = (chain: string, slug: string) =>
  link(
    `DefiLlama · ${chain} TVL 与排名`,
    `https://defillama.com/chain/${slug}`,
    '查看链级 TVL 与协议排名；先核对日期、统计选项和协议覆盖范围。',
    [
      `确认页首为 ${chain}，在主图保留 TVL；通过 Add Metrics 关闭费用、成交额和地址等其他选线。`,
      '选择 USD，记录 Staking、Pool2、Borrowed 等统计选项的状态；比较多个日期时保持一致。',
      '在图表拖选同一区间并悬停读日期与 TVL；下方 Protocol rankings 按 TVL 看头部协议及 7d / 1m 变化，不累加父协议与子版本。',
    ],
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
      [
        `确认网络为 ${chain}，顶部先看总市值及 7d / 30d 变化，金额单位为 USD。`,
        '主图观察 Total Market Cap；在币种列表核对各稳定币市值和占比，研究美元资金时只比较美元锚定币。',
        '悬停同一日期读取历史值；切换到单币图时保持时间区间一致，存量变化不要标为净流入。',
      ],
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
      [
        `确认 ${chain} 的 DEX 页面，使用现货成交额，不能切到 Perps 后沿用本卡口径。`,
        '在成交额图选择 D（日）或 W（周）等相同粒度；分别比较完整柱形区间，24h 顶部值为滚动窗口。',
        '下方协议排名查看相同 24h / 7d / 30d 窗口的成交额；父子协议不重复求和，再观察头部份额是否持续上升。',
      ],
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
    (slug === 'solana'
      ? 'Votor 于 2026-10-21 上线后投票交易不再进入区块；跨越该日比较时核对供应商是否已调整统计，不将口径变化直接当用户活动下降。'
      : ''),
  links: [
    link(
      `DefiLlama · ${chain} 活跃与交易`,
      `https://defillama.com/chain/${slug}`,
      '查看 Active Addresses / Transactions，默认 TVL 图不代表地址或交易走势。',
      [
        `确认页首为 ${chain}，先在 Key Metrics 找 Active Addresses (24h) 与 Transactions (24h)，分别记录计数。`,
        '如需趋势，在主图 Add Metrics 中选择 Active Addresses 或 Transactions；先关闭 TVL，分别查看两项，避免共用纵轴掩盖变化。',
        '核对图例是否出现目标字段，再悬停读日期与值；若选单未提供该字段，仅采用顶部 24h 值，不将默认 TVL 图当作活跃趋势。',
      ],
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
      `https://defillama.com/chain/${slug}`,
      '链费用入口；在链总览核对 Chain Fees / Chain Revenue 的 USD 数值，应用协议费用排名不代替链手续费。',
      [
        `确认 ${chain}，链总览 分别读取 Chain Fees (24h) 与 Chain Revenue (24h)。`,
        '与 TVL 共用链总览，请先核对图例。在 Add Metrics 保留 Chain Fees，并选择 Chain Revenue（若提供），关闭 TVL 和 App Fees。',
        '费用与收入使用同一 USD 单位、时间范围和日 / 周粒度；若没有链收入选线，就用顶部同一窗口字段比较，不用下方应用排名替代。',
      ],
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
    link(`Farside · ${symbol} ETF`, url, '无需账户查看日流量表；核对单位、完整交易日与未披露项。', [
      '从 Date 列定位最近已报齐的交易日，查看同一行 Total，再读各基金列判断贡献。',
      '表的单位为 US$m；括号数是负值，空白或未披露符号不当作零，底部累计 Total 不当作当日流量。',
      '比较完整 5 / 20 个交易日；这是数据表而非选线图，不将周末和节假日补成零流量。',
    ]),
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
      [
        `确认代币为 ${symbol}，进入 Stats / 统计区，分别读 Circulating Supply 与 Total Supply。`,
        'Market Cap 与 FDV 是美元估值，Supply 是代币数量；最大量缺失时保留缺失，不推断无上限。',
        '默认 Price 图不是供给图；只有页面实际提供 Supply 历史选项时才切换，并核对单位，不用价格走势代替发行或解锁。',
      ],
    ),
  ],
});
const sourceView =
  (site: string, url: string) => (label: string, note: string, steps: readonly string[]) =>
    link(`${site} · ${label}`, url, note, steps);
const ultrasound = sourceView('ultrasound.money', 'https://ultrasound.money/');
const perps = sourceView('DefiLlama', 'https://defillama.com/protocol/hyperliquid-perps');
const burn = sourceView('BNB Burn', 'https://bnbburn.info/');
const mining = sourceView('mempool', 'https://mempool.space/mining');
const valuation = sourceView(
  'Look Into Bitcoin',
  'https://www.lookintobitcoin.com/charts/mvrv-zscore/',
);
const aaveProtocol = sourceView('DefiLlama', 'https://defillama.com/protocol/aave');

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
      links: [
        aaveProtocol(
          'Aave TVL 与网络分布',
          '默认主图看 TVL；确认 Aave (Combined)，不叠加子版本。',
          [
            '确认协议为 Aave (Combined)，在 Add Metrics 保留 TVL 并关闭 Fees 等其他曲线；单位选择 USD。',
            '如页面提供网络筛选，先选全部网络，再逐个网络比较；记录 Borrowed 等统计开关，不把 TVL 当全部存款。',
            '在同一区间悬停读 TVL 与日期，并核对网络分布；V2 / V3 / V4 子版本不能再与 Combined 汇总相加。',
          ],
        ),
      ],
    },
    {
      key: 'reserve-liquidity',
      group: 1,
      title: '资金利用率与可用流动性',
      purpose: '观察具体资产池的借贷需求与即时资金余量。',
      definition:
        'Aave V3 Ethereum Core 资产池的 Utilization rate 与 Available liquidity；比例和资产数量 / USD 估值分别阅读。',
      reading:
        '以 USDC 池为入口，先看可用资金和借款规模如何共同影响利用率，再区分资金不足与治理设置的供给 / 借款上限。',
      caution:
        '单池利用率不代表整个协议；达到借款上限与流动性不足不同。可用流动性不保证个人一定可提取或借入，仍受资产状态与抵押限制影响。',
      links: [
        link(
          'Aave · Ethereum V3 USDC 池',
          'https://app.aave.com/reserve-overview/?underlyingAsset=0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48&marketName=proto_mainnet_v3',
          '顶部查看 Available liquidity / Utilization rate；当前入口限定 Ethereum V3 Core 的 USDC 池，直接访问出错时请从下方 Markets 进入。',
          [
            '确认市场为 Ethereum V3 Core、资产为 USDC；顶部读取 Available liquidity 与 Utilization rate。',
            '在 Supply / Borrow 分别核对总存入、总借款和上限；Reserve size 图不是利用率曲线。',
            '若没有利用率历史选线，只采用当前百分比和流动性，不以 APY / APR 图代替需求走势；换资产或网络后重新核对口径。',
          ],
        ),
        link(
          'Aave Markets · 从市场进入单池',
          'https://app.aave.com/markets/',
          '直达失败时，从 USDC 行进入详情核对池内可用流动性。',
          [
            '选择 Ethereum Core V3，找到 USD Coin（USDC）并点击 Details，无需连接钱包。',
            '在详情页读 Available liquidity 和 Utilization rate。列表的 Instant Borrow Liquidity 是即时可借额度，不能替代池内可用流动性。',
          ],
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
          '查看存借 APY 和利率模型。直达出错时请从下方 Markets 进入。',
          [
            '先确认 Ethereum V3 Core 的 USDC 池，在 Supply 和 Borrow 分别读取 APY。',
            '打开各自利率历史图，选择相同时间范围；图例若标 APR 就按 APR 读，不能与顶部 APY 直接相减。',
            '向下找到 Interest rate model，比较借款利率曲线上的当前与目标利用率；横轴是利用率而非日期，这张模型图不是历史收益。',
          ],
        ),
        link(
          'Aave Markets · 存借利率入口',
          'https://app.aave.com/markets/',
          '选择 Ethereum Core V3，用 USDC 行的利率检查详情是否对应同一市场。',
          [
            '查看 USD Coin 行的 Supply APY 和 Borrow APY, Variable，记录读取时间。',
            '点击 Details，在 Interest rate model 核对 Current 和 Optimal，区分实际利率和模型曲线。',
          ],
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
      links: [
        aaveProtocol('Aave 未偿借款', '在 Key Metrics 查看 Active Loans；TVL 不能代替借款余额。', [
          '确认 Aave (Combined)，在 Key Metrics 读取 Active Loans 的 USD 时点余额。',
          '若 Add Metrics 提供 Borrowed / Active Loans，选择该项并关闭 TVL、Fees；确认图例与借款余额口径一致。',
          '若没有借款历史选线，本入口只支持当前余额；保持全部网络或同一网络范围，不用默认 TVL 图推断借款趋势。',
        ]),
      ],
    },
    {
      key: 'liquidations',
      group: 1,
      title: '抵押资产清算规模',
      purpose: '观察抵押借贷的市场压力。',
      definition: 'Collateral Liquidated 是清算中被收取抵押品的美元价值，按 24h / 7d / 30d 阅读。',
      reading: '结合同期价格与借款余额，观察清算放量后借贷规模能否稳定。',
      caution: '不等于永续爆仓、净损失或协议坏账；零与缺失分开，不累加重叠窗口。',
      links: [
        aaveProtocol(
          'Aave 抵押品清算',
          '查看 Collateral Liquidated 的 24h / 7d / 30d 窗口，与永续清算分开。',
          [
            '在 Key Metrics 找 Collateral Liquidated，先读取完整的 24h / 7d / 30d 金额与标签。',
            '若 Add Metrics 提供 Collateral Liquidated，保留此项、关闭 TVL 与费用线，使用日或周粒度；没有选线时只读窗口汇总。',
            '悬停确认日期、USD 单位与抵押品口径；不能将相邻滚动 24h 值重复相加，也不把抵押品金额当作坏账。',
          ],
        ),
      ],
    },
    {
      key: 'fees-revenue',
      group: 2,
      title: '借贷费用与协议收入',
      purpose: '观察业务需求如何形成经济产出。',
      definition: 'Fees 与 Revenue 分别对应用户付费及协议所得；借款利息等分项随版本方法不同。',
      reading: '比较相同 7 / 30 日窗口，核对 Methodology 和网络贡献。',
      caution: '两者不相加；协议收入不等于持币人分红、净利润或已执行回购。',
      links: [
        aaveProtocol(
          'Aave 费用与协议收入',
          '比较 Fees 和 Revenue；下方收入表可核对借款利息等分项。',
          [
            '进入 Fees and Revenue 区域，顶部读取相同 7d / 30d 的 Fees 与 Revenue。',
            '在 Add Metrics 保留 Fees、Revenue（若提供），关闭 TVL 与借款线；使用相同 D / W 粒度和时间范围，不能把两线求和。',
            '下方 Income statement 选择同一月 / 季区间，再看借款利息等分项；方法和网络覆盖须与汇总一致。',
          ],
        ),
      ],
    },
    {
      key: 'treasury',
      group: 2,
      title: '财库规模与资产构成',
      purpose: '观察协议储备的构成。',
      definition: 'Treasury 按主要资产、稳定币、自有代币和其他资产展示美元估值。',
      reading: '区分自有 AAVE 与外部资产，留意价格变化对储备估值的影响。',
      caution: '财库不是可自由支配现金或持币人收益，不从余额推算日收入。',
      links: [
        aaveProtocol('Aave 财库构成', '在 Treasury 核对稳定币、主要资产、自有代币与其他资产。', [
          '在 Key Metrics 找 Treasury，核对总美元估值；该值不是 TVL、收入或现金余额。',
          '打开或下移到财库构成区域，分别查看 Stablecoins、Majors、Own Tokens、Others；不要把自有 AAVE 估值当外部储备。',
          '默认 TVL 图不展示财库历史；未提供 Treasury 历史选线时只使用当前构成，不据此推算每日收入或支出。',
        ]),
      ],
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
      links: [
        valuation(
          'BTC 已实现市值',
          '保留 Realized Cap / Realised Value，与 Market Cap 对照；关闭比率与 Z-Score 线。',
          [
            '找到图表图例，保留 Realized Cap / Realised Value；可同时启用 Market Cap / Market Value 比较，关闭 MVRV 与 Z-Score（部分版本写作 MVRV Z-Score）。',
            '确认纵轴和悬停提示为 USD 金额，再拖选同一区间观察两条市值曲线；Realized Price 是单枚成本，不能代替 Realized Cap。',
            '若图例只显示 Z-Score，先展开图例或恢复图表；目标金额线仍不可用时，不把当前默认曲线当作已实现市值。',
          ],
        ),
      ],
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
      links: [
        valuation(
          'BTC MVRV 与 Z-Score',
          '默认图为 Z-Score；查看比率需在图例启用 MVRV 并关闭 MVRV Z-Score。',
          [
            '在图例点击 MVRV，使其处于启用状态，再点击 Z-Score（部分版本写作 MVRV Z-Score）关闭该线；MVRV 是市值 / 已实现市值的倍数。',
            '需要比较 Z-Score 时单独启用 Z-Score 并关闭 MVRV，记录所看口径；金额线可关闭，避免三种量纲混读。',
            '鼠标拖选时间段并悬停核对日期与比率 / Z 分数；切换后轴标题可能沿用 MVRV Z-Score，以已启用图例和悬停字段为准。双击复位，MVRV 的 1 倍不等于 Z-Score 的 1。',
          ],
        ),
      ],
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
      links: [
        mining('算力与难度图', '在 Hashrate & Difficulty 卡进入历史图，不使用矿池占比图。', [
          '在 Mining 总览找到 Hashrate & Difficulty，点击该区的 View more 进入算力 / 难度历史图。',
          '选择相同 1m / 3m / 1y 区间；图例分别保留 Hashrate 与 Difficulty，算力单位和难度数值分开阅读。',
          '悬停读同一日期，再与 Difficulty Adjustment 区域对照；预估下次调整与已经发生的难度变化分别记录。',
        ]),
      ],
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
      links: [
        mining('矿池出块分布', '在 Mining Pools 卡查看份额，并通过 View more 进入矿池统计。', [
          '找到 Mining Pools / Pool Distribution 区域，点击该区 View more，进入矿池分布而非 Hashrate & Difficulty 图。',
          '固定同一统计区间，按矿池查看已识别区块数及份额；饼图 / 排名统计的是出块归属，不是独立矿工数量。',
          '比较头部矿池和 Unknown / 未识别份额；切换历史区间后重新核对样本量，不能将单日份额当作长期控制力。',
        ]),
      ],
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
      links: [
        mining('矿工奖励与费用', '先看 Reward stats；手续费贡献与总奖励须分别查看。', [
          '在 Mining 总览的 Reward stats 读取原生 BTC 奖励和手续费；金额单位为 BTC，不采用美元估值解释发行变化。',
          '通过站内 Graphs / Mining 图表目录打开 Block Fees vs Subsidy，查看手续费与区块补贴；总奖励趋势另用 Block Rewards 图。',
          '统一时间区间，图例保留费用 / 补贴相应项，悬停读数；平均每块奖励不等于每日总收入，确认平均值与合计口径。',
        ]),
      ],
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
          '查看最近区块与交易中的 blob 数量、使用和 gas 单价；汇总图为空时不据此计算区间总量。',
        ),
        ultrasound(
          'Blob 付费',
          '点击页面内 blob gas 进入 Blob 专区，不用全网 ETH 销毁代替 Blob 付费。',
          [
            '点击页面内 blob gas，进入 Blob 相关区域；先核对 blob gas 使用与费率字段。',
            '选择相同时间范围，确认原生 ETH / gas 单价与合计费用；不要以 USD 估值变化代替真实用量。',
            '需要发行 / 销毁总量时再回到供给区；只有字段明确标注 Blob 时才用于本卡，不将全部执行 gas 销毁算作 Blob。',
          ],
        ),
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
      links: [
        ultrasound('ETH 发行与销毁', '查看供给区的 issuance、burn 与 net change，先选 ETH 单位。', [
          '停留在主页面供给区，在 time frame 选择 7d 或 30d，currency 选择 eth。',
          '分别读 issuance、burn 与 supply change / net change，确认数值对应同一区间；不要启用 SIMULATE PoW 后当作实际结果。',
          '比较发行和销毁贡献，再看净变化；需要 Blob 专项才进入 blob gas，单独的 Blob 图不能代替全部 ETH 供给变化。',
        ]),
      ],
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
        'ETHBEAT（原 L2BEAT）列出扩容网络的 Value Secured、活动、Stage 与风险信息；不同分类的安全假设不同。',
      reading:
        '先选择 Rollups 比较规模、活动及 Stage，再打开项目了解证明、数据可用性与升级权限，并与 blob 付费对照。',
      caution:
        'TVS 不是 DeFi TVL，不能与 L1 TVL 直接相加；Stage 不是收益评级，L2 活跃也不必然同步提升 ETH 销毁。',
      links: [
        link(
          'ETHBEAT · 扩容总览',
          'https://ethbeat.org/layer2s/summary',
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
          [
            '确认 BSC，链总览 读取 App Fees (24h) 与 App Revenue (24h)，不能选 Chain Fees 当本指标。',
            '若 Add Metrics 提供应用费用 / 收入选线，分别启用 App Fees、App Revenue 并关闭 TVL 和 Chain Fees；若无该项，只读顶部汇总。',
            '下方 Protocol rankings 切 Fees / Revenue，保持同一 1d / 7d / 1m 窗口查看头部应用；应用合计不与链费用直接相加。',
          ],
        ),
      ],
    },
    {
      key: 'auto-burn',
      group: 3,
      title: '季度 Auto-Burn',
      purpose: '跟踪规则化供给缩减的实际执行。',
      definition:
        'BNB Burn 展示季度 Auto-Burn 数量、执行状态和下一季度估计；等待执行与已执行必须分开。',
      reading:
        '核对季度、实际 BNB 数量与记录，再比较多季度变化。原生数量比按当前币价换算的美元金额更能说明供给变化。',
      caution: '估计不是已执行销毁，Auto-Burn 不等于当季收入回购；与 BEP-95 实时销毁不可重复记账。',
      links: [
        burn(
          '季度 Auto-Burn',
          '选择 Quarterly Auto-Burn / Auto-Burn Schedule；下一季度估计不是已销毁数量。',
          [
            '在页面定位 Quarterly Auto-Burn，先核对季度和执行状态；Waiting for burn execution 仍是等待执行，不能计作已销毁。',
            '下方选择 Auto-Burn Schedule，而不是 Real-Time Burn History；按季度核对 BNB 数量、日期与执行状态。',
            '原生 BNB 与美元估值分别阅读；等待执行或估计值不能计入已销毁总量，面板未加载不能将占位零当实际零。',
          ],
        ),
      ],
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
      links: [
        burn(
          'BEP-95 实时销毁',
          '选择 Real-Time Burn / Real-Time Burn History，按 7 日与累计 BNB 数量阅读。',
          [
            '在页面顶部定位 Real-Time Burn，分别核对 Burned in the last 7 days 与 Total Burned 的 BNB 数量。',
            '下方切到 Real-Time Burn History，不选择 Auto-Burn Schedule；历史记录核对区块 / 日期及金额。',
            '累计规模与近期销毁速度分别比较，不把季度 Auto-Burn 加入 BEP-95 历史；动态字段未加载时保留缺失判断。',
          ],
        ),
      ],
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
      definition: 'Validators.app 主网列表的活跃质押及占比、佣金、客户端版本、跳块率等验证者指标。',
      reading:
        '观察头部质押集中度、版本分布与持续异常；比较同一时间范围的运行表现，不只依据某次评分。',
      caution:
        '节点不等于独立控制主体，低跳块率不保证未来可靠；数据中心和运营者关联需要进一步核对。',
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
      links: [
        perps('HYPE 永续成交额', '切到 Perp Volume；查看日 / 周成交柱形与相同窗口合计。', [
          '确认 Hyperliquid Perps，在页首切到 Perp Volume 区域，顶部读取 24h / 7d / 30d 的永续成交额。',
          '通过 Add Metrics 保留 Perp Volume，关闭 Open Interest、Liquidation Volume、Fees 和 Events；使用 D（日）或 W（周）粒度。',
          '在完整柱形区间悬停查看 USD 名义成交额；OI 是余额线，不是成交额，滚动 24h 合计不重复相加。',
        ]),
      ],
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
      links: [
        perps('HYPE 未平仓量', '在 Key Metrics 查看 Open Interest；与成交额默认图分开。', [
          '确认 Hyperliquid Perps，链总览 读取 Open Interest 的 USD 时点规模。',
          '在 Add Metrics 找 Open Interest，启用后关闭 Perp Volume、Liquidation Volume 和费用线；核对图例后再读历史点。',
          '若选单未提供 OI 历史，使用顶部当前值，不把默认 Perp Volume 图当 OI；余额不能按日 / 周相加成流量。',
        ]),
      ],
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
      links: [
        perps('HYPE 清算成交额', '读取 Liquidation Volume，不能用普通 Perp Volume 代替清算。', [
          '在 Key Metrics 读取 Liquidation Volume 的 24h / 7d / 30d USD 名义额，确认是永续清算。',
          '若 Add Metrics 提供 Liquidation Volume，保留该项并关闭 Perp Volume、OI 与费用；用 D / W 粒度观察相同区间。',
          '如果没有清算选线，只采用顶部已披露的窗口汇总；不将默认成交柱形、清算名义额或未披露多空方向当作净损失。',
        ]),
      ],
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
      links: [
        perps(
          'HYPE 费用与协议收入',
          '切到 Fees and Revenue；分别看 Fees、Revenue 与 Holders Revenue。',
          [
            '切到页首 Fees and Revenue 区域，顶部读取相同 7d / 30d 的费用与收入。',
            '在 Add Metrics 选择 Fees、Revenue，若需持币人口径再单独启用 Holders Revenue；关闭 Perp Volume、OI 与清算线。',
            '统一 D / W 粒度及时间区间，并读 Methodology 的分配范围；收入模型不能替代 AF 已执行的 HYPE 买入记录。',
          ],
        ),
      ],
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
          '无需连接钱包，在 Transactions 中核对 Method 为 Buy、Token 为 HYPE 的记录、数量与时间；Transfer 另计。',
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
        'Staking Rewards 列出质押比例、活跃验证者数量，以及原生质押服务商的 Rate 和 AuM。服务商可能合并多个验证者。',
      reading:
        '核对统计日期和质押比例的分母。在 Native staking 内比较服务商，区分年化率、管理规模和实际质押代币数量。阅读官方 HyperCore 机制，区分已委托、解除委托和转回现货的过程。',
      caution:
        '服务商列表无法反映完整的共识投票权分布，服务商、验证者和独立控制实体不能互换；不将列表求和当全网总量。Staking Ratio 的分母需另查方法，不拼接本地流通量计算比例。奖励来自预留发行，退出不等于卖出，估算收益率不保证实际收益。',
      links: [
        link(
          'Staking Rewards · HYPE 质押总览',
          'https://www.stakingrewards.com/asset/hyperliquid',
          '先看 Network，再看 Native staking。Rate 表示收益率，AuM 表示管理规模，不能分别当作手续费和质押代币数量。',
          [
            '在 Network 记录 Staking ratio 与 Validators 的活跃数和总数，核对日期。',
            '在 Earn options 选择 Native staking，查看 Provider、Rate 和 AuM。其他质押方式分开比较。',
          ],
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
