# 技术架构

更新日期为 2026-12-26，适用 **v0.1.5**。本页维护代码职责、数据路径与兼容约束。产品行为见[使用指南](../README.md)，命令、配置和排障见[运行手册](operations.md)，验收见[维护验收](operations.md#维护验收)。

## 运行结构

应用使用 Next.js App Router、React、TypeScript 与本地 SQLite，只监听回环地址。根布局提供导航、全局搜索与共享阅读记录。六资产详情与研究主题页 /topics 在构建时静态生成。总览与设置通过市场路由组共享行情 Provider。根布局保留本标签页草稿与离页保护。/research 独立挂载，打开时读取笔记列表，选择当前证据或提交时才请求本地行情接口。离开路由组后卸载订阅，已启动 worker 随本机服务运行；构建和隔离 UI 不启动采集。

```text
静态配置 → 研究索引与详情 → 主题筛选、全局搜索、片段定位与公开来源
标的列表 → GET /api/assets/quotes → 只读行情库 → 有效行情与同源价格采样
总览 / 设置 / 行情 API → worker → SQLite → Dashboard → 共享客户端缓存
启动 / 刷新 / 首次展开供给 → 受保护登记 → 到期任务 → 更新现有缓存
新闻 API → 白名单 RSS → 校验、去重和 JSON 缓存 → 总览新闻
来源 JSON → 目录校验 + 共享维护规则 → CLI 报告 / 设置只读清单
既有观测与快照 → 历史兼容接口 → 固定证据、笔记及 CSV
```

动态页面禁用预取，静态详情不因访问创建库或采集；供给首次展开复用行情更新客户端。根地址和四个旧设置地址的 307 跳转集中在 [next.config.mjs](../next.config.mjs)。

## 目录与职责

| 位置 | 职责 |
| --- | --- |
| [app](../src/app/) | 页面、元信息、参数校验和 API 边界 |
| [components/journal](../src/components/journal/) | 笔记读写、草稿恢复、编辑与版本展示 |
| [components/market](../src/components/market/) | 缓存订阅、行情、变化、来源状态、新闻与维护清单展示 |
| [components/guide](../src/components/guide/) | 静态资料、阅读路径、指标、供给与来源跳转 |
| [components/asset-order](../src/components/asset-order/) | 两页共享排序、拖动、键盘与浏览器偏好 |
| [config](../src/config/) | 当前标的与内容目录、行情注册及冻结历史配置 |
| [shared](../src/shared/) | 纯规则与契约：行情选择、十进制比较、新闻、事件、日历与来源维护 |
| [server](../src/server/) | 数据库、调度、适配器、RSS 解析、只读维护加载与诊断 |
| [scripts](../scripts/) | 启停、来源巡检、备份、依赖报告及浏览器验收工具 |

当前展示目录与冻结历史 profile 分开，新增展示信息不改旧绑定语义。Next / React 等版本仅由 package 和锁文件维护；应用版本从 [shared/version.ts](../src/shared/version.ts) 读取，独立于 SQLite schema。

[研究索引](../src/config/research-index.ts) 从指标、术语、阅读配置和来源证据提取展示字段，通过根布局共享给研究页、搜索和阅读进度组件。索引只在服务端生成，客户端使用[核对状态组件](../src/components/guide/source-review.tsx)展示核对日期和补查状态，完整证据与使用步骤留在服务端。主题与指标键在[主题配置](../src/config/research-topics.ts)关联，支持同一指标用于多个研究问题，沿用原详情的片段地址。

[根布局](../src/app/layout.tsx)统一加载样式。[globals.css](../src/app/globals.css) 负责主题、排版、导航与共用控件，[market.css](../src/app/market.css) 负责总览和设置，[workspace.css](../src/app/workspace.css) 负责标的列表、研究及旧笔记，[guide.css](../src/app/guide.css) 负责详情阅读。窄屏规则随所属模块维护。

### 开发与检查

Windows [启动器](../scripts/launcher.mjs)按依赖和构建输入分别判断是否需要安装或重建。[文件指纹](../scripts/launcher-core.mjs)复用目录项的文件类型，每批最多读取 8 个文件，按原有路径顺序计算摘要。正式构建保留源码和生产路由的类型检查，排除 `.next/dev/types`。开始重建时先撤销旧的成功记录，只有构建正常退出并生成 `BUILD_ID` 才记录新指纹。[异常重试](operations.md#常见问题)仅影响第二次构建。

准备完成后，启动器在回环地址试绑定端口。启动参数、健康检查、行情更新、浏览器地址和进程身份核验共用实际端口。再次启动时先核验本目录的进程记录，服务仍在运行时沿用原端口。

启动器为本次 Next 进程预加载[浏览器连接管理](../scripts/launcher-session.mjs)。根布局中的[会话订阅](../src/components/use-launcher-session.ts)通过 Web Locks 在同一来源的标签页间共享一条 [EventSource 连接](../src/app/launcher/session/route.ts)，没有 Web Locks 时各页独立连接。该路由仅接受同源的本机事件流请求，不读取行情库。普通 Next 进程返回 HTTP 204。页面离开时释放连接，恢复时重新订阅。

最后一条连接断开 10 秒后，当前进程取得启停操作锁并核对自身 PID 和本次启动标识，再清理记录并通知 Next 完成在途请求后退出。新连接取消倒计时，正在启动或停止时延后检查。采集进程随 IPC 断开退出。浏览器不能指定待停止的 PID 或端口。

主工作区的 `main` 是日常开发分支。仓库包含多个工作树时先用 `git worktree list` 确认所在目录。构建或改动 Next.js 相关代码前查阅已安装版本的 `node_modules/next/dist/docs/`。发布检查和命令见[运行手册](operations.md#同一版本的发布验收)。

[浏览器验收入口](../scripts/verify-live.mjs)负责启动隔离服务和浏览器。[测试数据](../scripts/lib/ui-fixtures.mjs)将同批行情写入单一事务，[各场景](../scripts/ui/)负责交互与断言。应用接口测试用[隔离库](../tests/helpers/database.mjs)临时切换数据目录，结束后恢复环境。

## 行情数据路径

[行情查询](../src/server/db/feeds.ts)按调用方选择数据。健康检查在验证表结构、任务和绑定后只读观测数与采集状态。单标的供给只读两个来源各自的流通量和总供给。备用采集任务先检查主源的全部行情字段。各入口复用同一套观测截止时间、修订顺序、过期和任务异常判断，保留零值与缺失值的区别。

[标的列表快照](../src/server/directory-quotes.ts) 在同一只读事务中用价格、24 小时涨跌、7 日涨跌、市值和成交额五个字段按总览规则选源，返回前三项及价格走势。六个标的共用 28 个六小时区间的边界。每个区间按当前价格绑定读取截至区间终点可见的最后一条记录，核对观测时间、首次可知时间和源发布时间，排除迟到修订。接口不建库、不登记刷新。客户端按独立时钟重新判断价格和两项涨跌幅的有效期，过期价格连同走势隐藏。总览的[概况计算](../src/shared/overview.ts)复用选源行、访问比较及事件窗口。新闻摘要复用已展示的新闻批次。

[market-context.tsx](../src/server/market-context.tsx) 为市场路由组提供初始 Dashboard，[data-provider.tsx](../src/components/market/data-provider.tsx) 接受较新快照、共享读取和更新状态。普通读取不重叠，离页取消在途请求；启动检查、人工刷新和缓存轮询有独立职责，旧响应不能覆盖新快照。接受快照时、每 5 秒及标签页重新可见时，客户端按原始时间和字段有效期重算过期标记。刷新失败不重置源时间。[刷新请求](../src/components/market/market-request.ts)从初次读取开始计时，登记和等待共用截止信号。暂停标记优先于任务状态，刷新接口校验合法请求后返回暂停结果，跳过登记与调度。

[market-policy.ts](../src/shared/market-policy.ts) 按标的索引报价，集中选源、有效期、精确排序与覆盖规则。总览与查看比较复用相同行结果。总览的价格覆盖、行内缺口与设置的字段覆盖共用有效性判断，接受有效补充值和零值。展示字段覆盖为 36 项，旧核心覆盖为 30 项。备用数值保留独立来源，历史统计按同源序列计算。

SQLite 行情层按以下职责组织。连接、schema v4 校验和旧库迁移由 [feed-database.ts](../src/server/db/feed-database.ts) 负责。[feed-jobs.ts](../src/server/db/feed-jobs.ts) 负责刷新登记、心跳、任务租约、失败次数和观测写入，重启及刷新保留有效的来源限流等待。[feeds.ts](../src/server/db/feeds.ts) 查询一致的 Dashboard，并保存旧接口使用的固定快照。行情入库容许上游时钟略微领先，首次可见时间取采集结束、观测和源发布时间中最晚的一项。时间及重试参数见[运行手册](operations.md#数据稳定性与故障诊断)。

[use-visit-comparison.ts](../src/components/market/use-visit-comparison.ts) 每次总览挂载创建一个 store，固定当前基线，隐藏页、启动占位和无效观测不写入；[visit-summary.ts](../src/shared/visit-summary.ts) 校验同源、口径、单位及源时点，使用 BigInt 对齐十进制计算差值。保存失败回退会话内存，较旧记录不覆盖其他标签页的新记录。排序偏好与查看历史有不同契约，不合并存储。

## 来源与内容维护

[source-maintenance.ts](../src/shared/source-maintenance.ts) 是类型和运行规则的唯一实现：到期、事件跟进、人工补查、扫描有效性与队列合并。日历日期与事件状态分别复用 [calendar.ts](../src/shared/calendar.ts) 和 [asset-events.ts](../src/shared/asset-events.ts)；类型直接来自规则模块，不再单独维护一份规则声明。

[source-inventory.ts](../src/server/source-inventory.ts) 只读加载三份来源记录，校验 URL、证据引用与日期，并合并共用网址的用途。设置、命令行和浏览器验收共用这个入口。[content-maintenance.ts](../src/server/content-maintenance.ts) 为设置页过滤传输提示并排列任务，读取失败时显示不可用。查看清单不会写入文件或访问外站。

设置页运行包保留三份来源清单及 `documented-reference` 指向的[核对说明](validation/source-maintenance.md)。[构建配置](../next.config.mjs)将历史探测记录与生态覆盖表排除在该页面的运行依赖之外。新增运行时来源文件时同步核对设置页的构建清单。启动器指纹包含 `src`、运行时脚本及静态详情引用的指标证据和补查记录。来源证据只按真实阅读结果更新，具体方法与维护流程见[来源维护](validation/source-maintenance.md)。

## 事件与新闻

事件标签和待确认判定独立于观察窗口，标的详情不再为读取标签引入新闻目录。[recent-observations.ts](../src/shared/recent-observations.ts) 只根据当日日历和编辑记录生成窗口，不修改事件状态；静态记录、人工精选与动态 RSS 各自保留发生、发布和核对日期。

[industry-news.ts](../src/shared/industry-news.ts) 集中新闻 DTO、来源域名校验、URL 规范化、主题与去重；[news-parser.ts](../src/server/news-parser.ts) 只解析有限 RSS 字段，拒绝 DTD、超大 / 过深输入及无明确时区的日期。[server/industry-news.ts](../src/server/industry-news.ts) 管理逐源间隔、条件请求、并发更新、429 等待及独立 JSON 缓存，损坏或保存失败有明确降级，不触碰行情 SQLite。

只读取 [news-feeds.ts](../src/config/news-feeds.ts) 白名单中的 RSS，不携带外站凭证、不跟随任意跳转；响应限 1 MiB / 8 秒，拒绝 ENTITY、登录 HTML 和未知来源，原文链接限对应媒体 HTTPS 域名并去除跟踪参数。标题按纯文本渲染，排除显式广告、赞助、新闻稿及常见价格预测，不抓全文或图片。每源最多缓存 50 条，汇总最多 60 条，排除未来与七天外记录；抓取 / 304 时间不替换原文发布时间。缓存校验拒绝损坏、超大和未来检查时间，失败保留旧内容；仅内存保存时明确提示。媒体文章不写静态证据目录，RSS 状态与编辑复核日期分开管理。

[新闻读取](../src/components/market/use-industry-news.ts)区分最新响应和已插入的阅读列表。新闻栏和访问摘要共用同一份经过时间筛选和去重的列表。新闻筛选 / 已读使用 sessionStorage，查看基线和排序分别使用 localStorage，均有有界校验与内存回退。外链统一用 [ExternalLink](../src/components/external-link.tsx)，保留安全属性、辅助阅读和已读回调；行情、变化和新闻复用时间格式。频率、存储键及使用方法见[运行手册](operations.md#使用与刷新)。

## 存储与写入约束

- schema v4 的行情快速路径校验结构和绑定语义，配置未变不重复写注册事务。新库初始化；v1–v3 先生成并核验一致备份，再事务化迁移；未来版本和不完整结构拒绝打开。
- 启动器在运行服务前通过 [initialize-storage.mjs](../scripts/initialize-storage.mjs) 显式准备数据库。只读健康检查区分冷库、待升级、结构不完整、版本过新和访问故障。观测可用时间及运行完成时间有独立索引，无未来观测时走整表计数，存在未来记录时按可用时间计数。
- [存储故障分类](../src/shared/storage.ts)由启动器、采集进程、健康接口和设置共用，只传递允许的错误类别。
- 健康、供给接口、诊断和容量报告使用已有库的只读连接，不创建目录或迁移。健康按缓存可读性判定，worker 心跳另报。在线要求心跳发生于当前服务进程启动之后，且在快照时间及之前的 45 秒内。
- 只读行情与可写入口都对比已登记绑定的来源和语义，标签、链接和 JSON 键顺序的变化可兼容。单位、范围等冲突会阻止读取。只读路径不补登记，写入路径可为新增标的追加绑定。
- [备份模块](../src/server/db/backup.ts)统一校验完整性、外键和序列化校验和。[结构定义](../src/server/db/schema.ts)按声明版本逐表核对必需列，独立区分行情读取和完整恢复。旧库先检查版本、结构和[写入记录与原件的关系](../src/server/db/request-records.ts)，再备份、迁移。拒绝过新版本前不修改日志模式。命令行和受保护的本机 POST 共用手动备份入口，设置页只接受固定目标和空请求体，并发创建合并。校验清单仅用于说明创建时状态。恢复校验仍在隔离副本上执行。
- 观测保留精确十进制、绑定、源时间、获取 / 首次可用时间、修订及响应哈希；修订追加写，重复响应不造新版本。固定证据按 available_at 和固定引用读取，不以后补数据改写旧时点。
- [笔记引用校验](../src/server/research/journal.ts)由保存和隔离恢复共用，核对快照标的、观测和修订。快照与笔记不可覆盖，编辑追加版本，expected_revision 防覆盖，相同 request_id 幂等；CSV 引用固定输入。归档必须保留旧快照及研究记录的引用闭包。
- [研究写入](../src/server/research/requests.ts)在同一事务中保存不可变记录与请求结果。历史图表只保存数据集引用。重试先核对请求内容并检查[原始记录](../src/server/db/request-records.ts)。布局与研究分开核对请求编号，完整备份覆盖两类记录。[校验和](../src/server/checksum.ts)按原始文本或字节计算。
- [笔记编辑器](../src/components/research-journal.tsx)由[草稿逻辑](../src/components/journal/use-journal-draft.ts)管理会话，[编辑与版本面板](../src/components/journal/note-panels.tsx)只负责显示和用户操作。草稿使用独立校验，保留未写完的标题和不可解析原文。提交前在当前标签页草稿上保存请求编号，原文重试可取回同一版。正文变化后不复用旧编号。按编辑会话、草稿对象、待确认请求与正文签名核对回执，当前提交成功或用户明确放弃后才清理。返回编辑时保留最新正文，允许在核对已保存内容后接续。后续证据与列表请求各自处理。
- [笔记查询](../src/server/research/journal.ts)先按笔记 ID 取最新修订，以北京时间日期和标的筛选，通过提交时间和 ID 的双列游标倒序分页。总览只读到期篇数，不传正文。单标的复盘沿用笔记 ID，追加版本并引用新快照，不改变旧版。
- [浏览器偏好](../src/shared/preferences.ts)导入仅接受指定版本和键，写入前校验格式。原端口导出到新端口时独立于 SQLite、访问基线和草稿。
- [请求校验](../src/server/data/request-guard.ts)先检查回环地址、Host 和来源。写入入口核实同源且存在令牌后才访问本机令牌。JSON 响应统一禁用缓存。[流式读取](../src/server/limited-body.ts)按实际字节限制请求与上游响应。刷新限 512 字节，[布局与研究](../src/server/research/http.ts)分别限 32 KiB 和 512 KiB，超过限制时取消并返回 413。备份不接受请求正文。
- JSON 报告和 RSS 缓存复用原子替换及有限重试，失败保留旧文件；备份 / 恢复记录独占创建。运行库、凭证、缓存和私人证据不入 Git。

诊断按白名单返回脱敏状态，不透传错误、路径、配置、报价或私人内容；HTTP 503 仍可包含可用的故障报告。长期观察复用 worker 写独立 JSONL，v2 单独统计可见覆盖，旧记录为未观察而非回填成功。备份、阈值、采样间隔与恢复验收统一见[运行手册](operations.md#数据库与恢复)。

## 历史兼容边界

[冻结研究配置](../src/config/legacy/research-bindings.ts) 单独登记历史任务和绑定，展示资产不会自动获得研究任务。现行采集仍限定在两个行情任务。

| 能力 | 保留用途 |
| --- | --- |
| BTC 历史序列与统计 | 历史采集暂停；适配器、完整日 / 截止点 / 缺口统计及 v1、v2 快照读取保留 |
| 固定历史 CSV | /api/history/btc/:id?format=csv 导出固定证据 |
| 固定证据与笔记 | /api/datasets、单条数据集及 /api/research/notes 契约保留；/research 可从研究页、标的指南、总览和全局搜索进入 |
| 历史与布局 API | BTC 历史写入 / 读取、GET/PUT /api/assets/:id/layout 和旧布局修订保留 |
| BTC 成本组与来源核验 | 同源同日核对、请求预算及追加式核验保留，默认任务暂停 |

SQLite schema v4 与 btc-history-v1/v2 是独立版本体系。冻结布局不跟随当前页面标题改写；仅兼容 2026-09-24 已知的 HYPE 完整配置文案差异，其他语义变化仍由版本保护拒绝。旧数据、迁移、CSV 和被历史记录引用的配置不属于多余内容，不能为精简删除。

## 后续修改边界

静态说明优先修改配置；新数值、历史图表或模型须单独核对来源、单位、范围、截止点、修订、预算和权限。模型预留实现已移除，重新接入需另定范围。候选与当前优先级见[计划](roadmap.md)和[维护验收](operations.md#后续维护)，不为文字整理新增采集任务或 schema。
