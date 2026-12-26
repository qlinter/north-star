'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { notesUrl, readJson } from '../journal/client';

export function ReviewLink({ day }: { day: string }) {
  const [due, setDue] = useState<number | null>(null);
  useEffect(() => {
    let active = true;
    let seq = 0;
    async function check() {
      if (document.hidden) return;
      const id = ++seq;
      try {
        const result = await readJson<{ due: number }>(notesUrl + '?summary=due');
        if (active && id === seq) setDue(result.due);
      } catch {
        if (active && id === seq) setDue(null);
      }
    }
    void check();
    document.addEventListener('visibilitychange', check);
    window.addEventListener('northstar:journal-saved', check);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('northstar:journal-saved', check);
    };
  }, [day]);
  return (
    <Link
      className="review-link"
      href={due ? '/research?review=due' : '/research'}
      prefetch={false}
    >
      {due ? '待复盘 ' + due + ' 篇' : '研究笔记'} →
    </Link>
  );
}
