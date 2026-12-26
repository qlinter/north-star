'use client';

import { sourceById } from '../../config/market-catalog';
import type { LocalIssue } from '../../shared/storage';
import type { DataDiagnostics } from '../../shared/data-diagnostics';
import { useDataDiagnostics } from './use-data-diagnostics';
import { dateLabel } from './format';
import { Icon } from '../icon';
import { ExternalLink } from '../external-link';
import { marketCoverage } from '../../shared/market-policy';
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
  disabled: '自动更新已暂停',
  unknown: '更新状态未知',
};
const storageActions: Record<LocalIssue, string> = {
  CONFIG_INVALID: '请检查本地数据目录配置是否为空或无效。',
  SCHEMA_UPGRADE_REQUIRED: '请用启动器升级旧库，升级前将自动创建备份。',
  SCHEMA_UNSUPPORTED: '数据库版本高于当前应用，请使用匹配版本，勿覆盖或降级数据库。',
  SCHEMA_INCOMPLETE: '数据库结构不完整或需要升级，请检查启动日志，勿删除原始数据。',
  DATABASE_UNAVAILABLE: '检查数据目录是否可访问、是否被其他程序占用，以及磁盘权限。',
  DATABASE_ERROR: '本地数据库读取异常，请保留原库并导出诊断供排查。',
};

export function SourceStatus({ initial }: { initial: DataDiagnostics }) {
  const { starting, data } = useData();
  const { report, updateFailed, exporting, exportError, download } = useDataDiagnostics(initial);
  const { history } = report;
  const coverage =
    updateFailed && data
      ? marketCoverage(data.values)
      : (report.overview_coverage ?? report.coverage);
  const worker = report.worker.state;
  const hasGaps = coverage && coverage.fresh < coverage.total;
  const recent = history?.recent.slice(0, 5) ?? [];
  return (
    <section id="sources" className="panel source-panel">
      <div className="section-heading">
        <h2 className="status-title">
          <Icon name="activity" size={20} />
          数据状态
        </h2>
      </div>
      <div className="diagnostic-summary">
        <div className="diagnostic-health">
          <span className="badge" data-status={updateFailed ? 'unknown' : report.storage.state}>
            {updateFailed
              ? '上次缓存状态'
              : report.storage.state === 'ready'
                ? '缓存可读取'
                : '缓存不可读'}
          </span>
          <span className="badge" data-status={updateFailed ? 'unknown' : worker}>
            {updateFailed ? '后台状态待核对' : workerNames[report.worker.state]}
          </span>
          {coverage && (
            <span
              className="badge"
              data-status={updateFailed || starting ? 'unknown' : hasGaps ? 'partial' : 'ready'}
            >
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
            {updateFailed && '按上次缓存计算 · '}
            {coverage && (
              <>
                有效行情 {coverage.fresh} / {coverage.total}
                {hasGaps && ' · ' + coverage.stale + ' 项过期 · ' + coverage.missing + ' 项缺失'}
              </>
            )}
            {!starting && worker === 'offline' && ' · 持续离线时请重启应用。'}
          </p>
        )}
        {report.storage.state === 'ready' && coverage && coverage.total > 0 && (
          <progress
            className="coverage-meter"
            aria-label="有效行情覆盖"
            value={coverage.fresh}
            max={coverage.total}
          />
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
                <span className="badge" data-status={source.issue ? 'failed' : source.state}>
                  {source.issue?.code === 'RATE_LIMITED' ? '来源限流' : stateNames[source.state]}
                </span>
              </div>
              <dl className="source-facts">
                <div>
                  <dt>最近成功</dt>
                  <dd>{source.last_success ? dateLabel(source.last_success) : '暂无记录'}</dd>
                </div>
                <div>
                  <dt>{updateFailed ? '上次有效报价' : '有效报价'}</dt>
                  <dd>
                    {source.quotes} 项
                    {source.failures > 0 && ' · 连续失败 ' + source.failures + ' 次'}
                  </dd>
                </div>
                <div>
                  <dt>近 7 天{history?.truncated ? '（样本）' : ''}</dt>
                  <dd>
                    {source.attempts
                      ? '完整成功 ' +
                        source.succeeded +
                        '/' +
                        source.attempts +
                        '（' +
                        Math.round((source.succeeded * 100) / source.attempts) +
                        '%）'
                      : '暂无请求'}
                    {source.limited > 0 && ' · 限流 ' + source.limited + ' 次'}
                  </dd>
                </div>
              </dl>
              {source.issue && (
                <p className="source-error">
                  {source.issue.code === 'RATE_LIMITED'
                    ? source.limited_until
                      ? '限流等待至 ' +
                        dateLabel(source.limited_until) +
                        '（检查时剩余 ' +
                        Math.ceil(
                          (Date.parse(source.limited_until) - Date.parse(report.checked_at)) /
                            60000,
                        ) +
                        ' 分钟）'
                      : '上次请求受限'
                    : source.issue.title}
                  {scheduledRetry &&
                    !source.limited_until &&
                    ` · 计划于 ${dateLabel(source.next_run)} 重试`}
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
