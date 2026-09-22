# NS-002/003 · 数据来源首轮实测

验证日：2026-09-21；公开 API 无收费 Key。原始响应存项目 `.local/feasibility/sources/`，不提交 Git。全部请求的 URL、时间、HTTP 状态、响应哈希和本地位置见[探测记录](source-probes.json)；[92 行候选绑定矩阵](p0-source-matrix.csv)覆盖共同市场、派生输入及五币核心。

矩阵的“可自动接入”表示取得了可继续开发的接口样本或计算输入，不表示已经上线采集，也不表示核心组全部达标。`7|30` 等为候选绑定族，正式配置在 NS-008 拆分、定版；每周人工耗时、部分发布截止与长期留存方式仍有待验证，不能编造成已完成记录。

## 1. 结果与数据覆盖

| 来源 | 实际结果 | 实施结论 |
| --- | --- | --- |
| CoinGecko | 五币 markets、global 成功；五币各取到365个连续UTC零点样本及1个盘中点，价格/市值/滚动量三类序列均有 | 共同行情路径可行；盘中尾点与日参考序列分开 |
| DefiLlama 稳定币 | `api.llama.fi/stablecoincharts/...` 返回404；改用 `stablecoins.llama.fi` 后三链均200 | 文档入口与实际服务路径有差异，采用实测主机并保留失败记录 |
| DefiLlama DEX | BSC/Solana 日序列成功 | 不直接把最新标签日或 `total24h` 当完整UTC日，正式适配需固定时间语义 |
| DefiLlama 链费 | Ethereum/BSC/Solana 的美元合计成功 | 未取得同区间原生费分项，不能反算后宣称完成原生费指标 |
| Coin Metrics | 修正探测参数后，BTC 成本组合请求403，明确指出 CapRealUSD 不在当前权限内 | BTC G2 尚不可用；并非证明所有其它指标也单独被拒绝 |
| Glassnode | 无凭证 LTH 请求401 | 未获得合格 LTH 数值；不视作免费自动来源 |
| Solana | finalized getSupply成功；精确总量=流通+非流通 | 可从固定时点开始积累；本轮没有7/30日历史 |
| Hyperliquid | Info成功，但只得到主市场当前上下文；历史永续量端点402；永续费用子协议成功 | 滚动量不能代替完整日平台量；父协议量费不能混同子产品 |
| ultrasound.money | supply-dashboard-analysis返回503；burn-sums成功 | 滚动销毁总量不足以得到同区间发行、执行销毁和blob销毁三项 |
| BNB 官方公告＋RPC | 36次销毁公告量与链上成功交易完全一致，区块时间已核对 | 可以采用有证据的季度人工事件路径 |
| Farside | 网页核验最近完整5交易日汇总 | ETF可走人工周核查，维护耗时及基金集合尚需固化 |

共45次记录，27次HTTP成功；包括最初直连失败、错误参数、限流及后续修正，不代表45个独立来源。探测脚本不自动重试；CoinGecko 429后经过等待仅补测失败项，随后成功。当前账户速率权益仍未知，不能从本轮成功次数推算长期额度。

## 2. 五币核心组门槛

| 标的 | 已获得的有用证据 | 尚未跨过的门槛 |
| --- | --- | --- |
| BTC | ETF最近完整周人工样本；共同量价历史 | RC+同口径MVRV或LTH中的至少另一组；当前不能达到两组 |
| ETH | 稳定币历史、USD链费合计、滚动销毁总量 | 必需G3同区间三项；G2执行/blob原生费用也未齐 |
| BNB | 稳定币历史、DEX量、已执行Auto-Burn及链证据 | G1/G3已有候选路径；人工复核耗时/分项披露与留存仍待定。G2缺原生链费，销毁比例缺季度期初供给 |
| SOL | 稳定币、DEX、finalized总供给样本 | 必需G2的范围明确原生链费；G3需7日实际跨度 |
| HYPE | 代币行情、平台永续费用子产品 | 必需G2的完整区间实际AF买入/确认销毁；G1完整日量、G3计划和供给差分亦未齐 |

这些是本轮证据结论，不将一个合计字段算成多个有效组。**五币最低覆盖尚未通过。** 指标入口与范围保持产品原定义，不用TVL、名义通胀或价格上涨代替缺失的核心证据。

## 3. 时间、单位与冷启动

- CoinGecko五币历史的365个UTC零点均覆盖2025-09-22至2026-09-21，另有当日盘中点；已检查无重复、无断日及非负数值。1/7/30/90日收益、7日波动和7日成交额比较有输入基础。**365日收益需要366个日边界点，本轮尚不足；365点回撤是不同条件。** 不用盘中尾点补第366个日样本。
- 历史 `total_volumes` 是24小时成交额样本，不能累加成周量。若以后每天01:00 UTC留存最新值，与00:00 UTC历史的连接必须满足明示容差；优先保留不同采样槽而不静默拼接。[CoinGecko Demo 定义](https://docs.coingecko.com/demo/reference/coins-id-market-chart)
- S1日参考价建议01:00 UTC更新、01:30截止，依据文档披露的00:10可用时间留缓冲；这是待冻结策略，不是已经观察到的长期SLA。其它来源的日期标签/发布延迟尚不能一次取样就确认，暂不填写虚假due_at。
- 稳定币响应同时有不同锚定币种数量、美元估值、minted和bridged字段。使用 `totalCirculatingUSD` 的明确覆盖分项，不能把不同货币的 `totalCirculating` 相加，也不能把minted和bridged再次加到已聚合总值。[数据定义](https://docs.llama.fi/analysts/data-definitions)
- Solana lamports整数超出安全整数范围。已从原始JSON无损保留字符串并用BigInt验证总量；正式实现除以10^9时继续精确运算。早期普通JSON.parse展示的值不能用于供给对账，原始响应仍完整保存。[getSupply](https://solana.com/docs/rpc/http/getsupply)
- SOL总供给和HYPE流通量尚无两端历史。7/30日差分须分别跨7/30日、同源同采样时刻；当前未安装持续任务，不承诺某天自动解锁。

## 4. 专属语义核验

### BNB

官方36次Auto-Burn报告为1,615,827.795 BNB。RPC确认同一交易链ID=56、成功、转至dead地址，value精确相等；区块执行时间为2026-07-15 08:06:26 UTC，公告写作时间与执行时间分别保留。未披露额外调整不自动记零。季度期初供给未取得，销毁比例留空。[官方公告](https://www.bnbchain.org/en/blog/36th-bnb-burn)

### BTC

已核验2026-09-14至18五个交易日，汇总按来源公布值合计6.1百万USD；单位转换和日数据见[人工样本](manual-samples.json)。只保存少量核验事实及来源链接，没有建立网页爬虫或复制整份站点。RC权限错误和LTH认证错误有真实HTTP记录，人工替代数据尚未取到。[ETF来源](https://farside.co.uk/bitcoin-etf-flow-all-data/)、[Coin Metrics Community](https://gitbook-docs.coinmetrics.io/packages/coin-metrics-community-data)

### ETH / SOL

核对了DefiLlama官方开源费用适配器：其内部原生数据及分项计算存在，但本轮公开summary响应只取得USD合计；内部索引/Dune/Allium访问不等于本产品可免费使用。SOL源码采用交易表费用及基础费估算，投票/失败交易覆盖与分项方法必须进一步固定。ETH滚动烧毁量也不能充当完整UTC日三分项。[ETH适配器](https://github.com/DefiLlama/dimension-adapters/blob/master/fees/ethereum/index.ts)、[SOL适配器](https://github.com/DefiLlama/dimension-adapters/blob/master/fees/solana.ts)

### HYPE

父级费用响应含HLP、Perps和Spot，已进一步探测 `hyperliquid-perps`。供应商的HoldersRevenue存在按费用分配比例生成的路径，不能拿这个“用于回购”的数直接当实际AF成交或确认销毁。本轮未取得完整区间实际买入/销毁、完整供给计划。官方机制说明只证明机制，不证明数值历史已取得。[永续适配器](https://github.com/DefiLlama/dimension-adapters/blob/master/dexs/hyperliquid-perp/index.ts)、[官方费用说明](https://hyperliquid.gitbook.io/hyperliquid-docs/trading/fees)

## 5. 留存、成本与下一轮

本轮仅使用公开接口、官方/原始来源网页及本地临时归档，不购买订阅。CoinGecko API条款与Demo范围已查阅；正式长期保存、研究证据导出和账户额度仍需明确。DefiLlama公开API入口与站点条款应同时记录，不能从“接口200”推断拥有任意再分发权限。原始响应目前不进入可提交的公共夹具；Git中保留请求元数据、哈希和少量核验结果。[CoinGecko API条款](https://www.coingecko.com/en/api_terms)、[DefiLlama条款](https://defillama.com/terms)

下一轮优先处理五项：BTC第二组；ETH完整周三分项；SOL完整日/周原生费；HYPE完整周实际AF记录；自动数据的发布日历和长期留存边界。按用户 2026-09-21 确认的原则，先寻找并验证替代数据源，再对仍失败的指标核验可直接查看数据的公开页面。每项设明确样本目标与探索时限，保留候选、结果、失败原因；未尝试替代来源的项目继续标记待验证，不能把本轮 401/402/403/503 等结果视为所有来源均不可用。

替代失败后的页面入口在工作台对应指标处展示，不以接口文档链接代替数据页面，不要求用户先人工抄数。当前矩阵的 source URL 是探测/资料出处，尚未逐项核验为页面跳转目标；本次规则更新也不代表替代源或页面已验证。已有数值验证结果保持不变。需要人工维护的项目另记录真实操作耗时，不能由代理运行时长推算每周成本；维持零付费数据目标。
