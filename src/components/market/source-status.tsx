'use client';

import { sourceById } from '../../config/market-catalog';
import type { DataDiagnostics } from '../../shared/data-diagnostics';
import { useDataDiagnostics } from './use-data-diagnostics';
import { dateLabel } from './format';
import { ExternalLink } from '../external-link';
import { useData } from './data-provider';

const stateNames: Record<string, string> = {
  queued: '待更新',
  running: '更新中',
  succeeded: '正常',
  partial: '部分数据',
  blocked: '无法访问',
  failed: '更新失败',
  standby: '待命',
};
const workerNames = {
  online: '后台在线',
  offline: '后台离线',
  disabled: '更新已暂停',
  unknown: '更新状态未知',
};
const storageActions: Record<string, string> = {
  CONFIG_INVALID: '请检查本地数据目录配置是否为空或无效。',
  SCHEMA_UNSUPPORTED: '数据库版本高于当前应用，请使用匹配版本，勿覆盖或降级数据库。',
  SCHEMA_INCOMPLETE: '数据库结构不完整或需要升级，请检查启动日志，勿删除原始数据。',
  DATABASE_UNAVAILABLE: '检查数据目录是否可访问、是否被其他程序占用，以及磁盘权限。',
  DATABASE_ERROR: '本地数据库读取异常，请保留原库并导出诊断供排查。',
};

export function SourceStatus({ initial }: { initial: DataDiagnostics }) {
  const { starting } = useData();
  const { report, updateFailed, exporting, exportError, download } = useDataDiagnostics(initial);
  const { history } = report;
  const coverage = report.overview_coverage ?? report.coverage;
  const worker = report.worker.state;
  const hasGaps = coverage && coverage.fresh < coverage.total;
  const status =
    worker === 'disabled'
      ? '自动更新已暂停'
      : starting
        ? '启动更新中'
        : worker === 'offline'
          ? '采集后台离线'
          : worker === 'unknown'
            ? '暂无法确认采集状态'
            : hasGaps
              ? '采集后台在线，部分行情待更新'
              : '采集后台在线';
  const recent = history?.recent.slice(0, 5) ?? [];
  return (
    <section className="panel source-panel">
      <div className="section-heading">
        <h2>数据状态</h2>
      </div>
      <div className="diagnostic-summary">
        <div className="diagnostic-health">
          <span className="badge">
            {report.storage.state === 'ready' ? '缓存可读取' : '缓存不可读'}
          </span>
          <span className="badge">{workerNames[report.worker.state]}</span>
          {coverage && (
            <span className="badge">
              {starting && worker !== 'disabled'
                ? '启动更新中'
                : hasGaps
                  ? worker === 'online'
                    ? '行情待更新'
                    : '行情不完整'
                  : '行情完整'}
            </span>
          )}
        </div>
        {updateFailed && (
          <p role="alert" className="source-error">
            状态读取失败，当前为上次结果。
          </p>
        )}
        {report.storage.state === 'unavailable' && (
          <p role="alert" className="source-error">
            {storageActions[report.storage.issue ?? 'DATABASE_ERROR']}
          </p>
        )}
        {report.storage.state === 'ready' && (
          <p className={hasGaps ? 'source-error' : undefined}>
            {status}。
            {coverage && (
              <>
                {coverage.total} 项行情字段中有 {coverage.fresh} 项在有效期内
                {hasGaps && `，${coverage.stale} 项过期、${coverage.missing} 项缺失`}。
              </>
            )}
            {!starting && worker === 'offline' && '持续离线时请重启应用。'}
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
          const definition = sourceById.get(source.id)!;
          const scheduledRetry =
            worker === 'online' &&
            !updateFailed &&
            (source.schedule === 'scheduled' || source.schedule === 'rate_limited') &&
            source.next_run > report.checked_at;
          return (
            <article className="source-card" key={source.id}>
              <div className="section-heading">
                <ExternalLink href={definition.url}>
                  <strong>{definition.name}</strong>
                </ExternalLink>
                <span className="badge">
                  {source.issue?.code === 'RATE_LIMITED' ? '来源限流' : stateNames[source.state]}
                </span>
              </div>
              <p>最近成功：{source.last_success ? dateLabel(source.last_success) : '暂无记录'}</p>
              {source.issue && (
                <p className="source-error">
                  {source.issue.title}
                  {scheduledRetry && ` · 计划于 ${dateLabel(source.next_run)} 重试`}
                </p>
              )}
            </article>
          );
        })}
      </div>
      <details className="diagnostic-details">
        <summary>诊断详情</summary>
        <div className="diagnostic-actions">
          <span>检查于 {dateLabel(report.checked_at)}</span>
          <button
            type="button"
            className="button diagnostic-export"
            disabled={exporting}
            onClick={() => void download()}
          >
            {exporting ? '正在导出…' : '导出诊断'}
          </button>
        </div>
        {report.sources
          .filter((source) => source.issue)
          .map((source) => (
            <p key={source.id}>
              {sourceById.get(source.id)!.name}：{source.issue!.action}
            </p>
          ))}
        <div className="diagnostic-history">
          <h3>最近 {recent.length} 次采集</h3>
          {recent.length ? (
            <div className="table-scroll" tabIndex={0} role="region" aria-label="最近采集记录">
              <table>
                <thead>
                  <tr>
                    <th>时间</th>
                    <th>来源</th>
                    <th>结果</th>
                    <th>原因</th>
                  </tr>
                </thead>
                <tbody>
                  {recent.map((run, index) => (
                    <tr key={`${run.finished_at}-${index}`}>
                      <td>{dateLabel(run.finished_at)}</td>
                      <td>{sourceById.get(run.source)!.name}</td>
                      <td>{stateNames[run.state]}</td>
                      <td>{run.issue?.title ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p>暂无记录。</p>
          )}
        </div>
      </details>
    </section>
  );
}
