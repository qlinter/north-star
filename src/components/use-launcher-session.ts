'use client';

import { useEffect } from 'react';

function connect(signal: AbortSignal) {
  if (signal.aborted) return;
  return new Promise<void>((resolve) => {
    const stream = new EventSource('/launcher/session');
    function finish() {
      stream.close();
      signal.removeEventListener('abort', finish);
      resolve();
    }
    signal.addEventListener('abort', finish, { once: true });
    stream.onerror = () => {
      if (stream.readyState === EventSource.CLOSED) finish();
    };
  });
}

export function useLauncherSession() {
  useEffect(() => {
    let connection: AbortController | undefined;
    function open() {
      if (connection) return;
      connection = new AbortController();
      const { signal } = connection;
      // Share one HTTP connection across tabs, leaving sockets for page requests.
      // When its owner closes, another open tab acquires the lock automatically.
      if (navigator.locks) {
        void navigator.locks
          .request('northstar-browser-session', { signal }, () => connect(signal))
          .catch(() => connect(signal));
      } else {
        void connect(signal);
      }
    }
    function close() {
      connection?.abort();
      connection = undefined;
    }
    open();
    window.addEventListener('pagehide', close);
    window.addEventListener('pageshow', open);
    return () => {
      window.removeEventListener('pagehide', close);
      window.removeEventListener('pageshow', open);
      close();
    };
  }, []);
}
