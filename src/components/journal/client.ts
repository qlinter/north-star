import type { JournalNote, ResearchSnapshot } from '../../shared/contracts/journal';

export const notesUrl = '/api/research/notes';
export class RejectedWrite extends Error {}

export async function readJson<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...options,
    cache: 'no-store',
    signal: AbortSignal.timeout(15000),
  });
  const result = await response.json();
  if (!response.ok) {
    const message = result.error?.message ?? '请求失败，草稿仍保留。';
    if (options?.method === 'POST' && response.status >= 400 && response.status < 500)
      throw new RejectedWrite(message);
    throw new Error(message);
  }
  return result;
}

export const readEvidence = (id: string) =>
  readJson<ResearchSnapshot>(`/api/datasets/${encodeURIComponent(id)}`);
export const readNote = (id: string, revision?: number) =>
  readJson<JournalNote>(
    `${notesUrl}/${encodeURIComponent(id)}${revision ? '?revision=' + revision : ''}`,
  );
