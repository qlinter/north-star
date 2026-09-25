'use client';

import { useEffect, useState } from 'react';
import type { DataDiagnostics } from '../../shared/data-diagnostics';
import { useData } from './data-provider';

async function readDiagnostics(url: string, signal?: AbortSignal): Promise<DataDiagnostics> {
  const timeout = AbortSignal.timeout(10000);
  const response = await fetch(url, {
    cache: 'no-store',
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  const report = (await response.json()) as DataDiagnostics;
  // A storage failure still returns a useful sanitized report (HTTP 503).
  if (report.format_version !== 1) throw new Error('Invalid diagnostic response');
  return report;
}

export function useDataDiagnostics(initial: DataDiagnostics) {
  const { data, error: dataError } = useData();
  const [report, setReport] = useState(initial);
  const [readError, setReadError] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    void readDiagnostics('/api/diagnostics', controller.signal)
      .then((next) => {
        if (!controller.signal.aborted) {
          setReport(next);
          setReadError(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setReadError(true);
      });
    return () => controller.abort();
  }, [data?.as_of, dataError]);

  async function download() {
    if (exporting) return;
    setExporting(true);
    setExportError(null);
    try {
      const next = await readDiagnostics('/api/diagnostics?download=1');
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(next, null, 2) + '\n'], { type: 'application/json' }),
      );
      const link = document.createElement('a');
      link.href = url;
      link.download = `northstar-diagnostics-${next.checked_at.replace(/[:.]/g, '-')}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setExportError('无法导出诊断，请确认本机服务仍在运行后重试。');
    } finally {
      setExporting(false);
    }
  }

  return {
    report,
    updateFailed: readError || Boolean(dataError),
    exporting,
    exportError,
    download,
  };
}
