import type { LocalIssue } from './storage.ts';

export const runStates = ['succeeded', 'partial', 'failed', 'blocked', 'standby'] as const;
export type RunState = (typeof runStates)[number];
export type DiagnosticIssue = { code: string; title: string; action: string };

// Return only fixed descriptions: persisted errors may come from older app versions.
export function sourceIssue(error: string | null, state: string): DiagnosticIssue | null {
  if (state === 'standby') return null;
  if (error?.includes('HTTP 429'))
    return {
      code: 'RATE_LIMITED',
      title: '来源限流',
      action: '等待限流结束；刷新不会绕过来源要求的等待时间。',
    };
  if (state === 'blocked' || /HTTP (401|402|403)/.test(error ?? ''))
    return {
      code: 'ACCESS_DENIED',
      title: '来源拒绝访问',
      action: '检查接口权限或 Key 配置；同时查看备用来源是否可用。',
    };
  if (error?.includes('域名解析失败'))
    return {
      code: 'DNS_FAILURE',
      title: '域名解析失败',
      action: '检查网络和系统代理；代理设置变更后重启应用。',
    };
  if (error?.includes('连接失败或超时'))
    return {
      code: 'CONNECTION_FAILURE',
      title: '连接失败或超时',
      action: '检查网络及系统代理是否可用；恢复后等待下一次自动采集。',
    };
  if (/HTTP 5\d\d/.test(error ?? ''))
    return {
      code: 'UPSTREAM_UNAVAILABLE',
      title: '上游服务异常',
      action: '保留缓存并等待自动重试，暂时使用另一来源。',
    };
  if (state === 'partial')
    return {
      code: 'PARTIAL_DATA',
      title: '本轮数据不完整',
      action: '缺项将尝试备用来源；旧值仍保留原始时间。',
    };
  if (state === 'failed' || error)
    return {
      code: 'SOURCE_FAILURE',
      title: '请求失败或数据不兼容',
      action: '查看最近记录判断是否持续发生；持续失败时导出诊断供排查。',
    };
  return null;
}

export type DiagnosticRun = {
  source: 'coinmarketcap' | 'coingecko';
  started_at: string;
  finished_at: string;
  state: RunState;
  count: number;
  issue: DiagnosticIssue | null;
};
export type DiagnosticSource = {
  quotes: number;
  attempts: number;
  succeeded: number;
  limited: number;
  id: 'coinmarketcap' | 'coingecko';
  state: string;
  last_attempt: string | null;
  last_success: string | null;
  next_run: string;
  failures: number;
  limited_until: string | null;
  lease_until: string | null;
  schedule: 'running' | 'lease_expired' | 'rate_limited' | 'due' | 'scheduled';
  issue: DiagnosticIssue | null;
  coverage: { fresh: number; stale: number; missing: number; total: number };
};
export type DataDiagnostics = {
  format_version: 1;
  app_version: string;
  checked_at: string;
  storage: { state: 'ready' | 'unavailable'; issue: LocalIssue | null };
  worker: { state: 'online' | 'offline' | 'disabled' | 'unknown'; heartbeat_at: string | null };
  coverage: { fresh: number; stale: number; missing: number; total: number } | null;
  // Additive field: coverage retains the original five-field diagnostic contract.
  overview_coverage: { fresh: number; stale: number; missing: number; total: number } | null;
  sources: DiagnosticSource[];
  history: {
    since: string;
    first_record_at: string | null;
    last_record_at: string | null;
    sample_limit: number;
    truncated: boolean;
    counts: Record<RunState, number>;
    recent: DiagnosticRun[];
  } | null;
};
