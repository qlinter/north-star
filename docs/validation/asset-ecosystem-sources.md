# 生态入口来源与维护

核对日期：2026-10-05。维护配置为 [asset-ecosystem.ts](../../src/config/asset-ecosystem.ts)，页面使用 [asset-ecosystem.tsx](../../src/components/guide/asset-ecosystem.tsx)。本轮采用匿名官方页面内容（`anonymous-page-content`）核对项目身份、用途、关联网络与域名；没有连接钱包、执行交易或验证外站动态图表。

11-09 增量：重新读取 BTCPay、Sparrow、Lido、Jupiter、Marinade、Hyperbeat、Aave 产品入口及相关官方文档。Uniswap、PancakeSwap、Venus、HyperLend、Felix 继续仅核对官方文档支持的域名 / 用途，应用空壳不作为报价或交易验收；逐项方法与日期见 [public-content-links.json](public-content-links.json)，没有推进其余入口日期。

## 当前入口

| 标的 / 项目          | 页面入口                                           | 官方依据及核对说明                                                                                                                                                                                                                                                                                                                                      |
| -------------------- | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| BTC · BTCPay Server  | [项目网站](https://btcpayserver.org/)              | 官网说明自托管、开源 Bitcoin 收款及发票、店铺支付；保留用途，不转述费用、安全和性能宣传。                                                                                                                                                                                                                                                               |
| BTC · Sparrow Wallet | [项目网站](https://sparrowwallet.com/)             | 官网说明 Bitcoin 钱包、UTXO / 交易管理、硬件钱包和多签；[下载页](https://sparrowwallet.com/download/)列出 Windows / macOS / Linux，故类别采用桌面钱包。未下载或安装软件。                                                                                                                                                                               |
| ETH · Uniswap        | [官方应用](https://app.uniswap.org/)               | `uniswap.org` 跳转该域名；[官方协议说明](https://support.uniswap.org/hc/en-us/articles/8671577468813-How-does-the-Uniswap-protocol-work)说明 Ethereum 合约、兑换和流动性池。应用正文依赖 JavaScript，本轮不声称匿名报价或交易已经验证。                                                                                                                 |
| ETH · Lido           | [项目网站](https://lido.fi/)                       | 官网介绍 Ethereum 流动性质押及 stETH；保留机制用途，不收录实时质押收益率或投资判断。                                                                                                                                                                                                                                                                    |
| ETH · Aave           | [项目网站](https://aave.com/)                      | [官方 V3 概览](https://aave.com/docs/aave-v3/overview)说明存入、借款与市场，官方资料包含 Ethereum 及多链部署；不将 Aave 称为 ETH 独占应用。                                                                                                                                                                                                             |
| BNB · PancakeSwap    | [项目网站](https://pancakeswap.finance/)           | [官方产品概览](https://docs.pancakeswap.finance/)说明兑换、流动性与包含 BNB Chain 的多链覆盖；官网正文依赖 JavaScript，功能依据采用官方文档，未验证实时兑换。                                                                                                                                                                                           |
| BNB · Venus          | [项目网站](https://venus.io/)                      | [官方概览](https://docs-v4.venus.io/)说明 BNB Chain 上的借贷市场；官网正文依赖 JavaScript，功能依据采用官方文档，不宣称所有网络或全部产品均已验证。                                                                                                                                                                                                     |
| SOL · Jupiter        | [项目网站](https://jup.ag/)                        | 官网说明 Solana 应用；[官方 Swap 文档](https://developers.jup.ag/docs/swap)介绍多路线与聚合引擎。页面只概括代币兑换聚合，不将某条路线称为保证最优。                                                                                                                                                                                                     |
| SOL · Raydium        | [项目网站](https://raydium.io/)                    | 网站跳转 `/swap/`；[项目文档](https://docs.raydium.io/)介绍 Solana 上 AMM / CPMM / CLMM 的兑换与流动性池，[项目 SDK](https://github.com/raydium-io/raydium-sdk-V2)核对 Solana 钱包与池接口。应用正文未呈现，本轮不声称兑换报价已验证。                                                                                                                  |
| SOL · Marinade       | [项目网站](https://marinade.finance/)              | 官网说明 SOL 原生与流动性质押、mSOL 和验证者委托管理；未采用实时 APY、验证者数量或保护效果作为页面事实。                                                                                                                                                                                                                                                |
| HYPE · HyperLend     | [项目网站](https://hyperlend.finance/)             | [官方介绍](https://docs.hyperlend.finance/)说明 Hyperliquid 生态借贷；[资产存入指南](https://docs.hyperlend.finance/how-to/how-to-hyperlend/how-to-lend-on-hyperlend)与[架构](https://docs.hyperlend.finance/architecture/architecture)说明存入和抵押借款。网站正文未呈现，功能依据采用文档，不声称当前市场参数已核验。                                 |
| HYPE · Hyperbeat     | [项目网站](https://hyperbeat.org/)                 | 官网当前介绍基于 HyperEVM 的链上账户、资产管理与支付等功能；按本轮页面更新概括，不沿用仅有收益策略金库的旧描述，也不把产品品牌称为受监管银行。未注册账户或验证地区服务可用性。                                                                                                                                                                          |
| HYPE · Felix         | [项目网站](https://www.usefelix.xyz/)              | [官方产品介绍](https://usefelix.gitbook.io/docs)说明 CDP / feUSD 与借贷市场，[Vanilla 文档](https://usefelix.gitbook.io/docs/developers/market-2-vanilla)明确 HyperEVM 部署；[官方条款](https://usefelix.gitbook.io/docs/terms/terms-and-conditions)指向 `usefelix.xyz`，该网站跳转 `www`。未采用搜索结果中的相似域名，应用正文未呈现，未验证交易操作。 |
| AAVE · GHO           | [官方产品页](https://aave.com/gho)                 | 产品页与[官方机制文档](https://aave.com/docs/ecosystem/gho)说明 Aave 原生美元锚定稳定币、抵押借款与支付集成；美元锚定是设计目标，不保证价格永远为 1 美元。                                                                                                                                                                                              |
| AAVE · Umbrella      | [官方文档](https://aave.com/docs/aave-v3/umbrella) | 文档说明通过质押 aToken 或 GHO，自动覆盖对应 Aave V3 资产 / 网络的坏账；不将其写成链验证者质押、所有市场保险或无损保证。入口明确指向模块文档，操作入口由文档提供。                                                                                                                                                                                      |
| AAVE · Aave Pro      | [官方应用](https://pro.aave.com/)                  | [官方 V4 上线公告](https://aave.com/blog/aave-v4-live-ethereum)明确指向该域名，说明统一展示 Hub / Spoke、存入、借款及仓位管理；本轮可读取应用外壳，未连接钱包或测试财务操作。                                                                                                                                                                           |

2026-10-05 初始清单共 16 个入口，分布为 BTC 2、ETH 3、BNB 2、SOL 3、HYPE 3、AAVE 3。AAVE 使用协议产品及模块，其他标的使用相关应用；多链项目不意味着与某标的专属绑定。这是精选入口，不是完整目录、排名或收益推荐。官网、产品介绍、应用与模块文档均统一标为“官方入口”，避免将文档误称为可直接交易的应用。

用途与网络事实仍由本清单维护；产品上的 16 个 URL 已逐条归入 [public-content-links.json](public-content-links.json)，与指标、基础资料、供给、事件和治理开发一同由 `sources:check / sources:due / sources:scan` 校验和手动巡检。导入保留原核对日期与本文件依据，标为 `documented-reference`，不冒充本轮重新浏览；应用外壳仍不作为报价或交易验收。指标当前为 44 URL / 61 链接，整份指南日期保持 2026-09-24。

## 2026-10-15：按使用场景补齐代表性

本轮新增 11 项，总计 27 项：BTC 4、ETH 5、BNB 4、SOL 5、HYPE 5、AAVE 4。选择标准由少量官网链接明确为业务覆盖：核心应用、基础设施、清晰网络关联及可核验官方出处；不采用收益、币价或即时 TVL 排名。HYPE 同时覆盖 HyperCore 与 HyperEVM，AAVE 区分 V3 / V4 界面；每币覆盖依据保留在本维护记录，页面展开后直接显示入口列表。保留旧条目的原核对日期，不将本轮扩充解释为全部条目重新验收。

| 新增入口                                                     | 选择理由与官方依据                                                                                                                                                       |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [Phoenix](https://phoenix.acinq.co/)                         | 补充闪电网络钱包；[ACINQ 官方仓库](https://github.com/ACINQ/phoenix/blob/master/README.md)核对自托管、Bitcoin / Lightning 及官网域名。官网正文为动态外壳。               |
| [umbrelOS](https://umbrel.com/umbrelos)                      | 补充自托管节点运行；官网 Bitcoin 分区说明节点、区块验证与钱包连接。                                                                                                      |
| [Safe](https://safe.global/)                                 | 补充多签和财库协作；官网说明智能账户，[Ethereum 应用目录](https://ethereum.org/apps/)确认生态关联。                                                                      |
| [ENS](https://ens.domains/)                                  | 补充域名身份；官网与 Ethereum 应用目录说明名称、地址与资料关联。                                                                                                         |
| [Lista DAO](https://lista.org/)                              | 补充 BNB 流动性质押与抵押稳定币；[官方介绍](https://docs.bsc.lista.org/introduction)核对 slisBNB / lisUSD。官网动态外壳不作为交易验收。                                  |
| [BNB Chain Staking](https://www.bnbchain.org/en/bnb-staking) | 补充原生委托，与 Lista 的流动性质押区分；官方页面核对产品用途，不采纳实时数量或 APY。                                                                                    |
| [Kamino](https://kamino.com/)                                | 补充 Solana 借贷；[官方文档](https://kamino.com/docs)说明存入、借款和金库，旧文档域名已跳转。                                                                            |
| [Jito](https://www.jito.network/)                            | 补充 JitoSOL 与交易执行基础设施；官网明确 Liquid Staking 与 Solana 关联，区别于 Marinade 的原生委托管理。                                                                |
| [Hyperliquid](https://app.hyperliquid.xyz/)                  | 补回核心业务入口；[官方入门文档](https://hyperliquid.gitbook.io/hyperliquid-docs/onboarding/how-to-start-trading)明确链接应用域名并解释现货 / 永续。应用外壳未验证成交。 |
| [Kinetiq](https://kinetiq.xyz/)                              | 补充 HYPE 流动性质押；[官方文档](https://kinetiq.xyz/docs)核对 HYPE、kHYPE 与委托机制，不采用营销收益或安全承诺。                                                        |
| [Aave V3](https://app.aave.com/)                             | 补回 V3 市场入口；[官方 V3 文档](https://aave.com/docs/aave-v3/overview)页脚明确链接 Aave V3，区别于 Aave Pro 的 V4 界面。                                               |

本轮仅阅读公开官网、官方文档与官方仓库，未连接钱包、安装软件、登录或测试资金操作。新增 URL 的证据及核对日期逐项写入统一清单；此前已有的 BNB 质押指标入口保持指标指南原核对记录。

## 更新规则

### 场景覆盖与取舍

内部[场景记录](ecosystem-coverage.json)逐项覆盖当前 27 个入口，记录场景、网络 / 版本、选择理由及替换条件；配置 ID 与证据清单由测试校验。证据链接与外站核对日期仍以本页上方逐项依据及 [public-content-links.json](public-content-links.json) 为准，整理覆盖表不推进日期，也不视为新的外站功能验收。

| 标的 | 已覆盖的核心研究场景                                                  | 有意保留的边界                                                                                       |
| ---- | --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| BTC  | Lightning 支付、商户收款、UTXO / 保管、节点自托管                     | 不用钱包下载量代表支付使用；挖矿经济通过指标进入，不增加矿池服务目录。                               |
| ETH  | 兑换、流动性质押、借贷、财库多签、名称身份                            | 多链应用先选 Ethereum；L2 在已有指标中研究，不罗列各链与桥。                                         |
| BNB  | 兑换、借贷、流动性质押 / 稳定币、原生委托                             | 原生委托与质押凭证分开；不凭应用数量扩展游戏等与当前核心问题较远的场景。                             |
| SOL  | 路线聚合、流动性池、委托管理、借贷、执行 / MEV                        | Jupiter / Raydium 分别代表路线与池；Marinade / Jito 以委托与执行视角区分，机制差异消失则精简。       |
| HYPE | HyperCore 现货 / 永续、HyperEVM 借贷、CDP 稳定币、资产管理、HYPE 质押 | HyperLend 与 Felix 因 CDP / feUSD 差异并列；HyperEVM 现货 DEX 尚非当前精选范围，有明确研究缺口再补。 |
| AAVE | V3 市场、GHO、Umbrella、V4 界面                                       | 协议产品与第三方应用区分；治理入口已在其他分区。V3 池级指标不自动换为 V4。                           |

同类入口的保留取决于不同机制是否帮助回答研究问题，不以官网身份或数量证明代表性，也不宣称市场份额领先。若官方用途、网络、版本或维护状态变化，按逐项替换条件重新读取一手资料，先修订范围或替换，再更新来源证据。无法读取实际功能时继续标明介绍 / 外壳边界；传输限制单独记录，不能直接判定项目停运。此表只供维护，不恢复产品上已移除的收录标准段落。

- 按业务覆盖精选，每币通常 4–6 项；名称、类别、一句用途及官方入口直接维护在配置中。不重复该币基础资料中的官网、文档或浏览器地址，不按币价、收益或 TVL 排名；同类入口仅在产品机制不同且有阅读价值时保留。
- 增删或改变用途时，重新读取官方资料，确认网络与域名、重定向和实际产品范围，再同步本记录的核对日期与说明。第三方列表仅用于发现，不能单独作为域名和用途依据。
- 优先使用 HTTPS 官方主页、产品页或已被官方明确引用的应用域名。空应用外壳、HTTP 200 或搜索摘要不能证明功能、报价和交易可用；如只核验到官方介绍或文档，应明确保留此边界。
- 内容没有实时统计、收益排名、站内交易或钱包连接；阅读信息无需 LLM。原生折叠只显示构建期静态 HTML，不请求 API 或外站，不新增任务、数据库记录、依赖和后台巡检。
- 本地验证沿用 `npm run check`、`npm run build`、`npm run test:ui`，确认六页默认折叠、键盘展开与入口可达、链接属性、无重复基础链接、无 API 请求及页面无横向溢出；不能把本地回归当作外站功能验收。
