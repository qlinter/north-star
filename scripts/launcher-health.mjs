import { isLocalIssue } from '../src/shared/storage.ts';

export function classifyHealth(status, body) {
  if (!body || body.app !== 'northstar') return { state: 'unreachable' };
  if (body.storage?.state !== 'ready' || status !== 200)
    return {
      state: 'storage_unavailable',
      issue:
        body.storage?.state === 'not_initialized'
          ? 'NOT_INITIALIZED'
          : isLocalIssue(body.storage?.issue)
            ? body.storage.issue
            : 'DATABASE_ERROR',
    };
  return {
    state: 'ready',
    worker:
      body.ingestion === 'worker_online'
        ? 'online'
        : body.ingestion === 'not_started'
          ? 'disabled'
          : 'starting_or_offline',
  };
}
