'use client';
import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent,
  type MouseEvent,
} from 'react';
import type { FeedValue } from '../../shared/dashboard';
import { exactValue, formatted } from './format';

function tooltipPosition(element: HTMLSpanElement): CSSProperties {
  const rect = element.getBoundingClientRect();
  return {
    left: Math.max(16, Math.min(rect.right - 240, window.innerWidth - 256)),
    ...(rect.bottom < window.innerHeight - 160
      ? { top: rect.bottom + 8 }
      : { bottom: Math.max(16, window.innerHeight - rect.top + 8) }),
  };
}

function ReadingValue({ reading }: { reading: FeedValue }) {
  const id = useId();
  const [position, setPosition] = useState<CSSProperties | null>(null);
  const anchor = useRef<HTMLSpanElement>(null);
  const closing = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelClose = () => {
    if (closing.current) clearTimeout(closing.current);
  };
  const leave = () => {
    cancelClose();
    if (document.activeElement !== anchor.current)
      closing.current = setTimeout(() => setPosition(null), 180);
  };
  const exact = exactValue(reading);
  const open = (event: FocusEvent<HTMLSpanElement> | MouseEvent<HTMLSpanElement>) => {
    if (exact === null) return;
    cancelClose();
    setPosition(tooltipPosition(event.currentTarget));
  };
  useEffect(() => {
    if (!position) return;
    const close = () => setPosition(null);
    const scroll = () => {
      const element = anchor.current;
      const rect = element?.getBoundingClientRect();
      if (
        element &&
        document.activeElement === element &&
        rect &&
        rect.bottom > 0 &&
        rect.top < window.innerHeight &&
        rect.right > 0 &&
        rect.left < window.innerWidth
      )
        setPosition(tooltipPosition(element));
      else close();
    };
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    window.addEventListener('scroll', scroll, true);
    window.addEventListener('resize', close);
    window.addEventListener('keydown', keydown);
    return () => {
      cancelClose();
      window.removeEventListener('scroll', scroll, true);
      window.removeEventListener('resize', close);
      window.removeEventListener('keydown', keydown);
    };
  }, [position]);
  return (
    <span className="feed-value" aria-label={`${reading.label}：${formatted(reading)}`}>
      <span
        ref={anchor}
        title={!position && exact !== null ? exact : undefined}
        tabIndex={exact !== null ? 0 : undefined}
        aria-label={`${reading.label}：${formatted(reading)}${reading.stale ? '，已过期' : reading.issue ? '，来源有缺口' : ''}`}
        aria-describedby={position ? id : undefined}
        onFocus={open}
        onBlur={() => setPosition(null)}
        onMouseEnter={open}
        onMouseLeave={leave}
        onKeyDown={(event) => {
          if (event.key === 'Escape') setPosition(null);
        }}
        className={
          reading.metric.startsWith('change') && reading.value
            ? Number(reading.value) >= 0
              ? 'value-up'
              : 'value-down'
            : ''
        }
      >
        {formatted(reading)}
      </span>
      {position && (
        <span
          className="value-tooltip"
          role="tooltip"
          id={id}
          style={position}
          onMouseEnter={cancelClose}
          onMouseLeave={leave}
        >
          精确值：{exact}
          {reading.stale && <span>已过期，仅供参考</span>}
          {!reading.stale && reading.issue && <span>来源有缺口</span>}
        </span>
      )}
      {reading.stale && <span className="feed-warning">已过期</span>}
      {!reading.stale && reading.issue && reading.value !== null && (
        <span className="feed-warning">来源有缺口</span>
      )}
    </span>
  );
}

export function Value({ reading }: { reading?: FeedValue }) {
  return reading ? <ReadingValue reading={reading} /> : <span className="missing-value">—</span>;
}
