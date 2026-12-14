# NorthStar

**v0.1.5** · 本机运行的加密资产研究工具。对照 BTC、ETH、BNB、SOL、HYPE、AAVE 行情，按主题查阅 55 项指标，前往公开来源核对。版本变化与兼容性见[版本与升级](docs/product.md#版本与升级)。

## 启动

安装 Node.js `>=24.14.0 <25`，在 Windows 双击[启动 Northstar.cmd](<启动 Northstar.cmd>)。启动器会检查依赖、构建应用并打开[市场总览](http://127.0.0.1:3000/overview)。结束服务请双击[停止 Northstar.cmd](<停止 Northstar.cmd>)。更新代码或配置后需重启。

开发环境、配置、代理和排障见[安装与启动](docs/operations.md#安装与启动)。本地数据、密钥、备份和验证截图不入 Git。

## 文档

| 要做的事 | 入口 |
| --- | --- |
| 了解页面、行情口径和研究范围 | [产品说明](docs/product.md) |
| 启停、排障、备份或恢复 | [运行手册](docs/operations.md) · [数据库与恢复](docs/operations.md#数据库与恢复) |
| 修改代码或准备交付 | [技术架构](docs/architecture.md) · [验收步骤](docs/operations.md#同一版本的发布验收) |
| 核对公开资料、处理待办 | [来源维护](docs/validation/source-maintenance.md) · [证据索引](docs/validation/source-maintenance.md#证据索引) |
| 查最近的回归结果和依赖审计 | [项目审核](docs/validation/project-audit.md) |
| 追溯以往版本或查看冻结中的候选 | [历史记录](docs/archive/history.md) · [开发计划](docs/roadmap.md) |

## 文档维护规则

- 每类信息在上表对应的文档中维护，其他页面用链接引用。版本差异写入产品说明，验收结果只更新项目审核。
- 换版时把上一版关键差异和验收结论移入历史记录。提交过程查 Git，原始报告留在本机 `.local/`。
- 来源的证据、日期和未完成事项按证据索引维护。移动文档时同步更新链接及 JSON 引用，运行 `npm run docs:check` 和 `npm run sources:check`。
