import { readFile, readdir, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';

const root = fileURLToPath(new URL('../../', import.meta.url));
const dir = path.join(root, '.local/feasibility/sources');
const records = [];
for (const run of (await readdir(dir)).sort()) {
  const manifest = JSON.parse(await readFile(path.join(dir,run,'manifest.json'),'utf8'));
  for (const r of manifest.results) {
    if (r.raw_path) {
      const raw = await readFile(path.join(root,r.raw_path));
      assert.equal(createHash('sha256').update(raw).digest('hex'),r.sha256,`Hash mismatch: ${r.id}`);
    }
    const { sample, ...metadata } = r;
    records.push(metadata);
  }
}
const latest = new Map(records.map(r => [r.id,r]));
const read = async id => JSON.parse(await readFile(path.join(root,latest.get(id).raw_path),'utf8'),
  (key,value,context) => typeof value === 'number' && Number.isInteger(value) && !Number.isSafeInteger(value) ? context.source : value);
const history = [];
for (const id of ['bitcoin','ethereum','binancecoin','solana','hyperliquid']) {
  const raw = await read(`cg-history-${id}`);
  const fields = {};
  for (const name of ['prices','market_caps','total_volumes']) {
    const pairs = raw[name];
    assert.ok(Array.isArray(pairs));
    const midnight = pairs.filter(([t]) => t % 86400000 === 0);
    const times = midnight.map(([t]) => t);
    assert.equal(new Set(times).size,times.length);
    const gaps = times.slice(1).filter((t,i) => t - times[i] !== 86400000).length;
    const invalid = pairs.filter(([t,v]) => !Number.isFinite(t) || !Number.isFinite(v) || v < 0).length;
    fields[name] = { sample_count:pairs.length, utc_midnight_samples:midnight.length, non_midnight_samples:pairs.length-midnight.length,
      first_utc:new Date(times[0]).toISOString(), last_utc:new Date(times.at(-1)).toISOString(), gaps, invalid,
      available_return_windows:[1,7,30,90,365].filter(n => times.includes(times.at(-1)-n*86400000)) };
    assert.equal(gaps,0); assert.equal(invalid,0);
  }
  history.push({id,fields});
}
const market = (await read('cg-markets')).map(x => ({id:x.id,symbol:x.symbol,name:x.name,last_updated:x.last_updated,
  max_supply_available:x.max_supply !== null,
  cap_reconciliation_error_pct:Math.abs(x.current_price*x.circulating_supply-x.market_cap)/x.market_cap*100 }));
const tx = (await read('bsc-burn-tx')).result, receipt = (await read('bsc-burn-receipt')).result, block = (await read('bsc-burn-block')).result;
assert.equal(tx.hash,receipt.transactionHash); assert.equal(tx.blockHash,block.hash);
assert.equal(tx.to,'0x000000000000000000000000000000000000dead'); assert.equal(receipt.status,'0x1');
assert.equal(BigInt(tx.value),1615827795n*10n**15n);
const sol = (await read('sol-supply')).result;
assert.equal(BigInt(sol.value.total),BigInt(sol.value.circulating)+BigInt(sol.value.nonCirculating));
const report = {
  verified_at:new Date().toISOString(), scope:'One-session source feasibility; not continuous availability or production acceptance',
  requests:records,
  checks:{ archived_response_hashes:'passed', coingecko_history:history, market,
    bnb_burn:{hash:tx.hash,amount_bnb:'1615827.795',success:true,block_time:new Date(Number(BigInt(block.timestamp))*1000).toISOString(),announcement_matches:true},
    solana_supply:{slot:sol.context.slot,total_lamports:sol.value.total,circulating_lamports:sol.value.circulating,non_circulating_lamports:sol.value.nonCirculating,exact_sum_matches:true},
  },
};
await mkdir(path.join(root,'docs/validation'),{recursive:true});
await writeFile(path.join(root,'docs/validation/source-probes.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({requests:records.length,successful_http:records.filter(r=>r.ok).length,history_assets:history.length,hashes:'passed',history_continuity:'passed',bnb_burn:'matched',solana_precision:'passed'}));
