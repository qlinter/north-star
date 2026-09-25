'use client';
import { useData } from './data-provider';
import { Icon } from '../icon';
export function RefreshControl() {
  const { error, checking, notice, refresh } = useData();
  return (
    <div className="refresh-control">
      <button
        className="icon-button refresh-button"
        type="button"
        disabled={checking}
        title={error ?? '刷新行情'}
        aria-label={checking ? '刷新中' : '刷新行情'}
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
