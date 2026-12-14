'use client';
import { useData } from './data-provider';
import { Icon } from '../icon';
export function RefreshControl() {
  const { data, error, checking, notice, refresh } = useData();
  const label = data?.worker_disabled ? '重新读取本机缓存' : '刷新行情';
  return (
    <div className="refresh-control">
      <button
        className="icon-button refresh-button"
        type="button"
        disabled={checking}
        title={error ?? label}
        aria-label={checking ? '刷新中' : label}
        onClick={() => void refresh()}
      >
        <Icon name="refresh" size={20} />
      </button>
      <span
        className={error || notice ? 'refresh-feedback' : 'sr-only'}
        role="status"
        aria-live="polite"
      >
        {error ?? notice}
      </span>
    </div>
  );
}
