'use client';
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { Dashboard } from '../../shared/dashboard';
import { refreshStatus } from '../../shared/refresh-status';
import { readMarketData, updateMarketData } from './market-request';
type DataContext = {
  data: Dashboard | null;
  error: string | null;
  checking: boolean;
  notice: string | null;
  refresh: () => Promise<void>;
};
const Context = createContext<DataContext>({
  data: null,
  error: null,
  checking: false,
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
  const [error, setError] = useState<string | null>(initial ? null : '本地缓存暂不可用');
  const [checking, setChecking] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const busy = useRef(false),
    mounted = useRef(true);
  const activeRefresh = useRef<AbortController | null>(null);
  const accept = useCallback((next: Dashboard) => {
    if (!mounted.current) return;
    setData((previous) => (!previous || next.as_of >= previous.as_of ? next : previous));
    setError(null);
  }, []);
  const refresh = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    const controller = new AbortController();
    activeRefresh.current = controller;
    if (mounted.current) {
      setChecking(true);
      setNotice('正在检查行情更新…');
    }
    try {
      const result = await updateMarketData(controller.signal, accept);
      if (mounted.current)
        setNotice(
          result.pending
            ? '后台仍在更新，完成后会自动显示；现有数据已保留。'
            : refreshStatus(result.data),
        );
    } catch {
      if (mounted.current) {
        setNotice(null);
        setError('暂时无法连接本机服务，保留上次显示的数据。');
      }
    } finally {
      busy.current = false;
      activeRefresh.current = null;
      if (mounted.current) setChecking(false);
    }
  }, [accept]);
  useEffect(() => {
    mounted.current = true;
    const controller = new AbortController();
    let reading = false;
    const check = async () => {
      if (document.hidden || reading || controller.signal.aborted) return;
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
    const initialCheck = setTimeout(check, 0);
    const poll = setInterval(check, 30000);
    document.addEventListener('visibilitychange', check);
    return () => {
      mounted.current = false;
      controller.abort();
      activeRefresh.current?.abort();
      clearTimeout(initialCheck);
      clearInterval(poll);
      document.removeEventListener('visibilitychange', check);
    };
  }, [accept]);
  return (
    <Context.Provider value={{ data, error, checking, notice, refresh }}>
      {children}
    </Context.Provider>
  );
}
export const useData = () => useContext(Context);
