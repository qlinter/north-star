# 技术架构

更新日期：2026-09-23

## 运行结构

应用使用 Next.js App Router、React、TypeScript 和本地 SQLite；只监听本机回环地址。依赖精确版本由 [package.json](../package.json) 和锁文件维护，安装与启动见[运行手册](operations.md)。

```text
行情 API → worker → SQLite 观测修订 → guideDashboard → 首页行情 / 数据状态
静态指标配置 → AssetGuide 服务端组件 → 标的详情 → 用户打开外站
既有观测 / 固定快照 → 研究服务 → 设置中的历史研究记录
```

标的详情不读取本地核心指标数值、不调用历史或布局接口。没有云端服务、多人账户或已启用的模型运行器。

## 目录与职责

| 位置 | 职责 |
| --- | --- |
| [src/app](../src/app/) | 页面、元信息和 API 边界；动态路由负责参数校验 |
| [components/market](../src/components/market/) | 行情表、精确值与证据、刷新、来源状态和格式化 |
| [components/guide](../src/components/guide/) | 静态指标分组、外链和折叠说明 |
| [components/research-journal.tsx](../src/components/research-journal.tsx) | 保留的固定证据与版本化笔记交互 |
| [config](../src/config/) | 标的、指标指引、采集注册、调度白名单及历史版本配置 |
| [shared](../src/shared/) | 纯数据类型、Zod 契约、行情选择和历史统计 / CSV |
| [server/data](../src/server/data/) | worker、请求预算与退避、数据适配器 |
| [server/db](../src/server/db/) | SQLite 打开、迁移、观测与固定快照、布局、来源核验 |
| [server/research](../src/server/research/) | 研究证据、笔记版本、幂等与 HTTP 校验 |
| [server/llm](../src/server/llm/) | DeepSeek 标准接口；真实调用仍关闭 |
| [tests](../tests/) | 自动化回归及隔离数据库辅助工具 |
| [scripts](../scripts/) | 启动器、检查、采集命令、隔离 UI 验证；早期实验集中在 feasibility |

全局样式只从 [globals.css](../src/app/globals.css) 加载，旧图表、布局编辑器和研究助手抽屉的样式已清除。通用 UI、行情、目录、设置、研究记录、指标指引与响应式规则在同一文件按区段维护；新增功能再按独立需求拆分，不叠加第二份主题覆盖文件。

客户端和共享模块不能导入服务端或 Node 内部模块；ESLint 强制这一边界。凭证只由 [server/config.ts](../src/server/config.ts) 读取，公共配置仅返回“是否配置”和“是否启用”。

## 行情数据路径

[guide-policy.ts](../src/config/guide-policy.ts) 是默认任务白名单，仅包含 `cmc-quotes` 和 `cg-quotes`。领取任务的 SQL、应用 worker、单次同步均使用该范围；刷新与重启不能恢复暂停任务。内部回归测试可显式传入旧任务列表，生产命令没有启用旧任务的参数。

[feeds.ts](../src/server/db/feeds.ts) 中的 `guideDashboard` 只查询行情绑定的最新观测，返回两个任务，不读取旧来源核验记录。`dashboard` 保留完整非历史绑定视图，服务内部兼容用途。两者共用读取逻辑，输出的行情证据和时间语义一致；观测总数仍包含库中全部历史版本。

[market-policy.ts](../src/shared/market-policy.ts) 负责行情主备选择，不生成混合来源统计序列。任务租约、请求间隔、来源退避和请求预算持久化；重复点击刷新只登记请求，不能绕过配额。失败不清空缓存，旧值保持原时间及陈旧提示。

观测保存精确十进制字符串、来源绑定、观测与获取时间、首次可用时间、修订、响应哈希和适配器版本。修订追加写入，不覆盖旧观测；同记录重复响应不制造新版本。

## 存储与写入约束

当前数据库 schema 为 **v4**。已有 v1 / v2 / v3 文件库先生成并核验一致备份，再事务化迁移；未知更高版本拒绝打开。本轮结构整理不新增 schema，也不删除旧数据或注册项。

- 来源绑定的语义变更必须升级版本；展示标签或链接修复不能改变指标定义。
- 固定研究证据保存选中的观测 ID、修订、绑定、缺口及截止时间。按 `available_at` 判断系统当时已知数据，后补记录不能进入旧时点。
- 快照与笔记正文不可覆盖。笔记编辑追加版本，`expected_revision` 防止覆盖其他编辑；相同 `request_id` 和内容返回原结果，复用 ID 改内容返回冲突。
- 固定历史数据以内容哈希定位，读取校验哈希；CSV 导出引用固定输入，不能重新查询最新值替换。
- 本机写接口校验同源与 token、请求大小、严格字段和资源归属。错误通过明确状态返回，不吞掉失败再写入。

运行库、凭证、构建缓存和临时验证数据不入 Git。备份方式与恢复步骤只在[运行手册](operations.md#数据库与恢复)维护。

## 历史兼容边界

以下代码虽然不在当前标的详情使用，仍承载已有数据或接口，因此保留：

| 能力 | 当前状态与入口 |
| --- | --- |
| BTC 历史序列与统计 | 历史采集暂停；保留适配器、完整日 / 截止点 / 缺口统计及 v1、v2 快照读取 |
| 固定历史 CSV | 旧研究记录通过 `/api/history/btc/:id?format=csv` 导出固定证据 |
| 固定证据与笔记 | `/api/datasets`、`/api/datasets/:id`、`/api/research/notes` 及其单条路由继续使用；页面从设置进入 |
| 历史与布局 API | `POST /api/history/btc`、`GET /api/history/btc/:id`、`GET/PUT /api/assets/:id/layout` 保留；当前详情页不调用 |
| 标的配置与布局版本 | `asset-workspace.ts`、存储契约和迁移继续维护，保留旧配置及布局修订；编辑器 UI 已移除 |
| BTC 成本组与来源核验 | 同源同日核对、请求预算及追加式核验记录保留；默认任务暂停 |
| DeepSeek | 标准请求、响应、工具调用形状和错误处理已有离线测试；无对外调用路由、无收费运行器 |

数据库 schema v4 与 `btc-history-v1/v2` 是不同的版本体系。不能为缩小界面而删除旧定义、CSV 字段或已被快照引用的观测。将来恢复本地图表或布局需重新开发 UI 并验收，不应仅打开旧任务。

## 后续修改边界

新增指标说明优先修改静态配置；修改行情接入才涉及适配器和任务。恢复本地计算必须重新核对来源、单位、完整区间、时间截止及修订；模型接入还需要持久预算、工具权限和引用校验。这些都不属于当前结构整理的隐含交付范围，优先级见[开发计划](development.md#下一步开发计划)。
