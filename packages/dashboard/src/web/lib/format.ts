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
