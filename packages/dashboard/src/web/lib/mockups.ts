import { fileUrl } from './api';

/** The project's mockup app and the list of its pages that the workbench build writes next to it. */
export const MOCKUP_APP = 'scrum/design/mockups/index.html';
export const MOCKUP_PAGES = 'scrum/design/mockups/pages.json';

export interface MockupState {
  id: string;
  label: string;
}

export interface MockupPage {
  id: string;
  title: string;
  route: string;
  stories: string[];
  states: MockupState[];
  links: { to: string; trigger: string }[];
}

export interface MockupPages {
  entry: string;
  pages: MockupPage[];
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown) => (typeof v === 'string' ? v : null);

/**
 * Reads pages.json. Entries that are not usable (no id or route) are dropped rather than failing the whole
 * list: `scrum validate` is where the agent learns about them, the user should still see the rest.
 */
export function parseMockupPages(text: string): MockupPages {
  const data: unknown = JSON.parse(text);
  if (!isObject(data) || !Array.isArray(data.pages)) throw new Error('pages.json has no "pages" list');
  const pages: MockupPage[] = [];
  for (const p of data.pages) {
    if (!isObject(p)) continue;
    const id = str(p.id);
    const route = str(p.route);
    if (!id || !route) continue;
    pages.push({
      id,
      title: str(p.title) || id,
      route,
      stories: Array.isArray(p.stories) ? p.stories.filter((s): s is string => typeof s === 'string') : [],
      states: Array.isArray(p.states)
        ? p.states.filter(isObject).flatMap((s) => (str(s.id) ? [{ id: s.id as string, label: str(s.label) || (s.id as string) }] : []))
        : [],
      links: Array.isArray(p.links)
        ? p.links.filter(isObject).flatMap((l) => (str(l.to) ? [{ to: l.to as string, trigger: str(l.trigger) ?? '' }] : []))
        : [],
    });
  }
  return { entry: str(data.entry) ?? pages[0]?.id ?? '', pages };
}

/** The URL that opens the mockup app, at a page and in a state when given. */
export function mockupUrl(route?: string, state?: string): string {
  const base = fileUrl(MOCKUP_APP);
  if (!route) return base;
  return `${base}#${route}${state ? `?state=${encodeURIComponent(state)}` : ''}`;
}

/**
 * The pages grouped by the Stories that added or changed them, in the order of `storyOrder` (the backlog);
 * Stories not in it come after, in the order they first appear. A page under several Stories is in each group.
 */
export function groupByStory(pages: MockupPage[], storyOrder: string[]): { story: string | null; pages: MockupPage[] }[] {
  const groups = new Map<string | null, MockupPage[]>();
  for (const p of pages) {
    for (const s of p.stories.length ? p.stories : [null]) groups.set(s, [...(groups.get(s) ?? []), p]);
  }
  const rank = (s: string | null) => {
    if (s === null) return Number.MAX_SAFE_INTEGER;
    const i = storyOrder.indexOf(s);
    return i === -1 ? storyOrder.length : i;
  };
  return [...groups.entries()].map(([story, list]) => ({ story, pages: list })).sort((a, b) => rank(a.story) - rank(b.story));
}
