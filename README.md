# NorthStar

NorthStar 是本机运行、桌面优先的加密资产数据指引中心。查看 BTC、ETH、BNB、SOL、HYPE、AAVE 行情与基础资料，按核心问题阅读 55 项指标，再前往公开来源核对。当前版本 **v0.1.5**，变更与已知限制见[版本说明](docs/releases/v0.1.5.md)，交付验证见[定版记录](docs/validation/v0.1.5-readiness.md)。

## 启动

需要 Node.js `>=24.14.0 <25`。Windows 双击[启动 Northstar.cmd](<启动 Northstar.cmd>)，停止时双击[停止 Northstar.cmd](<停止 Northstar.cmd>)；更新代码或配置后先停止再启动。开发方式：

```powershell
npm ci
npm run check
npm run dev
```

打开 [http://127.0.0.1:3000/overview](http://127.0.0.1:3000/overview)。关闭网页不会停止服务。数据目录、代理、备份恢复及发布验收步骤见[运行手册](docs/operations.md)。

## 当前功能

- 六资产行情、主备缓存及真实来源时间；较上次查看变化融入表格，精确值和比较证据按需展开。
- 55 项指标、每币五步阅读、相关指标及术语；基础资料、供给、治理开发、事件和生态入口。
- 常显的近期事件与行业 RSS 新闻，支持筛选、已读和新内容手动插入；设置提供只读维护清单和脱敏诊断。
- Windows 启停、启动更新、拖动 / 键盘排序、备份恢复和旧笔记 / 快照 / CSV 兼容。

页面行为与范围统一见[产品说明](docs/product.md)，实现见[技术架构](docs/architecture.md)。

## 后续开发

本版既定范围已交付，阅读进度、标的对比、索引与个人记录按[候选计划](docs/v0.1.5-plan.md)另行选择；历史图表、LLM、自动交易与专门手机版不属于当前范围。长期观察由日常运行积累，不创建代理每日任务，也不以运行天数阻止后续开发。

## 文档

当前来源任务与证据日期见[来源维护](docs/validation/source-maintenance.md)，依赖例外见[项目审核](docs/validation/project-audit.md#依赖安全)。代码检查与联网依赖审计分别判断，不把历史结果当作今天完成。

| 文档                                              | 用途                               |
| ------------------------------------------------- | ---------------------------------- |
| [产品说明](docs/product.md)                       | 功能范围、研究问题与展示规则       |
| [技术架构](docs/architecture.md)                  | 数据流、模块职责及兼容边界         |
| [运行手册](docs/operations.md)                    | 安装、配置、使用、诊断、备份与验收 |
| [版本说明](docs/releases/v0.1.5.md)               | v0.1.5 变更、升级说明和已知限制    |
| [历史定版](docs/releases/v0.1.4.md)               | v0.1.4 的历史范围与验证记录        |
| [v0.1.5 计划](docs/v0.1.5-plan.md)                | 新功能候选、收益、成本和取舍       |
| [项目审核](docs/validation/project-audit.md)      | 当前验收结论、证据与后续维护       |
| [来源维护](docs/validation/source-maintenance.md) | 来源复核范围、补查队列及日期       |
| [历史记录](docs/archive/history.md)               | 历史版本和已发生的决定             |

发布前运行 `npm run check`、`npm run format:check`、生产构建及 `npm run test:ui`；依赖安全单独用 `npm run deps:report` 核查，不能把代码检查通过当作全部依赖无告警。包与锁文件是版本依据；凭证、数据库、备份、构建缓存和 `.local/` 证据不入 Git。
