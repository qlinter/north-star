'use client';

import { useId, useState, useRef } from 'react';
import { Icon } from '../icon';

export function CopyMetricLink({ metric, title }: { metric: string; title: string }) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'manual'>('idle');
  const [url, setUrl] = useState('');
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const close = () => {
    setStatus('idle');
    button.current?.focus();
  };
  const label = status === 'copied' ? '链接已复制' : '复制指标链接';
  async function copy() {
    const link = new URL(window.location.pathname, window.location.origin);
    link.hash = `metric-${metric}`;
    try {
      await navigator.clipboard.writeText(link.href);
      setStatus('copied');
    } catch {
      setUrl(link.href);
      setStatus('manual');
    }
  }
  return (
    <div className="metric-link-control">
      <button
        type="button"
        className="metric-copy"
        ref={button}
        title={label}
        aria-label={`${label}：${title}`}
        aria-expanded={status === 'manual'}
        aria-controls={status === 'manual' ? id : undefined}
        onClick={copy}
      >
        <Icon name={status === 'copied' ? 'check' : 'link'} size={16} />
      </button>
      <span className="sr-only" role="status">
        {status === 'copied' ? `${title}的链接已复制` : ''}
      </span>
      {status === 'manual' && (
        <div className="metric-copy-fallback" id={id}>
          <label htmlFor={`${id}-input`}>请选择并复制链接</label>
          <input
            id={`${id}-input`}
            ref={(element) => {
              element?.focus();
              element?.select();
            }}
            value={url}
            readOnly
            onFocus={(event) => event.currentTarget.select()}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                close();
              }
            }}
          />
          <button type="button" onClick={close}>
            收起
          </button>
        </div>
      )}
    </div>
  );
}
