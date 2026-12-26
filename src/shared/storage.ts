// Keep this module dependency-free. The launcher reads it before installing packages.
export const localIssues = [
  'CONFIG_INVALID',
  'SCHEMA_UPGRADE_REQUIRED',
  'SCHEMA_UNSUPPORTED',
  'SCHEMA_INCOMPLETE',
  'DATABASE_UNAVAILABLE',
  'DATABASE_ERROR',
] as const;
export type LocalIssue = (typeof localIssues)[number];
export function isLocalIssue(value: unknown): value is LocalIssue {
  return localIssues.some((issue) => issue === value);
}

export type StorageOverview = {
  database: number;
  wal: number;
  shared: number;
  overdue: boolean;
  extraRevisions: number | null;
  backup: { created: string | null; bytes: number; verifiedAt: string | null } | null;
} | null;
