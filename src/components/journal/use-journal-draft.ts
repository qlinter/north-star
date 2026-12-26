'use client';
import {
  createContext,
  createElement,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { JournalDraft, type Draft, type JournalNote } from '../../shared/contracts/journal';
import { notesUrl, readJson, RejectedWrite } from './client';

const draftKey = 'northstar.research-draft.v1';
type PendingWrite = { signature: string; request_id: string };
const signatureOf = (url: string, body: object) => JSON.stringify({ url, body });

function useDraftSession() {
  const [draft, display] = useState<Draft | null>(null);
  const [restored, setRestored] = useState(false);
  const [recovery, setRecovery] = useState<string | null>(null);
  const [storageWarning, setStorageWarning] = useState(false);
  const [notice, setNotice] = useState('');
  // Identity changes on every edit, even if the text is changed back to its old value.
  const current = useRef<Draft | null>(null);
  const session = useRef(0);
  const pending = useRef<PendingWrite | null>(null);
  const capture = useRef<PendingWrite | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        const raw = sessionStorage.getItem(draftKey);
        if (raw === null) return;
        let saved;
        try {
          saved = JournalDraft.parse(JSON.parse(raw));
        } catch {
          setRecovery(raw);
          return;
        }
        const { pending_request_id, ...body } = saved;
        if (pending_request_id)
          pending.current = {
            signature: signatureOf(notesUrl, body),
            request_id: pending_request_id,
          };
        current.current = body;
        display(body);
        setNotice(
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
  }, []);
  const dirty = !!draft || recovery !== null;
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  function persist() {
    try {
      if (current.current)
        sessionStorage.setItem(
          draftKey,
          JSON.stringify({ ...current.current, pending_request_id: pending.current?.request_id }),
        );
      else sessionStorage.removeItem(draftKey);
      setStorageWarning(false);
    } catch {
      setStorageWarning(true);
    }
  }
  function setDraft(body: Draft) {
    if (!current.current) {
      session.current++;
      setNotice('');
    }
    current.current = body;
    pending.current = null;
    display(body);
    persist();
  }
  function clearDraft() {
    session.current++;
    current.current = null;
    pending.current = null;
    display(null);
    setNotice('');
    setRecovery(null);
    persist();
  }
  async function post<T>(url: string, body: object): Promise<T> {
    const note = url === notesUrl;
    const slot = note ? pending : capture;
    const signature = signatureOf(url, body);
    if (note && current.current !== body) throw Error('草稿已变化，请重新核对。');
    if (slot.current?.signature !== signature)
      slot.current = { signature, request_id: crypto.randomUUID() };
    const request = slot.current;
    const generation = session.current;
    const matches = () =>
      current.current === body &&
      pending.current === request &&
      request.signature === signatureOf(url, body);
    if (note) {
      persist();
      setNotice('保存结果待确认，请保留本标签页。');
    }
    const { token } = await readJson<{ token: string }>('/api/dashboard');
    if (note && !matches()) throw Error('草稿已变化，本次未提交。');
    let result: T;
    try {
      result = await readJson<T>(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-northstar-token': token },
        body: JSON.stringify({ ...body, request_id: request.request_id }),
      });
    } catch (error) {
      if (note && generation === session.current && current.current) {
        if (matches() && error instanceof RejectedWrite) {
          pending.current = null;
          persist();
          setNotice(error.message);
        } else if (!matches() && !pending.current) {
          setNotice('之前的保存未确认，新草稿已保留。请核对已保存版本。');
        }
      }
      throw error;
    }
    if (note) {
      const saved = result as JournalNote;
      const sent = body as Draft;
      if (
        saved?.note_id !== sent.note_id ||
        saved.revision !== sent.expected_revision + 1 ||
        saved.snapshot_id !== sent.snapshot_id
      )
        throw Error('保存回执不匹配，草稿仍保留。');
      if (matches()) {
        clearDraft();
        setNotice('已保存第 ' + saved.revision + ' 版，证据引用保持固定。');
      } else if (generation === session.current && current.current) {
        setNotice(
          '之前的内容已保存为第 ' + saved.revision + ' 版。新草稿仍保留，请对照已保存版本。',
        );
      }
    } else if (slot.current === request) slot.current = null;
    return result;
  }
  return {
    draft,
    setDraft,
    canStart: restored && !dirty,
    recovery,
    storageWarning,
    clearDraft,
    post,
    notice,
    dirty,
  };
}
const DraftContext = createContext<ReturnType<typeof useDraftSession> | null>(null);
export function DraftProvider({ children }: { children: ReactNode }) {
  const value = useDraftSession();
  return createElement(DraftContext.Provider, { value }, children);
}
export function useJournalDraft() {
  return useContext(DraftContext)!;
}
