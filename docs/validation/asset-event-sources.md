# 重要事件来源与维护

核对日期：2026-10-05，11 条记录重新读取官方原文，具体来源与证据在 [public-content-links.json](public-content-links.json)。维护配置为 [asset-events.ts](../../src/config/asset-events.ts)，页面使用 [asset-events.tsx](../../src/components/guide/asset-events.tsx)。本轮按匿名页面内容核对，不把传输成功或搜索摘要单独作为发生证据；静态原文复核不等于外站交互验收。

10-15 增量：重新读取 Alpenglow、Aave V4 Ethereum 与两篇 Hyper Foundation 原文。Alpenglow 官方已明确预期为 **10-21 约 15:00 UTC、epoch 1064**，主网状态仍为 Not activated；更新日期及核对日，保留计划中。另三条既有事件的日期与状态仍有原文支持；其余事件保留 10-05 核对日。下文 10-05 的日期待定描述是当时证据，不作为当前计划。

10-28 增量：重读官方状态后确认 Votor 于 10-21 上线，另列未排期的 Rotor；新增 Hoodi 延期（新日期未定）与第 37 次 BNB 销毁完成记录，仅对应来源推进核对日期。事件共 14 条，历史记录保留原日期。

11-09 增量：重读 Core 31.0、Ethereum 升级历史、BNB 36 次销毁 / Pasteur、Solana txv1 / Alpenglow、Hoodi 延期和 Aave V4 Avalanche 原文，仅相应记录推进核对日期。Votor 保持已确认，Rotor 仍未排期，Hoodi 仍延期；发生日期不变。下表的 10-28 说明为历史证据，最新日期以配置和逐 URL 记录为准。

## 当前记录

| 标的 / 事项              | 页面时间与状态               | 官方依据及核对说明                                                                                                                                                                                                                                  |
| ------------------------ | ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ETH · Hoodi Glamsterdam  | 日期待定，计划日期，已延期   | [10-22 延期公告](https://blog.ethereum.org/2026/10/22/glamsterdam-hoodi-delay)撤销原 10-26 的测试网安排，新日期未定，不确定主网日期；10-28 核对。                                                                                                   |
| BNB · 第 37 次季度销毁   | 2026-10-19，发生日期，已确认 | [官方公告](https://www.bnbchain.org/en/blog/37th-bnb-burn)确认完成；数量为 1,646,196.44 BNB，不把美元估值当回购买单；10-28 核对。                                                                                                                   |
| SOL · Rotor 后续阶段     | 日期待定，计划日期，计划中   | 与 Votor 共用官方状态页；Rotor 后续但未排期，不能随 Votor 一并判完成；10-28 核对。                                                                                                                                                                  |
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

简表共 14 条记录，展示 12 个唯一官方 URL / 14 处来源引用；上表另保留辅助依据。已纳入全部产品外链的统一离线校验、到期提醒和手动传输巡检，指标单独计数为 44 URL / 61 链接。HYPE 选取机制里程碑，不冒充最近完整更新；记录不构成全部历史或未来事项清单。

10-05 当时未取得 Alpenglow 已启用证据，保留计划中与日期待定；该历史结论已被 10-28 的实际官方上线说明更新，不能继续当当前状态。`sources:due` 和扫描报告分别列出待定 / 延期事件，不因最近复核而从跟进清单消失；每周优先查看，发现新的官方启用证据再改状态。

## 更新规则

- 每币保持少量精选记录，目前为 1–3 条；按明确用途调整，避免自动堆积新闻。配置顺序即展示顺序，待关注事项可放在已确认历史前。
- 每条写明日期类型、状态、短说明、官方来源及 `reviewedAt`。日期保留来源口径，UTC 事件日不自动换算为北京时间；公告日、执行日和页面更新日分开。未知日期使用 `null`，页面显示“日期待定”，不补猜测日期。
- 已确认必须有发生、启用或完成依据；事前公告只能作为计划依据。过去日期不会自动改为完成，取消或延期需取得官方更新并修改状态与说明，保留原计划日期的语义。
- 状态仅代表所列核对日期的编辑结论；页面不宣称实时日历，不展示倒计时。使用中发现变更，先读取官方更新，再改配置、记录证据并重新构建。
- 计划中或日期待定的事项每周优先复核；确定日期临近 / 已过或发现官方更新时提前检查。保留历史记录修正日期或口径时同步原因，逐 URL 证据日期不能早于事件的 `reviewedAt`。
- 供给释放只在官方公开具体计划时纳入。模糊锁定期不推出每日或每月数量，不引用未验证第三方解锁日历，不把事件描述转成收益或价格判断。
- 修改后运行 `npm run check`、`npm run format:check`、生产构建；界面变动运行 `npm run test:ui`。仅重跑检查不修改复核日期，不恢复已退役的事件管理后端。
