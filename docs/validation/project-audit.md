# 项目审核

更新日期：2026-11-18，适用 **v0.1.5**。本页记录维护分支验收、原定版结果与当前依赖事项。功能和升级见[版本说明](../releases/v0.1.5.md)，旧版验收见[历史记录](../archive/history.md)。

## 范围与结论

本轮检查了页面与 API 入口、行情和新闻读取、采集调度、SQLite 迁移与恢复、历史兼容接口、脚本、依赖和文档索引。行情库的连接与迁移、任务调度与写入、快照读取分别有独立入口。总览、设置与刷新采用共用的覆盖规则，心跳必须落在快照时间范围内。页面可用性变更见[产品说明](../product.md)，模块职责见[架构](../architecture.md)。

兼容回归涵盖 schema v4、旧库、固定快照、笔记、CSV 和冻结配置。外部行情和 RSS 的验收范围见[定版验收](#定版验收)。

## 维护验收

2026-11-18，生产构建 `0HXHsyccQDoqvH0kpXgF8`。`npm run check`、186 项 Node 测试、格式检查和生产构建通过。来源校验覆盖 126 个 URL 和 152 处引用，继续沿用既有证据日期。

Chrome 和 Edge 隔离验收均通过。每轮检查 32 个路由，包含六标的 55 张指标卡和 320–1440 px 五档宽度，浏览器错误均为 0。行情和 RSS 使用隔离库与测试夹具。原始报告保存于本机 `.local/validation/guide-ui/runs/`，批次分别为 `2026-11-18T08-26-05-635Z-0HXHsyccQDoqvH0kpXgF8-0c0ba31d` 与 `2026-11-18T08-28-13-744Z-0HXHsyccQDoqvH0kpXgF8-84ef4469`。

## 定版验收

以下是代码整理提交 a65fe05 对应的 11-09 验收；原 b865076 / v0.1.5 标签的 184 项测试、备份隔离恢复及浏览器批次保存在[原定版记录](../archive/history.md#v015-原定版)。标签保持原提交。

| 项目          | 结果与边界                                                                                                           |
| ------------- | -------------------------------------------------------------------------------------------------------------------- |
| 代码          | 185/185 测试、TypeScript、Lint、格式及生产构建通过；含异常 Host 回归和旧数据兼容。                                   |
| 规则一致性    | 新旧来源报告在 9 类扫描状态下输出一致；126 URL / 152 引用校验通过，证据日期不因重构推进。                            |
| 生产构建      | Asf_m92n5vNIQN2zWMous，Next.js 16.4.1，六详情静态生成；受管服务恢复且启动检查完成。                                  |
| Chrome / Edge | 同一构建完整隔离回归均通过：32 路由、55 指标、九页五档宽度，浏览器错误 0；桌面与 390px 截图已查看。                  |
| 正式服务      | 14:14:30 九页与健康接口 200，存储 ready、worker online，核心 30/30 与可见 36/36 新鲜；CoinGecko 成功、CMC 限流等待。 |
| RSS           | 同次读取取得 Cointelegraph 30 条、缓存 saved；CoinDesk 请求失败并保留重试，不当作双源成功。                          |

Chrome 14:16:11 完成，批次 2026-11-09T06-14-24-335Z-Asf_m92n5vNIQN2zWMous-cc7a48b0；Edge 14:18:45 完成，批次 2026-11-09T06-16-54-940Z-Asf_m92n5vNIQN2zWMous-a4a50fa0。均位于 .local/validation/guide-ui/runs/；日志前缀 .local/validation/v0.1.5-refactor-，正式状态为 v0.1.5-refactor-live.json。隔离 UI 使用模拟行情 / 新闻，不能代替上游字段验收；原始报告与失败批次不入 Git。

## 依赖安全

2026-11-18 联网运行 `npm run deps:report`，生产依赖 **0** 项，完整审计 **15 个包级条目**（6 个 moderate、9 个 high），关联 **2 项独立公告**。安装树有效，Next.js 与 ESLint 配置均升级到 16.4.5。锁文件 SHA-256 为 `0abb07fdf09a60687740117768d04f7ec7a7a37cee84199cdfc752877851fb1d`。报告状态为 `attention_required`，详见本机 `.local/validation/dependency-report.json`。[Next.js 16.4.5 安全修复](https://github.com/vercel/next.js/releases/tag/v16.4.5)

- **minimatch** 10.2.6 由 typescript-eslint 开发链引入，修复版 11.0.1 超出当前 typescript-estree 的依赖范围。[minimatch 公告](https://github.com/advisories/GHSA-g3hv-75wg-m249)
- **picomatch** 2.3.2 与 4.0.7 由 Next.js 的 Lint 插件和导入解析器引入，公告当前未列出修复版本。项目的 Lint 使用仓库配置中的模式，生产安装不包含这些开发依赖。[picomatch 公告](https://github.com/advisories/GHSA-fc5q-39xc-vjpf)
- eslint-plugin-react 7.37.5 的 peer 声明仍止于 ESLint 9。待上游发布兼容组合后，再评估完整升级。

## 来源与内容

本次来源扫描、内容证据日期、Aave 入口限制及 Rotor / Hoodi 待确认任务统一见[来源维护](source-maintenance.md)，不在审核重复维护任务计数。动态字段与身份文档分别记录，整份指南日期仍为 2026-09-24；HTTP 成功和代码回归都不自动推进证据日期。

## 后续维护

- 来源恢复可读后优先补验 Aave 示例池与到期入口；取得字段和口径证据后才推进日期或关闭任务。事件只按官方后续更新。
- 上游提供兼容的 glob 依赖补丁及 ESLint 支持后，再运行检查、构建、界面回归与依赖审计。
- 日常积累运行样本，按实际容量备份 / 归档；不创建代理每日任务，不以连续运行天数阻塞新开发。原生缩放、读屏、真实系统剪贴板和实际使用者专项按此前决定未执行。

候选功能见[开发计划](../roadmap.md)。文档归属与归档方式见 [README](../../README.md#文档维护规则)；私人数据和本机证据保持忽略。
