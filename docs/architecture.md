# 技术架构

更新日期：2026-11-18，适用 **v0.1.5**。本页维护代码职责、数据路径与兼容约束。产品行为见[产品说明](product.md)，命令、配置和排障见[运行手册](operations.md)，验收见[项目审核](validation/project-audit.md)。

## 运行结构

应用使用 Next.js App Router、React、TypeScript 与本地 SQLite，只监听回环地址。根布局负责外壳，六资产详情在构建时静态生成；总览、设置及隐藏研究页通过市场路由组共享行情 Provider。离开路由组后卸载订阅，已启动 worker 随本机服务运行；构建和隔离 UI 不启动采集。

```text
静态配置 → 构建期生成详情 → 原生折叠、片段定位与公开来源
总览 / 设置 / 行情 API → worker → SQLite → Dashboard → 共享客户端缓存
启动 / 刷新 / 首次展开供给 → 受保护登记 → 到期任务 → 更新现有缓存
新闻 API → 白名单 RSS → 校验、去重和 JSON 缓存 → 总览新闻
来源 JSON → 目录校验 + 共享维护规则 → CLI 报告 / 设置只读清单
既有观测与快照 → 历史兼容接口 → 固定证据、笔记及 CSV
```

动态页面禁用预取，静态详情不因访问创建库或采集；供给首次展开复用行情更新客户端。根地址和四个旧设置地址的 307 跳转集中在 [next.config.mjs](../next.config.mjs)。

## 目录与职责

| 位置                                                     | 职责                                                           |
| -------------------------------------------------------- | -------------------------------------------------------------- |
| [app](../src/app/)                                       | 页面、元信息、参数校验和 API 边界                              |
| [components/market](../src/components/market/)           | 缓存订阅、行情、变化、来源状态、新闻与维护清单展示             |
| [components/guide](../src/components/guide/)             | 静态资料、阅读路径、指标、供给与来源跳转                       |
| [components/asset-order](../src/components/asset-order/) | 两页共享排序、拖动、键盘与浏览器偏好                           |
| [config](../src/config/)                                 | 当前标的与内容目录、行情注册及冻结历史配置                     |
| [shared](../src/shared/)                                 | 纯规则与契约：行情选择、十进制比较、新闻、事件、日历与来源维护 |
| [server](../src/server/)                                 | 数据库、调度、适配器、RSS 解析、只读维护加载与诊断             |
| [scripts](../scripts/)                                   | 启停、来源巡检、备份、依赖报告及浏览器验收工具                 |

当前展示目录与冻结历史 profile 分开，新增展示信息不改旧绑定语义。Next / React 等版本仅由 package 和锁文件维护；应用版本从 [shared/version.ts](../src/shared/version.ts) 读取，独立于 SQLite schema。

## 行情数据路径

[market-context.tsx](../src/server/market-context.tsx) 为市场路由组提供初始 Dashboard，[data-provider.tsx](../src/components/market/data-provider.tsx) 接受较新快照、共享读取和更新状态。普通读取不重叠，离页取消在途请求；启动检查、人工刷新和缓存轮询有独立职责，旧响应不能覆盖新快照。状态从已接受的数据派生，恢复或再次过期时同步变化。

[market-policy.ts](../src/shared/market-policy.ts) 集中选源与覆盖规则。总览的价格覆盖、行内缺口与设置的字段覆盖共用有效性判断，接受有效补充值和零值。展示字段覆盖为 36 项，旧核心覆盖为 30 项。备用数值保留独立来源，历史统计按同源序列计算。

SQLite 行情层分为三个模块。连接、schema v4 校验和旧库迁移由 [feed-database.ts](../src/server/db/feed-database.ts) 负责。[feed-jobs.ts](../src/server/db/feed-jobs.ts) 负责刷新登记、心跳、任务租约、失败次数和观测写入，重启及刷新保留有效的来源限流等待。[feeds.ts](../src/server/db/feeds.ts) 查询一致的 Dashboard，并保存旧接口使用的固定快照。时间及重试参数见[运行手册](operations.md#数据稳定性与故障诊断)。

[use-visit-comparison.ts](../src/components/market/use-visit-comparison.ts) 每次总览挂载创建一个 store，固定当前基线，隐藏页、启动占位和无效观测不写入；[visit-summary.ts](../src/shared/visit-summary.ts) 校验同源、口径、单位及源时点，使用 BigInt 对齐十进制计算差值。保存失败回退会话内存，较旧记录不覆盖其他标签页的新记录。排序偏好与查看历史有不同契约，不合并存储。

## 来源与内容维护

[source-maintenance.ts](../src/shared/source-maintenance.ts) 是类型和运行规则的唯一实现：到期、事件跟进、人工补查、扫描有效性与队列合并。日历日期与事件状态分别复用 [calendar.ts](../src/shared/calendar.ts) 和 [asset-events.ts](../src/shared/asset-events.ts)；类型直接来自规则模块，不再单独维护一份规则声明。

[scripts/lib/source-maintenance.mjs](../scripts/lib/source-maintenance.mjs) 只负责静态目录、URL、证据文件和配置一致性校验，并为 CLI 保留原导出；声明文件仅描述这个 JavaScript 边界。[content-maintenance.ts](../src/server/content-maintenance.ts) 有限量地只读三份来源 JSON，复用同一规则，过滤传输提示后交给 shared DTO 和设置组件。失败显示不可用，不当作零项健康状态；清单没有写接口、外站请求或独立任务。

运行时记录及 documented-reference 文档由 outputFileTracingIncludes 保留；启动器指纹包含 src 和运行时使用的脚本。来源证据只按真实阅读结果更新，具体方法与维护流程见[来源维护](validation/source-maintenance.md)。

## 事件与新闻

事件标签和待确认判定独立于观察窗口，标的详情不再为读取标签引入新闻目录。[recent-observations.ts](../src/shared/recent-observations.ts) 只根据当日日历和编辑记录生成窗口，不修改事件状态；静态记录、人工精选与动态 RSS 各自保留发生、发布和核对日期。

[industry-news.ts](../src/shared/industry-news.ts) 集中新闻 DTO、来源域名校验、URL 规范化、主题与去重；[news-parser.ts](../src/server/news-parser.ts) 只解析有限 RSS 字段，拒绝 DTD、超大 / 过深输入及无明确时区的日期。[server/industry-news.ts](../src/server/industry-news.ts) 管理逐源间隔、条件请求、并发更新、429 等待及独立 JSON 缓存，损坏或保存失败有明确降级，不触碰行情 SQLite。

只读取 [news-feeds.ts](../src/config/news-feeds.ts) 白名单中的 RSS，不携带外站凭证、不跟随任意跳转；响应限 1 MiB / 8 秒，拒绝 ENTITY、登录 HTML 和未知来源，原文链接限对应媒体 HTTPS 域名并去除跟踪参数。标题按纯文本渲染，排除显式广告、赞助、新闻稿及常见价格预测，不抓全文或图片。每源最多缓存 50 条，汇总最多 60 条，排除未来与七天外记录；抓取 / 304 时间不替换原文发布时间。缓存校验拒绝损坏、超大和未来检查时间，失败保留旧内容；仅内存保存时明确提示。媒体文章不写静态证据目录，RSS 状态与编辑复核日期分开管理。

客户端将最新响应与阅读列表分开，只有首次有效内容或用户明确插入才改变列表；新闻筛选 / 已读使用 sessionStorage，查看基线和排序分别使用 localStorage，均有有界校验与内存回退。外链统一用 [ExternalLink](../src/components/external-link.tsx)，保留安全属性、辅助阅读和已读回调；行情、变化和新闻复用时间格式。频率、存储键及使用方法见[运行手册](operations.md#使用与刷新)。

## 存储与写入约束

- schema v4 的行情快速路径校验结构和绑定语义，配置未变不重复写注册事务。新库初始化；v1–v3 先生成并核验一致备份，再事务化迁移；未来版本和不完整结构拒绝打开。
- 供给、诊断和容量报告使用已有库的只读连接，不创建目录或迁移。健康按缓存可读性判定，worker 心跳另报。在线要求心跳发生于当前服务进程启动之后，且在快照时间及之前的 45 秒内。
- 观测保留精确十进制、绑定、源时间、获取 / 首次可用时间、修订及响应哈希；修订追加写，重复响应不造新版本。固定证据按 available_at 和固定引用读取，不以后补数据改写旧时点。
- 快照与笔记不可覆盖，编辑追加版本，expected_revision 防覆盖，相同 request_id 幂等；CSV 引用固定输入。归档必须保留旧快照及研究记录的引用闭包。
- 本机请求共用回环地址 / Host 校验，非法 Host 安全拒绝；写入仍需精确同源、token 与资源归属。流式 JSON 按实际字节限制，不能靠缺失或伪小 Content-Length 绕过；超限取消并返回 413。
- JSON 报告和 RSS 缓存复用原子替换及有限重试，失败保留旧文件；备份 / 恢复记录独占创建。运行库、凭证、缓存和私人证据不入 Git。

诊断按白名单返回脱敏状态，不透传错误、路径、配置、报价或私人内容；HTTP 503 仍可包含可用的故障报告。长期观察复用 worker 写独立 JSONL，v2 单独统计可见覆盖，旧记录为未观察而非回填成功。备份、阈值、采样间隔与恢复验收统一见[运行手册](operations.md#数据库与恢复)。

## 历史兼容边界

| 能力                 | 保留用途                                                                       |
| -------------------- | ------------------------------------------------------------------------------ |
| BTC 历史序列与统计   | 历史采集暂停；适配器、完整日 / 截止点 / 缺口统计及 v1、v2 快照读取保留         |
| 固定历史 CSV         | /api/history/btc/:id?format=csv 导出固定证据                                   |
| 固定证据与笔记       | /api/datasets、单条数据集及 /api/research/notes 契约保留；/research 兼容旧书签 |
| 历史与布局 API       | BTC 历史写入 / 读取、GET/PUT /api/assets/:id/layout 和旧布局修订保留           |
| BTC 成本组与来源核验 | 同源同日核对、请求预算及追加式核验保留，默认任务暂停                           |

SQLite schema v4 与 btc-history-v1/v2 是独立版本体系。冻结布局不跟随当前页面标题改写；仅兼容 2026-09-24 已知的 HYPE 完整配置文案差异，其他语义变化仍由版本保护拒绝。旧数据、迁移、CSV 和被历史记录引用的配置不属于多余内容，不能为精简删除。

## 后续修改边界

静态说明优先修改配置；新数值、历史图表或模型须单独核对来源、单位、范围、截止点、修订、预算和权限。模型预留实现已移除，重新接入需另定范围。候选与当前优先级见[计划](roadmap.md)和[项目审核](validation/project-audit.md#后续维护)，不为文字整理新增采集任务或 schema。
