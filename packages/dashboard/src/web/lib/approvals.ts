import type { Approval } from './types';

/** What the history on the Approvals page is narrowed down to. An empty string means no restriction. */
export interface HistoryFilter {
  q: string;
  type: string;
  status: string;
  /** A Sprint number, or `none` for approvals requested outside a Sprint (Sprint 0, between Sprints). */
  sprint: string;
}

const KEYS = ['q', 'type', 'status', 'sprint'] as const;
export const NO_FILTER: HistoryFilter = { q: '', type: '', status: '', sprint: '' };

export const sprintKey = (a: Approval) => (a.context?.sprint ? String(a.context.sprint) : 'none');
export const isFiltered = (f: HistoryFilter) => KEYS.some((k) => f[k].trim() !== '');

/** The filter is kept in the URL, so it survives a reload and coming back from another page. */
export const readFilter = (params: URLSearchParams): HistoryFilter => Object.fromEntries(KEYS.map((k) => [k, params.get(k) ?? ''])) as unknown as HistoryFilter;
export function filterSearch(f: HistoryFilter): string {
  const params = new URLSearchParams(KEYS.filter((k) => f[k].trim()).map((k) => [k, f[k].trim()]));
  return params.size ? `?${params}` : '';
}

/** Decided approvals, the latest decision first. */
export const approvalHistory = (approvals: Approval[]) =>
  approvals.filter((a) => a.status !== 'pending').sort((a, b) => (b.decidedAt ?? '').localeCompare(a.decidedAt ?? '') || b.id.localeCompare(a.id));

/** Every word of `q` must occur in the approval. `typeLabel` makes the type searchable by the name shown on the page. */
export function filterHistory(history: Approval[], f: HistoryFilter, typeLabel: (type: string) => string): Approval[] {
  const words = f.q.toLowerCase().split(/\s+/).filter(Boolean);
  return history.filter((a) => {
    if (f.type && a.type !== f.type) return false;
    if (f.status && a.status !== f.status) return false;
    if (f.sprint && sprintKey(a) !== f.sprint) return false;
    if (!words.length) return true;
    const text = [a.id, a.title, a.type, typeLabel(a.type), a.context?.story, a.summary, a.comment].filter(Boolean).join('\n').toLowerCase();
    return words.every((w) => text.includes(w));
  });
}

/** The first `limit` approvals, plus the open one when it is further down, so the list always shows where you are. */
export function visibleHistory(list: Approval[], limit: number, openId?: string): Approval[] {
  const open = list.findIndex((a) => a.id === openId);
  return open >= limit ? [...list.slice(0, limit), list[open]] : list.slice(0, limit);
}
