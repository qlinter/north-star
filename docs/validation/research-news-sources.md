# 新闻来源与人工精选记录

核对日期：2026-10-28。行业 RSS 为媒体报道流，人工精选记录独立保留。配置见 [research-news.ts](../../src/config/research-news.ts)，逐 URL 证据见 [public-content-links.json](public-content-links.json)。本轮匿名读取官方原文，未引用搜索摘要代替正文，也不采集文章全文。

| 内容                                | 原文日期 / 来源                                                                                     | 阅读边界                                                                      |
| ----------------------------------- | --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Sentora 在 Aave V4 推出独立策展市场 | 2026-10-22，[Aave Labs 公告](https://aave.com/blog/sentora-aave-launch)                             | Ethereum 上三个市场及其管理角色，不能当所有 Aave 网络、市场的状态或收益承诺。 |
| 原生交易断言研究                    | 2026-10-05，[Ethereum Foundation 研究](https://blog.ethereum.org/2026/10/05/transaction-assertions) | EIP-7906 是候选方案，研究讨论不等于已经纳入升级或主网部署。                   |

两条新闻涉及 AAVE / ETH，形成 2 个唯一 URL / 3 处标的关联。没有为其他标的补造内容；发布日期与核对日期分别保存，页面默认仅显示近 30 天的已核实记录。展示规则见[产品说明](../product.md#近期事件与新闻)，读取约束见[架构](../architecture.md#事件与新闻)，后续候选见[开发计划](../roadmap.md)。

## 行业 RSS 运行来源

11-09 13:31:37 北京时间，正式服务再次取得 Cointelegraph 30 条有效标题，JSON 缓存 saved；CoinDesk 为 request_failed，下一次尝试按 30 分钟等待保存。仅核对 RSS 读取与状态，没有改写人工精选的 checked_at。记录为 .local/validation/v0.1.5-closeout-live.json。

### 10-28 历史读取

配置见 [news-feeds.ts](../../src/config/news-feeds.ts)。10-28 07:33:40–07:33:42 UTC，通过正式本机 API 匿名检查：

| 来源          | RSS                                                         | 本次实际结果                                                                  |
| ------------- | ----------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Cointelegraph | [官方 RSS](https://cointelegraph.com/rss)                   | 取得 30 条有效日期内标题，缓存已保存；主题来自标题 / RSS 分类，不当事实认证。 |
| CoinDesk      | [官方 RSS](https://www.coindesk.com/arc/outboundfeeds/rss/) | 当前请求失败，保留失败状态与 30 分钟后等待，不改记成功。                      |

记录为 .local/validation/v0.1.5-industry-news-live.json；这是一次实际读取，不保证以后持续可用。只读取公开 RSS，不抓全文 / 图片、不自动翻译。BlockBeats 的已发现旧公开地址本机未取得响应，当前官方接口需进一步确认凭证条件，未接入为可用来源。

以上是运行来源状态，动态媒体条目不逐条写入静态来源证据，不伪造 checked_at；两条人工精选仍由现有来源维护清单按原日期管理。
