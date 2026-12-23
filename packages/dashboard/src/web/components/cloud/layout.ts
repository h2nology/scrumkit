import { textWidth } from '@/lib/diagram';
import { M, type Box, type Point } from './metrics';
import { walk, type DEdge, type DGroup, type DNode, type Diagram } from './parse';
import { ARRANGEMENTS, nodeText, placeDiagram, titleWidth, type NodeText } from './place';
import { routeEdges } from './route';

export { M } from './metrics';

export interface LaidNode {
  node: DNode;
  box: Box;
  lines: string[];
  noteLines: string[];
}
export interface LaidGroup {
  group: DGroup;
  box: Box;
  depth: number;
}
export interface LaidEdge {
  id: string;
  from: string;
  to: string;
  points: Point[];
  dashed: boolean;
  both: boolean;
}
/** A label, and the edges it belongs to: edges that share a line share its label. */
export interface LaidLabel {
  text: string;
  box: Box;
  edges: string[];
}
export interface Layout {
  width: number;
  height: number;
  groups: LaidGroup[];
  nodes: LaidNode[];
  edges: LaidEdge[];
  labels: LaidLabel[];
}

/** Free space around the drawing. */
const PAD = 8;

/**
 * Edges that may share a line and fork, because every reading of the fork is true: those from one source, or to one
 * target, that look the same and carry the same label.
 */
function bundles(edges: DEdge[]): Map<string, string> {
  const look = (e: DEdge) => JSON.stringify([e.label ?? '', e.dashed, e.both]);
  const count = new Map<string, number>();
  const from = (e: DEdge) => `from ${e.from} ${look(e)}`;
  const to = (e: DEdge) => `to ${e.to} ${look(e)}`;
  for (const e of edges) for (const k of [from(e), to(e)]) count.set(k, (count.get(k) ?? 0) + 1);
  // Dashes of joining lines would not coincide, so dashed edges only fork.
  return new Map(edges.map((e) => [e.id, !e.dashed && count.get(to(e))! > count.get(from(e))! ? to(e) : from(e)]));
}

/** Tries several arrangements and keeps the one whose edges are the simplest at the size it will be seen. */
export async function layoutDiagram(d: Diagram): Promise<Layout> {
  const texts = new Map<string, NodeText>();
  walk(d.items, (it) => it.kind === 'node' && texts.set(it.id, nodeText(it)));

  let best: { layout: Layout; score: number } | undefined;
  const seen = new Set<string>();
  for (const how of ARRANGEMENTS) {
    const boxes = await placeDiagram(d.items, d.edges, d.direction, texts, how);
    const key = JSON.stringify([...boxes]);
    if (seen.has(key)) continue;
    seen.add(key);
    const made = draw(d, boxes, texts);
    if (!best || made.score < best.score) best = made;
  }
  return best!.layout;
}

/** The size a drawing is usually looked at. Drawings that need more zooming out than this are harder to read. */
const VIEW = { w: 1200, h: 640 };

function draw(d: Diagram, boxes: Map<string, Box>, texts: Map<string, NodeText>) {
  const groups: LaidGroup[] = [];
  const nodes: LaidNode[] = [];
  const depth = new Map<string, number>();
  walk(d.items, (it, parent) => {
    const box = boxes.get(it.id)!;
    depth.set(it.id, parent ? depth.get(parent.id)! + 1 : 0);
    if (it.kind === 'group') groups.push({ group: it, box, depth: depth.get(it.id)! });
    else nodes.push({ node: it, box, lines: texts.get(it.id)!.lines, noteLines: texts.get(it.id)!.noteLines });
  });

  const iconOf = (n: LaidNode): Box => ({ x: n.box.x + (n.box.w - M.icon) / 2, y: n.box.y, w: M.icon, h: M.icon });
  const textOf = (n: LaidNode): Box => {
    const w = Math.max(...n.lines.map((l) => textWidth(l, M.labelSize, 500)), ...n.noteLines.map((l) => textWidth(l, M.noteSize)));
    return { x: n.box.x + (n.box.w - w) / 2, y: n.box.y + M.icon, w, h: texts.get(n.node.id)!.height };
  };
  const solid = nodes.flatMap((n) => [iconOf(n), textOf(n)]);
  const titles = groups.map(({ group, box }) => ({ x: box.x, y: box.y, w: titleWidth(group), h: M.groupIcon }));
  const anchors = new Map<string, { box: Box; bottom?: number }>();
  for (const n of nodes) anchors.set(n.node.id, { box: iconOf(n), bottom: n.box.y + n.box.h });
  for (const g of groups) anchors.set(g.group.id, { box: g.box });
  const inside = (g: DGroup) => {
    const ids = new Set([g.id]);
    walk(g.children, (it) => ids.add(it.id));
    return ids;
  };

  const bundle = bundles(d.edges);
  const { paths, cost } = routeEdges({
    direction: d.direction,
    edges: d.edges.map((e) => ({ id: e.id, from: e.from, to: e.to, bundle: bundle.get(e.id)! })),
    anchors,
    solid,
    titles,
    groups: groups.map((g) => ({ box: g.box, contains: inside(g.group), outer: g.group.children.some((c) => c.kind === 'group') })),
  });
  const edges: LaidEdge[] = d.edges.map((e) => ({ id: e.id, from: e.from, to: e.to, points: paths.get(e.id) ?? [], dashed: e.dashed, both: e.both }));
  const labels = placeLabels(d.edges, bundle, edges, [...solid, ...titles], groups.map((g) => g.box));

  // Move everything so that the drawing, edges included, starts at the padding.
  const all = [...boxes.values(), ...solid, ...titles, ...labels.map((l) => l.box), ...edges.flatMap((e) => e.points.map((p) => ({ ...p, w: 0, h: 0 })))];
  const [left, top] = [Math.min(...all.map((b) => b.x)) - PAD, Math.min(...all.map((b) => b.y)) - PAD];
  const move = <T extends Point>(p: T): T => ({ ...p, x: p.x - left, y: p.y - top });
  const layout: Layout = {
    width: Math.max(...all.map((b) => b.x + b.w)) + PAD - left,
    height: Math.max(...all.map((b) => b.y + b.h)) + PAD - top,
    groups: groups.map((g) => ({ ...g, box: move(g.box) })),
    nodes: nodes.map((n) => ({ ...n, box: move(n.box) })),
    edges: edges.map((e) => ({ ...e, points: e.points.map(move) })),
    labels: labels.map((l) => ({ ...l, box: move(l.box) })),
  };
  const shrink = Math.max(1, layout.width / VIEW.w, layout.height / VIEW.h);
  return { layout, score: cost * shrink };
}

const overlap = (a: Box, b: Box) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

/** Puts each label on its line, where it hides the least. Edges of a bundle that run together there get one label. */
function placeLabels(source: DEdge[], bundle: Map<string, string>, laid: LaidEdge[], solid: Box[], groups: Box[]): LaidLabel[] {
  const segments = laid.flatMap((e) =>
    e.points.slice(1).map((b, i) => {
      const a = e.points[i];
      return { id: e.id, x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) };
    }),
  );
  const labels: LaidLabel[] = [];
  const waiting = new Map<string, string[]>();
  for (const e of source) if (e.label) waiting.set(bundle.get(e.id)!, [...(waiting.get(bundle.get(e.id)!) ?? []), e.id]);
  const textOf = new Map(source.map((e) => [e.id, e.label]));

  for (let rest of waiting.values()) {
    const text = textOf.get(rest[0])!;
    const [w, h] = [textWidth(text, M.edgeLabelSize) + 10, M.edgeLabelHeight];
    while (rest.length) {
      let best: { score: number; box: Box; edges: string[] } | undefined;
      for (const s of segments) {
        if (!rest.includes(s.id)) continue;
        const flat = s.w > 0;
        const length = flat ? s.w : s.h;
        const size = flat ? w : h;
        for (let t = 0; t <= length; t += 4) {
          const c = { x: s.x + (flat ? t : 0), y: s.y + (flat ? 0 : t) };
          const box = { x: c.x - w / 2, y: c.y - h / 2, w, h };
          const sharing = rest.filter((id) => segments.some((o) => o.id === id && c.x >= o.x && c.x <= o.x + o.w && c.y >= o.y && c.y <= o.y + o.h));
          let score = -60 * sharing.length + (flat ? 0 : 12);
          // Leave some of the line visible on both sides of the label.
          score += 10 * Math.max(0, size / 2 + 12 - Math.min(t, length - t)) + Math.abs(t - length / 2) / 20;
          for (const b of solid) score += overlap(box, b) * 2;
          for (const l of labels) score += overlap(box, l.box) * 4;
          for (const o of segments) if (!sharing.includes(o.id) && overlap(box, { ...o, w: o.w || 1, h: o.h || 1 })) score += 40;
          for (const g of groups) {
            const inner = { x: g.x + 1, y: g.y + 1, w: g.w - 2, h: g.h - 2 };
            const o = overlap(box, inner);
            if (o > 0 && o < w * h - 1) score += 15;
          }
          if (!best || score < best.score) best = { score, box, edges: sharing };
        }
      }
      if (!best) break;
      labels.push({ text, box: best.box, edges: best.edges });
      const done = best.edges;
      rest = rest.filter((id) => !done.includes(id));
    }
  }
  return labels;
}
