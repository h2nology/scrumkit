// Decides where the nodes and groups of a cloud diagram go. ELK arranges what the edges connect; two things it
// cannot know are settled here first and handed to it as finished blocks:
//   - parallel zones (sibling AZs) share one arrangement, so the same tier is at the same place in each of them;
//   - items without any edge go in a row (or a column) at the edge of their group instead of floating in it.
import type { ElkExtendedEdge, ElkNode, ElkPort } from 'elkjs/lib/elk-api';
import { loadElk, textWidth, wrap } from '@/lib/diagram';
import { GRID, M, snapUp, type Box } from './metrics';
import { tidy, type TidyEnd, type TidyItem } from './tidy';
import { walk, type DGroup, type DItem, type DNode } from './parse';

export interface NodeText {
  lines: string[];
  noteLines: string[];
  height: number;
}
type Direction = 'right' | 'down';
/** Ways to let ELK arrange the same diagram. None is best for every diagram, so layout.ts compares the results. */
export interface Arrangement {
  nodePlacement: 'BRANDES_KOEPF' | 'NETWORK_SIMPLEX';
  /** Follow the order of the source, or only minimise crossings. */
  sourceOrder: boolean;
  /** Give every edge room for a label, so that items stay in one column whether or not their edges have labels. */
  evenColumns: boolean;
}
export const ARRANGEMENTS: Arrangement[] = [true, false].flatMap((evenColumns) =>
  [true, false].flatMap((sourceOrder) => (['BRANDES_KOEPF', 'NETWORK_SIMPLEX'] as const).map((nodePlacement) => ({ nodePlacement, sourceOrder, evenColumns }))),
);
export interface PlaceEdge {
  from: string;
  to: string;
  label?: string;
}
/** A finished block: its size, and the boxes inside it, relative to its corner. */
interface Block {
  w: number;
  h: number;
  boxes: Map<string, Box>;
}

const ZONES = new Set(['az', 'zone']);
const GAP = 24;
/** Items without edges wrap into another row (or column) after this length. */
const STRIP_LENGTH = 760;

export function nodeText(n: DNode): NodeText {
  const max = M.nodeWidth - 8;
  const lines = wrap(n.label, M.labelSize, max, 500);
  const noteLines = n.note ? wrap(n.note, M.noteSize, max) : [];
  return { lines, noteLines, height: 6 + lines.length * M.labelLine + noteLines.length * M.noteLine };
}

export const titleWidth = (g: DGroup) => M.groupIcon + 8 + textWidth(g.label, 12, 600) + (g.note ? 8 + textWidth(g.note, 11) : 0);

// ---------------------------------------------------------------- parallel zones

/** One place in the arrangement zones share, and the item each zone has there. */
interface Slot {
  item: DItem;
  members: (DItem | undefined)[];
}

/** Matches the items of parallel groups by type, in order: the first private subnet of each zone, the second... */
function matchSlots(groups: (DGroup | undefined)[], prefix: string, slots: Slot[]): DItem[] {
  const own: Slot[] = [];
  groups.forEach((g, zone) => {
    for (const child of g?.children ?? []) {
      let slot = own.find((s) => !s.members[zone] && s.item.type === child.type && s.item.kind === child.kind);
      if (!slot) own.push((slot = { item: { ...child, id: `${prefix}/${own.length}` }, members: groups.map(() => undefined) }));
      slot.members[zone] = child;
    }
  });
  slots.push(...own);
  for (const s of own) {
    if (s.item.kind === 'group') s.item.children = matchSlots(s.members as (DGroup | undefined)[], s.item.id, slots);
  }
  return own.map((s) => s.item);
}

/** Arranges all the zones as one, then stacks a copy per zone in the order of the source, across the main direction. */
async function placeZones(zones: DGroup[], edges: PlaceEdge[], direction: Direction, itemSizes: Sizes, how: Arrangement): Promise<Block> {
  const root: DGroup = { ...zones[0], id: 'zone' };
  const slots: Slot[] = [{ item: root, members: zones }];
  root.children = matchSlots(zones, 'zone', slots);

  const slotOf = new Map<string, string>();
  const sizes: Sizes = { text: new Map(), title: new Map() };
  for (const { item, members } of slots) {
    for (const m of members) {
      if (!m) continue;
      slotOf.set(m.id, item.id);
      const [from, to] = m.kind === 'node' ? [itemSizes.text, sizes.text] : [itemSizes.title, sizes.title];
      to.set(item.id, Math.max(to.get(item.id) ?? 0, from.get(m.id) ?? 0));
    }
  }
  const seen = new Set<string>();
  const shared: PlaceEdge[] = [];
  for (const e of edges) {
    const [from, to] = [slotOf.get(e.from), slotOf.get(e.to)];
    if (!from || !to || from === to || seen.has(`${from} ${to}`)) continue;
    seen.add(`${from} ${to}`);
    shared.push({ from, to, label: e.label });
  }
  // An item only connected to the outside is still connected: it must not go to the strip.
  const linked = new Set(edges.flatMap((e) => [slotOf.get(e.from), slotOf.get(e.to)]).filter((id): id is string => !!id));

  const one = await placeItems([root], shared, direction, sizes, how, linked);
  const step = (direction === 'down' ? one.w : one.h) + GAP;
  const boxes = new Map<string, Box>();
  for (const { item, members } of slots) {
    const b = one.boxes.get(item.id)!;
    members.forEach((m, i) => m && boxes.set(m.id, direction === 'down' ? { ...b, x: b.x + i * step } : { ...b, y: b.y + i * step }));
  }
  const total = step * zones.length - GAP;
  return direction === 'down' ? { w: total, h: one.h, boxes } : { w: one.w, h: total, boxes };
}

// ---------------------------------------------------------------- the tree

/** Height of the text of each node and width of the title of each group, by id. */
export interface Sizes {
  text: Map<string, number>;
  title: Map<string, number>;
}

/** Children in order, with parallel zones collected at the place of the first. */
function collect(items: DItem[]): (DItem | DGroup[])[] {
  const zones = items.filter((it): it is DGroup => it.kind === 'group' && ZONES.has(it.type));
  if (zones.length < 2) return items;
  return items.flatMap<DItem | DGroup[]>((it) => (it === zones[0] ? [zones] : zones.includes(it as DGroup) ? [] : [it]));
}

/** Gives groups that start on one line the same depth, where nothing is in the way: the subnets of a zone, for example. */
function evenOut(items: DItem[], boxes: Map<string, Box>, down: boolean) {
  const found = items.filter((it) => boxes.has(it.id));
  for (const it of found) {
    if (it.kind !== 'group') continue;
    const b = boxes.get(it.id)!;
    const row = found.filter((o) => o.kind === 'group' && (down ? boxes.get(o.id)!.x === b.x : boxes.get(o.id)!.y === b.y)).map((o) => boxes.get(o.id)!);
    const grown = down ? { ...b, w: Math.max(...row.map((o) => o.w)) } : { ...b, h: Math.max(...row.map((o) => o.h)) };
    const free = found.every((o) => {
      const c = boxes.get(o.id)!;
      return o === it || c.x >= grown.x + grown.w + GRID || c.y >= grown.y + grown.h + GRID || c.x + c.w + GRID <= grown.x || c.y + c.h + GRID <= grown.y;
    });
    if (free) boxes.set(it.id, grown);
  }
}

const addBoxes = (to: Map<string, Box>, from: Map<string, Box>, x: number, y: number) => from.forEach((b, id) => to.set(id, { ...b, x: b.x + x, y: b.y + y }));

export async function placeItems(items: DItem[], edges: PlaceEdge[], direction: Direction, sizes: Sizes, how: Arrangement, linkedIds?: Set<string>): Promise<Block> {
  const down = direction === 'down';
  const ends = linkedIds ?? new Set(edges.flatMap((e) => [e.from, e.to]));
  const isLinked = (it: DItem | DGroup[]): boolean => (Array.isArray(it) ? it.some(isLinked) : ends.has(it.id) || (it.kind === 'group' && it.children.some(isLinked)));
  const groupMin = (id: string) => ({ w: snapUp((sizes.title.get(id) ?? 0) + M.groupPad), h: M.groupHeader + 24 });
  // Edges that run down enter a group in the middle: leave them room beside its title.
  const linkedMin = (id: string) => (down ? { ...groupMin(id), w: 2 * snapUp((sizes.title.get(id) ?? 0) + GRID) } : groupMin(id));

  /** Items without edges, side by side: in rows, or in columns when the diagram runs down. */
  const strip = async (list: (DItem | DGroup[])[]): Promise<Block> => {
    const boxes = new Map<string, Box>();
    let [main, cross, line, w, h] = [0, 0, 0, 0, 0];
    for (const it of list) {
      const b = await finished(it);
      const [length, depth] = down ? [b.h, b.w] : [b.w, b.h];
      if (main && main + length > STRIP_LENGTH) [main, cross, line] = [0, cross + line + 16, 0];
      const [x, y] = down ? [cross, main] : [main, cross];
      addBoxes(boxes, b.boxes, x, y);
      [w, h] = [Math.max(w, x + b.w), Math.max(h, y + b.h)];
      line = Math.max(line, depth);
      main += length + 16;
    }
    return { w, h, boxes };
  };

  /** The block of an item no edge reaches into. */
  const finished = async (it: DItem | DGroup[]): Promise<Block> => {
    if (Array.isArray(it)) return placeZones(it, edges, direction, sizes, how);
    if (it.kind === 'node') {
      const h = snapUp(M.icon + sizes.text.get(it.id)!);
      return { w: M.nodeWidth, h, boxes: new Map([[it.id, nodeBox(0, 0, h)]]) };
    }
    const inner = await strip(collect(it.children));
    const min = groupMin(it.id);
    const w = Math.max(min.w, inner.w + 2 * M.groupPad);
    const h = Math.max(min.h, M.groupHeader + GRID + inner.h + (inner.h ? M.groupPad : 0));
    const boxes = new Map<string, Box>([[it.id, { x: 0, y: 0, w, h }]]);
    addBoxes(boxes, inner.boxes, M.groupPad, M.groupHeader + GRID);
    return { w, h, boxes };
  };

  // Edges running down leave through the text, so there the text belongs to the node; otherwise the node is the icon.
  const nodeBox = (x: number, y: number, h: number): Box => (down ? { x, y, w: M.nodeWidth, h } : { x: x + (M.nodeWidth - M.icon) / 2, y, w: M.icon, h: M.icon });

  // ELK gets one port on each side of an item, at its centre: edges then line up icon with icon.
  const portOf = new Map<string, { in: string; out: string }>();
  const ports = (id: string, b: Box): ElkPort[] => {
    portOf.set(id, { in: `${id}#in`, out: `${id}#out` });
    const at = (side: string, x: number, y: number, name: string): ElkPort => ({ id: name, x, y, width: 0, height: 0, layoutOptions: { 'elk.port.side': side } });
    return down
      ? [at('NORTH', b.x + b.w / 2, 0, `${id}#in`), at('SOUTH', b.x + b.w / 2, b.y + b.h, `${id}#out`)]
      : [at('WEST', 0, b.y + b.h / 2, `${id}#in`), at('EAST', b.x + b.w, b.y + b.h / 2, `${id}#out`)];
  };

  const blocks = new Map<string, Block>();
  const strips = new Map<string, Block>();
  /** The ELK node each id is drawn in, for ids inside a finished block. */
  const inBlock = new Map<string, string>();

  const fixedNode = (id: string, block: Block): ElkNode => {
    blocks.set(id, block);
    const all: ElkPort[] = [];
    for (const [inner, b] of block.boxes) {
      inBlock.set(inner, id);
      if (!ends.has(inner)) continue;
      const [first, last] = ports(inner, b);
      // The ports of a block are on its border, level with the item inside.
      if (down) last.y = block.h;
      else last.x = block.w;
      all.push(first, last);
    }
    return { id, width: block.w, height: block.h, ports: all, layoutOptions: { 'elk.portConstraints': 'FIXED_POS' } };
  };

  const toElk = async (it: DItem | DGroup[]): Promise<ElkNode> => {
    if (Array.isArray(it)) return fixedNode(`zones:${it[0].id}`, await finished(it));
    if (it.kind === 'node') {
      const text = sizes.text.get(it.id)!;
      const box = { ...nodeBox(0, 0, snapUp(M.icon + text)), x: 0 };
      return {
        id: it.id,
        width: box.w,
        height: box.h,
        ports: ports(it.id, box),
        labels: down ? [] : [{ id: `${it.id}-text`, text: it.label, width: M.nodeWidth, height: text }],
        layoutOptions: { 'elk.portConstraints': 'FIXED_POS', 'elk.nodeLabels.placement': 'OUTSIDE V_BOTTOM H_CENTER', 'elk.spacing.labelNode': '0' },
      };
    }
    const { children, extra } = await split(it.children, it.id);
    if (!children.length) return fixedNode(`block:${it.id}`, await finished(it));
    const min = linkedMin(it.id);
    const [right, bottom] = down ? [extra.w && extra.w + GAP, 0] : [0, extra.h && extra.h + GAP];
    const minW = Math.max(min.w, down ? 0 : extra.w + 2 * M.groupPad);
    const minH = Math.max(min.h, down ? extra.h + M.groupHeader + GRID + M.groupPad : 0);
    return {
      id: it.id,
      children,
      layoutOptions: {
        'elk.padding': `[top=${M.groupHeader + GRID},left=${M.groupPad},bottom=${M.groupPad + bottom},right=${M.groupPad + right}]`,
        'elk.nodeSize.constraints': 'MINIMUM_SIZE',
        // ELK does not turn the minimum size with the direction.
        'elk.nodeSize.minimum': down ? `(${minH},${minW})` : `(${minW},${minH})`,
      },
    };
  };

  /** Separates the items ELK arranges from the strip of a group. */
  const split = async (list: DItem[], id: string) => {
    const all = collect(list);
    const extra = await strip(all.filter((it) => !isLinked(it)));
    strips.set(id, extra);
    const children: ElkNode[] = [];
    for (const it of all) if (isLinked(it)) children.push(await toElk(it));
    return { children, extra };
  };

  const ROOT = '#root';
  const { children, extra } = await split(items, ROOT);
  const elkEdges: ElkExtendedEdge[] = [];
  const labelled = new Set<string>();
  edges.forEach((e, i) => {
    const block = inBlock.get(e.from);
    if (block && block === inBlock.get(e.to)) return;
    // Edges with the same label from (or to) the same item are drawn with one label: reserve the height once.
    const keys = [`from ${e.from} ${e.label}`, `to ${e.to} ${e.label}`];
    const height = e.label && !keys.some((k) => labelled.has(k)) ? M.edgeLabelHeight : 1;
    if (e.label) keys.forEach((k) => labelled.add(k));
    elkEdges.push({
      id: `edge:${i}`,
      sources: [portOf.get(e.from)?.out ?? e.from],
      targets: [portOf.get(e.to)?.in ?? e.to],
      labels: e.label || how.evenColumns ? [{ id: `label:${i}`, text: e.label ?? '-', width: e.label ? textWidth(e.label, M.edgeLabelSize) + 10 : 1, height }] : [],
    });
  });

  const graph: ElkNode = {
    id: ROOT,
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': down ? 'DOWN' : 'RIGHT',
      'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
      'elk.edgeRouting': 'ORTHOGONAL',
      'elk.padding': '[top=0,left=0,bottom=0,right=0]',
      'elk.spacing.nodeNode': '24',
      'elk.layered.spacing.nodeNodeBetweenLayers': down ? '40' : '56',
      'elk.spacing.edgeNode': '16',
      'elk.spacing.edgeEdge': '8',
      'elk.layered.spacing.edgeNodeBetweenLayers': '16',
      'elk.spacing.componentComponent': '40',
      'elk.layered.nodePlacement.strategy': how.nodePlacement,
      'elk.layered.nodePlacement.bk.fixedAlignment': 'BALANCED',
      'elk.layered.considerModelOrder.strategy': how.sourceOrder ? 'NODES_AND_EDGES' : 'NONE',
      'elk.edgeLabels.placement': 'CENTER',
    },
    children,
    edges: elkEdges,
  };
  const out: ElkNode = children.length ? await (await loadElk()).layout(graph) : { id: ROOT, width: 0, height: 0 };

  // The columns come from ELK; where things are within them is improved by tidy().
  const [mainOf, crossOf] = down ? (['y', 'x'] as const) : (['x', 'y'] as const);
  const [mainSize, crossSize] = down ? (['h', 'w'] as const) : (['w', 'h'] as const);
  const snap = (v: number) => Math.round(v / GRID) * GRID;
  /** What a node, a group or a block covers: for a node that includes its text. */
  const covers = new Map<string, Box>();
  const typeOf = new Map<string, string>();
  walk(items, (it) => typeOf.set(it.id, it.type));
  const toTidy = (n: ElkNode, ox: number, oy: number): TidyItem => {
    const [x, y] = [ox + (n.x ?? 0), oy + (n.y ?? 0)];
    let b: Box = { x: snap(x), y: snap(y), w: snapUp(n.width!), h: snapUp(n.height!) };
    if (n.children?.length) b = { ...b, w: snapUp(x + n.width! - b.x), h: snapUp(y + n.height! - b.y) };
    else if (!blocks.has(n.id)) b = { x: b.x - (M.nodeWidth - b.w) / 2, y: b.y, w: M.nodeWidth, h: snapUp(M.icon + sizes.text.get(n.id)!) };
    covers.set(n.id, b);
    const item: TidyItem = { id: n.id, from: b[mainOf], to: b[mainOf] + b[mainSize], start: b[crossOf], size: b[crossSize] };
    if (!n.children?.length) return item;
    const s = strips.get(n.id)!;
    return {
      ...item,
      children: n.children.map((c) => toTidy(c, x, y)),
      padStart: down ? M.groupPad : M.groupHeader + GRID,
      padEnd: M.groupPad + (s[crossSize] && s[crossSize] + GAP),
      minSize: linkedMin(n.id)[crossSize],
      centred: down,
      type: typeOf.get(n.id),
    };
  };
  const tidied = (out.children ?? []).map((c) => toTidy(c, 0, 0));
  const end = (id: string, side: 'from' | 'to'): TidyEnd => {
    const holder = inBlock.get(id) ?? id;
    const c = covers.get(holder)!;
    const main = c[mainOf] + (side === 'from' ? c[mainSize] : 0);
    const b = inBlock.has(id) ? blocks.get(holder)!.boxes.get(id)! : undefined;
    if (b) return { item: holder, main, offset: snap(b[crossOf] + b[crossSize] / 2) };
    return { item: id, main, offset: portOf.has(id) ? (down ? M.nodeWidth : M.icon) / 2 : undefined };
  };
  if (tidied.length) tidy(tidied, edges.filter((e) => !inBlock.has(e.from) || inBlock.get(e.from) !== inBlock.get(e.to)).map((e) => ({ from: end(e.from, 'from'), to: end(e.to, 'to') })));

  const boxes = new Map<string, Box>();
  const place = (it: TidyItem) => {
    const b: Box = { ...covers.get(it.id)!, [crossOf]: it.start, [crossSize]: it.size };
    const block = blocks.get(it.id);
    if (block) return addBoxes(boxes, block.boxes, b.x, b.y);
    if (!it.children) {
      boxes.set(it.id, nodeBox(b.x, b.y, b.h));
      return;
    }
    boxes.set(it.id, b);
    const s = strips.get(it.id)!;
    if (down) addBoxes(boxes, s.boxes, b.x + b.w - M.groupPad - s.w, b.y + M.groupHeader + GRID);
    else addBoxes(boxes, s.boxes, b.x + M.groupPad, b.y + b.h - M.groupPad - s.h);
    it.children.forEach(place);
  };
  tidied.forEach(place);
  walk(items, (it) => it.kind === 'group' && it.children.length > 1 && evenOut(it.children, boxes, down));

  // Start at the corner again, and put what has no edge at all after the rest.
  const placed = [...tidied.map((it) => ({ ...covers.get(it.id)!, [crossOf]: it.start, [crossSize]: it.size }) as Box)];
  const [left, top] = [Math.min(...placed.map((b) => b.x)), Math.min(...placed.map((b) => b.y))];
  if (placed.length) boxes.forEach((b, id) => boxes.set(id, { ...b, x: b.x - left, y: b.y - top }));
  let [w, h] = placed.length ? [Math.max(...placed.map((b) => b.x + b.w)) - left, Math.max(...placed.map((b) => b.y + b.h)) - top] : [0, 0];
  if (extra.w) {
    const [x, y] = down ? [w && w + GAP, 0] : [0, h && h + GAP];
    addBoxes(boxes, extra.boxes, x, y);
    [w, h] = [Math.max(w, x + extra.w), Math.max(h, y + extra.h)];
  }
  return { w, h, boxes };
}

/** The box of every item. A node's box is its icon, or the icon and its text when the diagram runs down. */
export async function placeDiagram(items: DItem[], edges: PlaceEdge[], direction: Direction, text: Map<string, NodeText>, how: Arrangement): Promise<Map<string, Box>> {
  const sizes: Sizes = { text: new Map(), title: new Map() };
  walk(items, (it) => (it.kind === 'node' ? sizes.text.set(it.id, text.get(it.id)!.height) : sizes.title.set(it.id, titleWidth(it))));
  return (await placeItems(items, edges, direction, sizes, how)).boxes;
}
