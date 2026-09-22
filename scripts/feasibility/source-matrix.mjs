import { writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

// Candidate bindings for this M1 audit, not production configuration or task state.
const root=fileURLToPath(new URL('../../',import.meta.url));
const rows=[];
const sourceUrls={
  S1:'https://docs.coingecko.com/demo/reference/coins-id-market-chart',
  S2:'https://api-docs.defillama.com/',
  S4:'https://ultrasound.money/', S5:'https://www.bnbchain.org/en/blog/36th-bnb-burn',
  S6:'https://solana.com/docs/rpc/http/getsupply', S7:'https://hyperliquid.gitbook.io/hyperliquid-docs/trading/fees',
  S9:'https://farside.co.uk/bitcoin-etf-flow-all-data/', S10:'https://gitbook-docs.coinmetrics.io/packages/coin-metrics-community-data',
};
function add(asset,metric,dimensions,group,source,conclusion,sample,history,time,limitation,fallback,wait='无额外样本等待；正式实现未完成') {
  rows.push({binding_candidate_id:`${asset}:${metric}:${dimensions||'default'}`,asset,metric,dimensions,core_group:group,source,
    source_url:sourceUrls[source]??'应用内确定性计算',conclusion,sample_evidence:sample,history_observed:history,time_semantics:time,
    due_at_policy:source==='S1'?'建议01:00 UTC采集、01:30截止；日参考价00:00 UTC，正式启用前冻结':source==='D'?'随输入发布后重算':source==='S9'?'美国交易日；人工周核查，自动截止不适用':source==='S5'?'季度事件；每周核查新公告':source==='S6'?'拟固定每日01:00 UTC采样；边界/容差须匹配日供给定义':'尚未冻结；须验证日期语义和实际发布时间',
    permission_retention:source==='S1'?'无Key取样；正式Demo账户额度与长期留存/导出条款待确认；保留CoinGecko归属':source==='S2'?'公开API取样；原始数据仅本地，长期留存/导出权限待确认':source==='D'?'继承输入来源限制':'仅已列公开来源/证据；不代表付费权限或批量复制许可',
    cost_request:source==='D'?'无外部请求':source==='S1'?'实测未使用收费Key；同批五币行情1次；历史每币1次；已遇429':source==='S2'?'本次免费成功项每端点1次；HYPE历史量402不可用':'本轮未购买服务；详见探测记录',
    manual_minutes_per_week:conclusion==='需人工维护'?'未实测；本轮首次核验不代表周维护耗时':'不适用或人工路径待验证',
    limitation,fallback,cold_start:wait,checked_at:'2026-09-21'});
}
for(const [asset,cg] of [['btc','bitcoin'],['eth','ethereum'],['bnb','binancecoin'],['sol','solana'],['hype','hyperliquid']]) {
  const evidence=`source-probes.json:cg-markets,cg-history-${cg}`;
  add(asset,'market.price_usd','basis=snapshot','market','S1','可自动接入',evidence,'当期样本','last_updated瞬时USD报价','不用于替代日参考价','S1日序列');
  add(asset,'market.price_usd','basis=utc_daily_reference','market','S1','可自动接入',evidence,'365个UTC零点样本+1个盘中点','UTC零点；盘中尾点单列','365日收益需366个边界点，当前尚缺一个','次日续采');
  add(asset,'market.cap_usd','','market','S1','可自动接入',evidence,'当期及365日参考市值','USD/快照','以供应商流通分类为准','保留来源值与核对差异');
  for(const kind of ['total','circulating','max']) add(asset,'token.supply',`kind=${kind}`,'market','S1','可自动接入',evidence,'当期快照，历史供给未取得','枚/快照',kind==='max'&&['eth','sol'].includes(asset)?'来源max=null，保存为不适用；不是有效零值':'不能由历史市值/价格倒推正式供给历史','SOL总量优先S6；其他从首日积累',kind==='max'?'不适用/静态定义，无等待':'7日差分至少跨7天，30日至少跨30天；未安装持续采集');
  add(asset,'market.volume_24h_usd','basis=rolling_24h','market','S1','可自动接入',evidence,'365个UTC零点历史样本+盘中点','每点前24h滚动成交额','禁止重叠求和；01:00快照不能混接00:00历史','固定同一采样槽留存');
  for(const [metric,dim] of [['market.return','window_days=1|7|30|90|365'],['market.relative_btc_return','window_days=7|30|90'],['market.drawdown_365d','window_days=365'],['market.realized_volatility_7d','window_days=7'],['market.volume_snapshot_change_7d','window_days=7']]) add(asset,metric,dim,'short-term','D','可自动接入',evidence,'输入已取得；计算实现与正式定义ID须对照02','UTC日参考序列或同槽滚动量',metric==='market.relative_btc_return'&&asset==='btc'?'BTC仅作基准，不排名':'这里只验证输入可得，不宣称公式或派生服务已通过','NS-017按指标目录实现',metric==='market.return'?'365日收益待第366个有效边界点；其他窗口输入齐备':'现有合格历史可启动；需要公式与数据质量验收');
}
add('market','market.global_cap_usd','','background','S1','可自动接入','source-probes.json:cg-global','当前快照','USD存量','历史未取得','从首日积累');
add('market','market.btc_dominance','','background','S1','可自动接入','source-probes.json:cg-global','当前快照','同来源同范围份额，百分数入库除100','不能用五币合计做分母','从首日积累');
add('btc','btc.etf_net_flow_usd','fund_set=farside-current','G1','S9','需人工维护','manual-samples.json:btc-etf-week','2026-09-14至18，5个交易日','US$m转USD；按交易日不填周末','网页样本可核验，周维护耗时与留存方式未验证','发行人原始披露；周核查');
for(const metric of ['btc.realized_cap_usd','btc.mvrv','btc.long_term_holder_supply']) add('btc',metric,'',metric.includes('holder')?'G3':'G2','S10','暂不可用','source-probes.json:cm-btc-cost,glassnode-lth','无合格本期样本','RC/MVRV须同源；LTH方法固定','RC组合请求403；LTH401；不能声称单独MVRV权限已验证','下一轮核验合法人工数据或现有账户权益；不以算力替代');
for(const [asset,chain] of [['eth','Ethereum'],['bnb','BSC'],['sol','Solana']]) add(asset,'chain.stablecoin_supply_usd','stablecoin_set=provider_covered','G1','S2','可自动接入',`source-probes.json:llama-stablecoins-${chain}`,'多年历史已取样；最近窗口待范围核验','日快照；使用totalCirculatingUSD各计价分项','不可直接相加totalCirculating的不同币种单位；桥接/集合变动需记录','固定单一供应商覆盖集合');
for(const component of ['execution_base','execution_priority','blob']) add('eth','chain.transaction_fees_native',`component=${component}`,'G2','S2','暂不可用','source-probes.json:llama-fees-ethereum','取得USD合计，未取得原生分项','ETH/完整UTC日','公开合计不能拆出三项；开源适配器存在不等于原生数据接口可用','专属聚合源或人工完整区间，须真实样本');
for(const component of ['consensus_issuance','execution_burn','blob_burn']) add('eth','eth.issuance_and_burn',`component=${component}`,'G3-required','S4','暂不可用','source-probes.json:eth-supply-dashboard,eth-burn-sums','dashboard503；burn-sums有滚动总量','同区间ETH发行/销毁','缺同区间发行和执行/blob拆分；滚动烧毁总量不足以验收','限定一次人工完整区间核验，失败则该组受阻');
add('eth','token.net_issuance_rate_30d','window_days=30','G3-required','D','暂不可用','依赖eth.issuance_and_burn','无完整输入','30日净发行/期初总供给','不能从净供给或名义通胀反推缺失组成','待ETH三分项齐备','至少完整30日输入及期初总供给');
for(const [asset,chain,group] of [['bnb','BSC','G2'],['sol','Solana','G2-required']]) {
  add(asset,'chain.dex_volume_usd','',''+group,'S2','可自动接入',`source-probes.json:llama-dex-${chain}`,'多年日序列','完整日USD量候选','最新日可能未完整；聚合范围/日期标签待固定','用已结束且确认覆盖的日期');
  add(asset,'chain.transaction_fees_native',asset==='sol'?'component=base|priority':'component=total',group,'S2','暂不可用',`source-probes.json:llama-fees-${asset==='bnb'?'bsc':'solana'}`,'只有USD合计','BNB或SOL/完整日周','不能用当前代币价格反算日费；SOL投票/失败交易范围待验证','原生费数据端点或人工完整区间');
}
add('bnb','bnb.auto_burn','event=36','G3-required','S5','需人工维护','manual-samples.json:bnb-burn-36;source-probes.json:bsc-burn-tx,bsc-burn-receipt,bsc-burn-block','最近官方36次事件','2026-07-15T08:06:26Z实际执行','公告量与交易量一致；未披露额外调整单列未知，不自动填零','每周核查公告；季度按事件录入');
add('bnb','bnb.burn_to_supply','mechanism=auto_burn','G3-required','D','暂不可用','manual-samples.json:bnb-burn-36','销毁分子已核对；期初供给未取得','季度销毁/季度期初总供给','不使用销毁后的供给作为期初分母','先展示实际销毁数量');
for(const [asset,kind,source,group,evidence] of [['sol','total','S6','G3','source-probes.json:sol-supply'],['hype','circulating','S1','G3','source-probes.json:cg-markets']]) {
  for(const metric of ['token.supply_change_native','token.supply_change_rate']) add(asset,metric,`kind=${kind};window_days=7|30`,group,source,'暂不可用',evidence,'只有本日样本','同源同口径两端差分','无历史；Solana必须无损读取lamports；HYPE供给分类待固定','保存每日精确快照','7/30日真实跨度；尚未部署定时采集，不承诺完成日期');
}
add('hype','hyperliquid.perp_volume_usd','market_set=explicit','G1','S7','暂不可用','source-probes.json:llama-perps,hl-context','历史端点402；Info仅当前滚动量','完整UTC日；主市场与HIP-3分开','不能累加滚动量或把主市场当全平台','官方逐市场完整区间或合法人工路径，暂未验证');
add('hype','protocol.fees_usd','product=perps','G2-required','S2','可自动接入','source-probes.json:llama-perps-fees','633点日序列','USD/日；永续含HIP-3、builder范围','不能使用父级汇总冒充perps；反佣与集合仍需核验','保留子协议/产品维度');
for(const component of ['buyback_usd','bought_hype','burned_hype']) add('hype','hype.af_buyback_and_burn',`component=${component}`,'G2-required','S7','暂不可用','source-feasibility.md:HYPE','未取得完整区间实际样本','真实成交/销毁，不能按分配比例估算','DefiLlama holdersRevenue来自分配公式，不足以证明实际买入','AF交易级证据/合法人工统计，须去重和范围验证');
add('hype','hype.unlock_next_30d','coverage=verified_plan','G3','S7','暂不可用','source-feasibility.md:HYPE','未取得带发布时间的完整计划样本','研究时点已知的未来30日计划','不能用总供给或净流通变化替代解锁计划','官方计划/已核实人工事件；有部分计划只记partial');
const solTotal = rows.find(r => r.asset==='sol' && r.metric==='token.supply' && r.dimensions==='kind=total');
Object.assign(solTotal,{source:'S6',source_url:sourceUrls.S6,sample_evidence:'source-probes.json:sol-supply',time_semantics:'finalized slot供给；lamports按10^9精确转SOL',due_at_policy:'拟固定每日01:00 UTC采样；正式启用前冻结采样槽和截止',limitation:'无历史；原始整数超过Number安全范围，必须保留精确文本',fallback:'S1仅交叉核对，不静默拼接',permission_retention:'公开只读RPC；不含私人账户查询',cost_request:'每次1个getSupply请求，本次无收费账户'});
const columns=Object.keys(rows[0]);
const cell=value=>'"'+String(value??'').replaceAll('"','""')+'"';
await mkdir(path.join(root,'docs/validation'),{recursive:true});
await writeFile(path.join(root,'docs/validation/p0-source-matrix.csv'), '\uFEFF'+[columns,...rows.map(r=>columns.map(c=>r[c]))].map(r=>r.map(cell).join(',')).join('\n')+'\n');
console.log(`Wrote ${rows.length} candidate binding rows; IDs/dimensions are provisional until NS-008.`);
