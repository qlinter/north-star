import { mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';

// Public, unauthenticated, bounded probes; never load credentials or write the runtime DB.
const stamp = new Date().toISOString();
const directory = path.resolve('.local/feasibility/btc-core', stamp.replaceAll(':', '-'));
await mkdir(directory, { recursive: true });
const start = new Date(Date.now() - 40 * 86400000).toISOString().slice(0, 10);
const requests = [
  [
    'cm-mvrv',
    `https://community-api.coinmetrics.io/v4/timeseries/asset-metrics?assets=btc&metrics=CapMVRVCur,CapMrktCurUSD&frequency=1d&page_size=40&start_time=${start}`,
  ],
  ['coinglass-etf', 'https://open-api-v4.coinglass.com/api/etf/bitcoin/flow-history'],
  ...['realized-cap', 'mvrv', 'market-cap', 'etf-flow-btc'].map((metric) => [
    `bgeo-${metric}`,
    `https://bitcoin-data.com/v1/${metric}?startday=${start}`,
  ]),
  ['farside-page', 'https://farside.co.uk/bitcoin-etf-flow-all-data/'],
  ['bgeo-lth', `https://bitcoin-data.com/v1/long-term-hodler-supply-btc?startday=${start}`],
];
const selected = process.argv.slice(2);
const results = [];
for (const [id, url] of requests.filter(([id]) => !selected.length || selected.includes(id))) {
  const record = { id, url, checked_at: new Date().toISOString() };
  try {
    const response = await fetch(url, {
      headers: { accept: 'application/json,text/html' },
      signal: AbortSignal.timeout(20000),
    });
    const raw = await response.text();
    if (Buffer.byteLength(raw) > 5 * 1024 * 1024) throw new Error('Response exceeds probe budget');
    Object.assign(record, {
      http_status: response.status,
      content_type: response.headers.get('content-type'),
      response_sha256: createHash('sha256').update(raw).digest('hex'),
      bytes: Buffer.byteLength(raw),
    });
    await writeFile(path.join(directory, `${id}.txt`), raw);
    try {
      const data = JSON.parse(raw);
      const rows = Array.isArray(data) ? data : data.data;
      record.sample = Array.isArray(rows)
        ? { count: rows.length, first: rows[0], last: rows.at(-1) }
        : data;
    } catch {
      record.sample = { format: 'not-json' };
    }
  } catch (error) {
    record.error = error.cause?.code ?? error.name;
  }
  results.push(record);
  console.log(JSON.stringify(record));
}
await writeFile(
  path.join(directory, 'report.json'),
  JSON.stringify({ checked_at: stamp, results }, null, 2),
);
console.log(directory);
