# 2026-09-22 · 最新数据观察台验证

本轮新增内容和来源权限见[决定记录](../decisions/live-source-integration.md)。测试使用 Node 24.14.0、Windows 和现有锁定依赖；未新增依赖或真实模型调用。

## 已验证

- `npm run check`：类型、静态检查与自动测试通过；新用例覆盖精确数值、来源身份、空值、完整日筛选、链/场所范围、幂等修订、历史可知时间、固定快照、租约过期和旧 owner 拒写、失败保留旧时间、跨站请求与请求去重。
- `npm run build`：生产构建成功，含 `/api/dashboard`、`/api/data/refresh` 和 `/settings/data`。
- `npm run smoke`：28 个页面/页签、重定向、404、SQLite、模型关闭、健康只读通过；合法刷新 202、外站 Origin 403、同 request_id 第二次 created=false。
- `node scripts/verify-live.mjs`：本机 Chrome 无界面验证，1440×1100 桌面、390×844 窄屏；三个页签、来源详情、助手打开/关闭、浏览器内刷新通过；页面未横向溢出，无浏览器错误。停止本次测试创建的应用后，worker 心跳停止。
- 真实采集：CoinGecko 35、DefiLlama 15、Hyperliquid 15 个筛选绑定成功；之后 CoinMarketCap 五币行情和全球背景合计 39 项成功。观测版本累计数会随运行变化，不能将版本数当作指标数。
- CoinMarketCap 429 和 CoinGlass 无 Key 业务码 401 被保留为实际限制，不填充伪造数值。CoinGlass 有 Key 适配器只有模拟错误路径和字段校验，尚未完成有权限的真实验收。
- `.gitignore` 中原 `data/` 会同时忽略 `src/server/data` 和数据路由，已改为仅忽略根目录 `/data/`；源代码现在可被 Git 和格式工具发现。

## 本地证据

`.local/validation/live-data/` 保存 `report.json`、总览桌面/窄屏、合约风险和链上视图截图。运行中的数据和来源状态保存在 `.local/northstar/northstar.sqlite`；均被 Git 忽略，不提交密钥或私人数据。

首次沙箱内浏览器调试命令超时；经批准在沙箱外运行相同测试后通过。CoinMarketCap 首次连接重置，沙箱外只读重试成功；后续来源限流按真实 429 处理，没有通过切换入口规避限流。

## 未完成

没有验证连续 14 日及时率、正式恢复、完整历史图表、全部 P0 核心组、模型证据闭环或三个网站的全功能。没有后台自启动安装；设备和应用停止时不采集。当前日费用来源日期桶仍依赖供应商口径，最近完整日期不等于全部来源数据已终局。
