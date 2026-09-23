'use client';
import { useData } from '../data-provider';
export function RefreshBar() {
  const { data, error, checking, refresh } = useData();
  const running = data?.jobs.some((job) => job.state === 'running');
  return (
    <div className="refresh-bar">
      <div aria-live="polite">
        <strong>
          {error ??
            (running
              ? '正在获取到期数据…'
              : data?.worker_online
                ? '后台更新已开启'
                : '等待后台连接')}
        </strong>
        <p>行情约 5 分钟 · 先显示缓存 · 北京时间</p>
        {data && !data.worker_online && (
          <p>后台未在线或正在启动，缓存仍可查看。若持续如此，请重启 Northstar。</p>
        )}
      </div>
      <button className="button" disabled={checking} onClick={() => void refresh()}>
        {checking ? '刷新中…' : '刷新'}
      </button>
    </div>
  );
}
