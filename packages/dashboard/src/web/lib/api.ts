import type { Approval, Snapshot } from './types';

/**
 * A failed request. It carries a stable `code` instead of display text, so the UI can localize it
 * (see `errorText` in i18n). `serverMessage` is the English message from the server, shown as written
 * when the code has no localized text (for example errors from the plugin library).
 */
export class ApiError extends Error {
  status?: number;
  serverMessage?: string;
  params?: Record<string, string | number>;

  constructor(
    public code: string,
    options: { status?: number; serverMessage?: string; params?: Record<string, string | number> } = {},
  ) {
    super(options.serverMessage ?? code);
    this.name = 'ApiError';
    this.status = options.status;
    this.serverMessage = options.serverMessage;
    this.params = options.params;
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch {
    throw new ApiError('network');
  }
  if (!res.ok) {
    let code = 'http';
    let serverMessage: string | undefined;
    try {
      const body = await res.json();
      if (typeof body?.code === 'string') code = body.code;
      if (typeof body?.error === 'string') serverMessage = body.error;
    } catch {
      // The body is not JSON.
    }
    throw new ApiError(code, { status: res.status, serverMessage, params: { status: res.status } });
  }
  return res.json() as Promise<T>;
}

const post = <T>(url: string, body: unknown) =>
  request<T>(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

export const fileUrl = (path: string) => `/api/file?path=${encodeURIComponent(path)}`;

export const api = {
  snapshot: () => request<Snapshot>('/api/snapshot'),
  decide: (id: string, body: { status: 'approved' | 'rejected'; comment?: string; choice?: string | null }) =>
    post<{ approval: Approval }>(`/api/approvals/${id}/decide`, body),
  reorder: (ids: string[]) => post<{ order: string[] }>('/api/backlog/reorder', { ids }),
  async text(path: string): Promise<string> {
    let res: Response;
    try {
      res = await fetch(fileUrl(path));
    } catch {
      throw new ApiError('network');
    }
    if (!res.ok) throw new ApiError(res.status === 404 ? 'file_not_found' : 'file_unreadable', { status: res.status, params: { path, status: res.status } });
    return res.text();
  },
};
