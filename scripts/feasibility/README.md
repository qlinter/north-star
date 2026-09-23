# 可行性试验

本目录保留早期隔离环境、来源探测和 SQLite 恢复试验，不是正式应用。现行运行方式见[运行手册](../../docs/operations.md)，历史证据见[历史记录](../../docs/archive/history.md)。真实响应和合成数据库保存在忽略的 `.local/feasibility/`，不会自动导入正式库。

## 环境与 Provider

在本目录执行 `npm ci` 后，可用 `npm run build`、`npm start` 验证独立 Next.js 原生加载；服务只绑定 `127.0.0.1:3217`，结束后 Ctrl+C 停止。`npm run probe:sqlite` 验证数据库备份恢复。

先在仓库根目录安装共享依赖，再运行本目录的 `npm run check:provider` 或 `npm run test:provider`。DeepSeek 标准接口在 [deepseek.ts](../../src/server/llm/providers/deepseek.ts)，测试已统一移至 [tests/deepseek.test.mjs](../../tests/deepseek.test.mjs)，根目录 `npm test` 也会运行。它们注入合成响应，不读取真实 Key、不连接模型服务。

## 公开来源探测

从仓库根目录按需执行：

```powershell
node --use-env-proxy scripts/feasibility/source-probe.mjs cg-markets
node scripts/feasibility/summarize-sources.mjs
node scripts/feasibility/source-matrix.mjs
node --use-env-proxy scripts/feasibility/btc-core-probe.mjs
```

`source-probe` 可指定一个或多个固定 ID；省略会运行全部。请求有限超时且不自动重试，遇到 429 不反复跑完整集合。`--use-env-proxy` 使用现有代理环境变量，不修改系统配置。汇总脚本要求必要样本和哈希有效，缺少样本时失败，不伪造通过。

来源矩阵是 2026-09-21 的历史结论，`7|30` 等是当时的候选窗口族。后续实测需要更新脚本和依据，不能用旧矩阵覆盖新判断；旧任务编号不对应现行开发计划。

`btc-core-probe` 请求无凭证端点，将响应、HTTP 状态、哈希和样本边界保存到 `.local/feasibility/btc-core/`。其中免费端点有额度限制，不自动重试。2026-09-23 的结果见[成本组记录](../../docs/archive/history.md#2026-09-23--btc-核心数据来源与成本组接入)。这些是手动来源实验；当前应用只自动更新行情。
