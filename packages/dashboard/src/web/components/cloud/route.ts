// Draws the edges of a cloud diagram around the boxes place.ts has put down: a shortest-path search on the grid,
// where bends, crossings and passing through groups that have nothing to do with the edge cost extra. Edges of the
// same bundle may share a line and fork; other edges never lie on top of each other.
import { GRID, type Box, type Point } from './metrics';

export interface RouteEdge {
  id: string;
  from: string;
  to: string;
  /** Edges with the same bundle may run on one line. */
  bundle: string;
}
export interface RouteInput {
  direction: 'right' | 'down';
  edges: RouteEdge[];
  /** Where an edge can end: the icon (and, below it, the text) of a node, or a group. */
  anchors: Map<string, { box: Box; bottom?: number }>;
  /** What no edge may cross: icons and texts. */
  solid: Box[];
  /** Titles of groups: crossed only when there is no other way. */
  titles: Box[];
  groups: { box: Box; contains: Set<string>; /** Has groups inside: passing between those is not so bad. */ outer: boolean }[];
}

// Directions: right, down, left, up.
const DX = [1, 0, -1, 0];
const DY = [0, 1, 0, -1];
const COST = { bend: 5, cross: 8, solid: 400, overlap: 400, title: 25, near: 1.5, beside: 0.6, border: 8, hug: 0.4, foreign: 4, around: 1, shared: 0.25 };
/** Free grid cells around the drawing. */
const MARGIN = 6;
/** Cells an edge runs straight before it may bend, so that an arrow head never sits on a corner. */
const STUB = 2;

/** The path of each edge, and what they cost together: lower is tidier. */
export function routeEdges(input: RouteInput): { paths: Map<string, Point[]>; cost: number } {
  const boxes = [...input.solid, ...input.groups.map((g) => g.box)];
  const x0 = Math.floor(Math.min(...boxes.map((b) => b.x)) / GRID) - MARGIN;
  const y0 = Math.floor(Math.min(...boxes.map((b) => b.y)) / GRID) - MARGIN;
  const W = Math.ceil(Math.max(...boxes.map((b) => b.x + b.w)) / GRID) + MARGIN - x0 + 1;
  const H = Math.ceil(Math.max(...boxes.map((b) => b.y + b.h)) / GRID) + MARGIN - y0 + 1;
  const N = W * H;
  const at = (p: Point) => Math.round(p.y / GRID - y0) * W + Math.round(p.x / GRID) - x0;
  const pointOf = (v: number): Point => ({ x: ((v % W) + x0) * GRID, y: (Math.floor(v / W) + y0) * GRID });
  const step = DX.map((dx, i) => dx + DY[i] * W);

  /** Calls f for the grid points in a box (its border included unless inset). */
  const each = (b: Box, inset: number, f: (v: number) => void) => {
    const [l, r] = [Math.ceil((b.x + inset) / GRID) - x0, Math.floor((b.x + b.w - inset) / GRID) - x0];
    const [t, d] = [Math.ceil((b.y + inset) / GRID) - y0, Math.floor((b.y + b.h - inset) / GRID) - y0];
    for (let y = Math.max(0, t); y <= Math.min(H - 1, d); y++) for (let x = Math.max(0, l); x <= Math.min(W - 1, r); x++) f(y * W + x);
  };

  // What does not depend on the edge: the cost of being at a point, and of running along the border of a group.
  const base = new Float32Array(N);
  for (const b of input.solid) each(b, -GRID, (v) => (base[v] = Math.max(base[v], COST.near)));
  for (const b of input.titles) each(b, 0, (v) => (base[v] = Math.max(base[v], COST.title)));
  for (const b of input.solid) each(b, 0, (v) => (base[v] = COST.solid));
  const border = [new Uint8Array(N), new Uint8Array(N)];
  for (const { box: b } of input.groups) {
    for (const y of [b.y, b.y + b.h]) each({ ...b, y, h: 0 }, 0, (v) => (border[0][v] = 1));
    for (const x of [b.x, b.x + b.w]) each({ ...b, x, w: 0 }, 0, (v) => (border[1][v] = 1));
  }

  /** The points where an edge can leave (or enter) an item, with the direction pointing away from it. */
  const portsOf = (id: string, leaving: boolean) => {
    const { box: b, bottom } = input.anchors.get(id)!;
    const isNode = bottom !== undefined;
    const main = input.direction === 'down' ? 1 : 0;
    const best = leaving ? main : main + 2;
    const out: { v: number; dir: number; cost: number }[] = [];
    for (let dir = 0; dir < 4; dir++) {
      // The text of a node is below its icon: only a diagram that runs down goes through it.
      if (isNode && dir === 1 && main === 0) continue;
      const side = dir === best ? 0 : dir % 2 !== main ? 12 : 40;
      const horizontal = dir % 2 === 0;
      const length = horizontal ? b.h : b.w;
      const centre = Math.round(length / 2 / GRID) * GRID;
      const reach = isNode ? 16 : Math.max(0, Math.floor((centre - 16) / GRID) * GRID);
      for (let o = -reach; o <= reach; o += GRID) {
        const p = horizontal ? { x: dir === 0 ? b.x + b.w : b.x, y: b.y + centre + o } : { x: b.x + centre + o, y: dir === 1 ? (bottom ?? b.y + b.h) : b.y };
        const cost = o === 0 ? 0 : isNode ? (Math.abs(o) === 16 ? 2 : 3) : 1 + Math.abs(o) / 40;
        out.push({ v: at(p), dir, cost: side + cost });
      }
    }
    return out;
  };

  const paths = new Map<string, number[]>();
  const costs = new Map<string, number>();
  // Lines already drawn, per axis: 1 = the same bundle, 2 = another edge. `corner` marks their bends and ends.
  const used = [new Uint8Array(N), new Uint8Array(N)];
  const corner = new Uint8Array(N);
  const cost = new Float32Array(N);
  const foreign = new Uint8Array(N);
  const dist = new Float64Array(N * 4);
  const prev = new Int32Array(N * 4);

  const search = (e: RouteEdge): number[] => {
    used[0].fill(0);
    used[1].fill(0);
    corner.fill(0);
    let shares = false;
    for (const o of input.edges) {
      const path = o.id !== e.id && paths.get(o.id);
      if (!path) continue;
      const mark = o.bundle === e.bundle ? 1 : 2;
      if (mark === 1) shares = true;
      for (let i = 0; i < path.length; i++) {
        const v = path[i];
        const a = i > 0 ? (Math.abs(v - path[i - 1]) === 1 ? 0 : 1) : -1;
        const b = i < path.length - 1 ? (Math.abs(path[i + 1] - v) === 1 ? 0 : 1) : -1;
        for (const axis of [a, b]) if (axis >= 0) used[axis][v] = Math.max(used[axis][v], mark);
        if (a !== b && mark === 2) corner[v] = 1;
      }
    }
    cost.set(base);
    foreign.fill(0);
    for (const g of input.groups) if (!g.contains.has(e.from) && !g.contains.has(e.to)) each(g.box, 1, (v) => {
      cost[v] += g.outer ? COST.around : COST.foreign;
      if (!g.outer) foreign[v] = 1;
    });

    /** The cost of moving from u to v in a direction. */
    const move = (u: number, v: number, dir: number) => {
      const axis = dir % 2;
      if (used[axis][u] === 1 && used[axis][v] === 1) return COST.shared + (foreign[v] ? cost[v] / 2 : 0);
      let c = 1 + cost[v];
      if (used[axis][v] === 2) c += COST.overlap;
      if (corner[v]) c += COST.overlap;
      if (used[1 - axis][v] === 2) c += COST.cross;
      if (border[axis][u] && border[axis][v]) c += COST.border;
      const side = step[1 - axis];
      if (border[axis][v - side] || border[axis][v + side]) c += COST.hug;
      if (used[axis][v - side] === 2 || used[axis][v + side] === 2) c += COST.beside;
      return c;
    };

    const goals = portsOf(e.to, false);
    const goalAt = new Map<number, { cost: number; port: number; dir: number }[]>();
    let [gl, gr, gt, gb] = [W, 0, H, 0];
    const outward = (port: number, dir: number) => {
      let c = corner[port] || used[dir % 2][port] === 2 ? COST.overlap : 0;
      let v = port;
      for (let i = 0; i < STUB; i++) {
        const next = v + step[dir];
        // The first cell next to the item itself is not "near something".
        c += move(v, next, dir) - (base[next] === COST.near ? COST.near : 0);
        v = next;
      }
      return { v, c };
    };
    for (const g of goals) {
      const { v, c } = outward(g.v, g.dir);
      const list = goalAt.get(v) ?? [];
      list.push({ cost: c + g.cost, port: g.v, dir: g.dir });
      goalAt.set(v, list);
      [gl, gr, gt, gb] = [Math.min(gl, v % W), Math.max(gr, v % W), Math.min(gt, Math.floor(v / W)), Math.max(gb, Math.floor(v / W))];
    }
    const unit = shares ? COST.shared : 1;
    const left = (v: number) => {
      const [x, y] = [v % W, Math.floor(v / W)];
      return unit * (Math.max(gl - x, 0, x - gr) + Math.max(gt - y, 0, y - gb));
    };

    dist.fill(Infinity);
    const heap = new Heap();
    const startOf = new Map<number, number>();
    for (const s of portsOf(e.from, true)) {
      const { v, c } = outward(s.v, s.dir);
      const state = v * 4 + s.dir;
      if (c + s.cost >= dist[state]) continue;
      dist[state] = c + s.cost;
      prev[state] = -1;
      startOf.set(state, s.v);
      heap.push(dist[state] + left(v), state);
    }
    let best = { cost: Infinity, state: -1, port: -1 };
    while (heap.size) {
      const [f, state] = heap.pop();
      if (f >= best.cost) break;
      const v = state >> 2;
      const dir = state & 3;
      const d = dist[state];
      if (f > d + left(v) + 1e-6) continue;
      for (const g of goalAt.get(v) ?? []) {
        const inward = (g.dir + 2) % 4;
        if (dir === g.dir) continue;
        const total = d + g.cost + (dir === inward ? 0 : COST.bend + (corner[v] || used[inward % 2][v] === 2 ? COST.overlap : 0));
        if (total < best.cost) best = { cost: total, state, port: g.port };
      }
      const [x, y] = [v % W, Math.floor(v / W)];
      for (let nd = 0; nd < 4; nd++) {
        if (nd === (dir + 2) % 4) continue;
        const [nx, ny] = [x + DX[nd], y + DY[nd]];
        if (nx < 1 || ny < 1 || nx >= W - 1 || ny >= H - 1) continue;
        const next = v + step[nd];
        // A bend on another edge's line would read as a junction.
        const turn = nd === dir ? 0 : COST.bend + (used[0][v] === 2 || used[1][v] === 2 ? COST.overlap : 0);
        const total = d + turn + move(v, next, nd);
        const ns = next * 4 + nd;
        if (total >= dist[ns]) continue;
        dist[ns] = total;
        prev[ns] = state;
        heap.push(total + left(next), ns);
      }
    }
    costs.set(e.id, best.cost);
    if (best.state < 0) return [];

    const path: number[] = [];
    let state = best.state;
    for (; ; state = prev[state]) {
      path.push(state >> 2);
      if (prev[state] < 0) break;
    }
    path.reverse();
    const stub = (from: number, to: number) => {
      const d = step.find((s) => from + STUB * s === to)!;
      return Array.from({ length: STUB }, (_, i) => from + i * d);
    };
    return [...stub(startOf.get(state)!, path[0]), ...path, ...stub(best.port, path[path.length - 1]).reverse()];
  };

  // Short edges first: they have the fewest ways to go. Then draw each again, now that the others are known.
  const centre = (id: string) => {
    const b = input.anchors.get(id)!.box;
    return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
  };
  const distance = (e: RouteEdge) => {
    const [a, b] = [centre(e.from), centre(e.to)];
    return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
  };
  const order = input.edges.filter((e) => e.from !== e.to).sort((a, b) => distance(a) - distance(b));
  for (let round = 0; round < 3; round++) for (const e of order) paths.set(e.id, search(e));

  const points = new Map([...paths].map(([id, path]) => [id, path.filter((v, i) => i === 0 || i === path.length - 1 || path[i + 1] - v !== v - path[i - 1]).map(pointOf)]));
  return { paths: points, cost: [...costs.values()].reduce((a, b) => a + b, 0) };
}

/** A binary heap of numbers, ordered by key. */
class Heap {
  private keys: number[] = [];
  private values: number[] = [];
  get size() {
    return this.keys.length;
  }
  push(key: number, value: number) {
    const { keys, values } = this;
    let i = keys.length;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (keys[p] <= key) break;
      keys[i] = keys[p];
      values[i] = values[p];
      i = p;
    }
    keys[i] = key;
    values[i] = value;
  }
  pop(): [number, number] {
    const { keys, values } = this;
    const top: [number, number] = [keys[0], values[0]];
    const key = keys.pop()!;
    const value = values.pop()!;
    const n = keys.length;
    if (n) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && keys[c + 1] < keys[c]) c++;
        if (keys[c] >= key) break;
        keys[i] = keys[c];
        values[i] = values[c];
        i = c;
      }
      keys[i] = key;
      values[i] = value;
    }
    return top;
  }
}
