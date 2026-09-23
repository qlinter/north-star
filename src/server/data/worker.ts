import 'server-only';
import { randomUUID } from 'node:crypto';
import type Database from 'better-sqlite3';
import { claim, guideDashboard, finish, heartbeat } from '../db/feeds.ts';
import { readDataKeys } from '../config.ts';
import { fetchFeed, SourceError } from './adapters.ts';
import { needsMarketFallback } from '../../shared/market-policy.ts';
import { isHistoryJob } from '../../config/history.ts';
import { fetchHistory, needsHistoryFallback } from './history.ts';
import { BTC_CORE_JOB } from '../../config/btc-core.ts';
import { fetchBtcCost } from './btc-core.ts';
import { guideJobIds } from '../../config/guide-policy.ts';

export async function workOnce(
  db: Database.Database,
  owner = randomUUID(),
  transport: typeof fetch = fetch,
  allowedJobs: readonly string[] = guideJobIds,
) {
  const started = new Date().toISOString();
  heartbeat(db, started);
  const job = claim(db, owner, started, allowedJobs);
  if (!job) return false;
  try {
    if (job.id.startsWith('history-cb-btc-') && !needsHistoryFallback(db, started)) {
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
    if (job.id === 'cg-quotes') {
      if (!needsMarketFallback(guideDashboard(db).values)) {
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
    }
    const result = await (job.id === BTC_CORE_JOB
      ? fetchBtcCost(db, transport)
      : isHistoryJob(job.id)
        ? fetchHistory(job.id, readDataKeys(), transport)
        : fetchFeed(job.id, readDataKeys(), transport));
    finish(db, job.id, owner, result, started, new Date().toISOString());
  } catch (error) {
    const state = error instanceof SourceError ? error.state : 'failed';
    const message =
      error instanceof SourceError
        ? error.message
        : '请求超时、网络不可达或响应格式不兼容；保留旧值并退避重试';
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
  heartbeat(db);
  return true;
}
