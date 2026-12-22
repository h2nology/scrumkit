// Locale-independent helpers. Labels, dates and numbers come from useI18n() (src/web/i18n).
export const STORY_STATUS_VARIANT: Record<string, 'secondary' | 'info' | 'warning' | 'success' | 'outline'> = {
  draft: 'outline',
  ready: 'info',
  planned: 'secondary',
  in_progress: 'warning',
  done: 'success',
};

export const baseName = (p: string) => p.split('/').pop() ?? p;
export const stripExt = (p: string) => baseName(p).replace(/\.[^.]+$/, '');

/** One page of a list, counted from 0. A page past the end (the list got shorter) becomes the last one. */
export function pageOf<T>(list: T[], page: number, size: number): { items: T[]; page: number; pages: number } {
  const pages = Math.max(Math.ceil(list.length / size), 1);
  const current = Math.min(Math.max(page, 0), pages - 1);
  return { items: list.slice(current * size, (current + 1) * size), page: current, pages };
}
