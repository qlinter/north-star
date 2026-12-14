import type { ContentMaintenance as Report } from '../../shared/content-maintenance';
import { ExternalLink } from '../external-link';

const reasonLabels: Record<string, string> = {
  review_due: '复核到期',
  manual_followup: '内容待补查',
  event_followup: '事件待确认',
};
const manualLabels: Record<string, string> = {
  dynamic_content_unverified: '动态字段待核对',
  access_restriction: '访问条件待核对',
  scope_unverified: '统计范围待核对',
  replacement_required: '替代入口待核对',
};

const group = (item: { events: unknown[]; manual_reason: string | null }) =>
  item.events.length ? '事件待确认' : item.manual_reason ? '动态内容补查' : '常规复核';
export function ContentMaintenance({ report }: { report: Report }) {
  return (
    <details className="panel content-maintenance">
      <summary>
        内容维护清单{' '}
        <span>
          {report.state === 'ready' ? `${report.data.counts.total} 个入口待核对` : '记录暂不可用'}
        </span>
      </summary>
      <div className="maintenance-content">
        {report.state !== 'ready' ? (
          <p role="status">暂时无法读取来源维护记录，请检查记录后重新打开设置。</p>
        ) : (
          <>
            <p>
              清单日期 <time dateTime={report.data.as_of}>{report.data.as_of}</time> ·{' '}
              {report.data.counts.due} 项到期 · {report.data.counts.manual} 项补查 ·{' '}
              {report.data.counts.events} 条事件待确认
            </p>
            <p>同一入口可有多种原因；待核对不代表链接失效，计划日期已过也不代表事件已完成。</p>
            {!report.data.tasks.length ? (
              <p>暂无到期、补查或待确认事项。</p>
            ) : (
              <ul className="maintenance-list">
                {report.data.tasks.map((task, index) => {
                  return (
                    <li key={task.url}>
                      {(index === 0 || group(task) !== group(report.data.tasks[index - 1])) && (
                        <h3 className="maintenance-group">{group(task)}</h3>
                      )}
                      <div className="maintenance-heading">
                        <strong>{new URL(task.url).hostname}</strong>
                        <span>
                          {task.reasons.map((reason) => reasonLabels[reason]).join(' · ')}
                        </span>
                      </div>
                      <div className="maintenance-context">
                        {task.uses.map((use, index) => (
                          <a
                            key={`${use.asset}/${use.category}/${use.metric ?? use.item}/${index}`}
                            href={`/assets/${use.asset}${use.category === 'metric' ? '#metric-' + use.metric : use.category === 'event' ? '#event-' + use.item : ''}`}
                          >
                            {use.asset.toUpperCase()} · {use.title ?? use.item ?? use.metric}
                          </a>
                        ))}
                      </div>
                      <p>
                        上次复核 {task.checked_at}
                        {task.due_at ? ` · 到期 ${task.due_at}` : ''}
                        {task.manual_reason ? ` · ${manualLabels[task.manual_reason]}` : ''}
                      </p>
                      {task.events.map((event) => (
                        <p key={`${event.asset}/${event.item}`}>
                          {event.title}：
                          {event.date
                            ? `计划 ${event.date}${event.date < report.data.as_of ? '，计划日已过，待确认' : '，待确认'}`
                            : '日期待定，待确认'}
                        </p>
                      ))}
                      <ExternalLink href={task.url}>查看来源</ExternalLink>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
      </div>
    </details>
  );
}
