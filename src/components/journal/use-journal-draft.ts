'use client';
import { useEffect, useRef, useState } from 'react';
import { JournalDraft, type Draft } from '../../shared/contracts/journal';
import { notesUrl, readJson, RejectedWrite } from './client';

const draftKey = 'northstar.research-draft.v1';
type PendingWrite = { signature: string; request_id: string };
const writeSignature = (url: string, body: object) => JSON.stringify({ url, body });

// Save the write ID with precisely the draft it identifies. An edited draft must not
// replay an earlier request. Keep this metadata out of the server payload.
function rememberDraft(body: object, request: PendingWrite | null) {
  const id = request?.signature === writeSignature(notesUrl, body) ? request.request_id : undefined;
  sessionStorage.setItem(draftKey, JSON.stringify({ ...body, pending_request_id: id }));
}

function parseDraft(raw: string) {
  try {
    return JournalDraft.parse(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function useJournalDraft(setMessage: (message: string) => void) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [restored, setRestored] = useState(false);
  const [recovery, setRecovery] = useState<string | null>(null);
  const [storageWarning, setStorageWarning] = useState(false);
  const pending = useRef<PendingWrite | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        const raw = sessionStorage.getItem(draftKey);
        if (raw === null) return;
        const stored = parseDraft(raw);
        if (!stored) {
          setRecovery(raw);
          return;
        }
        const { pending_request_id, ...restoredDraft } = stored;
        if (pending_request_id)
          pending.current = {
            request_id: pending_request_id,
            signature: writeSignature(notesUrl, restoredDraft),
          };
        setDraft(restoredDraft);
        setMessage(
          pending_request_id
            ? '上次保存结果待确认。保持原文再次保存可核对结果，修改前请先查看已保存版本。'
            : '已恢复本标签页的未提交草稿，请核对后保存。',
        );
      } catch {
        setStorageWarning(true);
      } finally {
        setRestored(true);
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [setMessage]);
  useEffect(() => {
    if (!restored || !draft || recovery !== null) return;
    try {
      rememberDraft(draft, pending.current);
    } catch {
      const id = setTimeout(() => setStorageWarning(true), 0);
      return () => clearTimeout(id);
    }
  }, [draft, restored, recovery]);
  function clearDraft() {
    try {
      sessionStorage.removeItem(draftKey);
    } catch {
      setStorageWarning(true);
    }
    setDraft(null);
    setRecovery(null);
    pending.current = null;
  }
  const canStart = restored && !draft && recovery === null;
  useEffect(() => {
    if (!draft) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [draft]);

  function persistPending(body: object, request: PendingWrite | null) {
    try {
      rememberDraft(body, request);
    } catch {
      setStorageWarning(true);
    }
  }

  async function post<T>(url: string, body: object): Promise<T> {
    const signature = writeSignature(url, body);
    if (pending.current?.signature !== signature)
      pending.current = { signature, request_id: crypto.randomUUID() };
    const { token } = await readJson<{ token: string }>('/api/dashboard');

    if (url === notesUrl) persistPending(body, pending.current);
    try {
      return await readJson<T>(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-northstar-token': token },
        body: JSON.stringify({ ...body, request_id: pending.current.request_id }),
      });
    } catch (error) {
      if (error instanceof RejectedWrite && url === notesUrl) {
        pending.current = null;
        persistPending(body, null);
      }
      throw error;
    }
  }
  return { draft, setDraft, canStart, recovery, storageWarning, clearDraft, post };
}
