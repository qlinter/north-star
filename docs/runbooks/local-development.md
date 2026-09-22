# 本地开发与预览

适用范围：最新数据观察台，2026-09-22。使用 Windows、Node.js 24.14.0 / npm 11.9.0 验证；项目只绑定 `127.0.0.1:3000`。

## 安装与运行

### 双击启动器（Windows）

- 根目录 `启动 Northstar.cmd`：检查 Node 版本，首次执行 `npm ci` 和生产构建；等待健康接口就绪后打开默认浏览器。后续依赖/源码未变时跳过准备步骤，服务在后台运行。
- 根目录 `停止 Northstar.cmd`：只停止由此项目启动器创建的服务；会核对项目路径、进程启动时间、Node 路径及唯一运行标记，避免 PID 被复用后误停其他程序。
- `npm run launch`、`npm run stop`、`npm run status` 提供等效终端入口。自动化验证可用 `node scripts/launcher.mjs start --no-browser`。

启动窗口在成功后关闭，后台服务仍运行。关闭网页不会停止服务；如需退出，使用停止入口。重复点击启动只打开现有页面；代码或 `.env.local` 修改后先停止再启动。启动器不创建系统自启动、计划任务或管理员权限设置，也不修改 `.env.local`。

启动器根据 `src/`、`public/`、依赖锁文件和构建配置的内容判断是否需要重新构建；笔记、文档和运行数据不计入构建指纹。依赖指纹或 Node 版本变化时重新安装。终端手动运行的 `npm run dev/start` 不会被接管；如果占用 3000 端口，请在其原终端停止，再使用启动器。

运行状态与日志位于已被 Git 忽略的 `.local/launcher/`：

| 文件 | 用途 |
| --- | --- |
| `install.log` / `build.log` | 最近一次安装与构建输出，失败时先检查这里 |
| `server.log` / `server-error.log` | 最近一次后台服务的输出与错误 |
| `server.json` | 进程身份记录，不要手工修改 PID |
| `dependencies.json` / `build.json` | 安装与构建指纹；需要强制准备时，在服务停止后删除这两个缓存文件 |
| `operation.lock` | 防止两个启动/停止操作同时运行 |

如果安装/构建中途关闭启动窗口，确认没有启动器或安装/构建任务仍在运行，再移除 `operation.lock` 后重试；不要在另一个启动器仍工作时删除锁。若进程身份读取失败，启动器会提示错误并保留现有服务，不猜测或按端口强制结束进程。默认浏览器打不开时，可手动访问 <http://127.0.0.1:3000/overview>。

### 终端开发

在仓库根目录运行：

```powershell
npm ci
npm run check
npm run dev
```

浏览器打开 <http://127.0.0.1:3000/overview>。生产预览用 `npm run build` 后 `npm start`。不要让开发与生产服务同时占用同一端口；停止使用 Ctrl+C。当前没有安装自启动或 Windows 计划任务。

`npm run check` 顺序执行路由类型生成、严格 TypeScript、ESLint 和 Node 测试，任一步失败立即非零退出。`npm run smoke` 针对已启动的本机生产服务检查 28 个页面/页签、健康状态、重定向、404、刷新来源校验与幂等；可附本机地址指定端口。`npm run test:ui` 使用本机 Chrome/Edge，在空闲 3107 端口启动临时生产服务做页面验证并停止，截图在 `.local/validation/live-data/`。`npm run format` 格式化；`npm run format:check` 仅检查。

## 环境与目录

无需 Key 即可采集 CoinMarketCap、DefiLlama 和 Hyperliquid 公开数据；CoinGecko 为备用。可选 Key 和刷新说明在 `/settings/data`。需要配置时，在已有 `.env.local` 中添加对应项，或没有文件时从 `.env.example` 复制；不要覆盖已有凭证。模型仍未启用，不发起真实模型请求。

| 路径 | 用途 |
| --- | --- |
| `src/app/`、`src/components/` | 正式应用路由与界面 |
| `src/config/assets.ts` | 五币展示配置，尚非数据库种子 |
| `src/shared/contracts/` | 不依赖服务端的运行时 schema 和类型 |
| `src/server/` | 配置、驱动探测、错误封装及 DeepSeek 接口；禁止客户端导入 |
| `.local/northstar/` | 最新数据与任务库 `northstar.sqlite`，可用 `NORTHSTAR_DATA_DIR` 配置 |
| `.local/tests/db-*` | 每次数据库测试创建的隔离目录，正常或失败退出后均清理 |
| `.local/feasibility/` | A 阶段历史样本，不自动导入正式应用 |
| `.local/npm-cache/` | 项目内 npm 缓存 |

数据目录、缓存、`.env.local`、构建文件均被忽略。`GET /api/health` 返回本地库状态、实际观测版本数、worker 在线状态及关闭的模型调用状态，不返回路径或 Key。新库在首次应用读写时迁移和登记来源，未知更高 schema 拒绝访问。`src/config/feeds.ts` 是当前筛选绑定配置。

## 数据采集

应用运行时自动拉起独立 worker，无需另开终端。手动离线同步可用 `npm run data:sync`，执行当前到期任务后退出；`npm run data:worker` 可独立持续运行，Ctrl+C 停止。它们与应用共享持久锁，重复启动不会重复领取同一任务。`data:sync` 有来源失败时返回非零，缺少 CoinGlass Key 显式为 blocked；这不影响免费来源。

行情约 5 分钟检查，链上和情绪每小时检查；任务串行，因此首次空库需等待数秒至数分钟。每个请求最多 15 秒；网络失败或限流按来源退避，手动点击不会突破退避。Node worker 显式启用 `--use-env-proxy` 并继承本机 `HTTPS_PROXY/HTTP_PROXY/NO_PROXY`；需要代理时在启动应用前设置，或写入本机 `.env.local`。没有配置代理时使用直连。

页面的“检查更新”登记带 request_id 的请求并重读缓存；到期任务由 worker 消费，未到期沿用缓存。来源发布日、日统计区间和采集时间分别展示，旧值不更改成今天。worker 连续 45 秒无心跳时显示离线；停止应用触发 IPC 断开，重启后租约过期可接管。仅补做当前最新快照，历史回填和 Windows 自启动另行实现。

## 安装兼容性

正式工程使用 TypeScript 6.0.3。试验中的 TS 7.0.2 可以编译应用，但当前 typescript-eslint 无法加载该版本；不关闭静态检查来绕过。ESLint 锁定 9.39.5，以兼容 `eslint-config-next` 所带 React/import/a11y 插件；实测 ESLint 10 的插件 API 不兼容。npm 会提示 ESLint 9 已停止支持，此项开发工具升级须等兼容插件后单独处理。

本轮 `npm ci` 默认路径意外触发 better-sqlite3 的 `node-gyp rebuild`，随后因机器无 Python 编译环境失败。该锁定版本包内提供 Windows 预编译二进制，项目 `.npmrc` 设置 `ignore-scripts=true` 使用包内产物，不依赖全局编译工具。安装成功仍须执行 `check` 和 `build` 验证原生加载；以后升级依赖或引入需要安装脚本的包，应重新验证安装策略，不能默认沿用。

独立磁盘备份、完整研究实体和上游正文归档尚未交付；当前数据库已包含筛选观测、来源、任务、固定证据与笔记版本。完整 P0 仍按任务清单逐项验收。

## 研究笔记与数据库升级

更新代码后先停止再启动 Northstar，启动器会按需重建。schema v1 文件库首次打开时，先在数据目录 `backups/` 生成并校验一致副本，再事务化升级到 v2；默认是 `.local/northstar/backups/`。备份或迁移失败时停止本次数据库打开，不跳过错误继续写入。没有旧运行库时直接初始化 v2。

1. 打开“研究”，或在行情处点击“记录研究”。选择 BTC / ETH / BNB / SOL / HYPE。
2. 点击“选择当前证据”，勾选所需指标。数值和缺口都可选，列表固定于该时点，后台更新不会替换选择。
3. 点击“固定证据并撰写笔记”，填写事实、解释、反证和复盘问题。日期按北京时间记录在当天 09:00。
4. 点击“保存笔记版本”。在“已保存研究”打开记录，展开“固定证据”查看原值、来源和修订；用“上一版”回看旧正文。
5. “基于最新版本编辑”追加一个版本，沿用该笔记的固定证据。若要研究新数据，重新选择当前证据并创建新记录；关联快照和在原笔记内替换证据尚未开放。

未提交草稿仅在本机当前标签页暂存；站内导航返回可恢复，关闭标签页后不保证恢复。保存失败保留编辑内容；冲突说明笔记已被其他编辑更新，可先读取最新版本比较，再决定如何处理草稿。不会自动将文字或快照发送给模型。

升级备份是升级时的恢复点，不是持续自动备份。当前没有一键恢复入口；需要恢复时，先停止应用/worker，将副本复制到新的临时目录，核对 schema、哈希、外键和一份笔记引用后再决定切换。保留当前库及其配套 WAL，不覆盖唯一副本。备份包含私人研究资料；同盘副本不承诺磁盘故障恢复。完整备份管理仍归 NS-030。

本轮交付边界与已有验证见[固定证据与研究笔记记录](../validation/research-journal.md)。
