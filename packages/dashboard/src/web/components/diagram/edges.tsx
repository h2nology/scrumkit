export interface Point {
  x: number;
  y: number;
}

/** Radius of the arc an edge makes where it crosses another edge. */
const JUMP = 5;

/**
 * The path of every orthogonal edge, keyed by id. Where two edges cross, the horizontal one jumps over the
 * vertical one with a small arc, as draw.io does, so a crossing cannot be mistaken for a junction.
 */
export function edgePaths(edges: { id: string; points: Point[] }[]): Map<string, string> {
  const verticals: { id: string; x: number; y1: number; y2: number }[] = [];
  for (const e of edges) {
    for (let i = 1; i < e.points.length; i++) {
      const [a, b] = [e.points[i - 1], e.points[i]];
      if (Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) > 0.5) verticals.push({ id: e.id, x: a.x, y1: Math.min(a.y, b.y), y2: Math.max(a.y, b.y) });
    }
  }
  const out = new Map<string, string>();
  for (const e of edges) {
    if (e.points.length < 2) continue;
    let d = `M${e.points[0].x},${e.points[0].y}`;
    for (let i = 1; i < e.points.length; i++) {
      const [a, b] = [e.points[i - 1], e.points[i]];
      if (Math.abs(a.y - b.y) < 0.5) {
        const dir = b.x > a.x ? 1 : -1;
        const [lo, hi] = [Math.min(a.x, b.x) + JUMP + 1, Math.max(a.x, b.x) - JUMP - 1];
        const crossings = verticals
          .filter((v) => v.id !== e.id && v.x > lo && v.x < hi && v.y1 < a.y - 1 && v.y2 > a.y + 1)
          .map((v) => v.x)
          .sort((p, q) => (p - q) * dir);
        // Crossings too close together for an arc each share one.
        for (let c = 0; c < crossings.length; c++) {
          const first = crossings[c];
          while (c + 1 < crossings.length && Math.abs(crossings[c + 1] - crossings[c]) <= 2 * JUMP) c++;
          const last = crossings[c];
          const rx = Math.abs(last - first) / 2 + JUMP;
          d += ` L${first - dir * JUMP},${a.y} A${rx},${JUMP} 0 0 ${dir > 0 ? 1 : 0} ${last + dir * JUMP},${a.y}`;
        }
      }
      d += ` L${b.x},${b.y}`;
    }
    out.set(e.id, d);
  }
  return out;
}

/** draw.io's "classic" arrow head, in the normal and the highlighted colour. Use with `arrow(id, on)`. */
export function ArrowDefs({ id }: { id: string }) {
  return (
    <defs>
      {[false, true].map((on) => (
        <marker key={String(on)} id={`${id}-arrow${on ? '-on' : ''}`} viewBox="0 0 10 10" refX={10} refY={5} markerWidth={9} markerHeight={9} markerUnits="userSpaceOnUse" orient="auto-start-reverse">
          <path d="M0,0.5 L10,5 L0,9.5 L2.5,5 z" className={on ? 'fill-primary' : 'fill-diagram-stroke'} />
        </marker>
      ))}
    </defs>
  );
}
export const arrow = (id: string, on: boolean) => `url(#${id}-arrow${on ? '-on' : ''})`;
