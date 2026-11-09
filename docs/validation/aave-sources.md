# AAVE 接入与来源核验

初次接入核对日期：2026-10-04。新增标的使用现有行情、静态指标、基础资料、按需供给和事件结构，接入时版本为 v0.1.1，现已归入 [v0.1.2](../archive/history.md#v012)。当时 8 项指标采用 4 个公开入口；该轮读取匿名实际字段与官方原文，未完成外站动态图表浏览器验收。10-05 新增两项后为 10 项、7 个公开入口；逐 URL 证据写入 [public-guide-links.json](public-guide-links.json)，历史接入结论不冒充本轮全部重验。

| 范围            | 已核验依据                                                                                                                                                                          | 接入边界                                                                                                                                                                      |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 行情身份        | [CoinMarketCap](https://coinmarketcap.com/currencies/aave/) 的 UCID 7278、symbol AAVE、slug aave；[CoinGecko](https://www.coingecko.com/en/coins/aave) 的 aave 页面与 Ethereum 合约 | CMC 主源 / CoinGecko 备用各 7 个原有字段；行情五字段与供给两字段分开。绑定新 ID，不拼接两家供给，不硬编码当前报价。                                                           |
| 代币身份        | [官方 AAVE 文档](https://aave.com/docs/ecosystem/aave)的 ERC-20、治理与跨链说明；其 Ethereum 链接指向 `0x7Fc66500c84A76Ad7e9c93437bFc5Ac33E2DDaE9`                                  | 协议跨多链部署，AAVE 为治理代币；`chain: null` 防止误建 AAVE 自有链数据。Etherscan 本轮读取受 403 限制，保留官方指向的合约入口，不声称已验收其实时数据。                      |
| 初始总量        | [官方治理初始分配](https://governance.aave.com/t/welcome-to-aaves-governance-discussion/7)：1600 万，1300 万用于迁移、300 万进入储备                                                | 展示为初始总量，不以当前行情 `max_supply` 为空推断无限供给；桥接量不可重复相加。                                                                                              |
| 借贷 / 财务数据 | [DefiLlama Aave (Combined)](https://defillama.com/protocol/aave) 实际呈现 TVL、网络分布、Active Loans、Collateral Liquidated、Fees / Revenue、Treasury 分类及方法说明               | Combined 为覆盖子产品 / 版本 / 网络的汇总，不与子项重复相加；贷款余额不是新增放款，TVL 比值不是单池利用率，清算抵押品不是坏账。年度运营费用更新时间停在 2024 年，本轮不采用。 |
| 回购与治理      | [代币文档](https://aave.com/docs/ecosystem/aave)、[治理文档](https://aave.com/docs/ecosystem/governance)                                                                            | 两张卡为机制说明。回购代币进入生态储备，不自动销毁；预算不是执行金额，协议收入不是分红。未核验逐笔回购表或实时参与率，不呈现推算数值。                                        |
| 事件            | [V4 Ethereum 上线](https://aave.com/blog/aave-v4-live-ethereum)、[V4 Avalanche 上线](https://aave.com/blog/aave-v4-live-avalanche)                                                  | 官方原文明确已上线，分别为 2026-03-30、2026-07-15；不意味着所有 V3 市场已迁移。详见[事件来源](asset-event-sources.md)。                                                       |
| 本地图标        | [官方品牌页](https://aave.com/brand)提供的 AAVE Avatar SVG                                                                                                                          | 仅将原始图形保存为静态 SVG、补充 xmlns 并整理内部 ID，保留原配色和路径；按原界面等比显示，无运行时外站图标请求。                                                              |

旧 v4 库通过行情打开路径自动补充 14 个行情绑定，不更改 schema、旧 profile、观测或笔记。原暂停的衍生品 / 链采集绑定不随显示目录扩充。已有本机排序保留，AAVE 追加末尾；回归覆盖旧目录扩充、来源身份校验、供给精度、主备失败缓存保留和六标的 UI。

每次扩充标的同步 `assets.ts`、`market-catalog.ts`、指标 / 资料 / 治理开发 / 事件 / 生态配置、来源记录和运行覆盖说明。2026-10-05 维护统一内容目录标识类型并增加回归，这本身不更新事实复核日期。冻结历史配置与过去验收数字保留；当前覆盖为总览 30 项、每行情来源 42 项，不新增借贷采集或 LLM。

10-05 补充的两项池指标现归入 [v0.1.3](../archive/history.md#v013)，原接入核对日期和访问边界不因定版修改。

## 2026-10-05 补充

增加“资金利用率与可用流动性”和“存借利率与利率曲线”，均采用 Ethereum V3 Core 的 USDC 示例池。官方 Reserve overview 在未连接钱包时实际呈现可用流动性、利用率、存入 / 浮动借款 APY、历史 APR 和利率模型；方法、官方字段文档与访问边界见[分配与开发来源](asset-development-sources.md)。单池不当协议平均值，利率不硬编码或保证未来收益，V3 / V4 分开。

补充 1300 万迁移、300 万储备和治理释放边界，增加三个默认折叠的治理 / 开发入口，沿用既有治理机制卡。两条 V4 事件重新读取官方公告，核对日期推进至 10-05；DefiLlama Combined 的 TVL、Active Loans、清算抵押品、费用收入和财库分类也重新读到实际内容，运营费用更新仍在 2024 年而未采用。其余既有 URL 保留各自证据日期，不因新增两张卡自动前移完整指南日期。
