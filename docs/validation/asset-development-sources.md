# 分配规则、治理与开发来源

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

## AAVE 新指标

增加“资金利用率与可用流动性”和“存借利率与利率曲线”两项，AAVE 从 8 项增至 10 项，全项目从 53 项增至 55 项。均限定 Ethereum V3 Core 的 USDC 示例资产池：

- 官方 markets 页匿名呈现市场规模、总可用量、总借款及各资产利率；从该页的 USDC Details 打开 [Reserve overview](https://app.aave.com/reserve-overview/?underlyingAsset=0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48&marketName=proto_mainnet_v3)，可读取 Available liquidity、Utilization rate、Supply / Variable Borrow APY、历史 APR 图及 Interest rate model。
- 未登录、未连接钱包。个人信息区单独要求钱包，公共字段可读；没有保存私人头寸，也不将本次动态值写进页面或文档。
- [市场字段文档](https://aave.com/docs/aave-v3/markets/data)与[存入机制](https://aave.com/help/supplying/supply-tokens)分别说明数据范围和利率因素。APY 与 APR、当前与目标利用率、资产池与协议整体明确区分。

新增三个 URL 的证据记于 [指标来源记录](public-guide-links.json)，完整指南日期保持 2026-09-24。修改静态资料无需新增 API、采集、数据库结构或 LLM；界面验收另由本地 UI 检查记录。
