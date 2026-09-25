'use client';

import { sources } from '../../config/feeds';
import type { DataDiagnostics, DiagnosticSource } from '../../shared/data-diagnostics';
import { useDataDiagnostics } from './use-data-diagnostics';
import { dateLabel } from './format';
import { RefreshControl } from './refresh-control';

const stateNames: Record<string, string> = {
  queued: '待采集',
  running: '更新中',
  succeeded: '已取得',
  partial: '部分覆盖',
  blocked: '需要权限',
  failed: '更新失败',
  standby: '备用待命',
};
const workerNames = {
  online: '采集进程在线',
  offline: '未检测到活动心跳',
  disabled: '采集进程已禁用',
  unknown: '进程状态未知',
};
const storageActions: Record<string, string> = {
  CONFIG_INVALID: '请检查本地数据目录配置是否为空或无效。',
  SCHEMA_UNSUPPORTED: '数据库版本高于当前应用，请使用匹配版本，勿覆盖或降级数据库。',
  SCHEMA_INCOMPLETE: '数据库结构不完整或需要升级，请检查启动日志，勿删除原始数据。',
  DATABASE_UNAVAILABLE: '检查数据目录是否可访问、是否被其他程序占用，以及磁盘权限。',
  DATABASE_ERROR: '本地数据库读取异常，请保留原库并导出诊断供排查。',
};
function nextLabel(source: DiagnosticSource, online: boolean) {
  if (source.schedule === 'running') return '正在采集，租约截至';
  if (!online) return '计划检查（进程恢复后）';
  if (source.schedule === 'rate_limited') return '限流后最早重试';
  if (source.schedule === 'lease_expired') return '任务租约已过期，等待接管';
  if (source.schedule === 'due') return '已到期，等待调度';
  return source.state === 'standby'
    ? '下次条件检查'
    : source.state === 'failed' || source.state === 'blocked'
      ? '下次重试'
      : '下次检查';
}

export function SourceStatus({ initial }: { initial: DataDiagnostics }) {
  const { report, updateFailed, exporting, exportError, download } = useDataDiagnostics(initial);
  const { coverage, history } = report;
  const online = report.worker.state === 'online';
  return (
    <section className="panel source-panel">
      <div className="section-heading">
        <h2>数据来源</h2>
        <div className="diagnostic-actions">
          <button
            type="button"
            className="button diagnostic-export"
            disabled={exporting}
            onClick={() => void download()}
          >
            {exporting ? '正在导出…' : '导出诊断'}
          </button>
          <RefreshControl />
        </div>
      </div>
      <div className="diagnostic-summary">
        <div className="diagnostic-health">
          <span className="badge">
            {report.storage.state === 'ready' ? '本地缓存可读' : '本地缓存不可读'}
          </span>
          <span className="badge">{workerNames[report.worker.state]}</span>
          <span>总览有效字段：{coverage ? `${coverage.fresh} / ${coverage.total}` : '未知'}</span>
        </div>
        <p>
          诊断时间：{dateLabel(report.checked_at)} · 最近心跳：
          {dateLabel(report.worker.heartbeat_at)}
        </p>
        {updateFailed && (
          <p role="alert" className="source-error">
            诊断或缓存更新失败；以下为上次读取结果，不能视为当前状态。
          </p>
        )}
        {report.storage.state === 'unavailable' && (
          <p role="alert" className="source-error">
            {storageActions[report.storage.issue ?? 'DATABASE_ERROR']}（{report.storage.issue}）
          </p>
        )}
        {report.storage.state === 'ready' && !online && (
          <p className="source-error">
            {report.worker.state === 'disabled'
              ? '当前配置禁止后台采集，不会自动重试。'
              : '应用可能刚启动或采集进程已停止；先等待一次状态更新，若持续离线，请重启应用并导出诊断。'}
            已有缓存可读，但不保证继续更新。
          </p>
        )}
        {coverage && (coverage.stale > 0 || coverage.missing > 0) && (
          <p className="source-error">
            {coverage.stale} 项仅有过期值，{coverage.missing}{' '}
            项没有缓存；旧值保持原始时间，缺失项不会以零代替。
          </p>
        )}
        {exportError && (
          <p role="alert" className="source-error">
            {exportError}
          </p>
        )}
      </div>
      <div className="source-grid">
        {report.sources.map((source) => {
          const definition = sources.find((item) => item.id === source.id)!;
          return (
            <article className="source-card" key={source.id}>
              <div className="section-heading">
                <a href={definition.url} target="_blank" rel="noreferrer">
                  <strong>{definition.name} ↗</strong>
                </a>
                <span className="badge">{stateNames[source.state]}</span>
              </div>
              <p>
                {source.id === 'coinmarketcap' ? '首选行情来源' : '备用行情来源'} ·{' '}
                {source.coverage.fresh} / {source.coverage.total} 项在有效期
              </p>
              {source.state === 'standby' && (
                <p>最近一次检查无需请求备用接口；待命不代表故障，下次检查会重新判断。</p>
              )}
              {source.issue && (
                <div className="diagnostic-issue">
                  <strong>{source.issue.title}</strong>
                  <p>{source.issue.action}</p>
                </div>
              )}
              <dl className="diagnostic-values">
                <div>
                  <dt>最近尝试</dt>
                  <dd>{dateLabel(source.last_attempt)}</dd>
                </div>
                <div>
                  <dt>最近取得数据</dt>
                  <dd>{source.last_success ? dateLabel(source.last_success) : '尚未成功取得'}</dd>
                </div>
                <div>
                  <dt>{nextLabel(source, online)}</dt>
                  <dd>
                    {source.next_run <= report.checked_at
                      ? online
                        ? '等待自动执行'
                        : '等待采集进程恢复'
                      : dateLabel(source.next_run)}
                  </dd>
                </div>
                <div>
                  <dt>连续失败轮次</dt>
                  <dd>{source.failures}</dd>
                </div>
              </dl>
              <small>
                取得时间记录成功采集（可能部分覆盖），不是报价时间。来源项数含供给字段。
              </small>
            </article>
          );
        })}
      </div>
      {history && (
        <div className="diagnostic-history">
          <h3>近 7 天采集记录</h3>
          <p>
            完整 {history.counts.succeeded} · 部分 {history.counts.partial} · 失败{' '}
            {history.counts.failed} · 拒绝访问 {history.counts.blocked} · 备用待命{' '}
            {history.counts.standby}
          </p>
          <p>
            实际记录区间：{dateLabel(history.first_record_at)} — {dateLabel(history.last_record_at)}
            。待命不计作外站请求；记录区间不代表持续在线时长。
          </p>
          {history.truncated && (
            <p>仅统计最新 {history.sample_limit} 条记录，窗口内更早记录未计入。</p>
          )}
          <details>
            <summary>查看最近 {history.recent.length} 次记录</summary>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>完成时间</th>
                    <th>来源</th>
                    <th>结果</th>
                    <th>取得项数</th>
                    <th>原因</th>
                  </tr>
                </thead>
                <tbody>
                  {history.recent.map((run, index) => (
                    <tr key={`${run.finished_at}-${index}`}>
                      <td>{dateLabel(run.finished_at)}</td>
                      <td>{run.source === 'coinmarketcap' ? 'CoinMarketCap' : 'CoinGecko'}</td>
                      <td>{stateNames[run.state]}</td>
                      <td>{run.count}</td>
                      <td>{run.issue?.title ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
          {!history.recent.length && <p>当前窗口尚无采集记录，需实际运行后积累。</p>}
        </div>
      )}
      <p className="diagnostic-footnote">
        诊断仅读取本地记录，不触发外站采集。导出仅含版本、时间、状态、计数及脱敏故障类别，不含密钥、代理地址、私人笔记或原始响应。
      </p>
    </section>
  );
}
