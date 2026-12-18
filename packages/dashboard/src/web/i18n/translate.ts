// The framework-free part of i18n: message lookup, interpolation, plurals and Intl formatting.
import { en } from './locales/en';
import { ja } from './locales/ja';
import { zhCN } from './locales/zh-CN';
import type { GroupKey, Locale, MessageKey, Messages, Params, Plural } from './types';

export const MESSAGES: Record<Locale, Messages> = { 'zh-CN': zhCN, ja, en };

const isPlural = (v: unknown): v is Plural => !!v && typeof v === 'object' && (v as Plural).plural === true;

function lookup(messages: Messages, path: string): unknown {
  let cur: unknown = messages;
  for (const part of path.split('.')) {
    if (!cur || typeof cur !== 'object' || !Object.prototype.hasOwnProperty.call(cur, part)) return undefined;
    cur = (cur as Record<string, unknown>)[part];
  }
  return cur;
}

export const interpolate = (template: string, params?: Params) =>
  template.replace(/\{(\w+)\}/g, (whole, name: string) => (params && params[name] !== undefined ? String(params[name]) : whole));

export interface Translator {
  locale: Locale;
  /** The message for `key` with {placeholders} filled in. Plural messages use `params.count`. */
  t(key: MessageKey, params?: Params): string;
  /**
   * The message `group.key` where `key` comes from data (a status, a step name…).
   * Returns `fallback` (or the key itself) when there is no such message.
   */
  tx(group: GroupKey, key: string | null | undefined, fallback?: string, params?: Params): string;
  /** The raw template for `key` (after plural selection), with placeholders left in place. */
  template(key: MessageKey, count?: number): string;
  /** Time of day for today, otherwise date and time. */
  time(ts?: string | null): string;
  /** The calendar date, with the year. A date without a time (YYYY-MM-DD) is that day in local time. */
  date(ts?: string | null): string;
  /** "5 minutes ago" */
  ago(ts?: string | null, now?: number): string;
  /** A number in the locale's format, or an em dash when there is no value. */
  num(v: number | null | undefined, digits?: number): string;
}

export function createTranslator(locale: Locale): Translator {
  const messages = MESSAGES[locale];
  const plurals = new Intl.PluralRules(locale);
  const relative = new Intl.RelativeTimeFormat(locale, { numeric: 'always', style: 'short' });
  const timeOnly = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const dateTime = new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const dateOnly = new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'short', day: 'numeric' });
  const numbers = new Map<number, Intl.NumberFormat>();

  const pick = (value: unknown, count?: number): string | undefined => {
    if (typeof value === 'string') return value;
    if (!isPlural(value)) return undefined;
    return count !== undefined && plurals.select(count) === 'one' && value.one !== undefined ? value.one : value.other;
  };
  const countOf = (params?: Params) => (typeof params?.count === 'number' ? params.count : undefined);

  const template = (key: MessageKey, count?: number) => pick(lookup(messages, key), count) ?? pick(lookup(en, key), count) ?? key;

  return {
    locale,
    template,
    t: (key, params) => interpolate(template(key, countOf(params)), params),
    tx(group, key, fallback, params) {
      const found = key ? pick(lookup(messages, `${group}.${key}`), countOf(params)) : undefined;
      return found === undefined ? (fallback ?? key ?? '') : interpolate(found, params);
    },
    time(ts) {
      if (!ts) return '';
      const d = new Date(ts);
      if (Number.isNaN(d.getTime())) return '';
      return (d.toDateString() === new Date().toDateString() ? timeOnly : dateTime).format(d);
    },
    date(ts) {
      if (!ts) return '';
      const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ts);
      const d = day ? new Date(Number(day[1]), Number(day[2]) - 1, Number(day[3])) : new Date(ts);
      return Number.isNaN(d.getTime()) ? '' : dateOnly.format(d);
    },
    ago(ts, now = Date.now()) {
      if (!ts) return '';
      const t = new Date(ts).getTime();
      if (Number.isNaN(t)) return '';
      const s = Math.max(0, Math.round((now - t) / 1000));
      if (s < 45) return interpolate(template('time.justNow'));
      if (s < 3600) return relative.format(-Math.round(s / 60), 'minute');
      if (s < 86400) return relative.format(-Math.round(s / 3600), 'hour');
      return relative.format(-Math.round(s / 86400), 'day');
    },
    num(v, digits = 0) {
      if (v === null || v === undefined) return '—';
      let f = numbers.get(digits);
      if (!f) numbers.set(digits, (f = new Intl.NumberFormat(locale, { maximumFractionDigits: digits })));
      return f.format(v);
    },
  };
}

/** Every message path of a locale, plural messages counted as one. Used by the key-parity test. */
export function messageKeys(messages: unknown, prefix = ''): string[] {
  if (typeof messages === 'string' || isPlural(messages)) return [prefix];
  if (!messages || typeof messages !== 'object') return [];
  return Object.entries(messages).flatMap(([k, v]) => messageKeys(v, prefix ? `${prefix}.${k}` : k));
}
