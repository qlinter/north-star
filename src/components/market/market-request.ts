import type { Dashboard } from '../../shared/dashboard';
import { refreshPending } from '../../shared/refresh-status.ts';
import { marketCoverage } from '../../shared/market-policy.ts';

export async function readMarketData(signal?: AbortSignal, transport: typeof fetch = fetch) {
  const timeout = AbortSignal.timeout(10000);
  const response = await transport('/api/dashboard', {
    cache: 'no-store',
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  if (!response.ok) throw new Error('缓存读取失败');
  const result = (await response.json()) as { dashboard: Dashboard; token: string };
  if (!result.dashboard || typeof result.token !== 'string' || !result.token)
    throw new Error('缓存响应不完整');
  return result;
}

function waitForUpdate(signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted();
    const abort = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', abort);
      resolve();
    }, 2000);
    signal.addEventListener('abort', abort, { once: true });
  });
}

// Both automatic supply checks and the overview use the same guarded scheduler.
// The server retains source intervals, active leases and rate-limit backoff.
export async function updateMarketData(
  parent: AbortSignal,
  onRead: (data: Dashboard) => void,
  transport: typeof fetch = fetch,
  options: { startup?: boolean } = {},
) {
  const timeout = AbortSignal.timeout(45000);
  const signal = AbortSignal.any([parent, timeout]);
  const initial = await readMarketData(signal, transport);
  signal.throwIfAborted();
  onRead(initial.dashboard);
  if (initial.dashboard.worker_disabled) return { data: initial.dashboard, pending: false };
  signal.throwIfAborted();
  let latest = initial.dashboard;
  try {
    const response = await transport('/api/data/refresh', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-northstar-token': initial.token },
      body: JSON.stringify({ request_id: crypto.randomUUID() }),
      signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
    });
    if (!response.ok) throw new Error('更新登记失败');
    latest = (await readMarketData(signal, transport)).dashboard;
    signal.throwIfAborted();
    onRead(latest);

    const waiting = () => {
      const coverage = marketCoverage(latest.values);
      return refreshPending(latest) && (!options.startup || coverage.fresh < coverage.total);
    };
    while (waiting()) {
      await waitForUpdate(signal);
      latest = (await readMarketData(signal, transport)).dashboard;
      signal.throwIfAborted();
      onRead(latest);
    }
    return { data: latest, pending: waiting() };
  } catch (error) {
    if (timeout.aborted && !parent.aborted) return { data: latest, pending: true };
    throw error;
  }
}
