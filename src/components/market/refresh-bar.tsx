'use client';
import { useData } from '../data-provider';
import { Icon } from '../icon';
export function RefreshBar() {
  const { error, checking, refresh } = useData();
  return (
    <div className="refresh-bar">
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
      <span className="sr-only" aria-live="polite">
        {checking ? '刷新中' : error}
      </span>
    </div>
  );
}
