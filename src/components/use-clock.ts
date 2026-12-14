'use client';
import { useEffect, useState } from 'react';
// Server timestamp for hydration, wall clock after mounting and on resume.
export function useClock(initial: number, interval = 15000) {
  const [now, setNow] = useState(initial);
  useEffect(() => {
    function tick() {
      if (!document.hidden) setNow(Date.now());
    }
    const id = setInterval(tick, interval);
    const start = setTimeout(tick, 0);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearTimeout(start);
      clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [interval]);
  return now;
}
