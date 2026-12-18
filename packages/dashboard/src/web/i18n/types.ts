import type { en } from './locales/en';

export const LOCALES = ['zh-CN', 'ja', 'en'] as const;
export type Locale = (typeof LOCALES)[number];

/** A message whose wording depends on a count. `params.count` selects the form. */
export interface Plural {
  plural: true;
  /** Used when the locale's plural rule for `count` is "one" (English singular). */
  one?: string;
  other: string;
}

/** `p(other, one?)` declares a plural message. Locales without a singular form pass only `other`. */
export const p = (other: string, one?: string): Plural => (one === undefined ? { plural: true, other } : { plural: true, other, one });

type Leaf = string | Plural;
type Widen<T> = T extends string ? string : T extends Plural ? Plural : { [K in keyof T]: Widen<T[K]> };

/** The shape every locale must satisfy. `en` is the source of truth. */
export type Messages = Widen<typeof en>;

type LeafPaths<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends Leaf ? `${P}${K}` : LeafPaths<T[K], `${P}${K}.`>;
}[keyof T & string];

type GroupPaths<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends Leaf ? never : `${P}${K}` | GroupPaths<T[K], `${P}${K}.`>;
}[keyof T & string];

/** Dot path of a message, e.g. `nav.overview`. */
export type MessageKey = LeafPaths<typeof en>;
/** Dot path of a group of messages that is looked up by a runtime key, e.g. `storyStatus`. */
export type GroupKey = GroupPaths<typeof en>;

export type Params = Record<string, string | number>;
