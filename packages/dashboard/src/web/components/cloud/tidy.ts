// ELK decides the columns of a cloud diagram well, but spreads the items of a column widely when groups span several
// columns. This moves items and whole groups along their column (their row, when the diagram runs down): level with
// what they are connected to, close to their neighbours, and out of the way of other edges.
//
// Positions along the main direction never change here, so everything is one-dimensional: `start` and `size` run
// across the main direction, `from` and `to` along it.
import { GRID } from './metrics';

export interface TidyItem {
  id: string;
  /** Extent along the main direction. */
  from: number;
  to: number;
  /** Extent across it. For a group, it follows from the children. */
  start: number;
  size: number;
  /** For groups. */
  children?: TidyItem[];
  padStart?: number;
  padEnd?: number;
  minSize?: number;
  /** Put the children in the middle when the group is larger than they need. */
  centred?: boolean;
  type?: string;
}
export interface TidyEnd {
  /** The item an edge ends at, and where: from its start (absent for a group: its middle). */
  item: string;
  offset?: number;
  main: number;
}

const GAP = 24;
/** Items further apart than this along the main direction are not neighbours. */
const CLEAR = 16;
const COST = { notLevel: 40, crossing: 60, item: 130, group: 40, size: 1.5, order: 35, uneven: 25 };

export function tidy(items: TidyItem[], edges: { from: TidyEnd; to: TidyEnd }[]) {
  const all: { item: TidyItem; siblings: TidyItem[]; parents: TidyItem[] }[] = [];
  const index = (list: TidyItem[], parents: TidyItem[]) => {
    for (const item of list) {
      all.push({ item, siblings: list, parents });
      if (item.children) index(item.children, [...parents, item]);
    }
  };
  index(items, []);
  const byId = new Map(all.map((a) => [a.item.id, a]));
  const family = (id: string) => {
    const a = byId.get(id)!;
    return new Set([a.item, ...a.parents]);
  };
  const ends = edges.map((e) => ({ ...e, own: new Set([...family(e.from.item), ...family(e.to.item)]) }));

  const fit = (g: TidyItem) => {
    const start = Math.min(...g.children!.map((c) => c.start)) - g.padStart!;
    const end = Math.max(...g.children!.map((c) => c.start + c.size)) + g.padEnd!;
    g.size = Math.max(end - start, g.minSize!);
    g.start = g.centred ? start - Math.floor((g.size - end + start) / 2 / GRID) * GRID : start;
  };
  const fitAll = (list: TidyItem[]) =>
    list.forEach((it) => {
      if (!it.children) return;
      fitAll(it.children);
      fit(it);
    });
  const shift = (it: TidyItem, by: number) => {
    it.start += by;
    it.children?.forEach((c) => shift(c, by));
  };
  const beside = (a: TidyItem, b: TidyItem) => a.from < b.to + CLEAR && b.from < a.to + CLEAR;
  const free = (it: TidyItem, siblings: TidyItem[]) => siblings.every((s) => s === it || !beside(it, s) || it.start >= s.start + s.size + GAP || s.start >= it.start + it.size + GAP);

  const level = (e: TidyEnd) => {
    const it = byId.get(e.item)!.item;
    return it.start + (e.offset ?? Math.round(it.size / 2 / GRID) * GRID);
  };
  const cost = () => {
    let total = 0;
    const lines = ends.map((e) => ({ x1: e.from.main, y1: level(e.from), x2: e.to.main, y2: level(e.to), own: e.own }));
    lines.forEach((l, i) => {
      const off = Math.abs(l.y1 - l.y2);
      if (off) total += off + COST.notLevel;
      // An edge runs level with one of its ends: what is in the way there?
      const [a, b] = [Math.min(l.x1, l.x2), Math.max(l.x1, l.x2)];
      const hits = (y: number) => {
        let c = 0;
        for (const { item } of all) if (!l.own.has(item) && item.from < b && item.to > a && item.start < y && item.start + item.size > y) c += item.children ? COST.group : COST.item;
        return c;
      };
      total += off ? Math.min(hits(l.y1), hits(l.y2)) : hits(l.y1);
      for (let j = 0; j < i; j++) {
        const o = lines[j];
        const lo = Math.max(a, Math.min(o.x1, o.x2));
        const hi = Math.min(b, Math.max(o.x1, o.x2));
        if (lo >= hi || l.x1 === l.x2 || o.x1 === o.x2) continue;
        const at = (k: typeof l, x: number) => k.y1 + ((k.y2 - k.y1) * (x - k.x1)) / (k.x2 - k.x1);
        if ((at(l, lo) - at(o, lo)) * (at(l, hi) - at(o, hi)) < 0) total += COST.crossing;
      }
    });
    for (const { item, siblings } of all) {
      for (const s of siblings) {
        if (s === item) break;
        // `s` comes before `item` in the source. Groups of one kind next to each other look best on one line.
        if (beside(s, item) && s.start > item.start) total += COST.order;
        if (s.children && item.children && s.type === item.type && !beside(s, item) && s.start !== item.start) total += COST.uneven;
      }
    }
    const start = Math.min(...items.map((i) => i.start));
    const end = Math.max(...items.map((i) => i.start + i.size));
    return total + (end - start) * COST.size;
  };

  /** The item, and the items its edges reach without a bend: together they can move and stay level. */
  const chain = (item: TidyItem) => {
    const found = new Set([item]);
    for (const it of found) {
      if (it.children) continue;
      for (const e of ends) {
        if (level(e.from) !== level(e.to)) continue;
        if (e.from.item === it.id) found.add(byId.get(e.to.item)!.item);
        if (e.to.item === it.id) found.add(byId.get(e.from.item)!.item);
      }
    }
    return [...found].every((it) => !it.children) ? [...found] : [item];
  };

  fitAll(items);
  let current = cost();
  for (let round = 0; round < 12; round++) {
    let improved = false;
    for (const { item, siblings } of all) {
      const moves = new Set<number>();
      for (const e of ends) {
        // Level with the other end of an edge from inside this item.
        const [a, b] = [family(e.from.item).has(item), family(e.to.item).has(item)];
        if (a !== b) moves.add(a ? level(e.to) - level(e.from) : level(e.from) - level(e.to));
      }
      for (const s of siblings) {
        if (s === item) continue;
        moves.add(s.start + s.size + GAP - item.start);
        moves.add(s.start - GAP - item.size - item.start);
        moves.add(s.start - item.start);
      }
      const together = chain(item);
      let best = { cost: current, by: 0, who: [item] };
      const apply = (who: TidyItem[], by: number) => {
        who.forEach((it) => shift(it, by));
        fitAll(items);
      };
      for (const who of together.length > 1 ? [[item], together] : [[item]]) {
        const touched = new Set(who.flatMap((it) => [it, ...byId.get(it.id)!.parents]));
        for (const by of moves) {
          if (!by) continue;
          apply(who, by);
          if ([...touched].every((it) => free(it, byId.get(it.id)!.siblings))) {
            const c = cost();
            if (c < best.cost - 0.5) best = { cost: c, by, who };
          }
          apply(who, -by);
        }
      }
      if (best.by) {
        apply(best.who, best.by);
        current = best.cost;
        improved = true;
      }
    }
    if (!improved) break;
  }
}
