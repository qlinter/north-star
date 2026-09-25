# NorthStar v0.1.1

本地加密资产数据聚合指引中心，关注 BTC / ETH / BNB / SOL / HYPE。

当前版本：**v0.1.1**（2026-09-26）。项目包版本与锁文件统一为 `0.1.1`，本轮交付排序、数据诊断及结构整理，详情见[版本说明](docs/releases/v0.1.1.md)。

当前开发以桌面版为优先，手机版待有明确需求后单独规划。总览与标的列表支持直接按住标的栏或卡片拖动排序，无独立拖动图标；两页同步并在当前浏览器自动保存，普通单击仍进入详情。页脚展示从项目配置读取的版本号。

首页展示五币行情；标的详情提供 **43 项核心指标**的公开外链、用途和可折叠说明，无需登录或订阅。详情静态生成，不读取数据库、不轮询行情，无搜索或收藏控件。设置仅提供行情来源状态与使用说明。旧私人记录与读取接口保留，未接入产品的模型实现和实验脚本已移除。

总览刷新位于表头最右端，设置刷新位于来源标题行。两者读取最新缓存，并等待符合调度条件的后台采集；不是每次点击都强制请求外站，也不显示“行情已更新”的成功提示。Windows 采集进程支持系统 HTTP/HTTPS 代理；详情见[使用与刷新](docs/operations.md#使用与刷新)。

设置页提供缓存可读性、采集心跳、最近取得数据时间、重试安排、故障建议及近 7 天采集摘要，并可导出脱敏 JSON。诊断仅读本地记录，不触发外站请求；排查步骤见[数据稳定性与故障诊断](docs/operations.md#数据稳定性与故障诊断)。

## 本地启动

Windows 双击 [启动 Northstar.cmd](<启动 Northstar.cmd>)，停止时双击 [停止 Northstar.cmd](<停止 Northstar.cmd>)。需要 Node.js 24.14.0 或更高的 24.x；首次安装需要联网。更新代码后先停止再启动，关闭网页不会停止服务。

开发入口：

```powershell
npm ci
npm run check
npm run dev
```

打开 [NorthStar](http://127.0.0.1:3000/overview)。配置、生产启动和数据恢复见[运行手册](docs/operations.md)。

## 项目文档

| 文档 | 唯一维护范围 |
| --- | --- |
| [v0.1.1 版本说明](docs/releases/v0.1.1.md) | 本版增量、兼容说明、验证与 Git 提交说明 |
| [v0.1.0 版本说明](docs/releases/v0.1.0.md) | 初始定版基线 |
| [产品说明](docs/product.md) | 当前范围、五币核心指标分组、来源和链接规则 |
| [技术架构](docs/architecture.md) | 代码职责、数据流、存储与历史兼容约束 |
| [运行手册](docs/operations.md) | 安装、配置、使用、备份恢复、检查命令 |
| [开发计划](docs/development.md) | 当前进度、本轮交付、下一步与验收 |
| [历史记录](docs/archive/history.md) | 已发生的关键决策、验证及原始证据索引 |

指标完整文案和链接以 [metric-guide.ts](src/config/metric-guide.ts) 为准，依赖版本以 [package-lock.json](package-lock.json) 为准。当前来源维护使用 `npm run sources:check` / `npm run sources:scan`。历史 JSON / CSV / TAP 证据保存在 [docs/validation](docs/validation/)，属于原日期的验证记录；已删除实现可从 Git 历史查看。

维护时直接更新对应文档；重大决策和验证结论进入历史记录。提交前运行 `npm run check`、`npm run format:check` 和生产构建；界面调整额外运行 `npm run test:ui`。`.local/`、凭证及本机缓存不入 Git。
