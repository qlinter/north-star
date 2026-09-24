# NorthStar

本地加密资产数据聚合指引中心，关注 BTC / ETH / BNB / SOL / HYPE。

首页保留五币最新行情；标的详情提供 **43 项核心指标**的公开外链、用途和可折叠说明，无需登录或订阅。详情静态生成，不读取数据库、不轮询行情；行情页按需启动两个主备任务。设置只保留行情状态与使用说明。旧私人记录保留，真实模型调用关闭。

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
| [产品说明](docs/product.md) | 当前范围、五币核心指标分组、来源和链接规则 |
| [技术架构](docs/architecture.md) | 代码职责、数据流、存储与历史兼容约束 |
| [运行手册](docs/operations.md) | 安装、配置、使用、备份恢复、检查命令 |
| [开发计划](docs/development.md) | 当前进度、本轮交付、下一步与验收 |
| [历史记录](docs/archive/history.md) | 已发生的关键决策、验证及原始证据索引 |

指标完整文案和链接以 [metric-guide.ts](src/config/metric-guide.ts) 为准，依赖版本以 [package-lock.json](package-lock.json) 为准，不在多份文档重复抄录。历史 JSON / CSV / TAP 证据保存在 [docs/validation](docs/validation/)，按需探测命令见[手动来源探测](scripts/feasibility/README.md)。

维护时直接更新对应文档；只有重大决策和验证结论进入历史记录。旧完整工作台方案和失效操作说明不再混入当前文档，需要时从 Git 历史查看。`npm run docs:check` 检查仓库内文档链接和标题锚点。
