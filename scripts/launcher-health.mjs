const issues = new Set([
  'CONFIG_INVALID',
  'SCHEMA_UNSUPPORTED',
  'SCHEMA_INCOMPLETE',
  'DATABASE_UNAVAILABLE',
  'DATABASE_ERROR',
]);

export function classifyHealth(status, body) {
  if (!body || body.app !== 'northstar') return { state: 'unreachable' };
  if (body.storage?.state !== 'ready' || status !== 200)
    return {
      state: 'storage_unavailable',
      issue: issues.has(body.storage?.issue) ? body.storage.issue : 'DATABASE_ERROR',
    };
  return {
    state: 'ready',
    worker: body.ingestion === 'worker_online' ? 'online' : 'starting_or_offline',
  };
}
