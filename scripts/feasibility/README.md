# 可行性试验

本目录是 NS-001–004 的隔离试验，不是正式应用。依赖通过本机 Windows + Node 24 实测并锁定；真实响应和 SQLite 文件在项目 `.local/feasibility/` 下，已忽略。不要把这些合成数据库当作正式观测库。

在本目录运行：

```powershell
npm ci
$env:NEXT_TELEMETRY_DISABLED='1'
npm run build
npm run start
```

`start` 仅绑定 `127.0.0.1:3217`；`/api/health` 在生产路由中实际加载 better-sqlite3 和 Drizzle。验证后用 Ctrl+C 停止。

```powershell
npm run probe:sqlite
npm run check:provider
npm run test:provider
```

从仓库根目录验证公开数据：

```powershell
node --use-env-proxy scripts/feasibility/source-probe.mjs cg-markets
node scripts/feasibility/summarize-sources.mjs
node scripts/feasibility/source-matrix.mjs
```

`--use-env-proxy` 使用本机已设置的代理，不修改代理或系统配置。命令可选一个或多个固定 probe ID；省略 ID 会运行全部查询。每请求有限超时、不自动重试；429 后等待并只补测失败项，不反复运行整个集合。`summarize-sources` 需要本轮全部必要样本存在，校验归档哈希、五币日序列、BNB 交易与 SOL 精确供给；单项取样不足时会失败，不生成虚假通过。

矩阵是 2026-09-21 这一轮的可复现结论，后续新实测需先更新生成脚本的结论，不能直接用旧矩阵覆盖新判断。日期窗口合并写作 `7|30` 表示候选绑定族，正式 NS-008 还需按版本化配置拆分；指标 ID 沿用文档 02。

DeepSeek 适配器在 `src/server/llm/providers/deepseek.ts`。B 阶段为其添加了 `server-only` 编译边界；先在仓库根目录执行 `npm ci` 安装共享依赖，再运行此处 Provider 测试（命令已带 `--conditions=react-server`）。测试注入本地假响应，不读真实 Key、不连接模型服务。配置示例在仓库根目录 `.env.example`；本目录没有收费调用脚本或对外模型路由。后续接入应用前必须补齐持久预算、会话范围、工具参数 schema 与引用校验。
