# 2026-09-22 · 三站数据整合与最新观察台

后续交付：本记录中的 schema v1 为首次观察台状态；同日已增量实现 schema v2、所选观测固定快照和最小笔记版本，见[研究笔记交付](../validation/research-journal.md)。下文首次接入范围与原验证边界保留。

用户希望打开 Northstar 就能看到经筛选的 CoinMarketCap、CoinGlass、DefiLlama 最新数据，并结合其他来源；确认免费优先，行情约 5 分钟、链上按来源更新，受限功能展示缺口与原站入口。

## 本轮范围调整

提前交付五币最新观察台，把部分原 P1b 杠杆数据提升到当前开发范围。首页新增行情、合约风险、链上数据三个视图，保留三项主导航。原五币核心组、M1、模型研究和 P0 验收要求仍保留；本轮数据不能代替 ETH 发行销毁、SOL 原生费分项或 HYPE 实际 AF 买入。

当前范围是五币筛选数据，不等于三个站点的全部功能，也不宣称完成 P1a 全市场雷达。最新快照与日频研究序列分开；供应商直接报告的 7d 涨跌不能当作 Northstar 已实现可复算收益。

## 来源、频率与实测

| 来源 | 当前实现 | 刷新策略 | 边界 |
| --- | --- | --- | --- |
| CoinMarketCap | 五币价格、24h/7d 涨跌、市值、24h 量、供给；市场总市值、BTC/ETH 占比与成交额；恐惧贪婪适配器 | 行情/市场背景 5 分钟，情绪 1 小时 | 公开接口实测成功；随后遇到 429，正式工作台后来成功取得行情与背景；情绪在本轮正式采集仍退避中 |
| CoinGlass | 全市场持仓与多空清算适配器、五币原站入口、权限状态 | 有合格 Key 时 5 分钟；无 Key 每小时检查配置 | 未配置 Key；真实 API 返回业务码 401。聚合接口需 Standard 或以上，不能将网页可见等同 API 免费 |
| DefiLlama | ETH/BNB/SOL/HYPE 链 TVL 与美元锚定稳定币；ETH/BNB/SOL DEX 日量；四币链/协议日费用 | 每小时检查，选择最近已结束 UTC 日 | 15 个筛选绑定成功；USD 费用不替代原生分项，Hyperliquid Perps 费用不代表 AF 实购；稳定币只计 peggedUSD |
| Hyperliquid | 五币该场所主永续持仓、当前小时资金费率、滚动成交额 | 5 分钟 | 15 项实测成功；与 CoinGlass 全市场聚合分列，持仓美元值按 openInterest × markPx 精确计算 |
| CoinGecko | 五币备用行情 | 5 分钟检查是否需要；CMC 五币七项行情字段均有效时不发起请求，任一字段缺失或过期则到期尝试备用 | 35 项实测成功；主体整行同源，缺项的其他来源值单列为补充，不静默拼接统计序列；[策略修复验证](../validation/market-fallback.md) |

来源文档：[CMC Keyless API](https://coinmarketcap.com/api/documentation/pro-api-reference/keyless-public-api)、[CMC 行情](https://coinmarketcap.com/api/documentation/pro-api-reference/cryptocurrency)、[CoinGlass 聚合接口与套餐](https://docs.coinglass.com/reference/coins-markets)、[DefiLlama 官方 API 目录](https://github.com/DefiLlama/api-docs/blob/main/llms.txt)、[Hyperliquid 官方上下文接口](https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/info-endpoint/perpetuals)。本轮逐币核验 CoinGlass 公开页面；费用链接指向对应链页或 Hyperliquid Perps 协议页，避免把应用费用榜当作链费。

## 打开和更新行为

应用启动后拉起独立 Node worker，消费 SQLite 中的到期任务；网页只读缓存和登记刷新请求，不在页面响应后执行未持久化采集。首次使用显示空状态，数据陆续到达；后续先显示缓存。网页每 10 秒读取本地缓存、每 5 分钟检查更新，隐藏后暂停页面轮询；后台仍按来源节奏运行。

每个来源失败独立退避；429 会延后同源其他任务，尊重 Retry-After（至少 5 分钟、最多 6 小时）。不因重复点击刷新重置到期时间。60 秒租约防重复领取，过期可接管，旧 owner 不能提交；单次请求最多 15 秒、响应上限 8 MiB。应用退出触发 IPC 断开，worker 退出；下次启动补做最新快照，不伪造停机时的及时到达或历史样本。

## 存储与验收边界

`northstar.sqlite` schema v1 保存 feed_sources、feed_bindings、feed_jobs、feed_observations、feed_runs、feed_refresh_requests 和内部快照原语。数字从 JSON 原始数值文本读取并以十进制文本保存；观测追加修订，重复同值去重，旧时间与旧修订不被覆盖。绑定语义改变必须升级版本；纯展示标签和失效链接允许修正。旧研究快照内容保持原样。

此为筛选行情与链上数据存储，不是文档 03 全部研究实体已实现。只保存选取数值和整份响应哈希，不归档上游全部原始正文；完整证据留存、维度注册、数据权限与备份策略仍须在 NS-008–011/030 完成。没有导入 A 阶段历史样本来制造覆盖，未开通付费订阅、真实模型或 Windows 计划任务。

## 继续整合的顺序

1. 完成日频历史回填、标准图表和 CSV 导出，将当前行情与完整窗口研究分别展示；补齐核心数据组。
2. 扩展 DefiLlama 协议费用/收入、历史稳定币与 DEX 对照；桥资金流、解锁和收益率逐项验证公开权限与语义，不以 TVL 替代收益。
3. 扩展免费衍生品场所覆盖及可比资金费率/持仓历史。CoinGlass ETF、账户多空比、清算热力图按实际权限接入；无权限保留原站入口。
4. 接入市场分类、涨跌榜与板块聚合，按 P1a 的受控观察池和冷启动条件验收。
5. 将可追溯快照接入笔记和模型研究，再完成预算、引用评测与 14 日观察。

原 32–52 人日是此前 P0 的暂定基线；新增近实时观察范围尚未实测估工，不把本轮代理执行时间折算成人日，也不承诺仍在原工期内覆盖三个站点全部功能。
