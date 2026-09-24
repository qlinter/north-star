// Only stable categories reach logs or the health response. Native errors can
// contain local paths and configuration, so never print their raw messages.
export type LocalIssue =
  | 'CONFIG_INVALID'
  | 'SCHEMA_UNSUPPORTED'
  | 'SCHEMA_INCOMPLETE'
  | 'DATABASE_UNAVAILABLE'
  | 'DATABASE_ERROR';

export function localIssue(error: unknown): LocalIssue {
  const message = error instanceof Error ? error.message : '';
  if (message === 'Invalid local configuration') return 'CONFIG_INVALID';
  if (message === 'Unsupported database version') return 'SCHEMA_UNSUPPORTED';
  if (
    /^(Market (schema|jobs|bindings) incomplete|Asset profile changed|Binding changed)/.test(
      message,
    )
  )
    return 'SCHEMA_INCOMPLETE';
  const code = error && typeof error === 'object' && 'code' in error ? error.code : null;
  if (
    code === 'SQLITE_CANTOPEN' ||
    code === 'SQLITE_READONLY' ||
    code === 'SQLITE_BUSY' ||
    code === 'EACCES' ||
    code === 'EEXIST' ||
    code === 'ENOTDIR'
  )
    return 'DATABASE_UNAVAILABLE';
  return 'DATABASE_ERROR';
}

const reported = new Map<string, number>();
export function reportLocalFailure(operation: string, error: unknown) {
  const issue = localIssue(error);
  const key = `${operation}:${issue}`;
  const now = Date.now();
  if (now - (reported.get(key) ?? 0) > 60_000) {
    console.error(
      `[Northstar] ${operation}: ${issue}. Check the data directory and local configuration.`,
    );
    reported.set(key, now);
  }
  return issue;
}
