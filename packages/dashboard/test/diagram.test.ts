import { describe, expect, it } from 'vitest';
import { layoutDiagram, M } from '../src/web/components/cloud/layout';
import { parseCloudDiagram } from '../src/web/components/cloud/parse';
import { edgePaths } from '../src/web/components/diagram/edges';
import { canvasHeight, fitView, initialView, keepVisible, MAX_ZOOM, MIN_ZOOM, PAD, zoomAt } from '../src/web/components/diagram/view';

describe('diagram view', () => {
  const canvas = { w: 1000, h: 500 };

  it('fits a large drawing and centres a small one without enlarging it', () => {
    expect(fitView(canvas, { w: 1920, h: 460 }).k).toBe(0.5);
    expect(fitView(canvas, { w: 200, h: 100 })).toEqual({ k: 1, x: 400, y: 200 });
  });

  it('opens a very wide drawing at a readable size, from its left edge', () => {
    expect(initialView(canvas, { w: 9600, h: 200 })).toEqual({ k: 0.5, x: PAD, y: 200 });
    expect(fitView(canvas, { w: 9600, h: 200 }).k).toBe(0.1);
  });

  it('keeps the point under the pointer in place while zooming', () => {
    const v = { x: 30, y: -20, k: 0.8 };
    const at = { x: 250, y: 120 };
    const z = zoomAt(v, 1.6, at);
    expect((at.x - z.x) / z.k).toBeCloseTo((at.x - v.x) / v.k);
    expect((at.y - z.y) / z.k).toBeCloseTo((at.y - v.y) / v.k);
    expect(zoomAt(v, 100, at).k).toBe(MAX_ZOOM);
    expect(zoomAt(v, 0, at).k).toBe(MIN_ZOOM);
  });

  it('does not let the drawing leave the canvas', () => {
    expect(keepVisible({ x: -5000, y: 5000, k: 1 }, canvas, { w: 300, h: 200 })).toEqual({ x: -260, y: 460, k: 1 });
  });

  it('gives the canvas the height the drawing needs, within limits', () => {
    expect(canvasHeight(1000, { w: 500, h: 300 }, 680)).toBe(300 + 2 * PAD);
    expect(canvasHeight(1000, { w: 500, h: 3000 }, 680)).toBe(680);
    expect(canvasHeight(1000, { w: 500, h: 10 }, 680)).toBe(120);
  });
});

describe('edgePaths', () => {
  const vertical = (id: string, x: number) => ({ id, points: [{ x, y: 0 }, { x, y: 100 }] });

  it('jumps over a crossing edge, in either direction', () => {
    const right = edgePaths([{ id: 'h', points: [{ x: 0, y: 50 }, { x: 100, y: 50 }] }, vertical('v', 40)]);
    expect(right.get('h')).toBe('M0,50 L35,50 A5,5 0 0 1 45,50 L100,50');
    expect(right.get('v')).toBe('M40,0 L40,100');
    const left = edgePaths([{ id: 'h', points: [{ x: 100, y: 50 }, { x: 0, y: 50 }] }, vertical('v', 40)]);
    expect(left.get('h')).toBe('M100,50 L45,50 A5,5 0 0 0 35,50 L0,50');
  });

  it('uses one arc for crossings close together, and none for a corner or an end that only touches', () => {
    const h = { id: 'h', points: [{ x: 0, y: 50 }, { x: 100, y: 50 }] };
    expect(edgePaths([h, vertical('a', 40), vertical('b', 48)]).get('h')).toBe('M0,50 L35,50 A9,5 0 0 1 53,50 L100,50');
    expect(edgePaths([h, { id: 't', points: [{ x: 40, y: 0 }, { x: 40, y: 50 }] }]).get('h')).toBe('M0,50 L100,50');
  });
});

describe('cloud layout', () => {
  const layoutOf = async (direction: string) => {
    const r = parseCloudDiagram(`provider: aws\ndirection: ${direction}\nnodes:\n  - { id: a, type: users }\n  - type: vpc\n    children:\n      - { id: b, type: lambda, label: A long name of a function, note: arm64 }\n      - { id: c, type: lambda }\nedges:\n  - { from: a, to: [b, c] }\n`);
    if (!r.ok) throw new Error(r.error.code);
    return layoutDiagram(r.diagram);
  };

  it('ends edges at the icon and keeps the text inside the group', async () => {
    const l = await layoutOf('right');
    const vpc = l.groups[0].box;
    for (const e of l.edges) {
      const to = l.nodes.find((n) => n.node.id === e.to)!.box;
      const end = e.points[e.points.length - 1];
      expect(end.x).toBeCloseTo(to.x);
      expect(end.y).toBeGreaterThanOrEqual(to.y);
      expect(end.y).toBeLessThanOrEqual(to.y + M.icon);
    }
    const [b, c] = ['b', 'c'].map((id) => l.nodes.find((n) => n.node.id === id)!);
    for (const n of [b, c]) {
      const text = 6 + n.lines.length * M.labelLine + n.noteLines.length * M.noteLine;
      expect(n.box.x + M.icon / 2 - M.nodeWidth / 2).toBeGreaterThanOrEqual(vpc.x);
      expect(n.box.x + M.icon / 2 + M.nodeWidth / 2).toBeLessThanOrEqual(vpc.x + vpc.w);
      expect(n.box.y + M.icon + text).toBeLessThanOrEqual(vpc.y + vpc.h);
    }
    // The text of the upper node does not run into the lower one.
    const [up, low] = b.box.y < c.box.y ? [b, c] : [c, b];
    expect(up.box.y + M.icon + 6 + up.lines.length * M.labelLine + up.noteLines.length * M.noteLine).toBeLessThanOrEqual(low.box.y);
  });

  it('keeps the text in the node when the diagram runs down', async () => {
    const l = await layoutOf('down');
    expect(l.nodes.every((n) => n.box.w === M.nodeWidth)).toBe(true);
  });
});

describe('cloud layout of parallel zones', () => {
  const zone = (z: string, n: number, extra = '') => `          - type: az
            label: zone ${z}
            children:
              - type: private-subnet
                label: Private 10.0.${n}.0/24
                children:
                  - { id: api-${z}, type: lambda, label: API, note: ${z === 'a' ? 'a note that needs two lines here' : 'short'} }
              - type: private-subnet
                label: Isolated 10.0.1${n}.0/24
                children:
                  - { id: proxy-${z}, type: rds-proxy, label: Proxy }
                  - { id: db-${z}, type: rds-instance, label: Database }
${extra}`;
  const source = (direction: string) => `provider: aws
direction: ${direction}
nodes:
  - { id: users, type: users }
  - { id: cdn, type: cloudfront }
  - type: region
    id: region
    children:
      - { id: site, type: s3-bucket }
      - { id: logs, type: cloudwatch }
      - { id: secret, type: secrets-manager }
      - type: vpc
        id: vpc
        children:
          - { id: endpoint, type: vpc-endpoint }
${zone('a', 0)}${zone('c', 1)}
edges:
  - { from: users, to: cdn, label: HTTPS }
  - { from: cdn, to: site, label: Pages }
  - { from: cdn, to: [api-a, api-c], label: /api }
  - { from: api-a, to: proxy-a }
  - { from: api-c, to: proxy-c }
  - { from: [proxy-a, proxy-c], to: db-a }
  - { from: api-a, to: endpoint }
`;
  const layout = async (src: string) => {
    const r = parseCloudDiagram(src);
    if (!r.ok) throw new Error(r.error.code);
    return layoutDiagram(r.diagram);
  };

  it.each(['right', 'down'])('gives zones one size and one arrangement, in the order of the source (%s)', async (direction) => {
    const l = await layout(source(direction));
    const [a, c] = l.groups.filter((g) => g.group.type === 'az').map((g) => g.box);
    expect([c.w, c.h]).toEqual([a.w, a.h]);
    const by = { x: c.x - a.x, y: c.y - a.y };
    expect(direction === 'right' ? [by.x, by.y >= a.h] : [by.y, by.x >= a.w]).toEqual([0, true]);
    const at = (id: string) => l.nodes.find((n) => n.node.id === id)!.box;
    for (const id of ['api', 'proxy', 'db']) expect({ x: at(`${id}-c`).x - at(`${id}-a`).x, y: at(`${id}-c`).y - at(`${id}-a`).y }).toEqual(by);
  });

  it('puts items without edges side by side below the rest of their group', async () => {
    const l = await layout(source('right'));
    const at = (id: string) => l.nodes.find((n) => n.node.id === id)!.box;
    const vpc = l.groups.find((g) => g.group.id === 'vpc')!.box;
    expect(at('logs').y).toBe(at('secret').y);
    expect(at('secret').x).toBeGreaterThan(at('logs').x);
    expect(at('logs').y).toBeGreaterThanOrEqual(vpc.y + vpc.h);
  });

  it.each(['right', 'down'])('draws edges around the icons, and one label for edges that share a line (%s)', async (direction) => {
    const l = await layout(source(direction));
    expect(l.labels.filter((x) => x.text === '/api').map((x) => x.edges.length)).toEqual([2]);
    for (const e of l.edges) {
      expect(e.points.length).toBeGreaterThan(1);
      e.points.slice(1).forEach((p, i) => {
        const q = e.points[i];
        expect(p.x === q.x || p.y === q.y).toBe(true);
        for (const { node, box: b } of l.nodes) {
          if (node.id === e.from || node.id === e.to) continue;
          const hit = Math.max(p.x, q.x) > b.x && Math.min(p.x, q.x) < b.x + b.w && Math.max(p.y, q.y) > b.y && Math.min(p.y, q.y) < b.y + b.h;
          expect(hit, `${e.from}->${e.to} through ${node.id}`).toBe(false);
        }
      });
    }
  });

  it('keeps every item inside its group, and groups apart', async () => {
    for (const direction of ['right', 'down']) {
      const l = await layout(source(direction));
      const box = new Map([...l.groups.map((g) => [g.group.id, g.box] as const), ...l.nodes.map((n) => [n.node.id, n.box] as const)]);
      for (const { group, box: g } of l.groups) {
        const inner = group.children.map((c) => box.get(c.id)!);
        inner.forEach((b, i) => {
          expect(b.x >= g.x && b.y >= g.y && b.x + b.w <= g.x + g.w && b.y + b.h <= g.y + g.h).toBe(true);
          for (const o of inner.slice(i + 1)) expect(b.x >= o.x + o.w || o.x >= b.x + b.w || b.y >= o.y + o.h || o.y >= b.y + b.h).toBe(true);
        });
      }
    }
  });

  it('draws unusual diagrams: no edges, empty groups, edges to groups and to itself', async () => {
    const group = 'provider: aws\nnodes:\n  - { id: u, type: user }\n  - type: vpc\n    id: v\n    children:\n      - { type: az, id: z1, children: [{ id: a, type: lambda }] }\n      - { type: az, id: z2, children: [] }\n';
    for (const edges of ['', 'edges: [{ from: u, to: v, label: x }]', 'edges: [{ from: u, to: z2 }, { from: z1, to: z2 }]', 'edges: [{ from: a, to: v }, { from: a, to: a, label: self }]']) {
      const l = await layout(group + edges);
      expect(l.nodes).toHaveLength(2);
      expect(l.groups).toHaveLength(3);
      expect(Number.isFinite(l.width * l.height)).toBe(true);
    }
  });
});
