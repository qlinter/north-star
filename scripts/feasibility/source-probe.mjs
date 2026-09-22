import { mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

// Read-only, bounded public-data probes. Raw responses stay outside version control.
const root = fileURLToPath(new URL('../../', import.meta.url));
const stamp = new Date().toISOString().replaceAll(':', '-');
const output = path.join(root, '.local/feasibility/sources', stamp);
await mkdir(output, { recursive: true });
const coins = ['bitcoin', 'ethereum', 'binancecoin', 'solana', 'hyperliquid'];
const requests = [
  { id: 'cg-markets', url: `https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=${coins.join(',')}&sparkline=false` },
  { id: 'cg-global', url: 'https://api.coingecko.com/api/v3/global' },
  ...coins.map(id => ({ id: `cg-history-${id}`, url: `https://api.coingecko.com/api/v3/coins/${id}/market_chart?vs_currency=usd&days=365&interval=daily` })),
  ...['Ethereum', 'BSC', 'Solana'].map(chain => ({ id: `llama-stablecoins-${chain}`, url: `https://stablecoins.llama.fi/stablecoincharts/${chain}` })),
  ...['BSC', 'Solana'].map(chain => ({ id: `llama-dex-${chain}`, url: `https://api.llama.fi/overview/dexs/${chain}?excludeTotalDataChart=false&excludeTotalDataChartBreakdown=true` })),
  ...['ethereum', 'bsc', 'solana', 'hyperliquid'].map(protocol => ({ id: `llama-fees-${protocol}`, url: `https://api.llama.fi/summary/fees/${protocol}?dataType=dailyFees` })),
  { id: 'cm-btc-cost', url: 'https://community-api.coinmetrics.io/v4/timeseries/asset-metrics?assets=btc&metrics=CapRealUSD,CapMVRVCur,CapMrktCurUSD&frequency=1d&page_size=40&start_time=2026-08-15' },
  { id: 'cm-btc-catalog', url: 'https://community-api.coinmetrics.io/v4/catalog/asset-metrics' },
  { id: 'sol-supply', url: 'https://api.mainnet-beta.solana.com', body: { jsonrpc: '2.0', id: 1, method: 'getSupply', params: [{ commitment: 'finalized', excludeNonCirculatingAccountsList: true }] } },
  { id: 'hl-context', url: 'https://api.hyperliquid.xyz/info', body: { type: 'metaAndAssetCtxs' } },
  { id: 'glassnode-lth', url: 'https://api.glassnode.com/v1/metrics/supply/lth_sum?a=BTC&i=24h' },
  { id: 'bsc-burn-tx', url: 'https://bsc-dataseed.bnbchain.org', body:{jsonrpc:'2.0',id:1,method:'eth_getTransactionByHash',params:['0xa9c1d03773a2edd29d5fe24bef231fb404b0c193661941a41457f8317fc49fa7']} },
  { id: 'bsc-burn-receipt', url: 'https://bsc-dataseed.bnbchain.org', body:{jsonrpc:'2.0',id:1,method:'eth_getTransactionReceipt',params:['0xa9c1d03773a2edd29d5fe24bef231fb404b0c193661941a41457f8317fc49fa7']} },
  { id: 'llama-perps', url:'https://api.llama.fi/summary/derivatives/hyperliquid?excludeTotalDataChart=false&excludeTotalDataChartBreakdown=false' },
  { id: 'llama-perps-fees', url:'https://api.llama.fi/summary/fees/hyperliquid-perps?dataType=dailyFees' },
  { id: 'github-fee-paths', url:'https://api.github.com/repos/DefiLlama/dimension-adapters/git/trees/master?recursive=1' },
  { id: 'github-ultrasound-paths', url:'https://api.github.com/repos/ultrasoundmoney/eth-analysis-rs/git/trees/main?recursive=1' },
  { id: 'eth-supply-dashboard', url:'https://ultrasound.money/api/v2/fees/supply-dashboard-analysis' },
  { id: 'eth-burn-sums', url:'https://ultrasound.money/api/v2/fees/burn-sums' },
  { id: 'bsc-burn-block', url:'https://bsc-dataseed.bnbchain.org', body:{jsonrpc:'2.0',id:1,method:'eth_getBlockByHash',params:['0xdddbf6a0ab97a0131aeeae098e76896a8a7cf7e3b1afc88186e5d9e045d2accf',false]} },
];
const only = process.argv.slice(2);
const selected = only.length ? requests.filter(r => only.includes(r.id)) : requests;
if (!selected.length) throw new Error('No matching probe IDs');

function seriesInfo(points, scale = 1000) {
  if (!Array.isArray(points)) return null;
  const times = points.map(p => Number(Array.isArray(p) ? p[0] : p.date)).filter(Number.isFinite).sort((a,b) => a-b);
  return { count: points.length, first_at: times.length ? new Date(times[0] * scale).toISOString() : null,
    last_at: times.length ? new Date(times.at(-1) * scale).toISOString() : null,
    tail: points.slice(-2) };
}
function summarize(id, data) {
  if (id === 'cg-markets' && Array.isArray(data)) return data.map(x => Object.fromEntries(['id','symbol','name','current_price','market_cap','total_volume','total_supply','circulating_supply','max_supply','last_updated'].map(k => [k, x[k]])));
  if (id.startsWith('cg-history')) return Object.fromEntries(['prices','market_caps','total_volumes'].map(k => [k, seriesInfo(data[k], 1)]));
  if (id === 'cg-global') return { updated_at: data.data?.updated_at, usd_cap: data.data?.total_market_cap?.usd, btc_dominance: data.data?.market_cap_percentage?.btc };
  if (id.startsWith('llama-stablecoins')) return seriesInfo(data);
  if (id.startsWith('llama-')) return { name: data.name, chains: data.chains, total24h: data.total24h, methodology: data.methodology, chart: seriesInfo(data.totalDataChart), breakdown: data.totalDataChartBreakdown?.slice(-1), protocol_count: data.protocols?.length };
  if (id === 'cm-btc-cost') return { count: data.data?.length, latest: data.data?.[0], oldest: data.data?.at(-1), next_page: Boolean(data.next_page_url), error: data.error };
  if (id === 'cm-btc-catalog') return { metrics: data.data?.filter(m => /CapReal|MVRV|Sply.*(Act|Adr|LTH|1yr|180)/i.test(m.metric) && m.frequencies?.some(f => f.assets?.includes('btc'))).map(m => ({metric:m.metric,unit:m.unit})), error:data.error };
  if (id === 'sol-supply') return data;
  if (id === 'hl-context' && Array.isArray(data)) return { universe_count: data[0]?.universe?.length, context_count:data[1]?.length, first_market:data[0]?.universe?.[0], first_context:data[1]?.[0], hype_market: data[0]?.universe?.find(x => x.name === 'HYPE') };
  if (id.startsWith('bsc-')) return data;
  if (id.startsWith('github-')) return { sha:data.sha, truncated:data.truncated, paths:data.tree?.filter(x => /fees\/.*(solana|hyperliquid|bsc)|serve|supply|issuance/.test(x.path)).map(x => x.path) };
  return { keys: Object.keys(data ?? {}).slice(0, 20) };
}

const results = [];
for (const spec of selected) {
  const start = Date.now();
  const record = { id: spec.id, url: spec.url, method: spec.body ? 'POST' : 'GET', request_body:spec.body, fetched_at:new Date().toISOString(), parser_version:'probe-v2-lossless-integers' };
  try {
    const headers = { accept:'application/json', 'user-agent':'Northstar-Feasibility/0.1' };
    if (spec.body) headers['content-type'] = 'application/json';
    if (spec.id.startsWith('cg-') && process.env.COINGECKO_DEMO_API_KEY) headers['x-cg-demo-api-key'] = process.env.COINGECKO_DEMO_API_KEY;
    const response = await fetch(spec.url, { headers, method:record.method, body:spec.body ? JSON.stringify(spec.body) : undefined, signal:AbortSignal.timeout(18000) });
    const raw = await response.text();
    Object.assign(record, { http_status:response.status, ok:response.ok, server_date:response.headers.get('date'), content_type:response.headers.get('content-type'), sha256:createHash('sha256').update(raw).digest('hex'), bytes:Buffer.byteLength(raw) });
    const rawPath = path.join(output, `${spec.id}.json`);
    await writeFile(rawPath, raw);
    record.raw_path = path.relative(root, rawPath).replaceAll('\\', '/');
    try {
      const data = JSON.parse(raw, (key, value, context) => typeof value === 'number' && Number.isInteger(value) && !Number.isSafeInteger(value) ? context.source : value);
      record.sample = response.ok ? summarize(spec.id, data) : { error: data.error ?? data.status ?? data.message };
    }
    catch { record.parse_status = 'not-json'; }
  } catch (error) { record.ok = false; record.error = { name:error.name, code:error.cause?.code ?? error.code ?? null }; }
  record.elapsed_ms = Date.now() - start;
  results.push(record);
  await writeFile(path.join(output, 'manifest.json'), JSON.stringify({ started_at:stamp, results }, null, 2));
  console.log(JSON.stringify({ id:record.id, status:record.http_status ?? record.error, bytes:record.bytes, elapsed_ms:record.elapsed_ms }));
  // No automatic retries; public endpoint request budgets are not yet established.
  await new Promise(resolve => setTimeout(resolve, spec.id.startsWith('cg-') ? 15000 : 1000));
}
console.log(`Manifest: ${path.relative(root, path.join(output, 'manifest.json'))}`);
