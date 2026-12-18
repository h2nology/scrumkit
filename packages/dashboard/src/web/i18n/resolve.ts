import { LOCALES, type Locale } from './types';

export const isLocale = (v: unknown): v is Locale => typeof v === 'string' && (LOCALES as readonly string[]).includes(v);

/** Maps a BCP 47 tag (or a loose value such as "zh", "ja_JP", "English") to a supported locale. */
export function matchLocale(tag: unknown): Locale | null {
  if (typeof tag !== 'string') return null;
  const t = tag.trim().toLowerCase();
  if (!t) return null;
  if (t.startsWith('zh')) return 'zh-CN';
  if (t.startsWith('ja')) return 'ja';
  if (t.startsWith('en')) return 'en';
  return null;
}

export interface LocaleSources {
  /** The choice saved in localStorage by the language switcher. */
  saved?: string | null;
  /** `language` in the project's scrum/config.json. */
  project?: string | null;
  /** navigator.languages (or [navigator.language]). */
  navigator?: readonly string[] | null;
}

/**
 * Picks the UI language: saved choice, then the project's language, then the browser's, then English.
 * A project language that is set but not supported means English.
 */
export function resolveLocale({ saved, project, navigator }: LocaleSources): Locale {
  if (isLocale(saved)) return saved;
  if (typeof project === 'string' && project.trim()) return matchLocale(project) ?? 'en';
  for (const tag of navigator ?? []) {
    const m = matchLocale(tag);
    if (m) return m;
  }
  return 'en';
}
