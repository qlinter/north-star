# 来源与内容维护记录

更新日期为 2026-12-14。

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

12-14 重新核对两条待确认事件，Hoodi 已有新计划，Rotor 仍待排期。具体时间和原文见[事件记录](asset-event-sources.md)。[Aave USDC 示例池](https://app.aave.com/reserve-overview/?underlyingAsset=0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48&marketName=proto_mainnet_v3)在匿名正文未返回动态字段，浏览器访问超时。仅更新补查尝试日期，保留 10-05 实际证据。

12-14 传输扫描覆盖 126 个 URL 和 152 处引用，84 个可达提示、29 个访问限制、8 个限流、5 个跳转。分级规则下 46 个 URL 到期，1 项明确补查、2 条待确认事件。三类合并后，设置页显示 48 个待核对入口。加入 42 个传输提示并按 URL 去重后，命令行清单共 64 项。扫描只记录传输状态，不能证明动态字段可见或内容已复核。

传输、内容核对和人工补查的操作流程见[运行手册](../operations.md#来源与内容维护)。历史访问结果与限制见[来源维护沿革](../archive/history.md#来源维护沿革)。

## 证据索引

| 范围 | 维护入口 |
| --- | --- |
| 指标及其他公开链接 | [指标证据](public-guide-links.json)、[内容证据](public-content-links.json)、[明确补查](source-followups.json) |
| 标的资料与指标 | [基础资料及供给](asset-info-sources.md)、[分配与治理开发](asset-info-sources.md#分配规则与治理开发)、[AAVE 示例池](asset-info-sources.md#aave-接入与示例池) |
| 事件与新闻 | [事件日期及状态](asset-event-sources.md)、[人工精选](asset-event-sources.md#人工精选新闻)、[媒体 RSS](asset-event-sources.md#行业-rss-运行来源) |
| 生态入口 | [域名和用途](asset-ecosystem-sources.md)、[场景覆盖](ecosystem-coverage.json) |

逐项证据与人工补查只在对应 JSON 中维护。补充说明按研究对象归档，保留原核对日期。文档路径调整时需同步更新 `documented-reference` 的引用。
