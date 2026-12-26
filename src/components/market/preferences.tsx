'use client';
import { useState, useEffect, useRef } from 'react';
import { exportPreferences, importPreferences, preferences } from '../../shared/preferences';
import { useJournalDraft } from '../journal/use-journal-draft';

export function Preferences() {
  const panel = useRef<HTMLDetailsElement>(null);
  const fileVersion = useRef(0);
  useEffect(() => {
    if (location.hash === '#preferences' && panel.current) panel.current.open = true;
  }, []);
  const [message, setMessage] = useState('');
  const [data, setData] = useState<ReturnType<typeof preferences> | null>(null);
  const { dirty } = useJournalDraft();
  function download() {
    try {
      const json = JSON.stringify(exportPreferences(localStorage));
      const a = document.createElement('a');
      a.download = 'NorthStar-preferences.json';
      a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      setMessage('已请求下载偏好文件，请在新端口的设置页导入。');
    } catch {
      setMessage('导出失败，请检查浏览器存储权限和偏好格式。');
    }
  }
  function apply(replace: boolean) {
    if (!data || dirty) return;
    if (
      replace &&
      !confirm('将用文件中的偏好替换本端口的同名记录，包括对应标的的已读和关注。继续吗？')
    )
      return;
    try {
      const count = importPreferences(localStorage, data, replace);
      if (count) location.reload();
      else setMessage('没有需要导入的偏好。');
    } catch {
      setMessage('导入失败，请检查浏览器存储权限和可用空间。');
    }
  }
  return (
    <details ref={panel} className="storage-help" id="preferences">
      <summary>跨端口迁移浏览器偏好</summary>
      <p>
        在原端口导出，再到新端口选择文件。只包含各标的的已读、关注、续读位置，以及排序、主题和侧栏偏好。导入后页面会刷新。
      </p>
      <div className="journal-actions">
        <button className="button" onClick={download}>
          导出偏好
        </button>
        <label>
          导入偏好
          <input
            type="file"
            accept=".json"
            onChange={async (e) => {
              const id = ++fileVersion.current;
              const file = e.target.files?.[0];
              setData(null);
              setMessage('');
              if (!file) return;
              try {
                if (file.size > 256 * 1024) throw Error();
                const result = preferences(JSON.parse(await file.text()));
                if (id !== fileVersion.current) return;
                setData(result);
                setMessage(
                  '文件包含 ' +
                    Object.keys(result.values).length +
                    ' 项偏好。仅补空缺会保留本端口已有的整项标的进度。',
                );
              } catch {
                if (id !== fileVersion.current) return;
                setMessage('无法读取文件，请使用 NorthStar 导出的偏好 JSON。');
              }
            }}
          />
        </label>
      </div>
      {data &&
        (dirty ? (
          <p>请先处理未保存的草稿。</p>
        ) : (
          <div className="journal-actions">
            <button className="button" onClick={() => apply(false)}>
              仅补空缺
            </button>
            <button className="button" onClick={() => apply(true)}>
              替换同名记录
            </button>
          </div>
        ))}
      <p role="status">{message}</p>
    </details>
  );
}
