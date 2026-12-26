'use client';
import { Preferences } from './preferences';
import { Icon } from '../icon';
import { useState } from 'react';
import type { StorageOverview } from '../../shared/storage';
import { readMarketData } from './market-request';
import { dateLabel } from './format';
const size = (bytes: number) =>
  bytes >= 1048576 ? (bytes / 1048576).toFixed(1) + ' MiB' : Math.ceil(bytes / 1024) + ' KiB';

export function StoragePanel({ initial }: { initial: StorageOverview }) {
  const [info, setInfo] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function create() {
    setBusy(true);
    setMessage('');
    try {
      const { token } = await readMarketData();
      const response = await fetch('/api/storage/backup', {
        method: 'POST',
        headers: { 'x-northstar-token': token },
      });
      if (!response.ok) throw Error();
      const result: StorageOverview = await response.json();
      if (!result?.backup?.created) throw Error();
      setInfo(result);
      setMessage('已在数据目录的 backups 文件夹创建独立副本。');
    } catch {
      setMessage('未能确认备份结果，请检查服务和可用空间，重新打开设置页核对后再试。');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel storage-panel" aria-labelledby="storage-title">
      <header className="module-heading">
        <h2 className="status-title" id="storage-title">
          <Icon name="database" size={20} />
          本地存储与备份
        </h2>
        <button
          type="button"
          className="button primary"
          disabled={busy || !info?.database}
          onClick={create}
        >
          <Icon name="save" size={16} />
          {busy ? '正在备份…' : '创建备份'}
        </button>
      </header>
      {info ? (
        <>
          <dl className="storage-sizes">
            <div>
              <dt>数据库</dt>
              <dd>{size(info.database)}</dd>
            </div>
            <div>
              <dt>写入日志</dt>
              <dd>{size(info.wal)}</dd>
            </div>
            <div>
              <dt>共享内存</dt>
              <dd>{size(info.shared)}</dd>
            </div>
          </dl>
          <p>
            {info.backup?.created ? (
              <>
                最近手动备份{' '}
                <time dateTime={info.backup.created}>{dateLabel(info.backup.created)}</time> ·{' '}
                {size(info.backup.bytes)} · 创建时完整性和外键检查通过
              </>
            ) : info.backup ? (
              '最近备份不完整或校验记录不可读。'
            ) : (
              '暂无手动备份'
            )}
          </p>
          {info.extraRevisions !== null && info.extraRevisions > 0 && (
            <p className="storage-warning" role="status">
              {info.backup ? '比最近备份多' : '尚未备份'} {info.extraRevisions}{' '}
              个笔记版本，建议立即备份。
            </p>
          )}
          {info.overdue && info.database > 0 && (
            <p className="storage-warning">
              {!info.backup
                ? '请先创建第一份备份。'
                : info.backup.created
                  ? '上次手动备份已超过 30 天，请更新。'
                  : '请检查磁盘空间并重新创建备份。'}
            </p>
          )}
          {info.backup?.created && (
            <p>
              {info.backup.verifiedAt
                ? '隔离恢复验证通过 · ' + dateLabel(info.backup.verifiedAt)
                : '尚未找到此副本的隔离恢复通过记录。'}
            </p>
          )}
          {(info.database >= 100 * 1048576 || info.wal >= 16 * 1048576) && (
            <p className="storage-warning">
              本地文件较大，请检查磁盘可用空间。请勿直接删除写入日志。
            </p>
          )}
        </>
      ) : (
        <p>暂时无法读取存储信息，请检查本机数据目录。</p>
      )}
      <details className="storage-help">
        <summary>备份与恢复说明</summary>
        <p>
          备份保存在本机，包含研究记录。升级前建议先备份，恢复前请用 <code>storage:verify</code>{' '}
          验证副本。版本数按备份清单与当前库比较。浏览器偏好和未提交草稿不在备份内。
        </p>
      </details>
      <div role="status">{message}</div>
      <Preferences />
    </section>
  );
}
