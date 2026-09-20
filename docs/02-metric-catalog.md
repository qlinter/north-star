# 02 · 核心指标目录

版本：v0.6 · 日期：2026-09-20

## 1. 指标分层和统一约定

所有标的共用市场指标；专属指标绑定到对应网络、协议或代币。下表中的每个 ID 是稳定的指标定义标识。同一行里的拆分项通过维度保存，不能合并成含义不明的一个数字。

- **P0**：首版核心投研纳入。**P1a**：下一必做市场雷达；本文原有未细分 **P1** 的专业指标默认归 **P1b** 深化，定义先保留。雷达具体增量见文档 14。
- **A**：自动接入候选，仍需接口验证。**D**：由已有数据计算。**M**：人工录入并附证据。`A/M` 表示自动源不可用时允许人工补录，不代表已完成自动化。
- “日”表示每日抓取；周和事件类数据保留自身统计周期，不伪造成每日新值。
- 流量按区间求和，存量取期末快照，比率由分子分母重算。7/30 日变化都使用相同来源、范围和口径版本。
- 缺失为 `null`，不适用为 `not_applicable`，两者都不等于零。比率分母为零或负数时按定义返回不适用，禁止显示无限大倍数。
- 金额保留 USD 和原生数量。区间金额优先逐日按当日参考价格转换后加总；不能把过去 30 日代币总量乘今天价格当作历史收入。

研究分层遵循[统一研究框架](11-research-framework.md)：长期变化、短期热度、市场背景共同服务研究，不生成交易结论。P0/P1 只表示交付顺序；研究重要性、数据可得性和展示层级另行登记。核心不等于免费自动化已实现，展示也不等于全部放在首页。

## 2. 共用市场指标

默认日频。来源 `S1` 等代号见[数据来源文档](04-data-sources-and-quality.md)。这里区分当天采集快照与 UTC 日末价格序列；收益率、回撤和波动率只能用后一种连续序列计算。

| ID / 指标 | 定义、单位与窗口 | 用途与限制 | 阶段 / 方式 / 来源 |
| --- | --- | --- | --- |
| `market.price_usd` 参考价格 | USD/枚；`basis=snapshot` 或 `utc_daily_reference`；保存实际时间戳 | 跨标的统一计价；聚合报价不等于可执行成交价 | P0 / A / S1 |
| `market.return` 区间收益 | `P(t)/P(t-n)-1`，n=1/7/30/90/365 日，显示 % | 对齐 UTC 日参考价格；历史不足不计算 | P0 / D / 价格 |
| `market.relative_btc_return` 相对 BTC 收益 | `[P资产(t)/P资产(t-n)]/[PBTC(t)/PBTC(t-n)]-1`，7/30/90 日 | 观察相对强弱；BTC 自身显示基准，不参与排名 | P0 / D / 价格 |
| `market.cap_usd` 流通市值 | 参考价格 × 同时点流通量，USD；保留供应商原值并核对 | 流通量认定会影响结果；不能替代流动性 | P0 / A / S1 |
| `token.supply` 供给 | `kind=circulating/total/max`，枚；三个字段分开 | 无固定上限时 max 为不适用，不能用 total 冒充 max | P0 / A / S1 |
| `market.volume_24h_usd` 成交额 | 供应商覆盖市场的滚动 24h 成交额，USD | 保留聚合范围；是活跃度代理，不是盘口深度；不可重叠求和 | P0 / A / S1 |
| `market.drawdown_365d` 距一年高点回撤 | `P(t)/max(P[t-364,t])-1`，% | 需 365 个有效日值；覆盖不足则独立显示“自跟踪以来回撤” | P0 / D / 价格 |
| `market.realized_volatility_30d` 实现波动率 | 30 个日对数收益的样本标准差 × `sqrt(365)`，% | 需要连续 31 个日价格；描述历史风险 | P1 / D / 价格 |
| `market.fdv_usd` 完全稀释估值 | `P × 有效最大供给`，USD；供应商口径另存 | 无有效最大供给时不适用；不得静默用总供给替代 | P1 / D / 供给与价格 |
| `derivatives.open_interest_usd` 未平仓量 | 选定场所、合约集的期末名义 OI，USD | 不重复统计多空两边；保留线性/反向合约换算方式 | P1 / A / 指定交易场所 |
| `derivatives.funding_rate` 资金费率 | 按场所与结算周期保存原始费率；展示实付 24h 累计 | 预测费率与已结算费率分开；跨场所聚合需同时间 OI 权重 | P1 / A / 指定交易场所 |

CoinGecko 的市场接口提供价格、市值、成交额和供给字段，具体可用字段和历史范围仍需按 Demo 权限实测。[市场接口定义](https://docs.coingecko.com/reference/coins-markets)、[历史接口定义](https://docs.coingecko.com/reference/coins-id-market-chart)。

### 2.1 短期热度：共用 P0 派生指标

以下在原七类市场指标之上增加两类 P0 定义。相同输入与版本必须得到相同结果；不设默认买卖阈值。

| ID | 定义与最小样本 | 展示与限制 |
| --- | --- | --- |
| `market.realized_volatility_7d` | 连续 7 个日对数收益的样本标准差 × sqrt(365)，内部比例；需 8 个连续正价格 | 显示年化 % 和 7 日窗口；是历史波动，不是预期涨幅 |
| `market.volume_snapshot_change_7d` | `V24h(t)/V24h(t-7d)-1`；需两个同来源、同范围、相隔 7 日的滚动 24h 快照，采样时刻偏差不超过 1h | 显示“24h 成交额较七日前变化”；不称为周成交额增长，不累加滚动样本；分母 ≤0 不算 |

短期 P0 基础包为：7/30 日收益、上述成交额比较、7 日实现波动率，辅以各币已有业务指标。上线先保留原始成交额与历史覆盖；试用验收时每币必须至少具备 7 日收益和有效的 7 日成交额快照比较，不能长期以价格图替代热度研究。31 日样本不足不影响上述最小包。

### 2.2 短期扩展指标（P1）

| ID | 具体定义 | 解释边界 |
| --- | --- | --- |
| `market.close_vs_prior_high_60d` | `P(t)/max(P[t-60,t-1])-1`；需当前及此前 60 个连续日参考价 | 是相对历史参考收盘高位，不能称为盘中突破或未来收益信号 |
| `market.volume_relative_intensity_30d` | 当前滚动 24h 成交额 / 此前 30 个同采样时刻日快照的算术均值；需 31 个样本，均值 >0 | 只比较各自相同滚动窗口强度，不将它们相加当作月成交额 |
| `derivatives.open_interest_change_7d` | 同场所、同合约集合 USD OI 的 7 日变化；分母 >0，完整两端快照 | USD OI 也受价格影响；尽量并列原生数量；OI 没有净多方向含义 |
| `btc.etf_flow_acceleration_5td` | 最近完整 5 交易日 ETF 净流量之和减前 5 交易日之和，USD；需 10 个完整交易日 | 可为负；不以负净流量为分母计算“增长率”；观察渠道需求变化 |
| `sentiment.btc_fear_greed` | 原样保存 Alternative.me 发布的 BTC 情绪指数 0–100、日期和方法版本 | BTC 背景指标；不复制成 ETH/BNB/SOL/HYPE 的专属情绪，也不当独立资金证据 |

资金费率沿用共用定义：按结算周期存原始值，24h 实付累计需完整覆盖；跨场所只在同合约范围、同区间和有效 OI 权重下聚合。尚未接入 OI、费率或情绪时显示“未覆盖”，不显示中性状态。

情绪指数含价格波动和成交活跃等成分，与量价证据有重叠；接入须保留归属说明。见 [Alternative.me 方法与 API](https://alternative.me/crypto/fear-and-greed-index/)。其它代币的搜索和社交数据先列研究候选，核验去重、机器人影响及历史后再注册。

### 市场背景指标

| ID | 定义 | 范围与阶段 |
| --- | --- | --- |
| `market.global_cap_usd` | 供应商覆盖资产的流通市值总和，USD，每日快照 | 对象 `basket:crypto:provider_covered`；P0 背景入口，可明确留空 |
| `market.btc_dominance` | 同来源 BTC 市值 / 同覆盖范围总市值，内部比例、显示 % | 与总市值同一时点，禁止用五币合计替代分母；P0 背景入口 |

来源候选为 [CoinGecko Global](https://docs.coingecko.com/demo/reference/crypto-global)。背景指标独立于五币的七类 P0 共用指标；图表和数据覆盖安排见[图形化体验](07-data-and-visual-experience.md)。

## 3. 可复用链与协议指标

这些定义供多个标的绑定，但 `subject_id` 必须指向具体网络或协议，不能仅写代币简称。

| ID | 定义和单位 | 频率、接入与解释 |
| --- | --- | --- |
| `chain.stablecoin_supply_usd` | 网络内稳定币流通美元价值，USD；固定币种集合与桥接计数政策 | 日，A，S2；同时看 7/30 日变化。美元价值变化也可能来自脱锚，不能直接称为资金净流入 |
| `chain.dex_volume_usd` | 网络内已覆盖现货 DEX 的交易名义额，UTC 日流量，USD | 日，A，S2；聚合器和底层池避免重复。排除永续合约交易量 |
| `chain.defi_tvl_usd` | 供应商去重口径的网络 DeFi 锁仓价值，USD；记录是否含借贷、再质押等 | 日，A，S2；价格变化会影响 TVL，不直接解释为净存款 |
| `chain.transaction_fees_native` | 链上实际支付交易费，原生枚数，UTC 日流量；按费种拆分 | 日，A/M，S2/链数据；不把发行奖励计入用户费用 |
| `token.net_issuance_rate_30d` | `(30日新发行-30日销毁)/30日前总供给 × 365/30`，简单年化 % | 日或周，D；不含存量代币解锁。年化是观察值外推，不是预测 |
| `token.staking_ratio` | 有效质押原生数量 / 同时点总供给，% | 日或周，A/M；锁定、有效、流通口径分别记录，LST 不重复加入 |
| `security.validator_concentration` | 按实体归并后的前 5 个运营实体质押权重之和，% | 周，M；同时保存实体映射版本，无法归并时只报验证者地址口径 |
| `protocol.fees_usd` | 使用者实际支付的协议费用，UTC 日流量，USD | 日，A，S2；保留返佣/返还处理、产品和协议覆盖范围 |
| `protocol.revenue_usd` | 按已核实分配规则由协议留存的费用，UTC 日流量，USD | 日，A/M；区别费用总额、LP 收入、持有人价值捕获；不能统一乘一个猜测比例 |

TVL、费用和协议收入有不同含义，必须分别存储。相关供应商定义见 [DefiLlama 数据词典](https://investors.defillama.com/data-definitions)。

## 4. BTC：需求、持有成本与供应结构

研究主线：持续需求如何与稀缺供给相互作用，持有成本和持有结构如何变化。网络安全保留为支持维度，不再以矿业三项代替需求与持有结构研究。

| ID / 指标 | 定义和单位 | 研究用途与限制 | 优先级 / 频率 / 来源 |
| --- | --- | --- | --- |
| `btc.etf_net_flow_usd` 现货 ETF 净流量 | 美国现货 BTC ETF 固定基金集合的申购减赎回净额，USD/交易日；5/20 交易日合计 | ETF 是一种需求渠道，不代表全部机构需求；AUM 变化不是净流量；未报齐标记 partial，休市按日历处理 | P0 / 交易日，允许周度补录完整区间 / A/M，S9 |
| `btc.realized_cap_usd` 已实现市值 | BTC UTXO 按其最后移动时价格计值的总和，USD；记录供应商处理规则；附 30 日变化 | 链上成本基础代理；变动不是实际美元净流入，自转账也会影响 | P0 / 日或周 / A/M，S10 |
| `btc.mvrv` 市值与已实现市值之比 | 同供应商、同供应范围及时点的市场市值 / 已实现市值，倍；保存分子与分母口径 | 周期背景，不采用固定“顶部/底部”阈值；不直接将 S1 流通市值混入另一供应商公式 | P0 / 日或周 / A/M，S10 |
| `btc.long_term_holder_supply` 长期持有供应 | 固定方法下归入 LTH 的 BTC 数量；附同口径 30 日绝对变化，BTC | 方法需写明实体/币龄处理；自然老化也可增加 LTH，不等于主动买入 | P0 / 周，日值如可得 / A/M，S10 |
| `btc.long_term_holder_share` 长期持有占比 | 上述 LTH 供应 / 同方法总供应，内部比例，显示 % | 作为 LTH 组补充；无法核验分母则留空，不将地址数当人数 | P1 / 周 / D/M，S10 |
| `btc.hashrate_7d` 算力 | 根据区块、难度、时间估算近 7 日平均算力，EH/s | 安全投入背景，受出块随机性影响 | P1 / 日 / A/M，S3 |
| `btc.mining_difficulty` 难度 | 当前有效难度、相对上一调整周期变化 | 矿工竞争与安全背景 | P1 / 日 / A，S3 |
| `btc.fee_share` 手续费占比 | 手续费 BTC /（手续费 BTC + 补贴 BTC），完整 7/30 日 | 安全预算组成；短暂活动影响需注释 | P1 / 日 / A/M，S3 |
| `btc.issuance_daily` 新发行 | 实际区块补贴之和，BTC/日 | 供给节奏背景；减半作为事件 | P1 / 日 / A，S3 |

**三组长期核心：**ETF 需求、Realized Cap/MVRV 成本组、LTH 供应结构。RC 与 MVRV 共用成本信息，不算两组独立证据。短期先看量价与 ETF 5/20 交易日需求，后续加入 OI/费率与情绪。短期持有者成本等专业指标保留为探索候选，先验证获取成本与增量解释价值。

来源说明：[Farside ETF 表](https://farside.co.uk/bitcoin-etf-flow-all-data/)以百万美元展示，入库转换为 USD，缺项不可当零；其公开表不等于已验证免费 API。[Coin Metrics 市值定义](https://gitbook-docs.coinmetrics.io/network-data/network-data-overview/market/market-capitalization)用于核对 RC/MVRV 的供应范围与公式，实际权限另验。[Glassnode 供应方法](https://docs.glassnode.com/basic-api/endpoints/supply)中的实体 LTH 可采用以约 155 日为中心的平滑权重，不能与简单“UTXO 超过 155 日”拼成同一序列。矿业来源见 [Bitcoin RPC](https://developer.bitcoin.org/reference/rpc/)。

v0.4 调整的是待实施规划；实际建库时给每种方法独立版本。若之后替换供应商或实体方法，须保留断点及历史引用。

## 5. ETH：资金基础、结算付费与净供给

研究链条：资本与应用留在生态 → 使用 Ethereum 结算/数据服务 → 支付 ETH 费用 → 部分销毁影响供给。每一步分别取证；生态使用增长不能直接推出 ETH 捕获增强。

**三组核心：G1 资本基础、G2 结算付费、G3 供给变化。** 原 L1 TVL 下调为支持指标；费用与 blob 必须有研究入口，净发行提升为 P0 计算。L2 付给 L1 的费用属于核心研究问题，但详细归因采集为 P1，不能因暂缺就认为价值传导已被证明。

| ID / 指标 | 定义、单位与窗口 | 研究解释及限制 | 组 / 交付 / 接入 |
| --- | --- | --- | --- |
| `chain.stablecoin_supply_usd` | Ethereum L1 稳定币美元存量，日；7/30 日变化，90/365 日趋势 | 资本基础代理；L2 按链另存，不把跨桥与发行重复合并；不称净流入 | G1 / P0 / A，S2 |
| `chain.transaction_fees_native` | Ethereum L1 实付费用，ETH/UTC 日；`component=execution_base/execution_priority/blob`，同一日总量为三项之和；7/30 日合计 | 执行费与 blob 费分开；不含发行和链外 MEV 支付；费用不是全体持币人收入 | G2 / P0 / A/M，S2/S4 |
| `eth.blob_demand` | 已用 blob gas / 对应区块实际最大可用 blob gas，日比例；跨日按 gas 加权，不平均日比例；费用引用上行 blob 分项 | 需求量与付费并看；目标值、最大值、参数生效区块另存；不写死历史容量 | G2 深化 / P1 / A/M，S4 |
| `eth.l2_settlement_fees` | 固定 rollup/提交地址集合向 L1 实付执行费与 blob 费，ETH/日或完整周；30 日合计 | 是 L2 的成本，不是 L2 用户总费用；属于 L1 费用子集，不能再加到总费 | G2 核心深化 / P1 / A/M，S12/S4 |
| `eth.issuance_and_burn` | `consensus_issuance/execution_burn/blob_burn` 分项，ETH/完整日或周；保留供应商对共识奖励/惩罚的处理 | 净发行=发行−两类销毁；若惩罚已净入发行不得再减；额外供给调整独立存证 | G3 / P0 / A/M，S4 |
| `token.net_issuance_rate_30d` | 最近完整 30 日净发行 / 期初总供给 × 365/30；另显示原始净发行 ETH | 简单年化观察值，不是预测；缺分项不给净值，完整相邻周区间可拼接，重叠窗口不可相加 | G3 / P0，历史满足后 / D |
| `chain.defi_tvl_usd` | Ethereum L1 去重 TVL，USD；附 30 日变化 | 支持抵押需求观察；价格、杠杆及重复抵押影响大；用 TVL/ETH 价格不等于排除了全部价格影响 | G1 支持 / P1 / A，S2 |
| `token.staking_ratio` | 有效质押 ETH / 同时点总供给，日或周 | 观察安全与流动性；LST 不重复计入，质押量不等于不可售供应 | G3 支持 / P1 / A/M，S4 |
| `eth.etf_net_flow_usd` | 美国现货 ETH ETF 固定基金集合净申购赎回，USD/交易日；5/20 交易日合计 | 外部需求渠道；不等于全部机构需求；完整披露后才合计 | G1 核心深化 / P1 / A/M，S9 |
| `security.validator_concentration` | 同方法前五运营实体有效质押占比，周 | 与客户端、基础设施依赖一起研究；实体映射不可得则报告地址口径 | 风险支持 / P1 / M |

**短期重点：**共用量价与相对 BTC 表现；新增观察最近 7 日执行费、blob 费、销毁量对前 7 日的变化，三者有重叠，不视为独立证据。P1 加 ETF 5/20 交易日需求、ETH 合约 OI/费率。周度供给资料只参与完整周对照，不能伪造成日热度。

**应留在研究记录的问题：**资本基础扩大但 ETH 付费不升，是费用效率提升、L2 传导减弱、活动结构改变，还是数据范围不足？需要同时检查服务用量、单价和支付去向，不把低费率一律解释为基本面恶化。

机制依据：[Ethereum 发行说明](https://ethereum.org/roadmap/merge/issuance/)、[EIP-1559](https://eips.ethereum.org/EIPS/eip-1559)、[EIP-4844](https://eips.ethereum.org/EIPS/eip-4844)。L2 成本口径见 [L2BEAT Costs](https://l2beat.com/layer2s/costs)；ETF 候选见 [Farside ETH](https://farside.co.uk/ethereum-etf-flow-all-data/)。这些资料用于定义与候选路径，不代表已得到免费 API。

## 6. BNB：资本基础、链上需求与供给收缩

研究链条：BSC 资本和应用需求 → BNB gas 与生态效用 → 使用相关费用/销毁；季度 Auto-Burn 作为独立供给机制观察。BNB 的研究范围不等同于 Binance 公司财务，BSC 也不代表整个 Binance 业务。

**三组核心：G1 资本基础、G2 链上需求、G3 供给收缩。** 不用季度销毁额代理短期热度，也不把 BNB 当作交易所股权。

| ID / 指标 | 定义、单位与窗口 | 研究解释及限制 | 组 / 交付 / 接入 |
| --- | --- | --- | --- |
| `chain.stablecoin_supply_usd` | BSC 稳定币存量，USD；7/30 日变化，90/365 日趋势 | 资本使用基础；不是 Binance 储备，opBNB 单独登记 | G1 / P0 / A，S2 |
| `chain.dex_volume_usd` | BSC 已覆盖现货 DEX 单边交易额，USD/UTC 日；7/30 日合计 | 应用交易需求；聚合路由去重；CEX、永续、刷量识别未覆盖部分注明 | G2 / P0 / A，S2 |
| `chain.transaction_fees_native` | BSC 实付链交易费，BNB/完整日或周；7/30 日合计 | 用原生数量核查付费需求；分开验证者所得与销毁，不以代币涨价造成的 USD 增长替代活动增长 | G2 / P0 / A/M，S2/S5 |
| `bnb.auto_burn` | 最新已执行季度事件的实际 BNB、公告及交易证明；分开报告数、Pioneer/补偿调整与实际链上数量 | 按季度/事件展示，不摊成每日；不是 Binance 利润分红或收入指标；跨链迁移销毁排除 | G3 / P0 / M，S5 |
| `bnb.bep95_burn` | 已核实 BEP-95 销毁 BNB/日；7/30 日合计 | 与实际 gas 使用相关，政策参数按生效区块记录；不重复计入 Auto-Burn | G3 核心深化 / P1 / A/M，S5 |
| `bnb.burn_to_supply` | 指定完整区间、去重机制集合的实际销毁 BNB / 期初总供给，显示 %；季度与 30 日分别保存 | 不把季度 Auto-Burn 与某日 BEP-95 累计值直接相加；组件不足只报分项 | G3 / P0 对 Auto-Burn；P1 多机制 / D |
| `chain.defi_tvl_usd` | BSC 去重 TVL，USD；30 日变化 | 支持资本使用观察，非净存款 | G1 支持 / P1 / A，S2 |
| `token.staking_ratio`、`security.validator_concentration` | 分别为有效质押/总供给、实体归并前五权重，日或周 | 安全与集中依赖，不能从质押率直接推算可售供给 | 风险支持 / P1 / A/M，S5 |

**短期重点：**BNB 量价与相对 BTC、BSC DEX 最近 7 日对前 7 日、原生费用同期变化；P1 加 BNB OI/费率与可核验应用集中度。Launchpool、手续费权益、规则变化采用有来源事件记录，锁仓公告不直接解释为新增买入。

**应留在研究记录的问题：**DEX 量上涨而费用和稳定币基础没有同步变化，是低费交易、少数应用事件还是量的质量变化？季度销毁增加，是否主要由公式参数或价格变化造成，而非业务改善？

机制依据：[BNB Auto-Burn 机制说明](https://www.bnbchain.org/en/blog/native-tokens-are-the-lifeblood-of-an-innovative-blockchain)、[BEP-95](https://github.com/bnb-chain/BEPs/blob/master/BEPs/BEP95.md)。历史[第 22 次销毁公告](https://www.bnbchain.org/en/blog/22nd-bnb-burn)说明补偿、实际销毁和迁移需区分；不把该历史事件当作最新数据或永久参数。

## 7. SOL：资本、付费活动与供给稀释

研究链条：稳定币和应用需求 → 实际交易与区块空间竞争 → SOL 支付费用 → 销毁/验证者所得，同时核查供给增长与网络可靠性。价格和费用的美元值增长不能替代原生 SOL 变化。

**三组核心：G1 资本基础、G2 活动与付费、G3 供给稀释。** DEX 与费用归入同一活动组，腾出核心位置观察总供给变化；链费用不等于持币人的可分配收入。

| ID / 指标 | 定义、单位与窗口 | 研究解释及限制 | 组 / 交付 / 接入 |
| --- | --- | --- | --- |
| `chain.stablecoin_supply_usd` | Solana 稳定币存量，USD；7/30 日变化、90/365 日趋势 | 资本基础；需区分脱锚与供应量变化 | G1 / P0 / A，S2 |
| `chain.dex_volume_usd` | Solana 已覆盖现货 DEX 单边交易额，USD/UTC 日；7/30 日合计 | 应用活跃，可能受机器人/短期投机影响；不直接代表真实人数 | G2 / P0 / A，S2 |
| `chain.transaction_fees_native` | `base/priority` 分项 SOL/日，合计为链交易费；保留是否包含投票与失败交易 | 优先费反映竞争的一部分；发行奖励与 Jito tips 不混入；总额不能假设全部销毁 | G2 / P0 / A/M，S2/S6 |
| `token.supply_change_native` | 同源同口径总供给 `S(t)-S(t-n)`，n=7/30 日，SOL；基于两端合格快照；另列流通供给变化 | 实测供给净变化，不假定全由发行造成；流通分类调整与新发行分开；无历史则积累 | G3 / P0 / A+D，S6 优先，S1 交叉核验 |
| `token.supply_change_rate` | 上行变化 / 同口径期初供给，内部比例；7/30 日；仅 30 日另展简单年化 ×365/30 | 不等于协议名义 inflation rate；流通供给增长也不等于实际卖压 | G3 / P0 / D |
| `token.net_issuance_rate_30d` | 实际发行−实际销毁，除期初总供给并简单年化 | 解释供给变化的分项路径；没有完整发行/销毁不可从名义通胀率推算 | G3 深化 / P1 / A/M，S6 |
| `sol.mev_tips` | 指定服务集合实际 tips，SOL/日；如 Jito，记录覆盖与去重 | P1 增量经济支付；必须确认费用来源是否已包含，不默认与任意“链收入”相加 | G2 深化 / P1 / A/M，来源另验 |
| `token.staking_ratio` | 有效质押 SOL / 总供给，日或周 | 与委托集中度、解除质押规则一起看 | G3 支持 / P1 / A/M，S6 |
| `sol.successful_non_vote_transactions` | 已上链、排除投票的成功交易数，日；去重签名 | 仍非人数，合约调用不能重复算成交易 | 使用质量 / P1 / A/M，索引源待验 |
| `sol.non_vote_failure_rate` | 已上链非投票失败交易 / 全部已上链非投票交易，日比例 | 不包含未入块请求，不能称为全部用户失败率 | 使用质量 / P1 / A/M |
| `sol.network_incident_minutes` | 核实的网络中断分钟，按事件及 30 日累计；周核查 | RPC 服务商故障单列；完整监测范围确认后才能写零 | 风险量化 / P1 / M；P0 已有风险事件入口 |

**短期重点：**SOL 量价与相对 BTC、DEX 7 日量、原生费用与优先费变化；P1 加 tips、应用/交易对集中度、SOL OI/费率。观察交易是否扩散与持续，不把 meme 活跃直接概括为全部生态增长。

**应留在研究记录的问题：**交易和费用热度提高时，是否仅由少数应用贡献？高优先费是持续需求还是短时拥堵？费用需求与供给稀释是两种不同经济量，应并排解释，不用费用总额直接减发行形成“净利润”。

机制与取数依据：[Solana 费用结构](https://solana.com/docs/core/fees/fee-structure)、[getSupply](https://solana.com/docs/rpc/http/getsupply)、[getInflationRate](https://solana.com/docs/rpc/http/getinflationrate)、[getInflationReward](https://solana.com/docs/rpc/http/getinflationreward)。费用去向按适用版本记录；奖励 RPC 的地址样本不是全网完整发行。

## 8. HYPE：业务、实际捕获与供给释放

研究链条：平台交易需求 → 用户实际支付费用 → 按规则分配 → AF 实际买入/销毁 HYPE，同时存在解锁、储备释放和其它流通变化。HYPE 代币、HyperCore 业务、HyperEVM 链分别登记。

**三组核心：G1 业务规模、G2 费用与代币捕获、G3 供给释放。** 把协议费用与 AF 放在同组，增加解锁与流通变化的核心入口；不能只展示回购而隐藏释放。

| ID / 指标 | 定义、单位与窗口 | 研究解释及限制 | 组 / 交付 / 接入 |
| --- | --- | --- | --- |
| `hyperliquid.perp_volume_usd` | 固定市场集合单边永续名义成交额，USD/UTC 日；7/30 日合计；主市场/HIP-3 分开 | 业务规模；排除现货，不把 VIP 费率中的加权量当实际交易量 | G1 / P0 / A，S2/S7 |
| `hyperliquid.perp_market_share` | 平台永续量 / 固定覆盖永续 DEX 集合同期量，比例；先汇总量再算份额 | 竞争位置；不是全球 CEX+DEX 份额；新增市场引起分母变化需断点 | G1 核心深化 / P1 / D，S2 |
| `protocol.fees_usd` | 实付协议费用，USD/日或完整周；产品及市场分项，保留返佣/返还规则 | 费用不能用交易额乘猜测费率替代；与所选成交量范围匹配后才比较 | G2 / P0 / A/M，S2/S7 |
| `hype.af_buyback_and_burn` | 回购支出 USD、买入 HYPE、确认销毁 HYPE 分项；7/30 日或实际完整周 | 买入与销毁是两个观测；不能用地址余额差估算成交量；历史机制按生效时间处理 | G2 / P0 / M→A，S7 |
| `hype.unlock_next_30d` | 截至研究时点、未来 30 日已核验计划解锁数量 HYPE；附 / 当前流通量的比例、日期、分配类别与覆盖集合 | 日历是计划，不是实际转账、进入流通或卖出；仅部分计划已知时标为 partial，未知不是零 | G3 / P0 / 周及事件 / M，官方公告与可核验链证据 |
| `token.supply_change_native`、`token.supply_change_rate` | 同源流通供给在过去 7/30 日的绝对与比例变化；总供给另列 | 净流通变化不是毛释放；供应商分类、销毁与新增流通都可能影响；不能从净值反推解锁 | G3 / P0 / A+D，S1/可核验专属源 |
| `hype.supply_release_native` | 固定分类与钱包集合、已核实进入流通的毛释放，HYPE/区间；解锁兑现、奖励/储备释放、其它类别去重 | 必须核实原先是否已属流通；计划解锁与实际释放不重复加总；覆盖不全不得称全量 | G3 深化 / P1 / A/M，证据源待验 |
| `hype.capture_to_release_30d` | 已确认销毁 HYPE / 同期完整毛释放 HYPE，倍；两者各自显示 | 不用回购支出 USD 除解锁数量；分母≤0不算，不以净流通变化作分母；不是完整供给对账 | G2/G3 深化 / P1 / D |
| `hyperliquid.open_interest_usd` | 平台已覆盖永续市场期末 OI，USD；固定集合并分主市场/HIP-3 | 业务敞口，与 HYPE 代币合约 OI 完全不同 | G1/短期深化 / P1 / A，S7 |
| `protocol.revenue_usd` | 已核验规则下协议留存费用，USD/完整区间 | HLP、部署者、AF 及其它去向分开；不视为持币人分红 | G2 支持 / P1 / A/M |
| `chain.defi_tvl_usd`、`token.staking_ratio` | 分别为 HyperEVM 去重 TVL、HyperCore 有效质押 HYPE / 总供给 | 生态与安全支持；不把桥资产、HLP、保证金和 TVL 重复相加；质押奖励来源单独记 | 支持 / P1 / A/M，S2/S7 |

**短期重点：**HYPE 自身量价、平台永续量与费用、AF 可核验的近期节奏及未来 30 日供给日历；P1 并列平台 OI 和 HYPE OI/费率。币价热度与平台业务热度各自命名，不能互相替代。

**应留在研究记录的问题：**业务量增加而费用没有同步增加，是否来自产品构成、费率或激励变化？费用增长是否进入 AF，确认捕获与已知释放分别是多少？供给日历不完整时只能分析已覆盖部分。

机制依据：[Hyperliquid 费用与 AF](https://hyperliquid.gitbook.io/hyperliquid-docs/trading/fees)、[质押与奖励来源](https://hyperliquid.gitbook.io/hyperliquid-docs/hypercore/staking)、[永续市场 API](https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/info-endpoint/perpetuals)。当前官方描述 AF 中 HYPE 为销毁；数值、历史生效与确认方法仍逐期核验。本文未核实完整未来解锁日历，不填固定月释放量或虚构日期。

## 9. 首版提醒示例

以下阈值是可调整的产品初始值，不是已验证交易信号。

| 规则 | 条件 | 行为 |
| --- | --- | --- |
| 数据过期 | 日指标超过 48h 未取得合格观测；周指标超过 10 日；事件指标按复核日 | 显示数据问题，不触发基于该值的研究异动 |
| 稳定币存量下降 | 同口径 7 日变化 ≤ -5%，连续两个有效日确认 | 提醒核查币种构成、脱锚、来源变化与资金活动 |
| 业务趋势走弱 | 最近完整 7 日交易额之和比此前完整 7 日下降 ≥30% | 提醒联合查看费用与市场整体变化；两窗口都必须完整 |
| ETH 净发行转正 | 连续两个完整 30 日观察窗口为正 | 加入周复盘；窗口可以滚动，但注明高度重叠，不能当独立两次证据 |
| 研究到期 | 达到手工设置的 `next_review_at` | 提醒复核逻辑或事件 |

同一标的与规则每天最多一条；持续触发更新已有关注项，恢复后关闭。只有完整、同口径数据参与计算。行情方向、因果解释和是否改变投资判断交由研究记录处理。

## 10. 五币核心组与短期覆盖契约

“三组”是研究问题分组，不是每组只能有一个底层观测。此表是覆盖验收的唯一分组依据，避免新增一个派生值就算增加一组独立基本面。

| 标的 | G1 | G2 | G3 |
| --- | --- | --- | --- |
| BTC | ETF：至少最近完整 5 交易日净流量及组成或可核验区间记录 | 成本：RC 与同口径 MVRV 均有效 | LTH：供应量及明确方法；30 日变化待历史齐备 |
| ETH | 资本：L1 稳定币存量 | 结算：同区间执行费与 blob 费均可核验，优先费分项可缺但须标记 | 供给：发行、执行销毁、blob 销毁在同一区间齐备；30 日净发行按历史逐步计算 |
| BNB | 资本：BSC 稳定币存量 | 需求：BSC DEX 日量与范围明确、可核验的完整日/周链费；链费并非仅 DEX 付费 | 收缩：最近已执行 Auto-Burn、分项口径与证据；供给比率若分母不足可缺 |
| SOL | 资本：稳定币存量 | 活动：Solana DEX 日量与范围明确的链费；费种分项缺失标明，链费并非仅 DEX 付费 | 稀释：同源总供给快照和至少一个完整 7 日供给变化；30 日历史可继续积累 |
| HYPE | 业务：固定范围平台永续日量 | 捕获：实际协议费用，以及 AF 买入/确认销毁至少一项有可核验完整区间数值；未知分项显式标注 | 释放：有证据的未来 30 日计划覆盖状态，及有效 7 日流通变化；计划只有部分时该组记 partial，不算全组有效 |

每币三组均有入口，至少两组达到表中有效条件；此外 ETH G3、BNB G3、SOL G2、HYPE G2 必须有效，防止以两个易取规模指标替代与代币有关的证据。BTC 沿用原两组要求。第三组暂缺必须记录原因、来源路径和补充计划，且所有供给/风险入口可见。

报告组内完整度和可计算窗口，不能以“一项有效”掩盖缺口；HYPE 有回购不代表有已确认销毁，有计划解锁不代表知道实际释放。三组是研究问题结构，不是三份统计独立证据；费用、销毁与净发行共享输入。

P0 验收至少有 7 日短期量价比较。长期趋势以 90/365 日为目标，起步历史不足时显示覆盖，禁止把 7 日供给变化称为 30 日或全年趋势。供给、费用与业务分项的精确定义见上文；四币选择理由及页面配置见[四币指标设计](12-altcoin-metric-design.md)。

五币短期均包含共用 P0 包；ETH 对照发行/销毁，BNB/SOL 对照 DEX，SOL 同时看费用，HYPE 对照平台量费。完整日流量比较最近 7 日合计与此前 7 日合计；存量比较 t 与 t-7/t-30，比例优先展示百分点差。ETH 人工周区间不强拆为日值；不完整窗口显示不足。

以上数据支持长期与短期对照，不能把不同对象、不同窗口的“同向变化”直接视为因果。阈值提醒是研究待办，LLM 和页面均不得包装为进出场信号。

## 11. 新增共用定义与方法补充（v0.5）

`token.supply_change_native` 与 `token.supply_change_rate` 的维度为 `kind=total/circulating, window_days=7/30`；前者单位为原生枚数，后者内部比例。两端使用同一供应商方法与供给分类，期初供给须 >0；采样边界容差先以 1h 为建议，接入验证后固定版本。只需两端有效存量，不要求伪造中间日值；每日趋势仍按实际样本画断线。P0 绑定 SOL total、HYPE circulating；其余绑定按研究价值增加。

`bnb.burn_to_supply` 采用 `mechanism_set, period` 维度；必须从同一事件去重后的数量及对应区间开始时的总供给计算，无法匹配分母时只显示实际销毁数量。各币费用采用原生单位主视图，USD 是辅助估值；不把 token 销毁量当收入，也不将原生手续费增长解释为独立于业务量的证据。

只有公式、方法、币种/网络范围和单位一致时才作横向比较。应用收入、链费、验证者收入、代币销毁各自命名；同一交易在协议和链层的支付不能简单相加。TVL、交易额与市值不生成统一估值排名。

v0.5 P0 范围变更：ETH 新增结算付费并将净发行计算前置、TVL 后移；BNB 链费与季度销毁供给比率前置；SOL 的 DEX/费合为活动组并新增实测供给变化；HYPE 费用/AF 合为捕获组，供给计划与流通变化前置。首版允许人工区间数据；自动化与免费权限尚未实测。

## 12. 市场级指标的补充范围（v0.6）

原五币三组核心和 P0 基础包保持不变。以下是 P1a/P1b 的独立增量，不能以五币数据冒充市场样本。

P1a 雷达定义见[文档 14 第 4 节](14-market-radar.md)：`radar.volume_multiple_30d`、`radar.advance_share`、`sector.median_return`、`sector.advance_share`、`sector.volume_share`、`sector.volume_share_change_7d`、`attention.provider_trending_presence`、`radar.trigger_days_7d`。共用价格/收益/相对 BTC/快照成交额直接复用本文定义；中位数量能倍数与已有均值强度不是同一个指标。

| P1b 候选 ID | 定义与用途 | 注册/接入边界 |
| --- | --- | --- |
| `market.stablecoin_supply_usd` | 固定 USD 挂钩币集合、跨链去重流通量 × 对应时点实际 USD 价格之和；7/30 日存量变化 | 不等于链内供应相加；包装/桥接重复、抵押结构与脱锚需要说明；不是资金净流入 |
| `chain.stablecoin_share` | 本链稳定币存量 / 固定链集合中兼容、可加总的稳定币存量，比例；变化以百分点显示 | 只能称覆盖链集合份额；桥接口径不兼容就不计算；与全市场发行去重总量不同 |
| `peer.metric_share` | 同期某主体的可比业务量或费用 / 固定同类集合对应总量，比例；按 metric_id/peer_set 固定 | 不跨链费、协议收入和代币捕获混算；费用分配、产品与去重不一致禁止比较 |
| `macro.reference_value` | 官方系列原值，维度为来源、series_id、原频率、单位、修订版本 | 美元指数、利率等按真实单位显示；具体系列先验；不把广义美元指数称为 DXY |
| `research.historical_percentile` | 在本资产、同方法、明确历史窗口下统计当前值的位置；经验分布公式及最小样本先注册 | 此为待评估候选，未固定窗口/方法前不得上线；不宣称估值或方向预测 |

宏观、跨周期和用户质量的选择理由见[规划审核](13-planning-audit.md)。新主题只能先成为有来源的研究标签；其量化指标仍需完整定义才能进入图表。
