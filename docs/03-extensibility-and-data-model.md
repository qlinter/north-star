# 03 · 数据模型与扩展契约

版本：v0.11 · 日期：2026-09-22 · 已落地 feed 库、所选观测固定快照与最小笔记版本，完整研究实体尚未完成

> 2026-09-22：已实现 feed 来源/绑定、观测修订、任务，以及 schema v2 所选观测固定快照、笔记追加版本和引用校验。当前研究快照并非下文完整双窗口数据集；定义固定于保存时，单列定义保存时间，不重建历史配置。完整 P0 注册、关联快照、事件与假设实体及证据归档仍待完成。边界见[研究笔记交付](validation/research-journal.md)。

B 阶段在 `src/shared/contracts/` 实现精确数值、时间/维度、观测、适配器、来源尝试/公开页面、幂等写请求、笔记/事件及健康状态的 Zod 基础契约。C 阶段本轮新增 `journal.ts` 契约和 `/api/datasets`、`/api/research/notes` 实现。`src/config/assets.ts` 仍为页面展示配置；本文其余逻辑设计不代表已全部落库。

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
| `TrackingBinding` 跟踪绑定 | `binding_id, asset_id, subject_id, metric_id, metric_version, dimension_filter, source_policy_id, cadence, core_group_id, delivery_priority, research_importance, display_tier, acquisition_status, enabled, display_order` | 决定某个标的跟踪哪一条序列 |
| `DataSource` | `source_id, source_type, documentation_url, access_tier, terms_checked_at, adapter_version` | API、RPC、人工、导入均为来源 |
| `SourcePolicy` | `policy_id, primary_source, fallbacks, compatibility_rules, selection_version` | 决定首选与替代；不能静默换口径 |
| `SourceAttempt` 来源验证记录 | `attempt_id, binding_id, source_id, candidate_url, checked_at, outcome, reason, evidence_ref` | 记录主源及替代源的实际验证；失败不等于无替代来源 |
| `ExternalDataLink` 公开页面入口 | `link_id, binding_id, source_name, page_url, scope, access_requirement, checked_at, check_status` | 对应指标的可访问研究页面，独立于数值观测；不复用 documentation_url 冒充数据页 |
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
| `dimensions` | 如 component、market_set、product；键和值经定义校验，适配器将来源字段映射到注册键 |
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

缺口按[来源规则](04-data-sources-and-quality.md)先验证替代源，再提供公开页面入口。绑定查询同时返回 `alternative_search_status`（pending / investigating / usable / no_qualified_source_in_round）、缺口原因与 `external_links`；这些属于接入/展示元数据，不改变 Observation 的质量状态。链接检查成功仅表示页面入口有效，不能生成数值、触发统计或补足核心覆盖。替代源可用后版本化切换策略，旧值与旧引用保留来源；外链可继续作为查看原始来源入口。

日频计算使用完整 UTC 日。日末存量只取边界前、允许时差内的最近合格观测；超过容差视为缺失。定义必须给出容差，初始行情日参考价容差建议 1 小时，是否可用由试接入确认。

已引用的指标版本、输入观测修订、派生公式、笔记/事件版本和可合法保存的证据元数据随研究记录保留。原始重复响应可按容量策略清理，但不能留下无法重建的已保存研究快照。来源材料保存方式受许可约束，至少保留 URL、标题、发布/获取时间、必要摘要及内容哈希（如可得）。

历史序列的旧输入不会仅因距今超过 48h 就失效；其内在质量、区间完整性与最新窗口末端是否及时分别判断。今天首次导入的历史记录，`available_at` 仍为今天；“系统当时已知”回放不能伪造为当年已经拥有数据。按原发布/修订信息做历史重建时单独标明方法。

### 绑定、维度与有效样本

`TrackingBinding` 增加不可覆盖的 `version, effective_from/to, schedule_policy_id`；快照固定绑定、来源选择和调度策略版本。启停或自动转人工只对后续计划生效，旧观测、已到期任务及覆盖分母仍能回溯。

每个指标注册完整维度 schema、允许值、默认值、计价资产和可聚合维度。费用统一使用 `component`，供给使用 `kind`，行情时间基础使用 `basis`；来源别名在适配器转换。未知维度拒绝入库，省略项只能取注册默认值。仅排序键形成幂等键，不把不同范围或费用合计自动合并。展示名称、USD 与原生数量不能替代单位/资产身份。

原始记录无效或未取得时，记录运行缺口；空值不进入有效样本集。适配器用 `upsert_revision / unchanged / unavailable / rejected` 等明确结果描述本次处理，附请求区间、源时间、覆盖和证据。`unchanged` 仅表示对应源记录未修订，不能据此确认下一期已更新。跨源兼容性在 SourcePolicy 登记，首次切换须有核验记录。

## 4. 研究、视图与供给契约

研究元数据随定义和快照存储，不增加独立分析服务。

| 对象 | 字段/约束 | 用途 |
| --- | --- | --- |
| MetricDefinition | `research_layers[], research_question, evidence_family, limitations` | 同一指标可服务长期和短期；证据族说明重叠关系，不自动当独立验证 |
| 计算定义 | `statistic_id, formula_version, window, calendar, min_samples, alignment_tolerance, baseline_policy` | 区分交易日/自然日、滚动快照/完整日、连续样本及基准是否排除本期 |
| DatasetSnapshot | `snapshot_id, query_spec, observation_revisions, definition_versions, created_at, research_as_of, long_window, short_window, per_series_data_through, coverage, statistic_refs` | 同一研究截止时点保留各序列真实日期；不前填来制造同步 |
| ResearchNote | `long_term_facts, short_term_facts, synthesis, counter_evidence, evidence_gaps, review_questions` | 明确事实与解释；对照结论必须引用各自窗口 |
| 默认视图配置 | `asset_id, overview_long_binding, overview_short_statistic, detail_cards, chart_bindings, version` | 总览固定重点、详情三卡两图；新增指标不增加默认信息密度 |

P0 的视图配置可用版本化 JSON 文件，用户保存任意自定义分析视图放 P1b。当前会话保留页签、筛选与展开状态，不需要新建复杂布局系统。

计算输入固定观测修订与方法版本，派生统计产生可引用 ID。同一原始观测可以进入多种窗口，不能因此增加独立证据数量。价格重估导致的 USD 变化与原生数量变化分别展示，缺少分解输入时保留解释限制。

### 固定快照与追问扩展

`query_spec` 明确 `data_as_of`（可知数据截止点）、`window_end`（统计区间末端）及 `query_mode=current/as_known`，不能用一个日期同时表示三者。快照的 research_as_of 与 data_as_of 是同一截止点，既有 API 的 as_of 参数统一映射到它；current 在请求开始解析为确定时点。每条派生结果固定 `result_id, formula_version, input_refs, window, value, unit, quality, calculated_at`；输入与方法版本可回放。计算发生时间不冒充原数据当时已知时间。

快照在一致的数据库读视图中选定输入，保存查询、绑定/来源策略版本、观测/派生结果引用与内容哈希；以后用 snapshot_id 读取时不重选最新值。历史快照保留生成时的质量判断，当前页面可另提示“已有修订”，不改写旧判断。

助手新增指标或比较对象时，在用户已允许范围内创建关联快照，记录 `parent_snapshot_id`，沿用原 data_as_of；复用序列必须引用原版本。后来才补录的数据不可加入旧时点证据。用户主动更新到最新数据时开启新运行及快照，并明确新旧范围。任何工具结果都携带自己的快照及证据 ID，不能只返回一组裸数值。

### 假设与事件版本

研究笔记追加 `note_revision, available_at`，假设可先作为笔记中的结构化 `hypotheses[]`：稳定 hypothesis_id、表述、观察窗口、生命周期、支持/反对引用、复盘判断及 next_review_at。生命周期与某次复盘的“增强/削弱”分开；草稿只有用户保存后才更新正式版本。

Event 追加 `revision, supersedes_id, available_at`；证据引用固定事件版本，计划修改、取消或转为已执行不覆盖旧状态。资料的 published_at 与本系统 available_at 分别保存；计划发生日在未来是合法事件，不等于该计划在任意过去时点已知。

### 核心组与供给组成

核心组 ID 绑定资产及配置版本，例如 `asset:sol:g2@v2`；尚无运行数据库，按当前配置建立种子。未来重新分组仅修订展示/覆盖配置，不改变底层指标 ID；公式或供给语义变化才升级指标版本。

新增供给差分通过已有 `token.supply` 观测计算，`kind=total/circulating` 分开。存量差分只需合格两端，流量合计必须完整区间，计算服务不可复用错误的缺口规则。

HYPE 供给计划在 Event 中保存 `scheduled_time, native_amount, allocation_category, evidence_status, coverage_set, published_at`；只能使用研究时点已发布版本。未来计划与已执行观测分开，部分计划不默认代表全部供给日历。计划分类、转移与流通界定同时保留，避免重复计入释放。

ETH 费用绑定细分 execution_base/execution_priority/blob；供应商只给执行费合计时保留原合计及覆盖，不猜拆分。SOL 记录是否包括 vote/failed/tips。费用与销毁之间用输入引用/证据族表示包含关系，不能通过新增指标制造独立证据。

## 5. 指标注册示例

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

## 6. 首批对象关系

| 标的 ID | 主要对象 | 扩展对象及注意事项 |
| --- | --- | --- |
| `asset:btc` | `token:btc`、`chain:bitcoin:mainnet` | ETF 基金集合独立注册；基金份额不是 BTC 链数据 |
| `asset:eth` | `token:eth`、`chain:ethereum:mainnet` | L2 逐条注册；生态汇总必须定义去重方式 |
| `asset:bnb` | `token:bnb`、`chain:bsc:mainnet` | opBNB 单独注册；Binance 业务为事件或外部对象 |
| `asset:sol` | `token:sol`、`chain:solana:mainnet` | 单独记录验证者、应用或 MEV 服务覆盖集合 |
| `asset:hype` | `token:hype`、`protocol:hyperliquid`、`chain:hypercore:mainnet`、`chain:hyperevm:mainnet` | 两个执行环境使用不同研究范围，不意味着两套独立 HYPE 总供给 |

这些是 Northstar 内部 ID。链 ID、供应商 ID 和代币地址另存并核验；不得从 symbol 推测地址。

## 7. 新增标的与指标

### 新增标的

1. 建立 Asset 与真实 Subject，核实网络、原生/合约身份和外部 ID。
2. 选择类型模板：货币资产、智能合约平台、应用协议或自定义。
3. 绑定共同市场与短期 P0 指标，默认关闭不适用项，例如没有有效最大供给时的 FDV。
4. 选择三组最能检验长期逻辑的核心指标，登记短期观察和风险缺口，分别设置研究重要性、交付顺序、来源与展示层级。
5. 补齐研究逻辑、反证条件、事件、复盘日期。
6. 验证一段历史和一个当日样本，启用跟踪。

新增一个已有来源覆盖的第六标的，应只改注册和绑定配置。需要新类型来源时才增加适配器；仅因为新增标的不应新建数据库列或复制整页。

### 新增指标

1. 先写研究问题，明确它会影响哪一个判断。
2. 定义单位、分子分母、统计范围、时间窗口、缺失政策与限制。
3. 检查能否复用现有指标并新增绑定；新语义才建立新 ID。
4. 确定来源或派生依赖，登记许可、成本、历史起点和刷新频率。
5. 核验样本，绑定标的，以普通图表或事件卡呈现。

派生公式使用有限运算集合，不允许配置直接执行任意代码。依赖关系必须检测循环；输入的单位、时点、版本不兼容时拒绝计算。

示例：新增 `valuation.capture_multiple_30d`，定义为流通市值 / 最近 30 日可核实价值捕获金额的简单年化值。只绑定具有明确捕获定义的标的；分母不完整或 ≤0 时返回不适用，并显示分母构成，不能自动套到五个标的。

### 指标治理

每个候选指标必须说明：研究问题、经济含义、定义、来源、频率、历史、成本、局限、与现有证据的重叠，以及适合的图形。不能仅因接口容易取得就升为核心，也不能仅因流行就加入首页。

四类字段分别维护，禁止用一个“优先级”混装：

| 维度 | 可选值 | 用途 |
| --- | --- | --- |
| 研究重要性 | 核心 / 支持 / 探索 | 是否直接检验长期逻辑或重要短期问题 |
| 交付优先级 | P0 / P1a / P1b | 何时实现 |
| 数据可得性 | 自动候选 / 自动已验证 / 人工 / 暂不可用 | 如何维持更新；保存证据与维护工作量 |
| 展示层级 | 摘要 / 核心详情 / 扩展详情 | 页面出现位置；核心指标也不必全部挤入首页 |

新增指标先进入探索区，核验样本和解释价值后再提升。每月复核是否持续使用、是否与其它指标重复、是否可维护；归档时保留历史和旧笔记引用。缺少高价值指标时先暴露缺口和获取路径，不以弱替代指标填满页面。

历史分位数、阈值和异常规则必须登记基准窗口、最小样本、计算版本；本期样本不进入其自身比较基准。历史关系仅供探索，不称为已验证预测能力。若未来研究预测价值，需要另设样本外验证、避免前视与幸存者偏差，不作为 P0 门槛。

## 8. 如何应对口径变更

更改文字或展示顺序不影响数值时，可只修订元数据。更改公式、分母、费用归属、链范围或集合去重方法时，发布新指标版本，并记录生效日期。

例如某链费用分配规则更新，旧时期继续使用旧规则，新时期按激活区块使用新规则。供应商修正历史则生成新观测修订。图表在断点处标记；跨断点增长率默认不算，只有明确兼容或完成同口径回算才允许比较。

需要两种查询：当前最佳数据，以及“截至某个研究时点当时已知的数据”。后者按 `available_at` 过滤且固定修订版本，避免未来修订进入过去判断。

### 修订传播

新增修订后按输入依赖找出受影响的统计窗口，重算当前结果，并失效对应当前查询缓存；缓存键包含输入修订和公式/来源策略版本。新结果发布前显示重算中或旧计算时间，不能混用新原值和旧派生值。回填同样经过这条路径。

已保存快照、笔记和答案保持原引用；关联处提示有新证据可复盘。历史回填默认不推送成“今日异动”；修订导致原提醒不再成立时追加更正状态和依据，保留原触发记录。规则变更只对新规则版本重新计算，不能静默续接旧规则的持续天数。

## 9. 数据流与助手集成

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

技术选型、目录与运行方式统一见[实施计划](05-roadmap-and-acceptance.md)。

### 快照与模型边界

`DatasetSnapshot` 按第 4 节固定查询、观测修订和口径版本。助手专属的 `ResearchSession / EvidenceBundle / AssistantRun / AssistantAnswer / UsageRecord` 保存会话范围、证据、模型运行、答案与费用，字段见[LLM 设计](08-llm-research-assistant.md)。

图表查询和助手工具复用同一数据服务，所有比较与数值计算在应用侧执行。LLM 适配器只处理模型协议；不绑定任何资产或指标的特殊逻辑。新增供应商不更改数据模型和图表，新增指标也不要求重写模型适配器。

备份范围同步包含快照、引用与研究运行记录，但排除 Key。保存对话和使用量不等于自动将全部私人笔记发送给模型；每次运行使用明确的上下文范围。

## 10. 市场雷达对象（P1a）

可用关系表加 JSON 实现：

| 对象 | 最小字段 | 约束 |
| --- | --- | --- |
| Universe / Membership | pool_id、version、asset_id、effective_from/to、inclusion_reason、exception | 核心/观察/待核验分开；历史成员不覆盖 |
| Sector / Assignment | sector_id、version、asset_id、primary、theme_tags、effective_from/to | 主板块唯一，主题可多选；生效版本入快照 |
| RadarScan | scan_id、scheduled_at、as_of、pool_version、sector_version、rule_version、coverage、snapshot_id | 一次扫描固定全部输入；失败/部分扫描不冒充无热点 |
| Topic / Occurrence | topic_id、subjects、rule_id、direction、first/last_seen、valid_trigger_days、state、evidence_refs | 合并多规则/转载，状态和数据质量独立 |
| SourceItem / EventLink | 原始链接、标题、published_at、event_at、first_seen、核验状态、转载来源链、related_topics | 事件与统计共现不自动作为因果；未知标题/日期不可由模型补造 |

P1a 的池扩容不为每个对象建完整三组基本面，复用浅层市场绑定。所有池/分类/规则和事件修订参与固定快照；升级核心跟踪由用户操作并补齐研究档案。P1b 资料库可在 SourceItem 上扩展，先保持与既有笔记的链接关系。

## 11. 内部接口草案

以下是内部 API 约定草案，NS-007 固定 schema，后续改动需一起更新消费者与契约测试。

| 接口 | 主要输入 | 必须返回 | 使用任务 |
| --- | --- | --- | --- |
| `GET /api/assets` | 状态、分组 | 稳定 ID、对象关系摘要、最新值与质量 | NS-019 |
| `GET /api/metrics/:id` | 指标版本 | 定义、单位、维度、适用性和限制 | NS-013/025 |
| `POST /api/datasets` | bindings、长短窗口、as_of、允许的比较运算 | snapshot_id、序列及各自数据日、观测修订、统计及其版本/最小样本、来源和质量 | NS-010/013/025 |
| `GET /api/datasets/:id` | 已有快照 ID | 原快照；不得自动换成最新值 | NS-026 |
| `POST /api/data/imports` | 来源、指标、数据文件或人工记录、dry_run | 校验错误或提交结果、运行/修订 ID | NS-016 |
| `POST /api/data/runs` | 来源、绑定、日期范围 | run_id 和排队/运行状态；不等待整个历史回填 | NS-018/029 |
| `GET /api/data/runs/:id` | run_id | 状态、覆盖、重试与不含密钥的错误 | NS-029 |
| `POST /api/research/notes` | 正文、标的、固定证据、预期修订号 | 笔记及版本；冲突不覆盖旧版本 | NS-011/022 |
| `POST /api/assistant/runs` | 问题、snapshot_id、会话范围、模型配置 ID | run_id；预算预留成功后开始；SSE 或流式响应提供进度 | NS-026/027 |
| `POST /api/assistant/runs/:id/cancel` | run_id | 取消状态；已发生费用仍待统计 | NS-026/027 |

序列与统计返回规范化 decimal 字符串、单位、时间、质量和可读显示值，精确值不由图表坐标反推。

所有接口错误包含 `code, message, retryable, trace_id`，可附缺失字段与缺口，禁止返回 Key 或完整敏感上游请求。大型响应分页或限制点数，精确统计在后端按完整数据计算，图表降采样不能改变统计结果。

导入、笔记保存和任务启动支持 request_id 幂等；同一请求重试返回原结果，不重复入库、生成笔记或触发付费调用。导入先预览行级错误及重复/修订情况，再按所确认文件哈希提交；P0 每批原子提交，有错误时不静默跳行。日期必须有明确时区，数字/单位必须显式转换。

NS-007 同时固定界面必需的笔记列表/详情/版本读取、事件读写、配置预览/启用和数据健康查询；沿用上述版本、分页与错误契约，不在此预先枚举所有路由。笔记更新使用预期修订号，冲突返回可比较版本而非覆盖。

P1a 增加 `GET /api/radar/scans/:id`（固定池/分类/规则及候选）和 `GET /api/topics/:id`（话题、状态及合法证据）；状态更新与加入跟踪使用相同会话校验。MR-002 固定 schema，不改变 P0 快照含义。
