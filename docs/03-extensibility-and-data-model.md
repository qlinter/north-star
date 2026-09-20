# 03 · 扩展与数据模型

版本：v0.6 · 日期：2026-09-20 · 本文为逻辑设计，不是已部署数据库

## 1. 设计原则

标的、被研究的实体和指标要分开。例如，HYPE 的价格属于代币，Hyperliquid 的交易额属于协议，HyperEVM 的 TVL 属于网络。它们可以出现在同一标的研究页面，却不能共用一个含糊的实体标识。

同理，ETH 与某个 L2、BNB 与 BSC、跨链包装代币与原生代币都应建立明确关系。显示名称和 symbol 可变，稳定 ID 不随名称变化；同名代币不能自动合并。

## 2. 逻辑实体

| 实体 | 关键字段 | 用途 |
| --- | --- | --- |
| `Asset` 标的 | `asset_id, symbol, name, type, tags, status, created_at` | 管理关注范围；归档保留历史 |
| `Subject` 研究对象 | `subject_id, kind, network_namespace, chain_id, native_or_contract, external_ids` | 表达 token / chain / protocol / market / basket；原生资产不伪造合约地址 |
| `AssetSubjectRelation` | `asset_id, subject_id, relation_type, valid_from, valid_to` | 将标的与原生网络、协议及生态关系绑定 |
| `MetricDefinition` 指标定义 | `metric_id, version, description, unit, value_type, aggregation, formula, dimensions, applicability, effective_from` | 统一语义和计算规则；版本不可覆盖 |
| `TrackingBinding` 跟踪绑定 | `binding_id, asset_id, subject_id, metric_id, metric_version, dimension_filter, source_policy_id, cadence, delivery_priority, research_importance, display_tier, enabled, display_order` | 决定某个标的跟踪哪一条序列 |
| `DataSource` | `source_id, source_type, documentation_url, access_tier, terms_checked_at, adapter_version` | API、RPC、人工、导入均为来源 |
| `SourcePolicy` | `policy_id, primary_source, fallbacks, compatibility_rules, selection_version` | 决定首选与替代；不能静默换口径 |
| `Observation` 观测 | 下文列明 | 保存实际数值、来源和质量，不与指标定义混在一起 |
| `ResearchNote` | `note_id, asset_ids, type, text, evidence_refs, thesis_version, created_at, next_review_at` | 保存事实、解释、假设、结论和复盘 |
| `Event` | `event_id, subjects, category, event_time, published_at, status, evidence_refs` | 区分计划、确认、执行与取消 |
| `AlertRule / AlertInstance` | 规则版本、绑定 ID、窗口、条件、触发观测、处理状态 | 可回溯提醒依据 |
| `IngestionRun` | `run_id, source_id, started_at, finished_at, requested_period, status, errors, request_count` | 判断运行失败和数据没有发布的区别 |

第一阶段可用少量关系表和 JSON 字段承载上述逻辑，不要求每个概念对应独立服务。

## 3. 观测数据契约

每条观测至少携带：

| 字段 | 约束 |
| --- | --- |
| `observation_id` | 全局唯一，研究笔记可直接引用 |
| `subject_id, metric_id, metric_version` | 必须已注册并满足适用范围 |
| `dimensions` | 如 fee_component、market_set、product；键和值经定义校验 |
| `period_start, period_end, observed_at` | 区间采用左闭右开；快照单独存观测时间 |
| `source_published_at, fetched_at` | 区分供应商发布时间与系统抓取时间；未知发布时间允许空 |
| `value, unit` | 数值使用定点小数或精确字符串；比例以 1=100% 保存，收益可为负或超过 1，只有份额等指标约束在 [0,1] |
| `source_id, source_record_id, source_revision` | 可定位源记录；修订号由来源提供或本地管理 |
| `status` | 原始内在质量为 `valid / partial / missing / not_applicable / disputed`；`stale` 由视图按查询时点、窗口末端及发布日历派生 |
| `provenance` | 请求参数、原始响应摘要或存档路径、内容哈希、适配器版本、证据 URL |
| `input_observation_ids` | 派生指标引用输入版本，便于重算和回放 |
| `revision, supersedes_id, available_at` | 新修订追加写入；`available_at` 表示本系统首次可用时间 |

同一“对象 + 指标版本 + 标准化维度 + 区间/快照时间 + 来源 + 源修订”导入必须幂等。不同来源并存，通过首选策略产生展示值，不以最后写入的数据自动覆盖。

来源不可得时新增运行错误或缺失状态，不能复制昨天的数值成为今天的有效观测。界面可显示旧值，但必须同时展示旧时间与 stale 状态。

日频计算使用完整 UTC 日。日末存量只取边界前、允许时差内的最近合格观测；超过容差视为缺失。定义必须给出容差，初始行情日参考价容差建议 1 小时，是否可用由试接入确认。

## 4. 指标注册示例

以下 YAML 只展示配置结构，不是已验证 API 映射。

```yaml
metric:
  metric_id: chain.stablecoin_supply_usd
  version: 1
  name: 链上稳定币美元存量
  subject_kinds: [chain]
  value_type: decimal
  unit: USD
  aggregation: end_of_period
  dimensions: [stablecoin_set, bridge_policy]
  cadence: daily
  freshness_limit_hours: 48
  missing_policy: null
  comparability_group: chain_stablecoins_v1
  formula: source_reported_snapshot
  research_layers: [long_term, short_term]
  evidence_family: chain_capital_base

binding:
  binding_id: sol-stablecoins-v1
  asset_id: asset:sol
  subject_id: chain:solana:mainnet
  metric_id: chain.stablecoin_supply_usd
  metric_version: 1
  dimension_filter:
    stablecoin_set: provider_covered
    bridge_policy: provider_documented
  source_policy_id: stablecoins-primary-v1
  delivery_priority: P0
  research_importance: core
  display_tier: core_detail
  cadence: daily
  enabled: true
  display_order: 10
```

`provider_covered` 仍须在每次观测关联覆盖集合或供应商方法版本。若集合显著变化，需要范围变更事件，不能将其自动解释为资金增长。

## 5. 首批对象关系

| 标的 ID | 主要对象 | 扩展对象及注意事项 |
| --- | --- | --- |
| `asset:btc` | `token:btc`、`chain:bitcoin:mainnet` | ETF 基金集合独立注册；基金份额不是 BTC 链数据 |
| `asset:eth` | `token:eth`、`chain:ethereum:mainnet` | L2 逐条注册；生态汇总必须定义去重方式 |
| `asset:bnb` | `token:bnb`、`chain:bsc:mainnet` | opBNB 单独注册；Binance 业务为事件或外部对象 |
| `asset:sol` | `token:sol`、`chain:solana:mainnet` | 单独记录验证者、应用或 MEV 服务覆盖集合 |
| `asset:hype` | `token:hype`、`protocol:hyperliquid`、`chain:hypercore:mainnet`、`chain:hyperevm:mainnet` | 两个执行环境使用不同研究范围，不意味着两套独立 HYPE 总供给 |

这些是 Northstar 内部 ID。链 ID、供应商 ID 和代币地址另存并核验；不得从 symbol 推测地址。

## 6. 如何新增标的

1. 建立 Asset 与真实 Subject，核实网络、原生/合约身份和外部 ID。
2. 选择类型模板：货币资产、智能合约平台、应用协议或自定义。
3. 绑定共同市场与短期 P0 指标，默认关闭不适用项，例如没有有效最大供给时的 FDV。
4. 选择三组最能检验长期逻辑的核心指标，登记短期观察和风险缺口，分别设置研究重要性、交付顺序、来源与展示层级。
5. 补齐研究逻辑、反证条件、事件、复盘日期。
6. 验证一段历史和一个当日样本，启用跟踪。

新增一个已有来源覆盖的第六标的，应只改注册和绑定配置。需要新类型来源时才增加适配器；仅因为新增标的不应新建数据库列或复制整页。

## 7. 如何新增指标

1. 先写研究问题，明确它会影响哪一个判断。
2. 定义单位、分子分母、统计范围、时间窗口、缺失政策与限制。
3. 检查能否复用现有指标并新增绑定；新语义才建立新 ID。
4. 确定来源或派生依赖，登记许可、成本、历史起点和刷新频率。
5. 核验样本，绑定标的，以普通图表或事件卡呈现。

派生公式使用有限运算集合，不允许配置直接执行任意代码。依赖关系必须检测循环；输入的单位、时点、版本不兼容时拒绝计算。

示例：新增 `valuation.capture_multiple_30d`，定义为流通市值 / 最近 30 日可核实价值捕获金额的简单年化值。只绑定具有明确捕获定义的标的；分母不完整或 ≤0 时返回不适用，并显示分母构成，不能自动套到五个标的。

## 8. 如何应对口径变更

更改文字或展示顺序不影响数值时，可只修订元数据。更改公式、分母、费用归属、链范围或集合去重方法时，发布新指标版本，并记录生效日期。

例如某链费用分配规则更新，旧时期继续使用旧规则，新时期按激活区块使用新规则。供应商修正历史则生成新观测修订。图表在断点处标记；跨断点增长率默认不算，只有明确兼容或完成同口径回算才允许比较。

需要两种查询：当前最佳数据，以及“截至某个研究时点当时已知的数据”。后者按 `available_at` 过滤且固定修订版本，避免未来修订进入过去判断。

## 9. 建议的轻量架构

```mermaid
flowchart LR
    A[标的与指标配置] --> B[日频调度器]
    C[API / RPC / 人工 / CSV] --> D[来源适配器]
    B --> D
    D --> E[原始数据留存]
    E --> F[校验与标准化]
    F --> G[观测存储]
    G --> H[派生指标与提醒]
    G --> I[研究界面与导出]
    H --> I
    J[研究记录与证据] --> I
    G --> K[固定图表快照与只读研究工具]
    J --> K
    K --> L[供应商适配器与 LLM]
    L --> M[引用校验与研究回答]
    M --> I
```

建议首版使用单体应用、单个日频任务、关系型本地存储和文件备份。开发评估采用 TypeScript + Next.js、SQLite + Drizzle、ECharts 作为默认技术基线，具体版本和驱动在环境试验后锁定，详见[开发步骤](09-development-plan.md)。需要持续在线或多设备写入时再评估 PostgreSQL 与部署方案。

密钥留在本地环境配置，浏览器和导出不包含密钥。每日备份结构化数据与研究记录，原始响应按容量策略保留；数据模型、指标定义和原始证据应能一起迁移。

## 10. 图表与 LLM 的扩展对象

新增 `DatasetSnapshot` 固定图表查询、观测修订和口径版本；新增 `ResearchSession / EvidenceBundle / AssistantRun / AssistantAnswer / UsageRecord` 保存会话范围、证据、模型运行、答案与费用。具体字段见[LLM 设计](08-llm-research-assistant.md)。

图表查询和助手工具复用同一数据服务，所有比较与数值计算在应用侧执行。LLM 适配器只处理模型协议；不绑定任何资产或指标的特殊逻辑。新增供应商不更改数据模型和图表，新增指标也不要求重写模型适配器。

备份范围同步包含快照、引用与研究运行记录，但排除 Key。保存对话和使用量不等于自动将全部私人笔记发送给模型；每次运行使用明确的上下文范围。

## 11. 研究分层、计算与视图契约（v0.4）

在既有注册、快照和笔记模型中增加以下元数据即可，不增加独立分析微服务。

| 对象 | 字段/约束 | 用途 |
| --- | --- | --- |
| MetricDefinition | `research_layers[], research_question, evidence_family, limitations` | 同一指标可服务长期和短期；证据族说明重叠关系，不自动当独立验证 |
| TrackingBinding | `core_group_id, delivery_priority, research_importance, display_tier, acquisition_status` | 按组核算覆盖；交付、研究价值、可得性与展示分开 |
| 计算定义 | `statistic_id, formula_version, window, calendar, min_samples, alignment_tolerance, baseline_policy` | 区分交易日/自然日、滚动快照/完整日、连续样本及基准是否排除本期 |
| DatasetSnapshot | `research_as_of, long_window, short_window, per_series_data_through, coverage, statistic_refs` | 同一研究截止时点保留各序列真实日期；不前填来制造同步 |
| ResearchNote | `long_term_facts, short_term_facts, synthesis, counter_evidence, evidence_gaps, review_questions` | 明确事实与解释；对照结论必须引用各自窗口 |
| 默认视图配置 | `asset_id, overview_long_binding, overview_short_statistic, detail_cards, chart_bindings, version` | 总览固定重点、详情三卡两图；新增指标不增加默认信息密度 |

P0 的视图配置可用版本化 JSON 文件，用户保存任意自定义分析视图放 P1。当前会话保留页签、筛选与展开状态，不需要新建复杂布局系统。

计算输入固定观测修订与方法版本，派生统计产生可引用 ID。同一原始观测可以进入多种窗口，不能因此增加独立证据数量。价格重估导致的 USD 变化与原生数量变化分别展示，缺少分解输入时保留解释限制。

新建指标或标的必须遵循[统一研究框架](11-research-framework.md)；定义语义、供应范围或实体方法变化需新版本，不以显示配置覆盖历史方法。源记录的内在质量与查询时推导的新鲜度分开保存。

## 12. 四币组与供给定义的扩展（v0.5）

核心组 ID 绑定资产及配置版本，例如 `asset:sol:g2@v2`；本轮尚无运行数据库，按新配置直接建种子。未来重新分组仅修订展示/覆盖配置，不改变底层指标 ID；公式或供给语义变化才升级指标版本。

新增供给差分通过已有 `token.supply` 观测计算，`kind=total/circulating` 分开。存量差分只需合格两端，流量合计必须完整区间，计算服务不可复用错误的缺口规则。

HYPE 供给计划在 Event 中保存 `scheduled_time, native_amount, allocation_category, evidence_status, coverage_set, published_at`；只能使用研究时点已发布版本。未来计划与已执行观测分开，部分计划不默认代表全部供给日历。计划分类、转移与流通界定同时保留，避免重复计入释放。

ETH 费用绑定细分 execution_base/execution_priority/blob；供应商只给执行费合计时保留原合计及覆盖，不猜拆分。SOL 记录是否包括 vote/failed/tips。费用与销毁之间用输入引用/证据族表示包含关系，不能通过新增指标制造独立证据。

## 13. 长期积累与市场雷达的数据边界（v0.6）

P0 澄清：已引用的指标版本、输入观测修订、派生公式、笔记/事件版本和可合法保存的证据元数据随研究记录保留。原始重复响应可按容量策略清理，但不能留下无法重建的已保存研究快照。来源材料保存方式受许可约束，至少保留 URL、标题、发布/获取时间、必要摘要及内容哈希（如可得）。

历史序列的旧输入不会仅因距今超过 48h 就失效；其内在质量、区间完整性与最新窗口末端是否及时分别判断。今天首次导入的历史记录，`available_at` 仍为今天；“系统当时已知”回放不能伪造为当年已经拥有数据。按原发布/修订信息做历史重建时单独标明方法。

P1a 增加轻量对象，可用关系表加 JSON 实现：

| 对象 | 最小字段 | 约束 |
| --- | --- | --- |
| Universe / Membership | pool_id、version、asset_id、effective_from/to、inclusion_reason、exception | 核心/观察/待核验分开；历史成员不覆盖 |
| Sector / Assignment | sector_id、version、asset_id、primary、theme_tags、effective_from/to | 主板块唯一，主题可多选；生效版本入快照 |
| RadarScan | scan_id、scheduled_at、as_of、pool_version、sector_version、rule_version、coverage、snapshot_id | 一次扫描固定全部输入；失败/部分扫描不冒充无热点 |
| Topic / Occurrence | topic_id、subjects、rule_id、direction、first/last_seen、valid_trigger_days、state、evidence_refs | 合并多规则/转载，状态和数据质量独立 |
| SourceItem / EventLink | 原始链接、标题、published_at、event_at、first_seen、核验状态、转载来源链、related_topics | 事件与统计共现不自动作为因果；未知标题/日期不可由模型补造 |

P1a 的池扩容不为每个对象建完整三组基本面，复用浅层市场绑定。所有池/分类/规则和事件修订参与固定快照；升级核心跟踪由用户操作并补齐研究档案。P1b 资料库可在 SourceItem 上扩展，先保持与既有笔记的链接关系。
