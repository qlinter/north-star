# Northstar

Personal Crypto Research OS — 个人加密资产研究工作台。

以可追溯的定量数据、图表和研究记录，持续研究长期基本面与短期热度。首批核心标的为 BTC / ETH / BNB / SOL / HYPE；低成本、日频、本地优先，首版包含自带 API Key 的 LLM 辅助研究。

当前阶段：最新数据观察与最小研究笔记，2026-09-22。已接入 CoinMarketCap 行情与市场背景、DefiLlama 链上数据、Hyperliquid 单场所合约数据和 CoinGecko 备用行情；CoinGlass 无 API 权限时显示缺口与原站入口。SQLite 保存观测修订、刷新任务、固定证据和笔记版本，打开先显示缓存，行情约 5 分钟、链上每小时检查。完整历史图表、研究事件和真实模型尚未完成，M1 核心覆盖遗留项仍保留。详见[来源整合决定](docs/decisions/live-source-integration.md)与[研究笔记交付](docs/validation/research-journal.md)。

## 本地启动

Windows 可直接双击根目录的 [启动 Northstar.cmd](<启动 Northstar.cmd>)：首次自动安装锁定依赖、构建并打开浏览器，后续复用构建。服务在后台运行，关闭启动窗口或网页不会停止服务；双击 [停止 Northstar.cmd](<停止 Northstar.cmd>) 关闭它。需要 Node.js 24.14.0 或更高的 24.x 版本；首次安装需要联网。

重复启动会打开已运行的工作台。修改代码或本机环境配置后，先停止再启动；启动器会检查代码变化并按需重建。详细说明和故障处理见[本地开发说明](docs/runbooks/local-development.md#双击启动器windows)。

使用 Node.js 24.14.0（24.x）和 npm，在项目根目录运行：

```powershell
npm ci
npm run check
npm run dev
```

打开 [Northstar](http://127.0.0.1:3000/overview)。无需配置 Key 即可使用公开数据；首次启动逐项采集，失败保留明确状态，后续直接读取缓存。生产模式使用 `npm run build` 后 `npm start`；后台采集随应用启动，关闭网页继续运行、停止应用则退出。启动后可另开终端执行 `npm run smoke`。

安装沿用已锁定的预编译原生依赖，项目 `.npmrc` 禁用依赖安装脚本；`check` 实际加载 SQLite 并运行隔离测试。配置、目录与停止方式见[本地开发说明](docs/runbooks/local-development.md)。

## 文档导航

每类定义只在对应主文档维护；其他文档通过链接引用。

| 文档 | 负责内容 |
| --- | --- |
| [01 产品与研究框架](docs/01-product-plan.md) | 产品目标、约束、研究原则、阶段范围和使用流程 |
| [02 指标目录](docs/02-metric-catalog.md) | 指标 ID、公式、五币选取理由、核心分组及最低有效条件 |
| [03 数据模型与扩展](docs/03-extensibility-and-data-model.md) | 实体、观测版本、快照、扩展规则与内部接口 |
| [04 数据来源与质量](docs/04-data-sources-and-quality.md) | 候选来源、接入验证、更新、质量和历史留存 |
| [05 实施与验收](docs/05-roadmap-and-acceptance.md) | 技术基线、里程碑、开发顺序、工作量和验收 |
| [06 研究模板](docs/06-research-templates.md) | 标的档案、日周月复盘、事件、资料和热点核查 |
| [07 页面与图表](docs/07-data-and-visual-experience.md) | 信息架构、默认图表、交互和阅读任务 |
| [08 LLM 辅助研究](docs/08-llm-research-assistant.md) | 只读工具、证据、供应商适配、预算和评测 |
| [10 开发任务清单](docs/10-development-backlog.md) | 34 个 P0 任务、6 个 P1a 任务的依赖、状态与完成证据 |
| [14 市场热点雷达](docs/14-market-radar.md) | 观察池、板块统计、触发规则、生命周期和独立验收 |

了解产品先读 01、02、07；准备开发先读 05、10，再按任务查阅契约。现有编号保留，避免不必要的路径变动。

## 交付范围

- P0：五币核心研究台，完成数据、图表、LLM、笔记和复盘闭环。
- P1a：下一必做版本，默认 50 个对象的受控市场雷达。通过后才具备五币之外的市场发现能力。
- P1b：多年历史、宏观、同行比较、资料库及专业指标深化。

候选来源不等于已验证接入；人工与自动覆盖分开记录。工期、试用要求和完成条件统一见 05，实时任务状态统一见 10。

## 开发入口

2026-09-22 已完成[行情缺口修复](docs/validation/market-fallback.md)，并交付[固定证据与最小笔记闭环](docs/validation/research-journal.md)。从行情处“记录研究”或主导航“研究”进入，选择证据、填写笔记并保存版本；后续数据修订不会覆盖原引用。使用与升级说明见[本地开发说明](docs/runbooks/local-development.md#研究笔记与数据库升级)。

下一步推进 BTC 日频历史和可追溯图表，复用当前快照/笔记接口；继续补齐 C 阶段完整 P0 注册、窗口查询和研究事件。当前最小闭环不等于 C/E/F/G 全部验收通过；DeepSeek 真实调用与预算管理仍未开放。来源、频率和后续功能清单见[整合决定](docs/decisions/live-source-integration.md)。

具体开工安排见[开发步骤与参考排期](docs/05-roadmap-and-acceptance.md#3-开发步骤与工作量)：一人全职的 P0 排期范围为 32–52 人日，另加 14 个自然日试用；提供 35 人日实施 + 7 人日预留的参考安排，以及首轮五日交付、关键依赖和冷启动积累计划。任务状态仍统一在 10 维护，P1a 在 P0 验收后单独推进。

本轮补齐发布日历与及时率、后台执行与恢复、修订重算、固定/关联快照、假设与事件版本、模型逐轮预算和首次使用流程，均已映射到原任务。来源不可得、冷启动等待和账户预算仍是待实测事项；不要以样例数据替代 M1，也无需继续扩张 P0 功能后才开工。

## 本次文档整合

原 11 的研究原则并入 01，指标治理并入 03；原 12 的选取理由和默认图表并入 02、07；原 13 的审核结论落实到阶段范围、数据契约和 05 的深化路线；原 09 的开发计划并入 05，接口约定集中到 03。合并后的四份旧文档已移除，历史可从 Git 查看。
