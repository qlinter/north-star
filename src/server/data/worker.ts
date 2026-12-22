import 'server-only';
import { randomUUID } from 'node:crypto';
import type Database from 'better-sqlite3';
import { claim, finish, heartbeat } from '../db/feed-jobs.ts';
import { guideValues } from '../db/feeds.ts';
import { readDataKeys } from '../config.ts';
import { fetchFeed, SourceError, sourceFailureMessage } from './adapters.ts';
import { needsMarketFallback } from '../../shared/market-policy.ts';
import { isHistoryJob } from '../../config/history.ts';
import { BTC_CORE_JOB } from '../../config/btc-core.ts';
import { guideJobIds } from '../../config/guide-policy.ts';

function primaryQuotesReady(db: Database.Database) {
  const now = new Date().toISOString();
  const primary = guideValues(db, now, (binding) => binding.source === 'coinmarketcap');
  return !needsMarketFallback(primary);
}

export async function workOnce(
  db: Database.Database,
  owner = randomUUID(),
  transport: typeof fetch = fetch,
  allowedJobs: readonly string[] = guideJobIds,
) {
  const started = new Date().toISOString();
  heartbeat(db, started, 15);
  const job = claim(db, owner, started, allowedJobs);
  if (!job) return false;
  try {
    const history = isHistoryJob(job.id) ? await import('./history.ts') : null;
    const standby =
      (history &&
        job.id.startsWith('history-cb-btc-') &&
        !history.needsHistoryFallback(db, started)) ||
      (job.id === 'cg-quotes' && primaryQuotesReady(db));
    if (standby) {
      finish(
        db,
        job.id,
        owner,
        { readings: [], hash: null, state: 'standby', error: null },
        started,
        new Date().toISOString(),
      );
      return true;
    }
    const result = await (job.id === BTC_CORE_JOB
      ? (await import('./btc-core.ts')).fetchBtcCost(db, transport)
      : history
        ? history.fetchHistory(job.id, readDataKeys(), transport)
        : fetchFeed(job.id, readDataKeys(), transport));
    finish(db, job.id, owner, result, started, new Date().toISOString());
  } catch (error) {
    const state = error instanceof SourceError ? error.state : 'failed';
    const message = error instanceof SourceError ? error.message : sourceFailureMessage(error);
    finish(
      db,
      job.id,
      owner,
      {
        readings: [],
        hash: null,
        state,
        error: message,
        source_backoff_seconds:
          error instanceof SourceError ? error.sourceBackoffSeconds : undefined,
      },
      started,
      new Date().toISOString(),
    );
  }
  heartbeat(db, new Date().toISOString(), 15);
  return true;
}
