# NorthStar

NorthStar 是本机运行的加密资产数据指引中心：查看 BTC、ETH、BNB、SOL、HYPE 行情，按核心问题阅读 43 项指标，再前往公开来源核对。当前以桌面浏览器为主要使用场景，详情页静态生成；指标定义和外链见[产品说明](docs/product.md)。当前发布版为 **v0.1.1**，本次工作区改动尚未定版。

## 启动

需要 Node.js `>=24.14.0 <25`。Windows 双击[启动 Northstar.cmd](<启动 Northstar.cmd>)，停止时双击[停止 Northstar.cmd](<停止 Northstar.cmd>)；更新代码或配置后先停止再启动。开发时运行：

```powershell
npm ci
npm run check
npm run dev
```

打开 [http://127.0.0.1:3000/overview](http://127.0.0.1:3000/overview)。配置、生产启动和数据库恢复见[运行手册](docs/operations.md)。关闭网页不会停止服务。

## 后续开发

- **运行观察：**正式实例已完成两个正常调度周期与一次重启检查；继续根据真实记录观察 7–14 天，区分停机、睡眠、备用待命和实际取数成功。故障时核对缓存时间、来源重试与限流，不以记录首末跨度代替持续在线时长。
- **来源维护：**`npm run sources:check` 核对配置，`npm run sources:due` 列出 30 天到期入口，`npm run sources:scan` 生成与上次扫描的差异及人工复核清单。逐项确认异常页面的数据与口径后再修改链接和复核日期；传输状态不直接证明页面失效。
- **后续候选：**为已有私人记录提供按需一致备份与隔离恢复校验；内容和桌面交互依实际使用反馈调整。独立手机版、本地图表与模型能力需要单独确定需求和验收范围。

## 文档

| 文档 | 维护内容 |
| --- | --- |
| [产品说明](docs/product.md) | 当前范围、五币核心问题、公开来源规则 |
| [技术架构](docs/architecture.md) | 数据流、代码职责、存储与历史兼容边界 |
| [运行手册](docs/operations.md) | 安装、配置、使用、诊断与恢复 |
| [历史记录](docs/archive/history.md) | 已发生的决定与验证证据 |
| [版本说明](docs/releases/v0.1.1.md) | v0.1.1 发布内容；[v0.1.0](docs/releases/v0.1.0.md) 为初始基线 |

指标文案以 [metric-guide.ts](src/config/metric-guide.ts) 为准，依赖版本以 [package-lock.json](package-lock.json) 为准。`.local/`、凭证和构建缓存不入 Git。提交前运行 `npm run check`、`npm run format:check`、`npm run build`；界面改动再运行 `npm run test:ui`。
