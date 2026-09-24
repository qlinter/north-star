# 手动来源探测

本目录保留按需运行的来源探测与样本汇总，不参与应用构建或后台采集。脚本共用根目录依赖；先在仓库根目录运行 `npm ci`。

```powershell
node --use-env-proxy scripts/feasibility/source-probe.mjs cg-markets
node scripts/feasibility/summarize-sources.mjs
node --use-env-proxy scripts/feasibility/btc-core-probe.mjs
```

`source-probe` 可指定一个或多个固定 ID；省略会运行全部。请求有超时且不自动重试，遇到 429 不反复运行完整集合。`--use-env-proxy` 使用现有代理环境变量，不修改系统配置。汇总要求样本与哈希有效，缺少样本时失败。

`btc-core-probe` 请求无凭证端点，保存响应、HTTP 状态、哈希及样本边界。上述数据留在忽略的 `.local/feasibility/`，不自动导入正式库。它们用于数值来源实验；当前公开指引的日常维护使用 `npm run sources:check` / `npm run sources:scan`，流程见[运行手册](../../docs/operations.md#检查命令)。

早期独立 Next.js 工程、SQLite / Drizzle 验证副本及旧矩阵生成器已移除。原生加载、迁移恢复和 DeepSeek 离线回归由根目录的 `npm run check` 与 `npm run build` 覆盖。已发布的试验摘要与旧候选矩阵保留在[历史记录](../../docs/archive/history.md)，旧实现可从 Git 历史查看。
