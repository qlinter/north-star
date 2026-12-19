# 来源与内容维护记录

更新日期为 2026-12-19。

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

- [Aave Markets](https://app.aave.com/markets/) 选择 Core V3 市场，在 USDC 行打开 Details，可在匿名会话核对利用率、池内可用流动性、两项 APY 及利率模型。直接打开详情地址曾出现客户端错误。列表的即时可借额和池内可用流动性需分开读。
- [HYPE 质押总览](https://www.stakingrewards.com/asset/hyperliquid)同时展示服务商和概览。指南按现有可读字段说明用途，保留验证者与服务商口径的区别。
- [Hoodi 事后记录](https://pq.ethereum.org/library/)和[测试网第 143616 个 epoch](https://dora.hoodi.ethpandaops.io/api/v1/epoch/143616)支持将测试网事件改为已确认。该结论仅适用于 Hoodi。[Solana 更新说明](https://solana.com/upgrades/alpenglow)仍未给出 Rotor 排期。详见[事件记录](asset-event-sources.md)。

### 传输扫描与待办

12 月 19 日的匿名传输扫描返回 90 个可达提示、24 个访问限制、8 个限流和 1 个网络异常。没有记录到 404、410 或跳转。自动请求受限与浏览器能否读取字段是两项独立判断，扫描不推进证据日期。

本轮结束时，内容到期与动态补查均为 0。设置页仍显示 1 个待确认事件（Rotor）。命令行报告还列出 33 个传输提示，Rotor 所在网址也包含在内，合并去重后共 33 个待跟进地址。后续按当前日期重新计算。

传输、内容核对和人工补查的操作流程见[运行手册](../operations.md#来源与内容维护)。历史访问结果与限制见[来源维护沿革](../archive/history.md#来源维护沿革)。

## 证据索引

| 范围 | 维护入口 |
| --- | --- |
| 指标及其他公开链接 | [指标证据](public-guide-links.json)、[内容证据](public-content-links.json)、[明确补查](source-followups.json) |
| 标的资料与指标 | [基础资料及供给](asset-info-sources.md)、[分配与治理开发](asset-info-sources.md#分配规则与治理开发)、[AAVE 示例池](asset-info-sources.md#aave-接入与示例池) |
| 事件与新闻 | [事件日期及状态](asset-event-sources.md)、[人工精选](asset-event-sources.md#人工精选新闻)、[媒体 RSS](asset-event-sources.md#行业-rss-运行来源) |
| 生态入口 | [域名和用途](asset-ecosystem-sources.md)、[场景覆盖](ecosystem-coverage.json) |

逐项证据与人工补查只在对应 JSON 中维护。补充说明按研究对象归档，保留原核对日期。文档路径调整时需同步更新 `documented-reference` 的引用。
