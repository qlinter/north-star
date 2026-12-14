'use client';
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { Dashboard } from '../../shared/dashboard';
import { refreshStatus, startupUpdateNeeded } from '../../shared/refresh-status';
import { expireDashboard } from '../../shared/market-policy';
import { readMarketData, updateMarketData } from './market-request';
type DataContext = {
  data: Dashboard | null;
  error: string | null;
  checking: boolean;
  starting: boolean;
  notice: string | null;
  refresh: () => Promise<void>;
};
const Context = createContext<DataContext>({
  data: null,
  error: null,
  checking: false,
  starting: false,
  notice: null,
  refresh: async () => {},
});
export function DataProvider({
  children,
  initial,
}: {
  children: React.ReactNode;
  initial: Dashboard | null;
}) {
  const [data, setData] = useState(initial);
  const startupRequired = startupUpdateNeeded(initial);
  const startup = useRef(startupRequired);
  const [starting, setStarting] = useState(startupRequired);
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(startupRequired);
  const notice = checking
    ? starting
      ? '正在更新启动行情…'
      : '正在检查行情更新…'
    : data
      ? refreshStatus(data)
      : null;
  const busy = useRef(false),
    mounted = useRef(true);
  const activeRefresh = useRef<AbortController | null>(null);
  const accept = useCallback((next: Dashboard) => {
    if (!mounted.current) return;
    const current = expireDashboard(next, Date.now());
    setData((previous) => (!previous || current.as_of >= previous.as_of ? current : previous));
    setError(null);
  }, []);
  const refresh = useCallback(
    async (onStartup = false) => {
      if (busy.current) return;
      busy.current = true;
      const controller = new AbortController();
      activeRefresh.current = controller;
      if (mounted.current) {
        setChecking(true);
        setError(null);
      }
      try {
        const signal = onStartup
          ? AbortSignal.any([controller.signal, AbortSignal.timeout(45000)])
          : controller.signal;
        await updateMarketData(signal, accept, fetch, { startup: onStartup });
      } catch {
        if (mounted.current) {
          setError(
            onStartup
              ? '启动更新暂未完成，保留已有数据与原始时间，可在设置查看后台状态。'
              : '暂时无法连接本机服务，保留上次显示的数据。',
          );
        }
      } finally {
        busy.current = false;
        activeRefresh.current = null;
        if (mounted.current) {
          setChecking(false);
          setStarting(false);
        }
      }
    },
    [accept],
  );
  useEffect(() => {
    mounted.current = true;
    const controller = new AbortController();
    let reading = false;
    const ageCache = () => {
      const now = Date.now();
      setData((previous) => (previous ? expireDashboard(previous, now) : null));
    };
    const check = async () => {
      ageCache();
      if (document.hidden || reading || busy.current || controller.signal.aborted) return;
      reading = true;
      try {
        const result = await readMarketData(controller.signal);
        if (!controller.signal.aborted) accept(result.dashboard);
      } catch {
        if (!controller.signal.aborted) setError('暂时无法读取更新，保留上次显示的数据。');
      } finally {
        reading = false;
      }
    };
    const initialCheck = setTimeout(() => {
      if (startup.current) {
        startup.current = false;
        void refresh(true);
      } else void check();
    }, 0);
    const poll = setInterval(check, 30000);
    const expiry = setInterval(ageCache, 5000);
    document.addEventListener('visibilitychange', check);
    return () => {
      mounted.current = false;
      controller.abort();
      activeRefresh.current?.abort();
      clearTimeout(initialCheck);
      clearInterval(poll);
      clearInterval(expiry);
      document.removeEventListener('visibilitychange', check);
    };
  }, [accept, refresh]);
  return (
    <Context.Provider value={{ data, error, checking, starting, notice, refresh: () => refresh() }}>
      {children}
    </Context.Provider>
  );
}
export const useData = () => useContext(Context);
