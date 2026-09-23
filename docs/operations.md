# 运行手册

更新日期：2026-09-23。当前验证环境为 Windows、Node.js 24.14.0；应用默认地址为 [本机首页](http://127.0.0.1:3000/overview)。

## 安装与启动

双击根目录 [启动 Northstar.cmd](<../启动 Northstar.cmd>)。首次会检查 Node、安装依赖、生产构建，待健康接口就绪后打开浏览器。后续根据依赖和源码指纹复用安装及构建；文档变化不会单独触发重建。

停止请用 [停止 Northstar.cmd](<../停止 Northstar.cmd>)。关闭网页不会结束服务；修改代码或 `.env.local` 后先停止再启动。终端等效命令为 `npm run launch`、`npm run stop`、`npm run status`。启动器只管理自己创建且身份核验通过的进程，不接管手动启动的服务，也不安装系统自启动或计划任务。

开发方式：

```powershell
npm ci
npm run check
npm run dev
```

生产预览运行 `npm run build` 后 `npm start`，在原终端用 Ctrl+C 停止。开发、生产和启动器不要同时占用 3000 端口。

需要 Node.js `>=24.14.0 <25`。版本以锁文件为准，使用 `npm ci`；项目 `.npmrc` 的 `ignore-scripts=true` 与当前 better-sqlite3 包内 Windows 原生产物一起验证过。升级依赖后需重新检查原生加载和生产构建，不应直接假设安装策略仍有效。

## 配置与运行目录

没有 `.env.local` 时可参考 [.env.example](../.env.example) 新建；已有文件时只补缺少项，保留已有凭证。配置只在服务端读取，页面不显示 Key。

| 配置 | 当前用途 |
| --- | --- |
| `NORTHSTAR_DATA_DIR` | 数据目录，默认 `.local/northstar`，相对项目根目录解析 |
| `COINMARKETCAP_API_KEY` | 可选；留空使用公开行情接口 |
| `COINGECKO_DEMO_API_KEY` | 可选的备用行情 Key |
| `DEEPSEEK_API_KEY` / `DEEPSEEK_MODEL` / `DEEPSEEK_BASE_URL` | 保留标准接口配置；即使填写，真实调用仍关闭 |
| `COINGLASS_API_KEY` | 旧合约能力保留配置；当前任务暂停 |
| `NORTHSTAR_DISABLE_WORKER=1` | 隔离验证用，禁用后台采集 |

| 路径 | 内容 |
| --- | --- |
| `.local/northstar/northstar.sqlite` | 正式运行库，包括历史观测、固定快照、笔记与布局 |
| 数据目录下的 `backups/` | schema 升级前的一致备份 |
| `.local/launcher/` | 启动器日志、进程身份、安装 / 构建指纹和操作锁 |
| `.local/tests/` | 回归测试隔离库与临时浏览器目录 |
| `.local/validation/guide-ui/` | UI 检查报告和截图 |
| `.local/feasibility/` | 早期试验响应和样本，不自动导入正式库 |

上述目录、`.env.local` 和构建缓存均被 Git 忽略。

## 使用与刷新

首页查看行情，点击标的进入三组核心指标。点击来源在新标签页打开，展开“指标详解”查看定义、观察方法与局限。页面整理日期只是编辑复核日期；外站数据时间与范围按指标说明核对。

默认只运行行情主备两个任务，约 5 分钟检查一次，失败按持久退避重试。“刷新”登记请求并读取缓存，不绕过到期时间和配额。`npm run data:sync` 执行到期行情任务后退出；`npm run data:worker` 持续运行。历史、链上、合约与 BTC 成本组任务不会因重启恢复。

更新已有实例必须先停止再启动；旧进程不会自动采用新代码中的白名单。

从设置进入“历史研究记录”可以查看已有笔记，也可从当前行情选择证据创建新笔记：

1. 选择标的，点击“选择当前证据”，勾选数值或缺口。
2. 固定证据后填写事实、解释、反证和复盘问题，再保存版本。
3. 从已保存研究打开固定证据或上一版。编辑追加新版本，沿用原证据；需要最新证据时创建新记录。
4. 旧图表证据通过 CSV 下载查看，不再跳转到已移除的本地图表 UI。

草稿只在当前标签页暂存，关闭后不保证恢复；写入失败保留草稿，并发冲突需读取最新版本后处理。笔记不会自动发送给模型。

## 数据库与恢复

当前 schema 为 v4。旧 v1 / v2 / v3 文件库打开时先生成并校验一致备份，再事务化升级；失败则停止打开，不继续写入。新库直接初始化 v4。结构整理不会再次升级数据库或清理私人记录。

升级备份只是升级时的恢复点，当前没有定期自动备份或一键恢复。恢复时：

1. 停止应用及独立 worker，保留当前数据库及其配套 WAL，勿覆盖唯一副本。
2. 将候选备份复制到新的临时目录，核对 SQLite 完整性、schema、外键及至少一份固定笔记引用。备份旁 JSON 的 `serialized_sha256` 对应打开数据库后的 `serialize()` 镜像哈希，不是直接对磁盘文件计算的哈希。
3. 验证可读后再切换 `NORTHSTAR_DATA_DIR`，重启并检查数据状态与历史记录。

目前按项目内验证管理备份；独立磁盘备份位置后续再确定。同盘副本不能提供磁盘故障恢复。

## 检查命令

| 命令 | 检查范围 |
| --- | --- |
| `npm run docs:check` | README、主文档、历史记录与试验说明中的本地链接及标题锚点；不请求外站 |
| `npm run check` | 文档检查、路由类型生成、TypeScript、ESLint、全部 Node 测试 |
| `npm run build` | 生产构建 |
| `npm run test:ui` | 先已有生产构建；使用独立数据库、关闭 worker、临时 3107 端口和本机 Chrome / Edge，结束后停止进程 |
| `npm run smoke -- http://127.0.0.1:3107` | 对指定已运行本机服务检查 28 路由、健康、刷新校验与幂等；会登记刷新请求，优先使用隔离实例 |
| `npm run format:check` | 源码、测试和维护脚本格式；`npm run format` 执行格式化 |

测试不读取私人运行库、不调用付费模型。上游公开 API 实测是单独操作，不由单元测试通过推断持续可用；早期手动探测见[可行性试验](../scripts/feasibility/README.md)。

## 常见问题

- 启动失败：先看 `.local/launcher/install.log`、`build.log`、`server-error.log`。浏览器未打开时可手动访问首页。
- 端口占用：在原终端停止手动服务后再使用启动器，不按端口强杀其他程序。
- 操作锁残留：确认没有启动器、安装或构建任务仍在执行，再移除 `.local/launcher/operation.lock`。进程身份核验失败时不要手改 PID。
- 强制重建：服务停止后删除 `.local/launcher/dependencies.json` 和 `build.json`，再次启动。不要删除运行库。
- 行情无新值：检查数据状态页的错误、来源时间和 worker 状态。反复刷新不能突破配额；指标详情外链与行情采集彼此独立。
