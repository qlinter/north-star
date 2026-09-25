'use client';
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { Dashboard } from '../../shared/dashboard';
import { refreshPending, refreshStatus } from '../../shared/refresh-status';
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
  token: initialToken,
}: {
  children: React.ReactNode;
  initial: Dashboard | null;
  token: string;
}) {
  const [data, setData] = useState(initial);
  const [error, setError] = useState<string | null>(initial ? null : '本地缓存暂不可用');
  const [checking, setChecking] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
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
      setData((previous) =>
        !previous || result.dashboard.as_of >= previous.as_of ? result.dashboard : previous,
      );
      token.current = result.token;
      setError(null);
    }
    return result.dashboard as Dashboard;
  }, []);
  const refresh = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    if (mounted.current) {
      setChecking(true);
      setNotice('正在检查行情更新…');
    }
    try {
      // Reacquire the token after a local server restart before registering a write.
      await read();
      const response = await fetch('/api/data/refresh', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-northstar-token': token.current },
        body: JSON.stringify({ request_id: crypto.randomUUID() }),
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) throw new Error('刷新登记失败');
      let latest = await read();
      const deadline = Date.now() + 45000;
      while (mounted.current && refreshPending(latest) && Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 2000));
        if (!mounted.current) return;
        latest = await read();
      }
      if (mounted.current)
        setNotice(
          refreshPending(latest)
            ? '后台仍在更新，完成后会自动显示；现有数据已保留。'
            : refreshStatus(latest),
        );
    } catch {
      if (mounted.current) {
        setNotice(null);
        setError('暂时无法连接本机服务，保留上次显示的数据。');
      }
    } finally {
      busy.current = false;
      if (mounted.current) setChecking(false);
    }
  }, [read]);
  useEffect(() => {
    mounted.current = true;
    const check = () => {
      if (!document.hidden)
        void read().catch(() => {
          if (mounted.current) setError('暂时无法读取更新，保留上次显示的数据。');
        });
    };
    const initialCheck = setTimeout(check, 0);
    const poll = setInterval(check, 30000);
    document.addEventListener('visibilitychange', check);
    return () => {
      mounted.current = false;
      clearTimeout(initialCheck);
      clearInterval(poll);
      document.removeEventListener('visibilitychange', check);
    };
  }, [read]);
  return (
    <Context.Provider value={{ data, error, checking, notice, refresh }}>
      {children}
    </Context.Provider>
  );
}
export const useData = () => useContext(Context);
