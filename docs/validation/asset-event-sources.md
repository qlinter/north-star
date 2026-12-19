# 事件与新闻来源

2026-12-19 复核了 Hoodi 测试网的执行记录和 Solana 的更新说明。Hoodi 已按事后证据确认，Rotor 保留为计划中、日期待定。下文的逐次记录保留各次核对时的状态。

2026-10-05，11 条记录重新读取官方原文，具体来源与证据在 [public-content-links.json](public-content-links.json)。维护配置为 [asset-events.ts](../../src/config/asset-events.ts)，页面使用 [asset-events.tsx](../../src/components/guide/asset-events.tsx)。本轮按匿名页面内容核对，不把传输成功或搜索摘要单独作为发生证据；静态原文复核不等于外站交互验收。

10-15 增量：重新读取 Alpenglow、Aave V4 Ethereum 与两篇 Hyper Foundation 原文。Alpenglow 官方已明确预期为 **10-21 约 15:00 UTC、epoch 1064**，主网状态仍为 Not activated；更新日期及核对日，保留计划中。另三条既有事件的日期与状态仍有原文支持；其余事件保留 10-05 核对日。下文 10-05 的日期待定描述是当时证据，不作为当前计划。

10-28 增量：重读官方状态后确认 Votor 于 10-21 上线，另列未排期的 Rotor；新增 Hoodi 延期（新日期未定）与第 37 次 BNB 销毁完成记录，仅对应来源推进核对日期。事件共 14 条，历史记录保留原日期。

11-09 增量：重读 Core 31.0、Ethereum 升级历史、BNB 36 次销毁 / Pasteur、Solana txv1 / Alpenglow、Hoodi 延期和 Aave V4 Avalanche 原文，仅相应记录推进核对日期。Votor 保持已确认，Rotor 仍未排期，Hoodi 仍延期；发生日期不变。下表的 10-28 说明为历史证据，最新日期以配置和逐 URL 记录为准。

## 当前记录

| 标的 / 事项              | 页面时间与状态               | 官方依据及核对说明                                                                                                                                                                                                                                  |
| ------------------------ | ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ETH · Hoodi Glamsterdam | 2026-12-16，发生日期，已确认 | [重排公告](https://blog.ethereum.org/2026/12/01/glamsterdam-hoodi-reschedule)排期为北京时间 12 月 16 日 03:12:24。[官方记录](https://pq.ethereum.org/library/)于 12 月 17 日确认分叉周期已最终确定，[epoch 143616](https://dora.hoodi.ethpandaops.io/api/v1/epoch/143616) 的 finalized 为 true。12-19 核对，仅限测试网。 |
| BNB · 第 37 次季度销毁   | 2026-10-19，发生日期，已确认 | [官方公告](https://www.bnbchain.org/en/blog/37th-bnb-burn)确认完成；数量为 1,646,196.44 BNB，不把美元估值当回购买单；10-28 核对。                                                                                                                   |
| SOL · Rotor 后续阶段 | 日期待定，计划日期，计划中 | [Solana 官方状态页](https://solana.com/upgrades/alpenglow)仍未给出 Rotor 排期。Votor 已上线的结论独立保留。12-19 核对。 |
| AAVE · V4 Ethereum 上线  | 2026-03-30，发生日期，已确认 | [官方上线公告](https://aave.com/blog/aave-v4-live-ethereum)明确 Ethereum 主网已启用，介绍 Hub / Spoke 架构；不将上线理解为所有 V3 市场自动迁移。                                                                                                    |
| AAVE · V4 Avalanche 上线 | 2026-07-15，发生日期，已确认 | [官方上线公告](https://aave.com/blog/aave-v4-live-avalanche)明确 V4 已上线 Avalanche，是 V4 首次部署于 Ethereum 之外；采用正文确认与事件日，不推断其他网络已经启用。                                                                                |
| BTC · Bitcoin Core 31.0  | 2026-04-19，发生日期，已确认 | [发布公告](https://bitcoincore.org/en/2026/04/19/release-31.0/)明确可下载；[维护周期](https://bitcoincore.org/en/lifecycle/)列出发布日期。该记录不是“最新客户端版本”标签，也不代表协议硬分叉。                                                      |
| ETH · Fusaka             | 2025-12-03，发生日期，已确认 | [官方历史](https://ethereum.org/ethereum-forks/)列出 21:49:11 UTC、epoch 411392 与激活区块；[升级说明](https://ethereum.org/roadmap/fusaka/)核对 PeerDAS 的用途。采用事件日，不用预告或网页更新日替代。                                             |
| ETH · Pectra             | 2025-05-07，发生日期，已确认 | [官方历史](https://ethereum.org/ethereum-forks/)列出 10:05:11 UTC、epoch 364032；[主网公告](https://blog.ethereum.org/2025/04/23/pectra-mainnet)核对账户、验证者与 L2 能力范围。公告发表于 04-23，不作为启用日期。                                  |
| BNB · Pasteur            | 2026-08-25，发生日期，已确认 | [升级后报告](https://www.bnbchain.org/en/blog/post-pasteur-hard-fork-bsc-packs-28-more-gas-per-block-with-more-scale-ahead)发表于 09-14，明确主网 08-25 went live。采用回顾确认，不仅凭事前计划；不把 QANet 测试吞吐数字当作主网当前性能。          |
| BNB · 第 36 次季度销毁   | 2026-07-15，发生日期，已确认 | [销毁公告](https://www.bnbchain.org/en/blog/36th-bnb-burn)确认完成及 1,615,827.795 BNB，文内记录日为 07-15；只保留该次历史原生数量，不当作当前总量，不把 BEP-95 累计计入该次季度销毁。                                                              |
| SOL · Alpenglow Votor    | 2026-10-21，发生日期，已确认 | [官方状态页](https://solana.com/upgrades/alpenglow)10-28 重读确认 epoch 1064、约 13:36 UTC 上线，Mainnet Active；投票交易移出区块，Rotor 未排期。                                                                                                   |
| SOL · V1 交易格式        | 2026-09-15，发生日期，已确认 | [主网启用说明](https://solana.com/upgrades/larger-transaction-sizes)明确 epoch 1035、约 01:00 UTC、Mainnet Active 与 4096 字节；旧 v0 / legacy 继续可用。不以随后周报发布日期替代发生日期。                                                         |
| HYPE · 验证者开放注册    | 2025-04-21，发生日期，已确认 | [基金会回顾](https://hyperfnd.medium.com/hyperliquids-permissionless-validator-network-secured-by-the-community-ad0057cfad71)发表于 05-14，正文明确 04-21 became permissionless。只记录开放注册的历史变化，不采用旧文当时的验证者数量作为当前集合。 |
| HYPE · 创世分配公告      | 2024-11-28，公告日期，已公告 | [基金会公告](https://hyperfnd.medium.com/hype-genesis-1830a4dc2e3f)发表于 11-28，创世计划另写 11-29；页面明确这行记录的是公告发布，不把 11-28 写成分配发生日，也不将锁定一年推出逐月解锁表。                                                        |

简表共 14 条记录，展示 12 个唯一官方 URL / 14 处来源引用；上表另保留辅助依据。已纳入全部产品外链的统一离线校验、到期提醒和手动传输巡检。指标来源的统计见[来源维护](source-maintenance.md)。HYPE 选取机制里程碑，不冒充最近完整更新；记录不构成全部历史或未来事项清单。

10-05 当时未取得 Alpenglow 已启用证据，保留计划中与日期待定；该历史结论已被 10-28 的实际官方上线说明更新，不能继续当当前状态。`sources:due` 和扫描报告分别列出待定 / 延期事件，不因最近复核而从跟进清单消失；每周优先查看，发现新的官方启用证据再改状态。

## 更新规则

- 每币保持少量精选记录，目前为 1–3 条；按明确用途调整，避免自动堆积新闻。配置顺序即展示顺序，待关注事项可放在已确认历史前。
- 每条写明日期类型、状态、短说明、官方来源及 `reviewedAt`。只有日期时沿用来源口径。Hoodi 的公告精确到秒，日历按北京时间归日，摘要同时保留 UTC 时点；公告日、执行日和页面更新日分开。未知日期使用 `null`，页面显示“日期待定”，不补猜测日期。
- 已确认必须有发生、启用或完成依据；事前公告只能作为计划依据。过去日期不会自动改为完成，取消或延期需取得官方更新并修改状态与说明，保留原计划日期的语义。
- 状态仅代表所列核对日期的编辑结论；页面不宣称实时日历，不展示倒计时。使用中发现变更，先读取官方更新，再改配置、记录证据并重新构建。
- 计划与待定事件按[分级规则](source-maintenance.md)优先复核，发现新公告时提前检查。保留历史记录修正日期或口径时同步原因，逐 URL 证据日期不能早于事件的 `reviewedAt`。
- 供给释放只在官方公开具体计划时纳入。模糊锁定期不推出每日或每月数量，不引用未验证第三方解锁日历，不把事件描述转成收益或价格判断。

## 人工精选新闻

核对日期：2026-10-28。行业 RSS 为媒体报道流，人工精选记录独立保留。配置见 [research-news.ts](../../src/config/research-news.ts)，逐 URL 证据见 [public-content-links.json](public-content-links.json)。本轮匿名读取官方原文，未引用搜索摘要代替正文，也不采集文章全文。

| 内容                                | 原文日期 / 来源                                                                                     | 阅读边界                                                                      |
| ----------------------------------- | --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Sentora 在 Aave V4 推出独立策展市场 | 2026-10-22，[Aave Labs 公告](https://aave.com/blog/sentora-aave-launch)                             | Ethereum 上三个市场及其管理角色，不能当所有 Aave 网络、市场的状态或收益承诺。 |
| 原生交易断言研究                    | 2026-10-05，[Ethereum Foundation 研究](https://blog.ethereum.org/2026/10/05/transaction-assertions) | EIP-7906 是候选方案，研究讨论不等于已经纳入升级或主网部署。                   |

两条新闻涉及 AAVE / ETH，形成 2 个唯一 URL / 3 处标的关联。没有为其他标的补造内容；发布日期与核对日期分别保存，页面默认仅显示近 30 天的已核实记录。展示规则见[产品说明](../product.md#近期事件与新闻)，读取约束见[架构](../architecture.md#事件与新闻)，后续候选见[开发计划](../roadmap.md)。

## 行业 RSS 运行来源

11-09 正式读取结果见[定版记录](../archive/history.md#v015-原定版)。

### 10-28 历史读取

配置见 [news-feeds.ts](../../src/config/news-feeds.ts)。10-28 07:33:40–07:33:42 UTC，通过正式本机 API 匿名检查：

| 来源          | RSS                                                         | 本次实际结果                                                                  |
| ------------- | ----------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Cointelegraph | [官方 RSS](https://cointelegraph.com/rss)                   | 取得 30 条有效日期内标题，缓存已保存；主题来自标题 / RSS 分类，不当事实认证。 |
| CoinDesk      | [官方 RSS](https://www.coindesk.com/arc/outboundfeeds/rss/) | 当前请求失败，保留失败状态与 30 分钟后等待，不改记成功。                      |

记录为 .local/validation/v0.1.5-industry-news-live.json；这是一次实际读取，不保证以后持续可用。只读取公开 RSS，不抓全文 / 图片、不自动翻译。BlockBeats 的已发现旧公开地址本机未取得响应，当前官方接口需进一步确认凭证条件，未接入为可用来源。

以上是运行来源状态，动态媒体条目不逐条写入静态来源证据，不伪造 checked_at；两条人工精选仍由现有来源维护清单按原日期管理。
