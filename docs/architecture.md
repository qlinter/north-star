# 技术架构

更新日期：2026-10-05

适用版本：**v0.1.2**，应用版本与 SQLite schema v4 独立管理。本版全部增量见[版本说明](releases/v0.1.2.md)，历史发布事实保留在各版本文档。

## 运行结构

应用使用 Next.js App Router、React、TypeScript 和本地 SQLite；只监听本机回环地址。Next.js 与配套 ESLint 配置目前为 16.3.8；依赖精确版本由 [package.json](../package.json) 和锁文件维护，安装、安全核查与启动见[运行手册](operations.md)。

```text
访问总览 / 设置 / 行情 API → 启动行情 worker → SQLite 缓存 → guideDashboard
静态资料 / 事件 / 生态 / 指标配置 → 构建期生成六标的详情 → 用户打开外站
用户展开供给信息 → 只读 supply API → 已有行情缓存（不启动 worker）
既有观测 / 固定快照 → 隐藏的历史兼容路由（不在日常导航显示）
```

根布局只负责外壳。六标的详情通过 `generateStaticParams` 在构建时生成，首次访问不读写数据库、不自动调用 API，也不定时轮询。仅用户展开供给区或主动读取时调用只读供给 API。导航关闭动态行情页的预取，避免阅读指引时触发服务。

总览、设置和隐藏研究页位于 `src/app/(market)/` 路由组，共用一个布局挂载 [market-context.tsx](../src/server/market-context.tsx)。组内导航复用缓存订阅，离开该组时卸载；行情 API 也可按需启动 worker。已启动的 worker 随本机服务运行，异常退出后等待 30 秒再重启，页面请求不能绕过等待。构建与隔离验证不启动 worker。可见行情页面每 30 秒读取缓存，隐藏标签页暂停读取；仅手动刷新登记写请求，采集仍受约 5 分钟任务间隔与退避控制。

根地址和四个旧设置地址的 307 跳转统一在 [next.config.mjs](../next.config.mjs) 配置，无需保留空页面。路径不因路由组名称改变。

标的排序由 [use-order.ts](../src/components/asset-order/use-order.ts) 维护客户端共享状态与排序后的标的列表，通过 `useSyncExternalStore` 订阅；总览与标的列表共用 `localStorage` 的 `northstar.asset-order.v1`，同源标签页通过 storage 事件同步。服务端先输出默认顺序，客户端恢复保存的偏好；非法、重复和已删除的标的被过滤，新增标的补至末尾。写入失败时保留会话内顺序并显示提示。此偏好不写 SQLite、不调用 API，不影响静态详情或行情订阅边界。

## 目录与职责

[use-drag.ts](../src/components/asset-order/use-drag.ts) 在两页复用 Pointer Events 拖动与键盘交互，直接绑定标的链接 / 卡片，无独立手柄。鼠标移动超过 6 像素后显示浮标与目标插入线，放下才保存，并拦截拖动后的误点击；普通单击和回车保持链接导航，空格开始键盘排序。拖动取消、丢失捕获或移出列表不提交顺序，靠近窗口上下边缘时滚动页面。排序按目标位置插入，保留中间标的相对顺序，不新增依赖。已有触摸兼容区分快速滚动与长按，不作为独立手机版开发；后续交互以桌面为基准。

| 位置 | 职责 |
| --- | --- |
| [src/app](../src/app/) | 页面、元信息和 API 边界；动态路由负责参数校验 |
| [components/market](../src/components/market/) | 行情订阅 Provider、表格、精确值与证据、行内刷新控件、来源状态和格式化 |
| [components/asset-order](../src/components/asset-order/) | 排序偏好、拖动交互与浮标 / 提示，两页共同使用 |
| [components/guide](../src/components/guide/) | 静态基础资料、重要事件简表、生态入口、指标分组与外链，按需读取供给缓存 |
| [components/research-journal.tsx](../src/components/research-journal.tsx) | 保留的固定证据与版本化笔记交互 |
| [config](../src/config/) | 标的与来源目录、指标指引、采集注册、调度白名单及历史版本配置 |
| [shared](../src/shared/) | 纯数据类型、Zod 契约、行情选择和历史统计 / CSV |
| [server/data](../src/server/data/) | worker、请求预算与退避、数据适配器 |
| [server/db](../src/server/db/) | SQLite 打开、迁移、观测与固定快照、布局、来源核验 |
| [server/research](../src/server/research/) | 研究证据、笔记版本、幂等与 HTTP 校验 |
| [tests](../tests/) | 自动化回归及隔离数据库辅助工具 |
| [scripts](../scripts/) | 启动器、检查、采集、代理配置、来源巡检、容量报告及隔离 UI 验证 |

全局样式从 [globals.css](../src/app/globals.css) 加载，按外壳、行情、目录与设置、指标指引、历史笔记、响应式规则分区。

`AssetSlug` 从行情目录的字面量标识推导，展示配置通过 Zod 枚举校验，基础资料、事件、生态和指标以相同标识类型声明完整目录。新增标的遗漏配套内容会触发类型错误；内容回归进一步检查目录一致性、供应商身份、静态图标、唯一记录、公开 HTTPS 入口与事件日期语义。排序工具保持标识类型，仍过滤浏览器中的未知或过期偏好。

客户端和共享模块不能导入服务端或 Node 内部模块；ESLint 强制这一边界。行情界面与纯展示策略引用轻量的 [market-catalog.ts](../src/config/market-catalog.ts)，完整采集注册留在 [feeds.ts](../src/config/feeds.ts)，避免页面引入历史任务定义。行情目录可以扩充，暂停的衍生品与链数据绑定仅维护原五个工作台标的，新增 AAVE 不生成不存在的链费用任务或旧布局 profile。数据凭证只由 [server/config.ts](../src/server/config.ts) 读取；`/api/health` 报告应用、存储和采集状态。正式存储使用 better-sqlite3。

## 行情数据路径

[use-data-diagnostics.ts](../src/components/market/use-data-diagnostics.ts) 管理诊断读取、取消请求、错误状态与导出；`source-status.tsx` 负责展示。

[guide-policy.ts](../src/config/guide-policy.ts) 是默认任务白名单，仅包含 `cmc-quotes` 和 `cg-quotes`。领取任务的 SQL、应用 worker、单次同步均使用该范围；刷新与重启不能恢复暂停任务。内部回归测试可显式传入旧任务列表，生产命令没有启用旧任务的参数。

worker 每 2 秒检查到期任务，启动时立即记录心跳，之后心跳写入至少间隔 15 秒，减少空闲 SQLite / WAL 写入；在线判定仍为 45 秒。历史及 BTC 成本采集模块仅在实际领取对应兼容任务后动态加载，日常行情路径不加载这些采集器。

[feeds.ts](../src/server/db/feeds.ts) 中的 `guideDashboard` 只查询行情绑定的最新观测，返回两个任务，不读取旧来源核验记录。`dashboard` 保留完整非历史绑定视图，服务内部兼容用途。两者共用读取逻辑，输出的行情证据和时间语义一致；观测总数仍包含库中全部历史版本。

[asset-info.ts](../src/config/asset-info.ts) 存放独立编辑资料和供给规则，避开冻结的历史 profile。`GET /api/assets/:id/supply` 仅接受当前六个标的，通过 [server/asset-supply.ts](../src/server/asset-supply.ts) 以 `readonly / fileMustExist` 打开已有 schema v4，复用最新行情观测；不创建目录、迁移、登记刷新或启动 worker，存储不可读返回固定文字 503。响应只含标的、读取时点、选定来源、两个字段的原值 / 发布时间 / 取得时间 / 过期标记与异常布尔值，不透传任务 error、token、配置或路径。

[shared/asset-supply.ts](../src/shared/asset-supply.ts) 定义响应契约、同源选择与十进制文本分组。供给客户端只在展开和手动读取时 GET，校验标的和响应、限制请求为 10 秒、卸载时取消；失败保留上次快照。供给功能本身不新增任务、依赖或 schema；加入 AAVE 的两源各 7 项行情绑定后，每源覆盖为 42 项，总览为 30 项。

数据库创建、失败关闭和回调结束释放共用一处实现；行情、历史及只读接口分别传入自己的初始化检查。供给与诊断复用 `withReadonlyMarketDatabase`，使用现有文件、1 秒繁忙等待和 schema 校验，不创建目录、不执行迁移或改变日志模式。新库和 v1–v3 旧库经完整迁移初始化。已升级到 v4 的库，行情页、行情 API、健康接口与 worker 核对行情结构后直接读取，不重复检查历史布局与来源配置。历史接口继续执行完整迁移及版本保护。v4 行情打开先批量比较当前绑定，仅有新增或展示配置变化时才进入注册事务，并校验既有绑定语义；不重写旧观测、profile 或 schema。首次加入标的时只在没有租约及来源退避的情况下提前安排相关行情任务；配置未变时不申请注册写事务。只读供给 / 诊断仍仅校验，不补配置。行情快速路径拒绝未来版本和不完整结构；健康接口按缓存可读性返回 200 或 503，并给出脱敏故障类别，后台状态单独报告。

[market-policy.ts](../src/shared/market-policy.ts) 负责行情主备选择，不生成混合来源统计序列。任务租约、请求间隔、来源退避和请求预算持久化；普通网络失败超过正常间隔后可手动唤醒旧版长退避任务，不能绕过配额或来源限流。失败不清空缓存，旧值保持原时间及陈旧提示。Windows worker 启动时继承当前用户系统 HTTP/HTTPS 代理，显式环境配置优先。刷新前重新取得本机令牌，登记后短间隔读缓存最多 45 秒并显示结果；旧响应不能覆盖较新的缓存快照。

静态指标外链的逐项匿名复核记录在[公开来源记录](validation/public-guide-links.json)，包含每条 URL 的日期、证据及替换缘由。手动巡检脚本只从这份记录读取 URL，并与当前指标配置比对；请求状态和跳转只生成本地提示，不修改产品配置，也不进入常驻 worker。

BSC / HYPE 质押卡仅扩充 `metric-guide.ts`，分组名称使用当前展示配置；冻结的历史 workspace profile 不随其改变。公开总览、服务商列表与官方机制文档分别标注用途和覆盖，既有采集白名单与数据库绑定不变。新链接逐项以实际可读页面内容复核，未成功打开的动态看板不列为已核验来源；机制文档的公开可读不能证明实时数值覆盖。

[asset-events.ts](../src/config/asset-events.ts) 与 [guide/asset-events.tsx](../src/components/guide/asset-events.tsx) 维护及渲染少量编辑事件记录。该服务端组件随详情构建为静态 HTML，原生 `details` 展开不调用 API、不创建库或启动 worker。状态由已核验的官方证据明确设置，日期为空不补值，也不基于系统日期把计划改为已确认；配置顺序即阅读顺序。每条来源与核对时间随表展示，证据及维护流程见[事件来源](validation/asset-event-sources.md)。不恢复已移除的事件管理后端，不增加 schema、采集任务或 LLM。

[asset-ecosystem.ts](../src/config/asset-ecosystem.ts) 与 [guide/asset-ecosystem.tsx](../src/components/guide/asset-ecosystem.tsx) 维护及渲染六币 16 项生态入口。服务端组件在基础资料区输出原生 `details` 与语义列表，复用供给 / 事件的折叠样式；名称、类别、用途和官方链接按配置顺序静态展示，不新增客户端状态、API、采集、数据库或依赖。来源依据与域名人工复核见[生态入口来源](validation/asset-ecosystem-sources.md)，独立于指标来源清单，不前移指南日期。UI 回归覆盖默认折叠、键盘访问、无重复基础链接、无请求及展开布局。

观测保存精确十进制字符串、来源绑定、观测与获取时间、首次可用时间、修订、响应哈希和适配器版本。修订追加写入，不覆盖旧观测；同记录重复响应不制造新版本。

## 存储与写入约束

设置页的 [data-diagnostics.ts](../src/server/data-diagnostics.ts) 通过 SQLite 只读连接和 `validateMarketSchema` 校验现有 schema v4，不执行迁移或初始化。独立 `GET /api/diagnostics` 不启动 worker，也不访问外站；存储故障返回脱敏 503 报告。页面跟随行情 Provider 的缓存时间更新诊断，离开设置后取消请求；无需给静态指引挂载行情订阅。

诊断复用 `feed_jobs`、`feed_meta`、`feed_runs` 和最新观测，按标的目录计算 30 项总览覆盖及每源 42 项覆盖。记录统计限定行情白名单与近 7 天，结果最多 5000 条，超量标注截断，详情仅返回最近 20 条。故障说明通过固定类别生成，不透传历史 error 字符串；报告按字段白名单构造，不返回路径、环境配置、token、原始响应、报价明细或私人记录。未升级 schema、未改变重试预算、未清理原有运行记录。

心跳在线判定既检查 45 秒窗口，也要求心跳不早于当前应用进程启动时间，避免重启时误认上一进程在线。排查正式实例应读取其 `/api/diagnostics`；独立 Node 进程直接调用诊断函数时有自己的启动时间，不能用该结果替代运行服务的 worker 状态。启动后核对与证据留存见[运行手册](operations.md#启动后复核)。

当前数据库 schema 为 **v4**。已有 v1 / v2 / v3 文件库先生成并核验一致备份，再事务化迁移；未知更高版本拒绝打开。应用只自动新增行情缓存及调度记录，指标指引不持久化外站数据。

标的标识使用配置指定的本地静态图标，AAVE 采用[官方品牌资源](https://aave.com/brand)的 SVG，不随行情请求动态更新。行情 worker 的 SQLite 连接使用 256 页自动 WAL 检查点；只读容量报告单独运行，不参与日常请求。数据库超过 100 MiB 或 WAL 超过 16 MiB 是人工复核信号，而非自动清理条件。旧 `feed_snapshots` 内嵌固定内容，研究快照也引用观测 ID；任何归档必须先验证引用闭包和旧接口读取。

- 来源绑定的语义变更必须升级版本；展示标签或链接修复不能改变指标定义。
- 固定研究证据保存选中的观测 ID、修订、绑定、缺口及截止时间。按 `available_at` 判断系统当时已知数据，后补记录不能进入旧时点。
- 快照与笔记正文不可覆盖。笔记编辑追加版本，`expected_revision` 防止覆盖其他编辑；相同 `request_id` 和内容返回原结果，复用 ID 改内容返回冲突。
- 固定历史数据以内容哈希定位，读取校验哈希；CSV 导出引用固定输入，不能重新查询最新值替换。
- 本机写接口校验同源与 token、请求大小、严格字段和资源归属。[server/http.ts](../src/server/http.ts) 共用按字节限量的 JSON 流式读取；刷新为 512 字节、布局为 32 KiB、研究与历史写入为 512 KiB，缺少或伪小 Content-Length 也按实际输入限制，超量取消并返回 413。错误通过明确状态返回，不吞掉失败再写入。

运行库、凭证、构建缓存和临时验证数据不入 Git。备份方式与恢复步骤只在[运行手册](operations.md#数据库与恢复)维护。

## 历史兼容边界

以下代码虽然不在当前标的详情使用，仍承载已有数据或接口，因此保留：

| 能力 | 当前状态与入口 |
| --- | --- |
| BTC 历史序列与统计 | 历史采集暂停；保留适配器、完整日 / 截止点 / 缺口统计及 v1、v2 快照读取 |
| 固定历史 CSV | 旧研究记录通过 `/api/history/btc/:id?format=csv` 导出固定证据 |
| 固定证据与笔记 | `/api/datasets`、`/api/datasets/:id`、`/api/research/notes` 及其单条路由继续使用；`/research` 仅保留旧书签访问，设置不再展示入口 |
| 历史与布局 API | `POST /api/history/btc`、`GET /api/history/btc/:id`、`GET/PUT /api/assets/:id/layout` 保留；当前详情页不调用 |
| 标的配置与布局版本 | `asset-workspace.ts`、存储契约和迁移继续维护，保留旧配置及布局修订；编辑器 UI 已移除 |
| BTC 成本组与来源核验 | 同源同日核对、请求预算及追加式核验记录保留；默认任务暂停 |

数据库 schema v4 与 `btc-history-v1/v2` 是不同的版本体系。不能为缩小界面而删除旧定义、CSV 字段或已被快照引用的观测。将来恢复本地图表或布局需重新开发 UI 并验收，不应仅打开旧任务。模型能力不再属于保留模块，若重新引入需重新确定范围。

退役试验与候选来源材料集中在 `docs/archive/validation/`，仅由历史索引引用；仍被冻结来源核验定义引用的 `docs/validation/btc-core-probe.json` 保持原路径。当前事实来源、审核与验收记录留在 `docs/validation/`，不为整理目录改变已发布的证据引用。

历史布局配置使用冻结的标的标识与问题文案，不依赖当前 `assets.ts` 的页面标题。2026-09-24 曾误将新版 HYPE 标题写入同版本配置；只对这一已知、仅文案不同的完整配置形状兼容读取，保留原记录，不覆盖不可变行。其他任意文案或指标语义变更仍由版本保护拒绝。回归同时覆盖旧库与该日新建库的重新打开、布局保留和行情入库。

## 后续修改边界

新阶段继续以静态配置和现有卡片扩充简洁信息，顺序为来源入口、基础资料、供给字段、少量指标及后续标的 / 事件 / 生态入口。基础资料使用独立展示配置，不改动冻结的历史 profile；复用行情供给字段前核对覆盖及缺失语义，不为文字或外链新增数据库任务。联动专题和 LLM 分析不属于本阶段，计划见 README。

新增指标说明优先修改静态配置；修改行情接入才涉及适配器和任务。恢复本地计算必须重新核对来源、单位、完整区间、时间截止及修订；模型接入还需要持久预算、工具权限和引用校验。优先级见 [README](../README.md#后续开发)。
