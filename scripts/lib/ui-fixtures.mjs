import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import Database from 'better-sqlite3';

// Each synchronous set of fixture changes is atomic. Do not hold a connection while driving the browser.
export function withFixture(dataDir, seed) {
  const db = new Database(path.join(dataDir, 'northstar.sqlite'), { fileMustExist: true });
  try {
    db.transaction(seed)(db);
  } finally {
    db.close();
  }
}

export function observationWriter(db, version, marker) {
  const insert = db.prepare(
    'INSERT INTO feed_observations (id,binding_id,value,observed_at,source_published_at,fetched_at,available_at,revision,response_sha256,adapter_version) VALUES (?,?,?,?,?,?,?,1,?,?)',
  );
  const hash = marker.repeat(64);
  return (binding, value, stamp) =>
    insert.run(
      crypto.randomUUID(),
      binding,
      String(value),
      stamp,
      stamp,
      stamp,
      stamp,
      hash,
      version,
    );
}

export async function seedWorkspace(dataDir, stamp) {
  withFixture(dataDir, (db) => {
    const insert = observationWriter(db, 'ui-fixture', 'a');
    for (const [binding, value] of [
      ['btc:price', '12345.6789'],
      ['btc:circulating', '20999999.12345678'],
      ['btc:totalSupply', '20999999.9'],
      ['aave:circulating', '15430000.123456789'],
      ['aave:totalSupply', '16000000'],
    ])
      insert('coinmarketcap:' + binding + ':v1', value, stamp);
    db.prepare(
      "UPDATE feed_jobs SET state='succeeded', last_attempt=?, last_success=?, next_run=?, error=NULL WHERE id IN ('cmc-quotes','cg-quotes')",
    ).run(stamp, stamp, new Date(Date.now() + 3600000).toISOString());
  });
  await writeFile(
    path.join(dataDir, 'news-cache.v1.json'),
    JSON.stringify({
      format_version: 1,
      sources: ['cointelegraph', 'coindesk'].map((id) => ({
        id,
        attempted_at: stamp,
        succeeded_at: stamp,
        next_attempt_at: new Date(Date.now() + 3600000).toISOString(),
        error: null,
        etag: null,
        modified: null,
        items: Array.from({ length: 12 }, (_, index) => ({
          source: index % 2 ? 'coindesk' : 'cointelegraph',
          title:
            [
              index === 0 ? 'BTC security exploit report' : 'Security exploit report',
              'Regulatory policy update',
              'Protocol mainnet upgrade',
              'Market liquidity report',
              'Industry company news',
            ][index % 5] +
            ' ' +
            index,
          url:
            (index % 2
              ? 'https://www.coindesk.com/markets/ui-fixture-'
              : 'https://cointelegraph.com/news/ui-fixture-') + index,
          published_at: new Date(Date.now() - (index + 1) * 60000).toISOString(),
          topic: ['security', 'regulation', 'technology', 'market', 'industry'][index % 5],
        })).filter((item) => item.source === id),
      })),
    }),
  );
}
