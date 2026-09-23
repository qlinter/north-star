import type { MetricSourceReviewRecord } from '../shared/contracts/sources.ts';

const checked = '2026-09-23T08:20:35.113Z';
const evidence = 'docs/validation/btc-core-probe.json';
const attempt = (
  id: string,
  source: string,
  url: string,
  outcome: 'usable' | 'failed' | 'incompatible',
  reason: string,
  at: string,
  status?: number,
  hash?: string,
) => ({
  attempt_id: id,
  source_id: source,
  candidate_url: url,
  checked_at: at,
  outcome,
  reason,
  evidence_ref: evidence,
  ...(status ? { http_status: status } : {}),
  ...(hash ? { response_sha256: hash } : {}),
});
const page = (
  id: string,
  name: string,
  url: string,
  scope: string,
  access: 'public' | 'unknown',
) => ({
  link_id: id,
  source_name: name,
  page_url: url,
  scope,
  access_requirement: access,
  checked_at: checked,
  check_status: 'available' as const,
});
const bg = 'https://bitcoin-data.com/v1/';
const rcAttempt = attempt(
  'btc-rc-bg-20260923',
  'bgeometrics',
  `${bg}realized-cap?startday=2026-08-14`,
  'usable',
  '返回 40 个日参考值至 09-22；USD，供应商 UTXO 最后移动价格口径。',
  '2026-09-23T08:18:48.126Z',
  200,
  '9c924f6f915bb065d6f65276bbc859e542816e883f048c653fee9b6a0e33255e',
);
const costPages = [
  page(
    'btc-cost-bg-page',
    'BGeometrics 成本图',
    'https://charts.bgeometrics.com/capitalization.html',
    '同源市场市值与已实现市值；页面可读不代表本地当日覆盖。',
    'public',
  ),
];
export const sourceReviewSeeds: MetricSourceReviewRecord[] = [
  {
    review_id: 'btc-rc-20260923-v1',
    asset: 'btc',
    module_id: 'btc:rc:v1',
    metric_id: 'btc.realized_cap_usd',
    checked_at: checked,
    status: 'connected',
    conclusion:
      '采用 BGeometrics 的日参考 RC；与行情市值分开。RC 是链上成本代理，不是实际美元净流入。',
    attempts: [
      attempt(
        'btc-rc-cm-20260923',
        'coinmetrics',
        'https://community-api.coinmetrics.io/v4/timeseries/asset-metrics?assets=btc&metrics=CapRealUSD,CapMVRVCur,CapMrktCurUSD&frequency=1d&page_size=40&start_time=2026-08-15',
        'failed',
        'HTTP 403 明确拒绝免费 CapRealUSD；联合请求失败不表示 MVRV 单独不可得。',
        '2026-09-23T08:17:38.912Z',
        403,
        '79bcb4a2c52a377337662b4e657df79b767d5cb9987e4e9ac8cb9855fb560489',
      ),
      rcAttempt,
    ],
    external_links: costPages,
  },
  {
    review_id: 'btc-mvrv-20260923-v1',
    asset: 'btc',
    module_id: 'btc:mvrv:v1',
    metric_id: 'btc.mvrv',
    checked_at: checked,
    status: 'connected',
    conclusion:
      '采用 BGeometrics 同日市值/RC 校验后的 MVRV；免费市值与 MVRV 延迟七天，陈旧时不算当前成本组有效覆盖。Coin Metrics 比值另有样本，但不与 BGeometrics RC 混合。',
    attempts: [
      attempt(
        'btc-mvrv-cm-20260923',
        'coinmetrics',
        'https://community-api.coinmetrics.io/v4/timeseries/asset-metrics?assets=btc&metrics=CapMVRVCur,CapMrktCurUSD&frequency=1d&page_size=40&start_time=2026-08-14',
        'usable',
        '40 个日样本至 09-22，只有比值与市值，未取得该源 RC；本轮不接入为混源成本组。',
        '2026-09-23T08:18:47.330Z',
        200,
        'a356f57f37f7a29a15c4135fcd5d43ca717e3729bb1df4bb3404cea6d2e7be2f',
      ),
      attempt(
        'btc-mvrv-bg-20260923',
        'bgeometrics',
        `${bg}mvrv?startday=2026-08-14`,
        'usable',
        '34 个值至 09-16；免费最近七天受限。重叠日比值误差在四位小数舍入范围内。',
        '2026-09-23T08:18:50.096Z',
        200,
        'b686070faa4e205890ae6de77adc6a666cedf4ef4fcd37019dbe2103b916e659',
      ),
      attempt(
        'btc-cap-bg-20260923',
        'bgeometrics',
        `${bg}market-cap?startday=2026-08-14`,
        'usable',
        '同源市值 34 日至 09-16，随观测保存供核对；不取行情页市值替代。',
        '2026-09-23T08:18:50.376Z',
        200,
        '4412ae6b0b3595795f533515bf8761a51bfbcdbc9acd57a6f75055c520885e37',
      ),
    ],
    external_links: [
      page(
        'btc-mvrv-bg-page',
        'BGeometrics MVRV',
        'https://charts.bgeometrics.com/mvrv_ratio.html',
        '供应商比值图与公式；实际末端以页面为准。',
        'public',
      ),
    ],
  },
  {
    review_id: 'btc-etf-20260923-v1',
    asset: 'btc',
    module_id: 'btc:etf:v1',
    metric_id: 'btc.etf_net_flow_usd',
    checked_at: checked,
    status: 'external',
    conclusion:
      '本轮未取得合格 USD 净流量。CoinGlass 要求 Key；BGeometrics etf-flow-btc 未明确 USD 单位及基金组成，不能当美元流量，也不以持仓变化替代。保留 Farside 公开交易日表入口。',
    attempts: [
      attempt(
        'btc-etf-cg-20260923',
        'coinglass',
        'https://open-api-v4.coinglass.com/api/etf/bitcoin/flow-history',
        'failed',
        'HTTP 200，但业务 code=401、API key missing；不是成功数值。',
        '2026-09-23T08:18:47.330Z',
        200,
        'fd194268413178da4c094e445405480459c4e3d88e115c3a3013e47601ef7631',
      ),
      attempt(
        'btc-etf-bg-20260923',
        'bgeometrics',
        `${bg}etf-flow-btc?startday=2026-08-14`,
        'incompatible',
        '25 条 etfFlow 样本至 09-18；单位/固定基金集合未核实，不转为 USD 观测。',
        '2026-09-23T08:18:50.659Z',
        200,
        '4345c347f50d7a589a43525a6e0213b731e02553e5ceb0d2a73d6dab9a37b645',
      ),
      attempt(
        'btc-etf-farside-20260923',
        'farside',
        'https://farside.co.uk/bitcoin-etf-flow-all-data/',
        'failed',
        '本机直接请求 HTTP 403；网页阅读工具可读取公开表，仅登记外链，不自动抓表或绕过访问限制。',
        '2026-09-23T08:18:50.934Z',
        403,
        '534b1b21b48fea52b10ae6a3236f4ddfe0ebfc742259a09aab37662e2b6b145f',
      ),
    ],
    external_links: [
      page(
        'btc-etf-farside-page',
        'Farside ETF 日流量',
        'https://farside.co.uk/bitcoin-etf-flow-all-data/',
        '美国现货 BTC ETF 交易日表（US$m）；本机直连遇到 403，浏览访问可能受限制。',
        'public',
      ),
    ],
  },
  {
    review_id: 'btc-lth-20260923-v1',
    asset: 'btc',
    module_id: 'btc:lth:v1',
    metric_id: 'btc.long_term_holder_supply',
    checked_at: checked,
    status: 'external',
    conclusion:
      'Glassnode API 需认证；替代源虽返回数值，但未核实实体/币龄与权重方法。本轮不合并或入库为 LTH；原指标图可跳转，完整历史或导出权限待确认。',
    attempts: [
      attempt(
        'btc-lth-gn-20260923',
        'glassnode',
        'https://api.glassnode.com/v1/metrics/supply/lth_sum?a=BTC&i=24h',
        'failed',
        'HTTP 401，未使用付费凭证；其实体加权方法不能假设与简单币龄法一致。',
        '2026-09-23T08:17:43.115Z',
        401,
        'ce38079df15ec5f795754e86bf85ec2a90d3048407b6148659f06bd440dfd36a',
      ),
      attempt(
        'btc-lth-bg-20260923',
        'bgeometrics',
        `${bg}long-term-hodler-supply-btc?startday=2026-08-14`,
        'incompatible',
        '40 个数值至 09-22，但官方页面说明与 LTH 定义不够一致，方法待核验，不冒充 Glassnode 方法。',
        checked,
        200,
        '45f8a126c9bbe9218002f84357a683df80dd0594fe8bf3c263ac428141fbfc02',
      ),
    ],
    external_links: [
      page(
        'btc-lth-gn-page',
        'Glassnode LTH Supply',
        'https://studio.glassnode.com/charts/supply.LthSum?a=BTC',
        'LTH 专属图表入口可读；完整数值、历史及导出可能需登录/订阅。',
        'unknown',
      ),
    ],
  },
];
