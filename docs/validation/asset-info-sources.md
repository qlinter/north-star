# 标的资料与指标来源

## 基础资料与供给

编辑复核：2026-10-04；配置见 [asset-info.ts](../../src/config/asset-info.ts)。本记录针对简介、用途及供给机制，不推进核心指标指南的整份复核日期，也不作为实时供给快照。下列依据已匿名读取原文；链接可访问性与外站动态浏览器数据持续维护。

资料与供给的逐项证据见 [public-content-links.json](public-content-links.json)，核对周期见[分级规则](source-maintenance.md#当前复核规则)。

2026-12-19 按基础资料所需的身份与用途复核了四个入口。[以太坊浏览器目录](https://ethereum.org/developers/docs/data-and-analytics/block-explorers/)列出 Etherscan，[BNB Chain 官方站](https://www.bnbchain.org/en)列出 BscScan，[Solana 集群说明](https://solana.com/developers/docs/references/clusters)列出 Solana Explorer。[Aave 代币文档](https://aave.com/docs/ecosystem/aave)的 Ethereum Mainnet 合约链接与配置地址一致。浏览器首页统计及合约实时数值此次未验收。

| 标的 | 一手依据 | 本轮核对的展示事实 |
| --- | --- | --- |
| AAVE | [官方代币文档](https://aave.com/docs/ecosystem/aave)、[初始分配](https://governance.aave.com/t/welcome-to-aaves-governance-discussion/7) | AAVE 是 Ethereum ERC-20 治理代币，协议多链部署；初始总量 1600 万含 1300 万迁移与 300 万储备。DAO 回购进入生态储备，不自动销毁；不重复计算跨链桥接量。身份、合约入口与读取限制见[AAVE 接入记录](#aave-接入与示例池)。 |
| BTC | [Bitcoin FAQ](https://bitcoin.org/en/faq)、[Ethereum 的网络比较](https://ethereum.org/ethereum-vs-bitcoin/) | BTC 用于转账与交易费；工作量证明；协议上限 2100 万，补贴每 210,000 区块减半。流通口径不等于剔除遗失币。 |
| ETH | [Ether 简介](https://ethereum.org/what-is-ether/)、[供给规则](https://ethereum.org/ethereum-vs-bitcoin/)、[发行与销毁](https://ethereum.org/roadmap/merge/issuance/) | ETH 支付 Gas 并通过质押保护网络；无固定数量上限；发行和交易基础费销毁共同影响净供给。 |
| BNB | [BNB Chain 文档](https://docs.bnbchain.org/)、[Auto-Burn 公告](https://www.bnbchain.org/en/blog/22nd-bnb-burn)、[BEP-95 机制](https://www.bnbchain.org/en/blog/introducing-bep-95-with-a-real-time-burning-mechanism) | BNB 用于链上费用、质押与委托；1 亿为 Auto-Burn 目标；实时销毁可继续，目标不是供给上限或下限。未使用最初 2 亿作为不变最大供给，官方历史公告记载过额外铸造。 |
| SOL | [质押与发行计划](https://solana.com/staking)、[交易费](https://solana.com/docs/core/fees) | SOL 用于交易费与质押；持续发行的长期目标年通胀率 1.5%，并有部分费用销毁。此数不是当前发行率，持续发行计划未提供固定数量上限。 |
| HYPE | [Hyperliquid 文档](https://hyperliquid.gitbook.io/hyperliquid-docs)、[创世公告](https://hyperfnd.medium.com/hype-genesis-1830a4dc2e3f)、[HyperEVM](https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/hyperevm)、[质押](https://hyperliquid.gitbook.io/hyperliquid-docs/onboarding/how-to-stake-hype) | Hyperliquid 为 L1，执行分为 HyperCore 与 HyperEVM；HYPE 用于质押和 HyperEVM Gas；创世公告最大供给 10 亿，贡献者与社区份额逐步释放，HyperEVM 费用销毁。公告数字不代替当前总量或解锁预测。 |

项目 / 文档入口采用项目维护的域名，Bitcoin 使用社区项目网站。mempool、Etherscan、BscScan、HypurrScan 属第三方工具，标签分别注明 Bitcoin、Ethereum、BSC、HyperCore；Solana Explorer 是 Solana 项目域名入口。网页读取未完成所有浏览器动态页面的实际区块数据验收，不将空 HTML、HTTP 200 或第三方宣传视为实时数据证明。

流通量和总供给复用已有 CoinMarketCap / CoinGecko 缓存字段及来源时间，不在文档硬编码“当前数值”。固定上限、发行机制和销毁目标属于编辑事实，行情供应商 `max_supply` 尚未接入；两种信息在界面分栏标明，不能因 API 缺失宣布无限供给。

## 分配规则与治理开发

本批复核日期：2026-10-05。配置见 [asset-info.ts](../../src/config/asset-info.ts)、[asset-development.ts](../../src/config/asset-development.ts)。沿用简洁事实和公开入口；分配规则置于供给折叠区，治理与开发每币保留 2–3 个入口。历史分配不作为当前持仓、剩余锁仓或解锁日历。

| 标的 | 核对内容与一手依据 |
| --- | --- |
| BTC | [Bitcoin FAQ](https://bitcoin.org/en/faq)说明区块补贴发行、减半及遗失币边界；[BIP 仓库](https://github.com/bitcoin/bips)与 [Core 发布](https://github.com/bitcoin/bitcoin/releases)分别提供规范和客户端状态。提案收录与版本发布不能单独证明全网采用。 |
| ETH | [2014 年销售公告](https://blog.ethereum.org/2014/07/22/launching-the-ether-sale)披露购买者份额及两个各为销售数量 0.099 倍的资金池，分母不是总供给；销售余额于创世启动后可用。当前发行仍以权益证明资料为准。[治理流程](https://ethereum.org/governance/)、[EIP](https://eips.ethereum.org/)与 [Geth 发布](https://github.com/ethereum/go-ethereum/releases)区分规范、客户端和网络启用，Geth 只是执行层实现之一。 |
| BNB | [官方发行历史](https://www.binance.com/en/academy/articles/what-is-bnb)披露 ICO 提供 1 亿，占当时供给一半；不沿用未在本轮原文核验的团队 / 投资者百分比。[BSC 质押说明](https://docs.bnbchain.org/bnb-smart-chain/staking/overview/)核对奖励包含费用。[治理流程](https://www.bnbchain.org/en/bnb-chain-governance)、[BEP](https://github.com/bnb-chain/BEPs)与 [BSC 发布](https://github.com/bnb-chain/bsc/releases)保留网络与执行范围。 |
| SOL | [2020 年透明度报告](https://solana.com/news/solana-foundation-transparency-reports)披露投资者、创始人、服务商、验证者、社区与基金会等早期安排；2021 年释放内容是历史规则，不据此确认今天余额或下一次解锁。[发行说明](https://solana.com/staking)核对按 epoch 奖励、发行率与收益率区别。[SIMD](https://github.com/solana-foundation/solana-improvement-documents)与 [Agave](https://github.com/anza-xyz/agave/releases)分别提供规范和客户端发布。 |
| HYPE | [创世公告](https://hyperfnd.medium.com/hype-genesis-1830a4dc2e3f)披露 31%、38.888%、23.8%、6%、0.3%、0.012% 六类分配，贡献者锁一年，大部分归属于 2027–2028 年完成；没有推算统一月度释放表。[HIP 目录](https://hyperliquid.gitbook.io/hyperliquid-docs/hyperliquid-improvement-proposals-hips)是功能规范；[节点仓库](https://github.com/hyperliquid-dex/node)包含运行说明与签名二进制下载，不称为完整协议源码。 |
| AAVE | [初始分配](https://governance.aave.com/t/welcome-to-aaves-governance-discussion/7)核对 1300 万迁移、300 万储备及 100:1；[当前代币文档](https://aave.com/docs/ecosystem/aave)核对回购进入储备。[治理论坛](https://governance.aave.com/)、[提案页面](https://app.aave.com/governance/)与 [V3 实现](https://github.com/aave/aave-v3-origin)提供进一步入口；治理机制继续使用既有指标卡，论坛讨论不当执行完成证据。 |

上述事实以匿名官方原文复核，入口身份与用途依据记于 [public-content-links.json](public-content-links.json)。部分入口是文档或源码，公开可读不代表动态网络状态、投票交互或交易功能已验收；沿用官方文档引用的入口使用 `documented-reference`，与实际打开正文的证据区分。

## AAVE 接入与示例池

2026-10-04 接入的 8 项指标使用 4 个公开入口，核对范围为匿名页面字段与官方原文。10-05 增至 10 项指标、7 个入口。逐项日期见[指标证据](public-guide-links.json)，后续动态字段补查见[来源维护](source-maintenance.md)。

| 范围            | 已核验依据                                                                                                                                                                          | 接入边界                                                                                                                                                                      |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 行情身份        | [CoinMarketCap](https://coinmarketcap.com/currencies/aave/) 的 UCID 7278、symbol AAVE、slug aave；[CoinGecko](https://www.coingecko.com/en/coins/aave) 的 aave 页面与 Ethereum 合约 | CMC 主源 / CoinGecko 备用各 7 个原有字段；行情五字段与供给两字段分开。绑定新 ID，不拼接两家供给，不硬编码当前报价。                                                           |
| 代币身份        | [官方 AAVE 文档](https://aave.com/docs/ecosystem/aave)的 ERC-20、治理与跨链说明；其 Ethereum 链接指向 `0x7Fc66500c84A76Ad7e9c93437bFc5Ac33E2DDaE9`                                  | 协议跨多链部署，AAVE 为治理代币；`chain: null` 防止误建 AAVE 自有链数据。Etherscan 本轮读取受 403 限制，保留官方指向的合约入口，不声称已验收其实时数据。                      |
| 初始总量        | [官方治理初始分配](https://governance.aave.com/t/welcome-to-aaves-governance-discussion/7)：1600 万，1300 万用于迁移、300 万进入储备                                                | 展示为初始总量，不以当前行情 `max_supply` 为空推断无限供给；桥接量不可重复相加。                                                                                              |
| 借贷 / 财务数据 | [DefiLlama Aave (Combined)](https://defillama.com/protocol/aave) 实际呈现 TVL、网络分布、Active Loans、Collateral Liquidated、Fees / Revenue、Treasury 分类及方法说明               | Combined 为覆盖子产品 / 版本 / 网络的汇总，不与子项重复相加；贷款余额不是新增放款，TVL 比值不是单池利用率，清算抵押品不是坏账。年度运营费用更新时间停在 2024 年，本轮不采用。 |
| 回购与治理      | [代币文档](https://aave.com/docs/ecosystem/aave)、[治理文档](https://aave.com/docs/ecosystem/governance)                                                                            | 两张卡为机制说明。回购代币进入生态储备，不自动销毁；预算不是执行金额，协议收入不是分红。未核验逐笔回购表或实时参与率，不呈现推算数值。                                        |
| 事件            | [V4 Ethereum 上线](https://aave.com/blog/aave-v4-live-ethereum)、[V4 Avalanche 上线](https://aave.com/blog/aave-v4-live-avalanche)                                                  | 官方原文明确已上线，分别为 2026-03-30、2026-07-15；不意味着所有 V3 市场已迁移。详见[事件来源](asset-event-sources.md)。                                                       |
| 本地图标        | [官方品牌页](https://aave.com/brand)提供的 AAVE Avatar SVG                                                                                                                          | 仅将原始图形保存为静态 SVG、补充 xmlns 并整理内部 ID，保留原配色和路径；按原界面等比显示，无运行时外站图标请求。                                                              |

### Ethereum Core V3 的 USDC 示例池

2026-10-05 新增“资金利用率与可用流动性”和“存借利率与利率曲线”，两项都限定于这个示例池。

- 2026-12-19，直接打开 [Reserve overview](https://app.aave.com/reserve-overview/?underlyingAsset=0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48&marketName=proto_mainnet_v3) 在独立会话出现客户端异常。经 [Markets](https://app.aave.com/markets/) → Core V3 → USDC → Details 进入同一地址，匿名核实流动性、利用率、存借 APY、历史曲线和利率模型当前 / 目标利用率。列表即时可借额与单池可用流动性分列。历史曲线按实际标签阅读。
- 未登录、未连接钱包。个人信息区单独要求钱包，公共字段可读；没有保存私人头寸，也不将本次动态值写进页面或文档。
- [市场字段文档](https://aave.com/docs/aave-v3/markets/data)与[存入机制](https://aave.com/help/supplying/supply-tokens)分别说明数据范围和利率因素。APY 与 APR、当前与目标利用率、资产池与协议整体明确区分。

示例池、市场列表与机制说明的核对方法和日期见[指标来源记录](public-guide-links.json)。

同期复查两条 V4 公告和 DefiLlama Combined 的 TVL、Active Loans、清算抵押品、费用收入与财库分类。运营费用仍是 2024 年数据，未采用。单池字段不能代表全协议，V3 与 V4 分开记录。
