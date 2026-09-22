# 04 · 数据来源与质量

> 2026-09-22 更新：按用户要求优先整合 CoinMarketCap、CoinGlass、DefiLlama，行情约 5 分钟、链上每小时检查，免费优先。第一批最新观察台已落地，完整研究图表和核心组仍待完成；与旧阶段描述冲突时，以[本轮决定](decisions/live-source-integration.md)和[任务状态](10-development-backlog.md)为准。

版本：v0.9 · 首轮实测日期：2026-09-21 · 既有资料核对日期：2026-09-20

## 1. 核验状态

以下来源登记表保留产品规划的候选范围。2026-09-21 已执行首轮公开接口和官方资料核验，结果见[来源实测报告](validation/source-feasibility.md)及[逐绑定矩阵](validation/p0-source-matrix.csv)。已取得五币行情/一年参考序列及部分链数据，仍有核心组缺口；没有申请密钥或购买订阅。未取得的指标继续是候选，不能把部分接口成功当作完整免费基本面覆盖。

优先顺序：协议机制用官方资料核验；可批量取得的市场与生态数据使用有口径说明的聚合源。出现数据缺口时，按下面的替代来源与公开页面规则处理。公开网页可看不等于开放 API 可用，也不等于可自由抓取或再分发。

### 数据缺口处理原则（2026-09-21 用户确认）

1. **先寻找并验证替代数据源。** 首选来源失败、权限不足、历史不全或口径不符时，检查官方接口/RPC、其他聚合源，以及可合法取得的公开数据集/导出。替代的是数据来源，不能用另一个指标冒充原指标；单位、时间、统计范围与方法须核对，兼容后才能接替。
2. **替代来源仍不能提供合格数据，再使用公开页面入口。** 在工作台对应指标行、卡片或图表空状态直接放置“前往来源查看”链接，指向能查看该指标的具体公开页面。人工录入/导入可以保留，但不要求用户先抄数才能跳转研究。
3. **记录尝试及边界。** 每个缺口记录候选来源、检查日期、结果和失败原因；首次失败记“待验证替代来源”，不能直接宣称无源可用。按本轮探索时限记录结论，后续可复核；不为补齐缺口自动购买订阅。没有合适公开页面时保留缺口和待查状态，不用 API 文档或网站首页冒充指标页面。

公开页面登记来源名称、具体 URL、适用标的/指标、可见范围、是否登录/付费及最近检查日期；需要登录或付费的候选须明确标注，不能称为无需门槛的公开数据。外链只提供研究入口，不产生 Observation，不计入有效样本、自动更新或核心组数值覆盖，也不作为模型已读取的事实。页面入口与数值覆盖分开验收；个别来源缺口不阻止不受影响的工程推进。

## 2. 来源登记表

| ID | 候选来源与已核对资料 | 计划覆盖 | 接入前需要确认 |
| --- | --- | --- | --- |
| S1 | [CoinGecko API](https://www.coingecko.com/en/api)、[Demo 市场数据](https://docs.coingecko.com/demo/reference/coins-markets)、[Demo 历史序列](https://docs.coingecko.com/demo/reference/coins-id-market-chart)、[全球数据](https://docs.coingecko.com/demo/reference/crypto-global) | 五个代币的价格、市值、供给、成交额；全市场背景快照 | Demo 与 Pro 权限不同；核验 ID、历史区间、采样时间和归属要求 |
| S2 | [DefiLlama 数据定义](https://investors.defillama.com/data-definitions)、[文档](https://docs.llama.fi/)、[访问层级](https://docs.llama.fi/pro-api) | 稳定币、TVL、DEX/永续成交额、链或协议费用 | 按指标核验公开 API 是否可用、历史范围、链/协议 slug、聚合范围；Open 网页与付费 API 不能混淆 |
| S3 | [Bitcoin RPC](https://developer.bitcoin.org/reference/rpc/)、[getmininginfo](https://developer.bitcoin.org/reference/rpc/getmininginfo.html)；[mempool API 文档入口](https://mempool.space/docs/api/rest) | 难度、估计算力、区块补贴与手续费 | Bitcoin 文档版本较旧需核对实际客户端；mempool 页面正文既有核对记录未能解析，具体端点待验证；初版不要求自建全节点 |
| S4 | [Ethereum JSON-RPC](https://ethereum.org/developers/docs/apis/json-rpc/)、[供给机制](https://ethereum.org/roadmap/merge/issuance/)、[EIP-4844](https://eips.ethereum.org/EIPS/eip-4844) | ETH 发行销毁、质押、blob 与 L1 费用定义 | 执行层 RPC 不提供完整共识发行；需要共识数据或可解释聚合源，初期允许人工周核查 |
| S5 | [BNB Auto-Burn 官方公告](https://www.binance.com/en/support/announcement/detail/611c8f41f49e4cd2a02a7c7d66fdf3c0)、[BEP-95](https://github.com/bnb-chain/BEPs/blob/master/BEPs/BEP95.md) | 销毁机制、季度事件、链上交易证明 | 公告与实际链上事件匹配；旧提案中的治理结构和参数可能已变；季度公告保留时间戳和链接 |
| S6 | [Solana 费用](https://solana.com/docs/core/fees/fee-structure)、[getSupply](https://solana.com/docs/rpc/http/getsupply)、[getInflationRate](https://solana.com/docs/rpc/http/getinflationrate) | 供给、名义通胀、费用口径 | 日费用细分通常需索引或聚合源；公共 RPC 不等于免费历史索引；名义通胀不是实际净发行 |
| S7 | [Hyperliquid Info](https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/info-endpoint)、[永续市场数据](https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/info-endpoint/perpetuals)、[费用与 AF](https://hyperliquid.gitbook.io/hyperliquid-docs/trading/fees)、[质押](https://hyperliquid.gitbook.io/hyperliquid-docs/hypercore/staking) | 市场上下文、OI、交易额、AF 与质押机制 | 市场覆盖、HIP-3 集合、历史分页、回购与销毁历史可得性；Info API 不保证提供全部研究指标 |

补充来源 S8：[Binance 纯公共行情](https://github.com/binance/binance-spot-api-docs/blob/master/faqs/market_data_only.md)。先验证场所与交易对身份，日线 OHLCV 属 P1b，不能替代五币统一参考价格。S1 统一参考价与 S8 场所价格分别保存；不以合约价代现货，也不将 USDT 直接当 USD。图形映射见[页面与图表](07-data-and-visual-experience.md)。

补充 BTC/ETH 需求与研究来源：

| ID | 来源及用途 | 权限与质量检查 |
| --- | --- | --- |
| S9 | [Farside BTC ETF](https://farside.co.uk/bitcoin-etf-flow-all-data/)、[ETH ETF](https://farside.co.uk/ethereum-etf-flow-all-data/)与各发行人资料，分别登记固定集合 | 表中单位为 US$m，入库转换 USD；逐基金检查披露完整度、修订及交易日历；公开网页不视为免费 API 已验证 |
| S10 | [Coin Metrics 市值定义](https://gitbook-docs.coinmetrics.io/network-data/network-data-overview/market/market-capitalization)、[Glassnode 供应定义](https://docs.glassnode.com/basic-api/endpoints/supply)，RC/MVRV 与 LTH 方法候选 | 逐指标验证实际权限、历史和方法；不假设免费额度包含专业链上数据；手工值也须合法可取得并附证据 |
| S11 | [Alternative.me 方法与 API](https://alternative.me/crypto/fear-and-greed-index/)，P1b BTC 情绪背景 | 保留署名、方法与发布日期；不能复制为其它代币情绪，也不能假定成分永久不变 |

补充 S12：[L2BEAT Costs](https://l2beat.com/layer2s/costs)，用于 P1b 核验 L2 向 Ethereum 支付的成本和分项。它不是 L2 用户全部费用，公开页面不等于免费 API；须固定 rollup、提交地址和历史覆盖。

方案不依赖供应商当前某个固定免费额度或价格。接入登记时记录查阅日期、实际账户权限、速率限制、历史覆盖和条款；每季度复核一次。

## 3. P0 接入矩阵

先验证 S1 的身份、批量快照和历史，再验证 S2 生态数据及各币专属来源；高价值难项保留人工路径。收益率等由合格价格序列计算，全市场背景历史从可得起点积累。各标的核心接入安排如下：

| 标的 | 每日自动化候选 | 允许人工维护的核心项 | 免费自动化不足时的处理 |
| --- | --- | --- | --- |
| BTC | S9 ETF 与 S10 RC/MVRV、LTH 的逐项自动可得性待验证 | 三组均允许有证据的人工维护；ETF 周录完整交易日区间、RC/MVRV/LTH 至少周核查 | 未取得则明确缺口；不能以算力/难度替代三组研究核心；不足两组时未达到 P0 |
| ETH | L1 稳定币、执行/blob 费用及供给组成，逐项验证 | 同区间发行、执行销毁、blob 销毁与费用分项，至少周核查 | 不用 TVL 替代供给与捕获；仅执行费不能冒充含 blob 的总付费，组成不足不算净发行 |
| BNB | BSC 稳定币、DEX 与原生链费 | 最近季度 Auto-Burn、调整与执行证据；链费完整区间 | 周核查事件；不将迁移销毁计作经济缩量；BEP-95 深化放 P1b |
| SOL | 稳定币、DEX、链费、同源总供给快照与 7/30 日变化 | 费用范围和分项说明；发行/销毁进一步分解放 P1b | getSupply 优先验证；缺历史从首日积累；不得以名义通胀率冒充实测供给变化 |
| HYPE | 固定范围永续量、实付费用、流通供给快照与变化 | AF 买入/销毁、未来 30 日计划及覆盖状态；至少周核查 | 核实分配及历史方法；计划未核实不填零；净流通变化不能当毛解锁，费用不足不能估算 |

人工维护也要保存观测日期、覆盖区间、值、单位、来源 URL、录入者、录入时间及备注；记录数值不要求每日重复抄写。自动化覆盖率按绑定统计，不能把人工录入计为自动更新。

## 4. 更新、历史与成本

初始目标每天一次主更新，失败任务有限重试，上午生成研究摘要。批量接口按来源合并请求，缓存静态信息与已完成历史，不为页面每次打开重复抓取。

### 发布日历与及时率

每个自动绑定在 M1 登记并版本化：统计日历/来源时区、预期区间、预计发布时间或延迟、计划抓取时间、到达截止 `due_at`、采样容差和重试预算。事件/人工项使用复核日期。`due_at` 已包含允许的发布延迟，不在运行失败后临时顺延；48h/10 日 stale 阈值是展示新鲜度规则，不能代替及时率截止。

应有记录按“绑定版本 + 目标区间/采样槽”生成，保存首次合格到达时间及最终状态。截止前尚未发布是 pending，截止后仍无合格值为 missing/late；ETF 休市本来就不产生应有记录。及时率分母是观察期内按冻结策略已到期的应有记录，分子是截止前完整有效到达的记录；partial、失败和晚到不算成功。上游发布异常单列原因，但不追溯删除分母。观测修订若后来证实原值无效，另报修正后的有效率并保留原记录。

北京时间 09:30 是摘要生成时间，不是全部来源的统一截止。按当前已取得证据生成固定摘要，列明待发布项；后续刷新生成新版本。已结束的历史区间可合法补取，错过的实时滚动快照不能用当前值倒填，失败日保留真实缺口。

成本估算公式：`每月请求 ≈ 每日批次请求 × 30 + 历史回填请求 + 重试请求`。先以每个主任务至多两次退避重试、一次手动补跑设计；速率限制以实测登记为准。

历史目标：价格尽量回填 365 日，基本面优先 90 日，再逐步增长到 365 日。它们是目标，不是假设免费接口一定支持。历史不足时必须给出实际起止日期；从首日开始保存自己的快照，不通过不匹配来源拼出“完整历史”。

付费数据支出目标为 0。免费主源与替代源均不能提供合格数据时，优先提供已核验的公开指标页面入口；用户需要本地留存时可选择有证据的人工录入。若数值只能付费取得，明确权限限制，不购买订阅或假定用户有权限。LLM 属首版研究能力，使用用户自己的 API Key，预算与数据源费用分开管理；不调用模型也能继续浏览数据和人工研究。具体策略见[LLM 辅助研究](08-llm-research-assistant.md)。

## 5. 数据质量规则

### 完整性与新鲜度

- 日频数值默认 48h 后标记 stale；周度数值默认 10 日。来源特殊发布日历可以覆盖默认值。
- 季度或事件数据按下一次复核日检查，不能套用 48h 规则。
- 派生结果继承输入的内在质量，并单独检查窗口完整度和末端发布及时性。历史输入不因年龄超过 48h 被判 stale；前一个完整区间尚未发布时显示 pending/missing，不用零补齐。
- 区间合计必须完整覆盖。确需展示部分数据时标记 partial 和覆盖比例，不参与正式提醒。

### 合法值与一致性

- 单位、精度、链身份、代币身份和币种映射先校验；负值只有净流量、收益率等允许出现。
- 供给出现 `circulating > total` 等冲突时隔离并提示，不能自动截断修正。
- 价格 × 流通量与报告市值偏差超过可配置容差时标记待核对；必须考虑时间不同，初始容差建议 2%。
- 变化超过历史正常范围只标记检查，保留原始值，不自动平滑掉可能真实的事件。
- 费用 = 各分项之和仅在定义和覆盖完整一致时做对账；协议收入不是所有代币持有者可分配利润。

### 来源冲突与切换

同一时点不同来源超过可配置容差时保留双方，标记 disputed；不取简单平均来隐藏冲突。备用来源只有在单位、时区、覆盖和公式兼容时才可接替；否则新建序列并显示断点。

供应商改名、链范围扩张、协议子项目合并和统计修正都需要来源/集合版本。用当期覆盖与前期覆盖不同的数值计算增长率前，必须先判断可比性。

### 可追溯与历史保存

每个图表点能够回到来源记录、抓取时间和指标版本。研究笔记引用固定观测修订。原始响应可以压缩归档；包含 API key 的请求头、用户凭证不得写入日志或导出。

## 6. 接入试验的交付物

对每个 P0 绑定形成一行能力记录：`对象 / 指标 / 端点或人工页面 / 权限 / 样本 / 历史起点 / 时间语义 / 延迟 / 请求成本 / 备用方式 / 验证结论`。

能力记录还需列出必需组归属、发布日历/截止策略、字段与维度映射、合法存储/导出方式、人工每周耗时、可计算窗口及预计冷启动等待。自动来源至少取得一份真实当期样本并验证一段可得历史；若历史不可得，明确从何日积累。人工核心项同样用实际数值和原始证据验证整组条件，不能只留下一个网页地址。

数值接入结论使用：可自动接入、需人工维护、暂不可用；另记录替代来源验证状态及公开页面入口，不能将“暂不可用”理解为已经查尽替代来源。若某标的无法获得两组满足指标目录第 10 节条件的长期核心，或未覆盖该标的必需组，则数值研究覆盖仍未达标；按第 1 节提供外部研究入口，不用价格指标代替基本面，也不把入口可用报告为数值完整。

首个里程碑结束后，将本文的候选矩阵更新为实测矩阵，再开展正式数据管道开发。

市场参考日价与滚动成交额的历史需分别核验。回填价格不能自动满足成交额快照比较；前后端共用机器可读的覆盖结果 `required_samples / valid_samples / first_valid_at / unavailable_reason`。冷启动预计日期仅在后续采集成功的前提下成立，界面不能把等待天数作为完成保证。

## 7. 双时间尺度的数据稳定性

- 数据健康分开报告：来源可用性、应有观测及时率、窗口完整度、口径可比性与人工核查状态。任务成功但字段为空不算有效更新。
- 五币短期量能先复用 S1 滚动 24h 成交额，同时间每日留存；与七日前快照比较，不拼接成日流量。无可兼容历史则从启动日积累，至少七天后才有对应比较。
- ETF 按来源实际交易日历与披露延迟计算应有数据，节假日不报漏更；部分基金尚未报告时不计算完整净额。人工周补录不能冒充日频自动化。
- 周频 RC/MVRV/LTH 显示真实观测日。窗口两端没有符合容差的值则不给日变化，不为短期图插值；核查时间与数据时间分开。
- 同一研究快照可以包含不同实际截止日。截止日不齐时明确说明，不能暗示所有序列反映同一天市场。
- 只有同源、同范围、同方法、完整窗口可进入正式统计与提醒。无衍生品数据不能推断无杠杆拥挤；无事件记录不能推断无风险。
- 初期每周人工维护总量按 30–60 分钟研究预算评估，登记每个核心项耗时。若持续超出，先寻求更稳妥来源、降低合理采样频率或公开调整范围，不静默停止难项。

新加入的来源先核验样本与方法；已有有效序列不因增加来源自动替换。供应商条款、权限、当前机制与网络连通性仍须开发接入时复核。

## 8. 专属来源核验清单

| 来源 | 需核验的内容 | 不可替代的边界 |
| --- | --- | --- |
| S4 Ethereum | 执行费是否含 tips，blob 是否单列；发行是毛奖励还是已扣惩罚；历史参数与统计区间 | 同一费用的支付、销毁、L2 归因不能重复相加；执行层 RPC 不能独自证明共识发行 |
| S5 BNB | 最新季度公告与交易对应、补偿分项、迁移、期初供应；BSC 费种与 BEP-95 范围 | 历史机制文档不是最新事件；Auto-Burn 与实时销毁先分开 |
| S6 Solana | getSupply 的 slot、finalized 语义、总/流通分类和采样时间；链费是否含 vote/failed/tips | 名义 inflation 与真实供给差分分开；历史奖励需要完整对象集合，不可用抽样外推事实 |
| S7 Hyperliquid | 主市场/HIP-3/现货集合、返佣与分配、AF 成交和销毁方法、供给分类、计划证据 | API day volume 的滚动/完整日语义须实测，未验证不能累加成 UTC 日量；完整解锁计划尚未核实 |

BNB 机制补充参考 [Auto-Burn 说明](https://www.bnbchain.org/en/blog/native-tokens-are-the-lifeblood-of-an-innovative-blockchain)及[历史事件中的调整/迁移示例](https://www.bnbchain.org/en/blog/22nd-bnb-burn)；Solana 供给使用[getSupply](https://solana.com/docs/rpc/http/getsupply)，奖励端点见[getInflationReward](https://solana.com/docs/rpc/http/getinflationreward)。这些仅证明定义与取数候选，不证明完整免费历史可用。

## 9. 长期历史与市场来源

P0 的 90/365 日只是起步目标，观测与引用存储无一年硬上限。P1b 优先给存续足够久的核心资产积累 3–5 年兼容历史，允许有许可的 CSV/人工导入；来源不兼容时分段展示。保留已引用数据和版本；非引用重复抓取的保留期由容量/条款决定，并记录清理规则。

| 增量来源 | 阶段与用途 | 检查项 |
| --- | --- | --- |
| S1 [分类](https://docs.coingecko.com/reference/coins-categories)、[Demo 搜索趋势](https://docs.coingecko.com/demo/reference/trending-search) | P1a 观察池身份/分类候选和平台关注线索，市场快照复用 S1 | 不假设 Pro 文档字段在 Demo 全可用；类别会重叠，历史需自积累；搜索榜不等于买盘或全网情绪 |
| S2 [稳定币页面](https://defillama.com/stablecoins)、[API 权限](https://docs.llama.fi/pro-api) | P1b 全市场稳定币及链间份额候选 | 发行与桥接去重、币种集合、价格与脱锚；页面可见不能当 API 已验证 |
| S13 [FRED API](https://fred.stlouisfed.org/docs/api/fred/)、[修订日期](https://fred.stlouisfed.org/docs/api/fred/series_vintagedates.html) | P1b 宏观背景 | series_id、原频率/单位、发布日期、历史版本、假期与权限；不伪造日内更新 |
| S14 官方项目/治理/状态页及[美联储日历](https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm) | P0 既有人工事件；P1a 热点关联；P1b 可选精选订阅 | 逐来源登记、原始与转载关系、首次发现和核验状态；不自动全网抓取 |

本节 P1a/P1b 增量来源仍为候选，未实测雷达账户额度。P0 首轮 API 样本另见验证报告。雷达请求预算按“观察池批量请求 + 每资产必要历史 + 线索 + 重试”单独测算；先保障 P0 绑定，再运行扩展采集，不能因扩容挤占核心更新。

每日采样必须记录时间；31 个日量样本基线不可以 31 次同日刷新冒充。无法回填则进入冷启动积累。观察池退出的资产仍保留历史，异常/退市/来源失败不静默删去提高覆盖率。事件未搜到不等于没有事件，榜单接口失败不等于对象退出热榜。
