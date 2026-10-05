# 基础资料与供给规则来源

编辑复核：2026-10-04；配置见 [asset-info.ts](../../src/config/asset-info.ts)。本记录针对简介、用途及供给机制，不推进核心指标指南的整份复核日期，也不作为实时供给快照。下列依据已匿名读取原文；链接可访问性与外站动态浏览器数据持续维护。

2026-10-05 本批补充六币初始分配与释放方式，新增销售 / 透明度报告等原文依据见[分配与开发来源](asset-development-sources.md)；不将本次扩充日期改写成上表所有基础资料重新验收。资料与供给的产品外链现逐 URL 记录在 [public-content-links.json](public-content-links.json)，纳入统一校验、30 天提醒和手动传输巡检；文档引用与实际匿名阅读证据分开。

| 标的 | 一手依据 | 本轮核对的展示事实 |
| --- | --- | --- |
| AAVE | [官方代币文档](https://aave.com/docs/ecosystem/aave)、[初始分配](https://governance.aave.com/t/welcome-to-aaves-governance-discussion/7) | AAVE 是 Ethereum ERC-20 治理代币，协议多链部署；初始总量 1600 万含 1300 万迁移与 300 万储备。DAO 回购进入生态储备，不自动销毁；不重复计算跨链桥接量。身份、合约入口与读取限制见[AAVE 接入记录](aave-sources.md)。 |
| BTC | [Bitcoin FAQ](https://bitcoin.org/en/faq)、[Ethereum 的网络比较](https://ethereum.org/ethereum-vs-bitcoin/) | BTC 用于转账与交易费；工作量证明；协议上限 2100 万，补贴每 210,000 区块减半。流通口径不等于剔除遗失币。 |
| ETH | [Ether 简介](https://ethereum.org/what-is-ether/)、[供给规则](https://ethereum.org/ethereum-vs-bitcoin/)、[发行与销毁](https://ethereum.org/roadmap/merge/issuance/) | ETH 支付 Gas 并通过质押保护网络；无固定数量上限；发行和交易基础费销毁共同影响净供给。 |
| BNB | [BNB Chain 文档](https://docs.bnbchain.org/)、[Auto-Burn 公告](https://www.bnbchain.org/en/blog/22nd-bnb-burn)、[BEP-95 机制](https://www.bnbchain.org/en/blog/introducing-bep-95-with-a-real-time-burning-mechanism) | BNB 用于链上费用、质押与委托；1 亿为 Auto-Burn 目标；实时销毁可继续，目标不是供给上限或下限。未使用最初 2 亿作为不变最大供给，官方历史公告记载过额外铸造。 |
| SOL | [质押与发行计划](https://solana.com/staking)、[交易费](https://solana.com/docs/core/fees) | SOL 用于交易费与质押；持续发行的长期目标年通胀率 1.5%，并有部分费用销毁。此数不是当前发行率，持续发行计划未提供固定数量上限。 |
| HYPE | [Hyperliquid 文档](https://hyperliquid.gitbook.io/hyperliquid-docs)、[创世公告](https://hyperfnd.medium.com/hype-genesis-1830a4dc2e3f)、[HyperEVM](https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/hyperevm)、[质押](https://hyperliquid.gitbook.io/hyperliquid-docs/onboarding/how-to-stake-hype) | Hyperliquid 为 L1，执行分为 HyperCore 与 HyperEVM；HYPE 用于质押和 HyperEVM Gas；创世公告最大供给 10 亿，贡献者与社区份额逐步释放，HyperEVM 费用销毁。公告数字不代替当前总量或解锁预测。 |

项目 / 文档入口采用项目维护的域名，Bitcoin 使用社区项目网站。mempool、Etherscan、BscScan、HypurrScan 属第三方工具，标签分别注明 Bitcoin、Ethereum、BSC、HyperCore；Solana Explorer 是 Solana 项目域名入口。网页读取未完成所有浏览器动态页面的实际区块数据验收，不将空 HTML、HTTP 200 或第三方宣传视为实时数据证明。

流通量和总供给复用已有 CoinMarketCap / CoinGecko 缓存字段及来源时间，不在文档硬编码“当前数值”。固定上限、发行机制和销毁目标属于编辑事实，行情供应商 `max_supply` 尚未接入；两种信息在界面分栏标明，不能因 API 缺失宣布无限供给。
