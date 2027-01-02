// Where everything on the Story Map board is. Each happy path of the map is a region of its own, one below the other,
// each as wide as it needs. Inside a region its activities run from left to right in one row, in the order of the file
// (the order they happen in); their steps are side by side inside them, and the Stories of a step are below it. The activities that belong to no happy
// path share a region below those, and the Stories that are on no step are the cards of a last region.
import { textWidth, wrap } from './diagram';
import { domId } from './ids';
import type { StoryMap } from './types';

export const CARD_W = 176;
export const CARD_H = 86;
/** Between two cards of a step; the dashed line from a card to the one above it crosses it. */
export const CARD_GAP = 28;
/** Between two steps; the happy path line crosses it. All happy path cards are in the top row, so the line is straight. */
const STEP_GAP = 32;
const ACTIVITY_GAP = 40;
const ACTIVITY_PAD = 20;
/** How far left of a step's cards the line to its other Stories runs down. */
const BRANCH_OUT = 12;
/** How far from the left edge of the first card of a step that line leaves it, at the bottom. */
const BRANCH_IN = 16;
/** How far to the right of a card the Stories that follow it are set in. */
export const FOLLOW_IN = 28;
const MARGIN = 16;
const REGION_PAD = 20;
const REGION_GAP = 28;
/** Between the cards of the Stories that are on no step. */
const LOOSE_GAP = 12;
/** The board's font is wider than the one text is measured with: a long line is measured this much narrower than it is drawn, so that the room kept for it is never too small. */
const MEASURED = 0.85;
/** A region is at least this wide, so that the description of its happy path has room. */
const REGION_MIN = 560;
/** The Stories that are on no step are in rows of at most this many cards. */
export const LOOSE_COLUMNS = 6;
const REGION_TITLE_LINE = 20;
export const REGION_NOTE_SIZE = 12;
export const REGION_NOTE_LINE = 17;
/** The description of a happy path shows at most this many lines; all of it is in the tooltip. */
export const REGION_NOTE_LINES = 3;
const TITLE_SIZE = 13;
const TITLE_LINE = 17;
const STEP_SIZE = 12;
const STEP_LINE = 15;
export const NOTE_SIZE = 11;
export const NOTE_LINE = 14;
/** The description of a step shows at most this many lines; all of it is in the tooltip. */
export const NOTE_LINES = 4;
/** The height of the persona tag below the title of an activity. */
const PILL_H = 20;

/** At most `max` lines; what does not fit ends in an ellipsis. */
export function clampLines(text: string, size: number, width: number, weight: number, max = 2): string[] {
  const lines = wrap(text, size, width, weight);
  if (lines.length <= max) return lines;
  let last = lines[max - 1];
  while (last.length > 1 && textWidth(`${last}…`, size, weight) > width) last = last.slice(0, -1);
  return [...lines.slice(0, max - 1), `${last.trimEnd()}…`];
}

export interface BoardCard {
  /** The Story id. */
  story: string;
  /** Unique on the board: a Story the data lists twice gets a number. */
  key: string;
  happy: boolean;
  x: number;
  y: number;
}
export interface BoardStep {
  id: string;
  lines: string[];
  /** What happens at this step on the happy path; empty when the map does not say. */
  description: string;
  /** The room for the title and the description, the same for every step of a region so that the cards line up. */
  h: number;
  x: number;
  y: number;
  cards: BoardCard[];
}
export interface BoardActivity {
  id: string;
  /** Its place in the flow of its region, from 1. */
  position: number;
  /** The id of a persona of the map, or null when the activity names none (or one that is not listed). */
  persona: string | null;
  lines: string[];
  x: number;
  y: number;
  w: number;
  h: number;
  steps: BoardStep[];
}
export interface BoardRegion {
  /** Unique on the board. */
  key: string;
  /**
   * `path`: a happy path of the map. `other`: the activities that belong to no happy path. `plain`: a map that names
   * no happy paths at all is one flow, drawn without a frame. `stories`: the Stories that are on no step.
   */
  kind: 'path' | 'other' | 'plain' | 'stories';
  /** The id of the happy path; null for the other kinds. */
  id: string | null;
  title: string;
  /** The happy path in two or three sentences; empty when the map does not say. */
  description: string;
  x: number;
  y: number;
  w: number;
  h: number;
  activities: BoardActivity[];
  /** The cards of the region `stories`, in rows; empty for the other kinds. */
  cards: BoardCard[];
}
export interface Board {
  width: number;
  height: number;
  regions: BoardRegion[];
  /** The activities of every region, in the order they are drawn. */
  activities: BoardActivity[];
  /** One piece of a happy path line for each pair of happy path Stories that follow each other in a region, by the keys of their cards. */
  path: { id: string; from: string; to: string }[];
  /**
   * One piece for each card of a step below its first one, from the first card to that card: the Stories below the
   * first one are what else happens at that step, each on its own, so none of them leads to the next. A Story that
   * follows another one of the step (`follows`) has its piece from that one instead. `points` is the way of the
   * line: down from the card it starts at, along the left of the cards below it, and into the card from the left.
   */
  branches: { id: string; from: string; to: string; points: { x: number; y: number }[] }[];
}

/** The Stories that are on a step of the map. */
export function storiesOnMap(map: StoryMap | null): Set<string> {
  return new Set((map?.activities ?? []).flatMap((a) => (a.steps ?? []).flatMap((st) => st.stories ?? [])));
}

type Source = NonNullable<StoryMap['activities']>;

type Step = NonNullable<Source[number]['steps']>[number];

/**
 * The Stories of a step in the order of their cards, each with the one its line comes from (none for the first) and
 * how far it is set in. The first is `lead`, or the first of the list. The others hang on it side by side, in the
 * order of the list; a Story that follows another one (`follows`) comes right below that one and its other
 * followers, set in one level more. A `follows` that names no Story of the step, or that goes in a circle, is not used.
 */
export function stepTree(st: Step, lead: string | null): { story: string; parent: string | null; depth: number }[] {
  const ids = [...new Set(st.stories ?? [])];
  const head = lead ?? ids[0];
  const parentOf = (story: string): string | null => {
    let p = st.follows?.[story];
    if (story === head || !p || !ids.includes(p)) return null;
    // Up the chain: it has to end, at the first Story or at one that follows nothing.
    for (let n = 0, at = p; at !== head && st.follows?.[at] && ids.includes(st.follows[at]); at = st.follows[at]) if (at === story || ++n > ids.length) return null;
    return p === head ? null : p;
  };
  const parents = new Map(ids.map((id) => [id, parentOf(id)]));
  const out: { story: string; parent: string | null; depth: number }[] = [];
  const add = (story: string, parent: string | null, depth: number) => {
    out.push({ story, parent, depth });
    for (const id of ids) if (parents.get(id) === story) add(id, story, depth + 1);
  };
  if (head !== undefined) out.push({ story: head, parent: null, depth: 0 });
  for (const id of ids) if (id !== head && parents.get(id) === null) add(id, head, 0);
  return out;
}

/**
 * `loose` are the Stories that are on no step, in the order to show them, and `looseNote` the sentence below the
 * title of their region (it takes room, so the layout has to know it).
 */
export function layoutStoryMap(map: StoryMap | null, loose: string[] = [], looseNote = ''): Board {
  const all = map?.activities ?? [];
  const paths = map?.happyPaths ?? [];
  const known = new Set((map?.personas ?? []).map((p) => p.id));
  const listed = new Set(paths.map((p) => p.id));
  const happyOf = (st: { stories?: string[]; happyStory?: string | null }) => (st.happyStory && (st.stories ?? []).includes(st.happyStory) ? st.happyStory : null);

  const groups: { kind: BoardRegion['kind']; id: string | null; title: string; description: string; source: Source }[] = paths.length
    ? [
        ...paths.map((p) => ({ kind: 'path' as const, id: p.id, title: p.title, description: p.description?.trim() ?? '', source: all.filter((a) => a.happyPath === p.id) })),
        { kind: 'other' as const, id: null, title: '', description: '', source: all.filter((a) => !a.happyPath || !listed.has(a.happyPath)) },
      ].filter((g) => g.kind === 'path' || g.source.length > 0)
    : [{ kind: 'plain' as const, id: null, title: '', description: '', source: all }];
  const framed = all.length > 0 && (loose.length > 0 || groups.some((g) => g.kind !== 'plain'));
  // A flow without a frame is still set in as far as the framed regions, so that everything lines up.
  const pad = framed ? REGION_PAD : 0;
  const headOf = (description: string, inner: number) => {
    const lines = description ? clampLines(description, REGION_NOTE_SIZE, inner * MEASURED, 400, REGION_NOTE_LINES).length : 0;
    return REGION_TITLE_LINE + (lines ? 4 + lines * REGION_NOTE_LINE : 0) + 12;
  };

  const used = new Map<string, number>();
  const keyOf = (story: string) => {
    const n = (used.get(story) ?? 0) + 1;
    used.set(story, n);
    return domId(story, n > 1 ? n : null);
  };
  const path: Board['path'] = [];
  const branches: Board['branches'] = [];
  let top = MARGIN;
  const regions = groups.map((g, gi): BoardRegion => {
    const source = g.source;
    // Only a happy path has a line. The top row of its cards is kept for the happy path Stories, so that the line stays straight.
    const lined = g.kind !== 'other' && source.some((a) => (a.steps ?? []).some((st) => happyOf(st)));
    const first = (st: { stories?: string[]; happyStory?: string | null }) => (lined ? happyOf(st) : null);

    // A step is as wide as a card, and wider when Stories of it are set in below the one they follow.
    const trees = source.map((a) => (a.steps ?? []).map((st) => stepTree(st, first(st))));
    const stepW = trees.map((steps) => steps.map((tree) => CARD_W + Math.max(0, ...tree.map((n) => n.depth)) * FOLLOW_IN));
    const widths = stepW.map((steps) => (steps.length ? steps.reduce((w, v) => w + v + STEP_GAP, 0) - STEP_GAP : CARD_W));
    const content = widths.reduce((w, v) => w + v + 2 * ACTIVITY_PAD + ACTIVITY_GAP, 0) - (source.length ? ACTIVITY_GAP : 0);
    const inner = Math.max(framed ? REGION_MIN : 0, content);
    const regionHead = g.kind === 'plain' ? 0 : headOf(g.description, inner);

    const titles = source.map((a, i) => clampLines(a.title, TITLE_SIZE, widths[i] - 22, 700));
    const stepLines = source.map((a) => (a.steps ?? []).map((st) => clampLines(st.title, STEP_SIZE, CARD_W, 600)));
    const headerH = 10 + Math.max(1, ...titles.map((l) => l.length)) * TITLE_LINE + 4 + PILL_H + 12;
    // The text is measured a little narrower than it is drawn: the board's font differs from the one measured with.
    const notes = source.map((a) => (a.steps ?? []).map((st) => (st.description?.trim() ? clampLines(st.description.trim(), NOTE_SIZE, CARD_W - 12, 400, NOTE_LINES).length : 0)));
    const stepText = Math.max(STEP_LINE, ...stepLines.flatMap((steps, i) => steps.map((l, si) => l.length * STEP_LINE + (notes[i][si] ? 3 + notes[i][si] * NOTE_LINE : 0))));
    const stepH = stepText + 8;
    const slots = Math.max(1, ...source.flatMap((a, i) => (a.steps ?? []).map((st, si) => trees[i][si].length + (lined && !first(st) ? 1 : 0))));
    const h = headerH + stepH + slots * (CARD_H + CARD_GAP) - CARD_GAP + ACTIVITY_PAD;

    const y = top + pad + regionHead;
    const happy: BoardCard[] = [];
    let x = MARGIN + pad;
    const activities = source.map((a, i): BoardActivity => {
      const steps = (a.steps ?? []).map((st, si): BoardStep => {
        const lead = first(st);
        const sx = x + ACTIVITY_PAD + stepW[i].slice(0, si).reduce((w, v) => w + v + STEP_GAP, 0);
        const cards = trees[i][si].map((n, slot): BoardCard => {
          const card = { story: n.story, key: keyOf(n.story), happy: n.story === lead && slot === 0, x: sx + n.depth * FOLLOW_IN, y: y + headerH + stepH + (slot + (lined && !lead ? 1 : 0)) * (CARD_H + CARD_GAP) };
          if (card.happy) happy.push(card);
          return card;
        });
        // The other Stories of a step are side by side in meaning, not one after the other: each gets its own line
        // from the first card. The lines share a way down on the left of the cards and turn into one card each.
        // A Story that follows another one gets its line from that one: down below it and into the card set in.
        const [head] = cards;
        branches.push(...trees[i][si].slice(1).map((n, ci) => {
          const to = cards[ci + 1];
          const from = cards[trees[i][si].findIndex((o) => o.story === n.parent)];
          const into = to.y + CARD_H / 2;
          const start = { x: from.x + BRANCH_IN, y: from.y + CARD_H };
          if (from !== head) return { id: `${from.key}-${to.key}`, from: from.key, to: to.key, points: [start, { x: start.x, y: into }, { x: to.x, y: into }] };
          const [down, out] = [head.y + CARD_H + CARD_GAP / 2, sx - BRANCH_OUT];
          return { id: `${head.key}-${to.key}`, from: head.key, to: to.key, points: [start, { x: start.x, y: down }, { x: out, y: down }, { x: out, y: into }, { x: sx, y: into }] };
        }));
        return { id: st.id, lines: stepLines[i][si], description: st.description?.trim() ?? '', h: stepText, x: sx, y: y + headerH, cards };
      });
      const activity = { id: a.id, position: i + 1, persona: a.persona && known.has(a.persona) ? a.persona : null, lines: titles[i], x, y, w: widths[i] + 2 * ACTIVITY_PAD, h, steps };
      x += activity.w + ACTIVITY_GAP;
      return activity;
    });
    path.push(...happy.slice(1).map((to, i) => ({ id: `${happy[i].key}-${to.key}`, from: happy[i].key, to: to.key })));

    // A happy path without activities still shows, with room for a line that says so.
    const bodyH = source.length ? h : 28;
    const region = { key: g.kind === 'path' ? domId('path', g.id, gi + 1) : g.kind, kind: g.kind, id: g.id, title: g.title, description: g.description, x: MARGIN, y: top, w: inner + 2 * pad, h: regionHead + bodyH + 2 * pad, activities, cards: [] };
    top += region.h + REGION_GAP;
    return region;
  });

  const activities = regions.flatMap((r) => r.activities);
  // Without activities there is no board: the page says that there is no Story Map yet.
  if (!activities.length) return { width: 2 * MARGIN, height: 0, regions: [], activities, path: [], branches: [] };

  if (loose.length) {
    // As wide as its own cards need, whatever the width of the happy paths above it: up to LOOSE_COLUMNS cards in a row.
    const columns = Math.min(loose.length, LOOSE_COLUMNS);
    const inner = Math.max(REGION_MIN, columns * (CARD_W + LOOSE_GAP) - LOOSE_GAP);
    const head = headOf(looseNote, inner);
    const cards = loose.map((story, i): BoardCard => ({ story, key: keyOf(story), happy: false, x: MARGIN + REGION_PAD + (i % columns) * (CARD_W + LOOSE_GAP), y: top + REGION_PAD + head + Math.floor(i / columns) * (CARD_H + LOOSE_GAP) }));
    const region = { key: 'stories', kind: 'stories' as const, id: null, title: '', description: looseNote, x: MARGIN, y: top, w: inner + 2 * REGION_PAD, h: head + Math.ceil(loose.length / columns) * (CARD_H + LOOSE_GAP) - LOOSE_GAP + 2 * REGION_PAD, activities: [], cards };
    regions.push(region);
    top += region.h + REGION_GAP;
  }
  return { width: Math.max(...regions.map((r) => r.x + r.w)) + MARGIN, height: top - REGION_GAP + MARGIN, regions, activities, path, branches };
}
