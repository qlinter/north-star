'use client';
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { Dashboard } from '../shared/dashboard';
type DataContext = {
  data: Dashboard | null;
  error: string | null;
  checking: boolean;
  refresh: () => Promise<void>;
};
const Context = createContext<DataContext>({
  data: null,
  error: null,
  checking: false,
  refresh: async () => {},
});
export function DataProvider({
  children,
  initial,
  token: initialToken,
}: {
  children: React.ReactNode;
  initial: Dashboard | null;
  token: string;
}) {
  const [data, setData] = useState(initial);
  const [error, setError] = useState<string | null>(initial ? null : '本地缓存暂不可用');
  const [checking, setChecking] = useState(false);
  const token = useRef(initialToken),
    busy = useRef(false),
    mounted = useRef(true);
  const read = useCallback(async () => {
    const response = await fetch('/api/dashboard', {
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error('缓存读取失败');
    const result = await response.json();
    if (mounted.current) {
      setData(result.dashboard);
      token.current = result.token;
      setError(null);
    }
  }, []);
  const refresh = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    if (mounted.current) setChecking(true);
    try {
      if (!token.current) await read();
      const response = await fetch('/api/data/refresh', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-northstar-token': token.current },
        body: JSON.stringify({ request_id: crypto.randomUUID() }),
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) throw new Error('刷新登记失败');
      await read();
    } catch {
      if (mounted.current) setError('暂时无法连接本机服务，保留上次显示的数据。');
    } finally {
      busy.current = false;
      if (mounted.current) setChecking(false);
    }
  }, [read]);
  useEffect(() => {
    mounted.current = true;
    const initialCheck = setTimeout(() => {
      void refresh();
    }, 0);
    const poll = setInterval(() => {
      if (!document.hidden)
        void read().catch(() => {
          if (mounted.current) setError('暂时无法读取更新，保留上次显示的数据。');
        });
    }, 10000);
    const update = setInterval(() => {
      if (!document.hidden) void refresh();
    }, 300000);
    const visible = () => {
      if (!document.hidden) void refresh();
    };
    document.addEventListener('visibilitychange', visible);
    return () => {
      mounted.current = false;
      clearTimeout(initialCheck);
      clearInterval(poll);
      clearInterval(update);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [read, refresh]);
  return <Context.Provider value={{ data, error, checking, refresh }}>{children}</Context.Provider>;
}
export const useData = () => useContext(Context);
