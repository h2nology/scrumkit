import type { ElkExtendedEdge, ElkNode } from 'elkjs/lib/elk-api';
import type { DGroup, DItem, DNode, Diagram } from './parse';

/** Sizes of the drawing, in SVG units (px at 100%). */
export const M = {
  icon: 48,
  nodeWidth: 108,
  labelSize: 12,
  labelLine: 15,
  noteSize: 11,
  noteLine: 14,
  groupIcon: 28,
  groupHeader: 40,
  groupPad: 18,
  edgeLabelSize: 11,
};

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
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
  points: { x: number; y: number }[];
  label?: { text: string; box: Box };
  dashed: boolean;
  both: boolean;
}
export interface Layout {
  width: number;
  height: number;
  groups: LaidGroup[];
  nodes: LaidNode[];
  edges: LaidEdge[];
}

let ctx: CanvasRenderingContext2D | null | undefined;
function textWidth(text: string, size: number, weight = 400) {
  if (ctx === undefined) ctx = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
  if (!ctx) return [...text].reduce((w, ch) => w + (ch.charCodeAt(0) > 0x2e80 ? size : size * 0.56), 0);
  ctx.font = `${weight} ${size}px ui-sans-serif, system-ui, sans-serif`;
  return ctx.measureText(text).width;
}

/** Breaks text into lines no wider than max: at spaces for Latin text, anywhere for CJK. */
export function wrap(text: string, size: number, max: number, weight = 400): string[] {
  const tokens = text.match(/[\u2e80-\u9fff\uac00-\ud7af\uff00-\uffef]|[^\s\u2e80-\u9fff\uac00-\ud7af\uff00-\uffef]+|\s+/g) ?? [];
  const lines: string[] = [];
  let line = '';
  for (const tok of tokens) {
    const next = line + tok;
    if (line && textWidth(next.trimEnd(), size, weight) > max && !/^\s+$/.test(tok)) {
      lines.push(line.trim());
      line = tok.trimStart();
    } else line = next;
  }
  if (line.trim()) lines.push(line.trim());
  return lines.length ? lines : [''];
}

let elk: Promise<{ layout: (g: ElkNode) => Promise<ElkNode> }> | undefined;
function loadElk() {
  // The bundled build runs ELK on the main thread; it is loaded only when a diagram is shown.
  elk ??= import('elkjs/lib/elk.bundled.js').then((m) => new m.default());
  return elk;
}

export async function layoutDiagram(d: Diagram): Promise<Layout> {
  const nodeInfo = new Map<string, { lines: string[]; noteLines: string[] }>();
  const maxText = M.nodeWidth - 8;

  const toElk = (it: DItem): ElkNode => {
    if (it.kind === 'node') {
      const lines = wrap(it.label, M.labelSize, maxText, 500);
      const noteLines = it.note ? wrap(it.note, M.noteSize, maxText) : [];
      nodeInfo.set(it.id, { lines, noteLines });
      const h = M.icon + 6 + lines.length * M.labelLine + noteLines.length * M.noteLine;
      return { id: it.id, width: M.nodeWidth, height: h };
    }
    const titleW = M.groupIcon + 8 + textWidth(it.label, 12, 600) + (it.note ? 8 + textWidth(it.note, 11) : 0) + M.groupPad;
    return {
      id: it.id,
      children: it.children.map(toElk),
      layoutOptions: {
        'elk.padding': `[top=${M.groupHeader + 8},left=${M.groupPad},bottom=${M.groupPad},right=${M.groupPad}]`,
        'elk.nodeSize.constraints': 'MINIMUM_SIZE',
        'elk.nodeSize.minimum': `(${Math.ceil(titleW)},${M.groupHeader + 24})`,
      },
    };
  };

  const edges: ElkExtendedEdge[] = d.edges.map((e) => {
    const labels = e.label ? [{ id: `${e.id}-label`, text: e.label, width: textWidth(e.label, M.edgeLabelSize) + 10, height: 18 }] : [];
    return { id: e.id, sources: [e.from], targets: [e.to], labels };
  });

  const graph: ElkNode = {
    id: '__root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': d.direction === 'down' ? 'DOWN' : 'RIGHT',
      'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
      'elk.edgeRouting': 'ORTHOGONAL',
      'elk.json.edgeCoords': 'ROOT',
      'elk.padding': '[top=8,left=8,bottom=8,right=8]',
      'elk.spacing.nodeNode': '24',
      'elk.layered.spacing.nodeNodeBetweenLayers': '44',
      'elk.spacing.edgeNode': '18',
      'elk.spacing.edgeEdge': '10',
      'elk.layered.spacing.edgeNodeBetweenLayers': '18',
      'elk.spacing.componentComponent': '40',
      'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF',
      'elk.layered.nodePlacement.bk.fixedAlignment': 'BALANCED',
      // Keep the order the author wrote (e.g. AZ a before AZ c) where the layout allows it.
      'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
      'elk.edgeLabels.placement': 'CENTER',
      'elk.layered.edgeLabels.sideSelection': 'SMART_DOWN',
    },
    children: d.items.map(toElk),
    edges,
  };

  const out = await (await loadElk()).layout(graph);

  const byId = new Map<string, DItem>();
  const index = (items: DItem[]) => items.forEach((it) => (byId.set(it.id, it), it.kind === 'group' && index(it.children)));
  index(d.items);

  const groups: LaidGroup[] = [];
  const nodes: LaidNode[] = [];
  const place = (n: ElkNode, ox: number, oy: number, depth: number) => {
    const x = ox + (n.x ?? 0);
    const y = oy + (n.y ?? 0);
    const it = byId.get(n.id);
    const box = { x, y, w: n.width ?? 0, h: n.height ?? 0 };
    if (it?.kind === 'group') groups.push({ group: it, box, depth });
    else if (it?.kind === 'node') nodes.push({ node: it, box, ...nodeInfo.get(it.id)! });
    for (const c of n.children ?? []) place(c, x, y, it ? depth + 1 : depth);
  };
  place(out, 0, 0, -1);

  const source = new Map(d.edges.map((e) => [e.id, e]));
  const laidEdges: LaidEdge[] = (out.edges ?? []).map((e) => {
    const s = source.get(e.id)!;
    const sec = e.sections?.[0];
    const points = sec ? [sec.startPoint, ...(sec.bendPoints ?? []), sec.endPoint] : [];
    const l = e.labels?.[0];
    return {
      id: e.id,
      from: s.from,
      to: s.to,
      points,
      label: l && s.label ? { text: s.label, box: { x: l.x ?? 0, y: l.y ?? 0, w: l.width ?? 0, h: l.height ?? 0 } } : undefined,
      dashed: s.dashed,
      both: s.both,
    };
  });

  return { width: out.width ?? 0, height: out.height ?? 0, groups, nodes, edges: laidEdges };
}
