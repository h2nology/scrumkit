// The React side of i18n: the active locale (a tiny external store, like the theme) and the hook.
//
// To add a string: add a key to locales/en.ts, add the same key to locales/zh-CN.ts and locales/ja.ts
// (typecheck fails until all three have it), then use `const { t } = useI18n()` and `t('group.key')`.
import { Fragment, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { ApiError } from '../lib/api';
import { resolveLocale } from './resolve';
import { MESSAGES, createTranslator, type Translator } from './translate';
import { LOCALES, type Locale, type MessageKey } from './types';

export { LOCALES, type Locale, type MessageKey } from './types';
export type { Translator } from './translate';

const KEY = 'scrum-dashboard-lang';
const listeners = new Set<() => void>();

function readSaved(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

let saved = readSaved();
let project: string | null = null;

const browserLanguages = () => (navigator.languages?.length ? navigator.languages : [navigator.language]);
const getLocale = (): Locale => resolveLocale({ saved, project, navigator: browserLanguages() });

function apply() {
  document.documentElement.lang = getLocale();
  listeners.forEach((l) => l());
}
document.documentElement.lang = getLocale();

/** The user picked a language in the switcher. Takes effect immediately and is remembered. */
export function setLocale(locale: Locale) {
  saved = locale;
  try {
    localStorage.setItem(KEY, locale);
  } catch {
    // Storage is unavailable (private mode, blocked): the choice lasts for this page only.
  }
  apply();
}

/** `language` from the project's scrum/config.json. Used only when the user has not picked a language. */
export function setProjectLanguage(language: string | null | undefined) {
  const next = typeof language === 'string' && language.trim() ? language : null;
  if (next === project) return;
  project = next;
  apply();
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

const translators = new Map<Locale, Translator>();
function translatorFor(locale: Locale): Translator {
  let tr = translators.get(locale);
  if (!tr) translators.set(locale, (tr = createTranslator(locale)));
  return tr;
}

/** Each language under its own name, for the switcher. */
export const LANGUAGE_NAMES: Record<Locale, string> = Object.fromEntries(LOCALES.map((l) => [l, MESSAGES[l].meta.languageName])) as Record<Locale, string>;

export interface I18n extends Translator {
  /** Like `t`, but placeholders can be filled with React nodes (links, badges, emphasized text). */
  rich(key: MessageKey, params: Record<string, ReactNode>, count?: number): ReactNode;
  /** The text to show for a failed API call or file read. */
  errorText(e: unknown): string;
}

export function useI18n(): I18n {
  const locale = useSyncExternalStore(subscribe, getLocale);
  return useMemo(() => {
    const tr = translatorFor(locale);
    return {
      ...tr,
      rich(key, params, count) {
        return tr
          .template(key, count)
          .split(/\{(\w+)\}/g)
          .map((part, i) => <Fragment key={i}>{i % 2 ? (params[part] ?? `{${part}}`) : part}</Fragment>);
      },
      errorText(e) {
        if (e instanceof ApiError) {
          // Common failures are localized by code; anything else (messages from the plugin library) is shown as written.
          const fallback = e.serverMessage ?? tr.t('errors.http', { status: e.status ?? 0 });
          return tr.tx('errors', e.code, fallback, e.params);
        }
        return e instanceof Error ? e.message : String(e);
      },
    };
  }, [locale]);
}
