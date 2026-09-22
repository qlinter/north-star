# NS-001 · 本机环境可行性验证

验证日期：2026-09-21。结论：**按本轮“项目内数据库与恢复验证”的范围通过。** 用户已明确独立备份位置以后再考虑；同盘恢复不代表磁盘故障保护。正式调度和完整应用恢复仍在 NS-029–031 验收。

## 环境与锁定组合

| 项目 | 实测 |
| --- | --- |
| 系统 | Windows 10.0.26200，x64 |
| 工作盘 | F:，Fixed / NTFS；验证时可用约 182.7 GB |
| Node / npm | 24.14.0 / 11.9.0 |
| Next.js / React | 16.3.5 / 19.3.0 |
| better-sqlite3 / SQLite | 13.0.3 / 3.53.4 |
| Drizzle | 0.45.2 |
| TypeScript / Node 类型 | 7.0.2 / 24.13.6 |
| 安装方式 | 隔离 npm package，官方 registry，精确版本和 package-lock |
| 试验数据库 | 项目 `.local/feasibility/sqlite/2026-09-21T06-55-27.630Z/` |

完整依赖见[试验 package](../../scripts/feasibility/package.json)及[锁文件](../../scripts/feasibility/package-lock.json)。这是通过本轮构建的版本组合，不声称已完成正式应用的依赖安全或长期稳定性验收。

## 已执行的验证

1. 实际安装 Next.js、better-sqlite3 原生模块、Drizzle 和 TypeScript。
2. `npm run build` 成功；生成静态首页与动态 `/api/health`。
3. `npm run start` 以生产模式只监听 `127.0.0.1:3217`。首页 HTTP 200；健康路由 HTTP 200，实际返回 SQLite 3.53.4，确认原生模块能够在 Next 服务端加载。试验后发送 Ctrl+C 停止服务。
4. SQLite 的 WAL/外键、Drizzle 迁移及重复迁移、精确十进制文本、幂等与追加修订、固定引用、双连接读写锁、在线一致性备份、失败迁移回滚、新路径恢复校验均通过；按组合场景记录为 8 项检查。
5. 恢复检查包含 `integrity_check`、`foreign_key_check`、两条观测及一条固定笔记引用。使用合成数据，没有读取私人研究库。

机器记录见[数据库结果](environment-result.json)，复现入口见[试验说明](../../scripts/feasibility/README.md)。本轮证明基础原语可用；生产级幂等、快照、租约、迁移清单和预算恢复尚待对应任务实现。

## 本机约束

- 默认沙箱内 npm 缓存、新数据库目录和 `.next` 写入出现 EPERM；在获准执行的同一项目路径重试后成功。不能将该沙箱错误解释为 SQLite 不支持 Windows。
- CIM 系统查询被拒绝，改用 .NET 的 RuntimeInformation 和 DriveInfo 完成只读检查，没有修改系统权限。
- 本机已有 HTTPS 代理。Node 的默认 fetch 直连失败；使用 `node --use-env-proxy` 后公开接口可达。后续独立 worker 需要显式继承经用户配置的网络环境，不能假设浏览器能访问就代表后台进程能访问。
- 本轮不安装 Windows 计划任务、不做全局 npm 升级、不启动长期采集服务。数据目录和备份测试路径均位于项目内，且被 Git 忽略。

运行依据：[Next.js 安装要求](https://nextjs.org/docs/app/getting-started/installation)、[better-sqlite3 API](https://github.com/WiseLibs/better-sqlite3/blob/master/docs/api.md)。实际通过情况以上述执行结果为准。
