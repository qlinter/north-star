# 来源与内容维护

适用 **v0.1.5**。逐项网址、核对日期和证据维护在[证据索引](#证据索引)列出的清单中。本页保留操作步骤、补充依据和口径限制。更新文档本身不会推进复核日期。

## 维护流程

1. 运行 `npm run sources:check` 检查七类用途、配置引用、日期和证据，再运行 `npm run sources:due` 获取到期项及待确认事件。设置页只读本地清单，不访问外站。
2. 需要查连通性时运行 `npm run sources:scan`。它会匿名请求公开入口并写入 `.local/validation/guide-source-scan.json`。再用 `npm run sources:report` 把扫描提示、到期、人工补查与事件合并到 `.local/validation/source-maintenance-report.json`。没有扫描也可以离线生成报告。
3. 对照原页面核实对象、版本、单位、字段和时间。空图、登录页、挑战页和 HTTP 200 都不足以证明动态字段可读。403、429、跳转和网络错误要分别记录。阅读公开资料无需连接钱包、付费或提交交易。
4. 取得证据后同步修改配置、`checked_at`、核对方式和说明。涉及事件、新闻或开发入口时同时核对 `reviewedAt`。替换指标链接须记录旧网址与理由。未读到关键动态字段时保留原证据和核对日，在补查清单记录尝试时间、限制和待查项。补查通过后再移除对应项。
5. 运行 `npm run docs:check`、`npm run sources:check` 和相关测试。若修改运行配置或展示内容，按[发布验收](../operations.md#同一版本的发布验收)检查详情页、研究对比页和设置页。

## 当前复核规则

设置页将同一 URL 的用途和待办合并，先列待确认事件，再列明确补查，最后按到期日列出常规复核。待确认事件始终保留。多个用途采用最短间隔，北京时间按自然日计算。

| 对象 | 复核间隔 |
| --- | --- |
| 计划日距今天 7 天以内或已过的待确认事件 | 1 天 |
| 其余待确认事件，含日期待定 | 7 天 |
| 普通指标、新闻等 | 30 天 |
| 供给 | 60 天 |
| 治理开发、生态入口 | 90 天 |
| 基础资料及 URL 以 docs 子域开头或含 /docs/ 的指标文档 | 180 天 |
| 已结束跟进的事件 | 365 天 |

## 本轮复核

截至 2026-12-19，七类内容共使用 123 个不同网址、153 处引用。指标指南的 41 个入口涉及 62 处引用，其中 16 个通过匿名浏览器渲染核对，25 个依据公开页面正文核对。55 项指标中有 45 项附带具体查看步骤。

上一轮清单中的 64 个网址已逐项处理，去掉重复指向后对应 60 个现用地址。5 处采用跳转后的地址，3 个链费用入口合并到各自链页面，Hoodi 改指事后记录。5 个身份类入口按官方文档核对用途，证据记录保留此限制。

- [Aave USDC 示例池](#aave-接入与示例池)的直达和站内访问结果不同，按站内路径复查。
- [HYPE 质押总览](https://www.stakingrewards.com/asset/hyperliquid)同时展示服务商和概览。指南按现有可读字段说明用途，保留验证者与服务商口径的区别。
- [Hoodi 事后记录](https://pq.ethereum.org/library/)和[测试网第 143616 个 epoch](https://dora.hoodi.ethpandaops.io/api/v1/epoch/143616)支持将测试网事件改为已确认。该结论仅适用于 Hoodi。[Solana 更新说明](https://solana.com/upgrades/alpenglow)仍未给出 Rotor 排期。

### 传输扫描与待办

12 月 19 日的匿名传输扫描返回 90 个可达提示、24 个访问限制、8 个限流和 1 个网络异常。没有记录到 404、410 或跳转。自动请求受限与浏览器能否读取字段是两项独立判断，扫描不推进证据日期。

本轮结束时，内容到期与动态补查均为 0。设置页仍显示 1 个待确认事件（Rotor）。命令行报告还列出 33 个传输提示，Rotor 所在网址也包含在内，合并去重后共 33 个待跟进地址。后续按当前日期重新计算。

优先使用显式代理，未配置时读取 Windows 系统代理。扫描满七天标为 `stale`，全网络失败标为 `network_unavailable`。无可用基线时 `compared_to` 为 `null`，无法判断新增异常或恢复。仅完成全量核对后才调整指南总复核日。事件核对日期不得晚于其证据日期。

## 证据索引

| 记录 | 维护位置与用途 |
| --- | --- |
| 指标入口 | [指标证据](public-guide-links.json) 对应[指标指南](../../src/config/metric-guide.ts)，日期和补查状态在详情与研究页共用 |
| 基础资料、供给、治理开发 | [内容证据](public-content-links.json) 对应[标的资料](../../src/config/asset-info.ts)和[治理开发](../../src/config/asset-development.ts) |
| 生态 | [入口定义](../../src/config/asset-ecosystem.ts)与[场景覆盖](ecosystem-coverage.json)记录范围和取舍，网址日期随内容证据维护 |
| 事件与新闻 | [事件](../../src/config/asset-events.ts)、[人工精选](../../src/config/research-news.ts)使用内容证据，动态订阅单独维护[媒体配置](../../src/config/news-feeds.ts) |
| 未核实动态字段 | [人工补查](source-followups.json) 只保留未完成事项 |
| 时间口径与历史资料 | [来源维护沿革](../archive/history.md#来源维护沿革)保留历史检查和限制，[架构](../architecture.md#来源与内容维护)说明读取路径 |

## 基础资料与供给

身份核对确认入口与用途。`documented-reference` 表示依据同一行所列资料确认域名或身份，无法据此确认实时区块、余额、提案、报价或交易功能。下表保留直接证据，跨域跳转要回到官方资料重新检查。

| 产品入口 | 辅助依据与适用范围 |
| --- | --- |
| [Etherscan](https://etherscan.io/) | [Ethereum 浏览器目录](https://ethereum.org/developers/docs/data-and-analytics/block-explorers/)列出的 Ethereum 区块浏览器 |
| [BscScan](https://bscscan.com/) | [BNB Chain 官网](https://www.bnbchain.org/en)的 Explorers 所列 BSC 浏览器 |
| [Solana Explorer](https://explorer.solana.com/) | [Solana 集群文档](https://solana.com/developers/docs/references/clusters)中的项目浏览器 |
| [AAVE 合约](https://etherscan.io/address/0x7Fc66500c84A76Ad7e9c93437bFc5Ac33E2DDaE9) | [官方代币文档](https://aave.com/docs/ecosystem/aave)的 Ethereum Mainnet 地址 |
| [Aave 治理](https://app.aave.com/governance/) | [治理讨论](https://governance.aave.com/t/welcome-to-aaves-governance-discussion/7)和代币文档确认治理入口，论坛讨论不能证明执行完成 |

流通量和总供给复用同一供应商的缓存和发布时间。区分固定上限、发行计划、初始分配、锁仓和销毁，未接入的 `max_supply` 不能用于判断是否存在上限。补充依据包括 [Bitcoin FAQ](https://bitcoin.org/en/faq)、[Ether 简介](https://ethereum.org/what-is-ether/)和 [HYPE 质押说明](https://hyperliquid.gitbook.io/hyperliquid-docs/onboarding/how-to-stake-hype)。协议提案、客户端发布和网络启用分别核对。

### AAVE 接入与示例池

[CoinMarketCap](https://coinmarketcap.com/currencies/aave/) 使用 UCID 7278、代号 AAVE 和 slug `aave`，[CoinGecko](https://www.coingecko.com/en/coins/aave) 以 `aave` 和 Ethereum 合约核对。图标源自[官方品牌页](https://aave.com/brand)的 AAVE Avatar，保留原图形与配色，仅补充 SVG 命名空间和内部 ID。

2026-12-19 直接打开 [Reserve overview](https://app.aave.com/reserve-overview/?underlyingAsset=0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48&marketName=proto_mainnet_v3) 曾触发客户端错误。经 [Markets](https://app.aave.com/markets/) 选择 Ethereum Core V3，在 USDC 行打开 Details 能匿名读取字段。池内可用流动性与列表的即时可借额度分别记录。核对存借 APY 和历史图标签，区分 APR、APY、当前利用率和利率模型的目标利用率。单池、V4 市场和 DefiLlama Combined 各有不同范围，不能相互补值。

## 场景覆盖与取舍

27 个精选入口按用途取舍。新增或变更时核对网络、版本、路径、官网身份、产品范围及与现有条目的差异，同步维护场景覆盖表和内容证据。优先 HTTPS 官方入口。以下 5 个生态入口以文档确认身份和用途，保留独立的动态验收边界。

| 产品入口 | 补充依据 |
| --- | --- |
| [Uniswap](https://app.uniswap.org/) | [协议说明](https://support.uniswap.org/hc/en-us/articles/8671577468813-How-does-the-Uniswap-protocol-work)确认 Ethereum 合约、兑换和流动性池 |
| [Venus](https://venus.io/) | [V4 概览](https://docs-v4.venus.io/)说明 BNB Chain 借贷市场 |
| [HyperLend](https://hyperlend.finance/) | [介绍](https://docs.hyperlend.finance/)、[存入指南](https://docs.hyperlend.finance/how-to/how-to-hyperlend/how-to-lend-on-hyperlend)和[架构](https://docs.hyperlend.finance/architecture/architecture)说明 Hyperliquid 生态的存入与抵押借款 |
| [Felix](https://www.usefelix.xyz/) | [产品说明](https://usefelix.gitbook.io/docs)、[Vanilla 文档](https://usefelix.gitbook.io/docs/developers/market-2-vanilla)和[条款](https://usefelix.gitbook.io/docs/terms/terms-and-conditions)核对域名、HyperEVM 部署及 CDP 与借贷的区别 |
| [Kamino](https://kamino.com/) | [官方文档](https://kamino.com/docs)说明 Solana 借贷、存款和金库 |

其他入口的补充依据按场景保留，逐网址证据以清单为准。

- 钱包与协作可查 [Sparrow 下载页](https://sparrowwallet.com/download/)、[Phoenix 官方仓库](https://github.com/ACINQ/phoenix/blob/master/README.md)和列有 Safe 的 [Ethereum 应用目录](https://ethereum.org/apps/)。
- 交易与质押可查 [Pancake 更名公告](https://blog.pancakeswap.finance/articles/pancake)、[Jupiter Swap](https://developers.jup.ag/docs/swap)、[Raydium 文档](https://docs.raydium.io/)与 [SDK](https://github.com/raydium-io/raydium-sdk-V2)、[Lista 介绍](https://docs.bsc.lista.org/introduction)、[Hyperliquid 入门](https://hyperliquid.gitbook.io/hyperliquid-docs/onboarding/how-to-start-trading)和 [Kinetiq 说明](https://kinetiq.xyz/docs)。
- 借贷与稳定币可查 [Aave V3 概览](https://aave.com/docs/aave-v3/overview)和 [GHO 机制](https://aave.com/docs/ecosystem/gho)。

## 事件与新闻

精选事件保留日期类型、执行状态、短说明、官方来源与核对日。发生、公告、计划和页面更新日期分开。只有日期时沿用原口径，精确时点按北京时间归日并保留 UTC，未知日期用 `null`。事前公告只能支持计划，日期已过不会自动确认。供应释放数量须有明确官方计划。

- Hoodi 的[重排公告](https://blog.ethereum.org/2026/12/01/glamsterdam-hoodi-reschedule)只用于排期，执行结果以本轮复核所列事后记录为准。
- [Bitcoin Core 维护周期](https://bitcoincore.org/en/lifecycle/)核对客户端发布日期。[Fusaka 说明](https://ethereum.org/roadmap/fusaka/)和 [Pectra 公告](https://blog.ethereum.org/2025/04/23/pectra-mainnet)核对升级范围，执行日期以[主网历史](https://ethereum.org/ethereum-forks/)为准。

### 人工精选新闻

记录原文发布日期、核对日、标题、关联标的和官方链接。同一原文可关联多个标的，与事件按 URL 去重。使用有效日期窗口，排除未来、过期和无日期条目。精选不代替事件确认。

### 行业 RSS 运行来源

[Cointelegraph](https://cointelegraph.com/rss) 与 [CoinDesk](https://www.coindesk.com/arc/outboundfeeds/rss/) 只读取公开订阅中的标题、媒体、时间、主题与原文链接。动态条目不逐篇写入静态证据清单，不自动翻译或抓取全文。10 月 28 日的读取曾出现 CoinDesk 请求失败，BlockBeats 旧地址未取得有效响应，未接入。历史结果见[版本记录](../archive/history.md#v015-原定版)，当前缓存、刷新与限流见[运行手册](../operations.md#使用与刷新)。
