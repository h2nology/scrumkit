import { parse as parseYaml } from 'yaml';
import { GROUP_KINDS, NODE_KINDS, PROVIDERS, type Provider } from './catalog';

/**
 * Parses the YAML of a ```cloud block. The format is documented in plugin/skills/architecture/cloud-diagram.md:
 *
 *   provider: aws            # aws | gcp | azure
 *   direction: right         # right (default) | down
 *   nodes:                   # a tree: an item with `children` is a group (region, VPC, subnet...)
 *     - { id: users, type: users, label: Examinees }
 *     - type: region
 *       label: Tokyo
 *       children: [...]
 *   edges:
 *     - { from: users, to: cf, label: HTTPS }
 */

export interface DNode {
  kind: 'node';
  id: string;
  type: string;
  label: string;
  note?: string;
  /** False when the type is not in the catalog; it is drawn with a generic icon. */
  known: boolean;
}

export interface DGroup {
  kind: 'group';
  id: string;
  type: string;
  label: string;
  note?: string;
  known: boolean;
  children: DItem[];
}

export type DItem = DNode | DGroup;

export interface DEdge {
  id: string;
  from: string;
  to: string;
  label?: string;
  dashed: boolean;
  /** Arrow heads at both ends. */
  both: boolean;
}

export interface Diagram {
  provider: Provider;
  title?: string;
  direction: 'right' | 'down';
  items: DItem[];
  edges: DEdge[];
  /** Types that are not in the catalog. The diagram is still drawn. */
  unknownTypes: string[];
}

export type DiagramError = { code: 'yaml' | 'notObject' | 'provider' | 'noNodes' | 'badItem' | 'missingId' | 'duplicateId' | 'badEdge' | 'unknownEndpoint'; detail: string };
export type ParseResult = { ok: true; diagram: Diagram } | { ok: false; error: DiagramError };

class Fail extends Error {
  constructor(readonly error: DiagramError) {
    super(error.code);
  }
}
const fail = (code: DiagramError['code'], detail = ''): never => {
  throw new Fail({ code, detail });
};

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : undefined);

export function parseCloudDiagram(source: string): ParseResult {
  try {
    return { ok: true, diagram: build(source) };
  } catch (e) {
    if (e instanceof Fail) return { ok: false, error: e.error };
    throw e;
  }
}

function build(source: string): Diagram {
  let doc: unknown;
  try {
    doc = parseYaml(source);
  } catch (e) {
    fail('yaml', e instanceof Error ? e.message.split('\n')[0] : String(e));
  }
  if (!isObject(doc)) fail('notObject');
  const root = doc as Record<string, unknown>;
  const provider = str(root.provider)?.toLowerCase() as Provider | undefined;
  if (!provider || !PROVIDERS.includes(provider)) fail('provider', String(root.provider ?? ''));
  const p = provider as Provider;
  if (!Array.isArray(root.nodes) || !root.nodes.length) fail('noNodes');

  const ids = new Set<string>();
  const unknown = new Set<string>();
  let auto = 0;

  const item = (raw: unknown, path: string): DItem => {
    if (!isObject(raw)) fail('badItem', path);
    const r = raw as Record<string, unknown>;
    const type = str(r.type) ?? (Array.isArray(r.children) ? 'generic' : '');
    if (!type) fail('badItem', path);
    const note = str(r.note);
    if (Array.isArray(r.children)) {
      const kind = GROUP_KINDS[p][type];
      if (!kind) unknown.add(type);
      const id = str(r.id) ?? `group-${++auto}`;
      if (ids.has(id)) fail('duplicateId', id);
      ids.add(id);
      return {
        kind: 'group',
        id,
        type,
        label: str(r.label) ?? kind?.label ?? type,
        note,
        known: !!kind,
        children: r.children.map((c, i) => item(c, `${path}.children[${i}]`)),
      };
    }
    const id = str(r.id);
    if (!id) fail('missingId', `${path} (${type})`);
    if (ids.has(id!)) fail('duplicateId', id!);
    ids.add(id!);
    const kind = NODE_KINDS[p][type];
    if (!kind) unknown.add(type);
    return { kind: 'node', id: id!, type, label: str(r.label) ?? kind?.label ?? type, note, known: !!kind };
  };

  const items = (root.nodes as unknown[]).map((n, i) => item(n, `nodes[${i}]`));

  const edges: DEdge[] = [];
  const ends = (v: unknown, path: string) => {
    const list = Array.isArray(v) ? v.map(str) : [str(v)];
    if (!list.length || list.some((x) => !x)) fail('badEdge', path);
    for (const x of list) if (!ids.has(x!)) fail('unknownEndpoint', `${path}: ${x}`);
    return list as string[];
  };
  const rawEdges = root.edges == null ? [] : root.edges;
  if (!Array.isArray(rawEdges)) fail('badEdge', 'edges');
  (rawEdges as unknown[]).forEach((raw, i) => {
    const path = `edges[${i}]`;
    if (!isObject(raw)) fail('badEdge', path);
    const r = raw as Record<string, unknown>;
    // from and to may each be a list, which draws an edge from every source to every target.
    for (const from of ends(r.from, path)) {
      for (const to of ends(r.to, path)) {
        edges.push({ id: `e${edges.length}`, from, to, label: str(r.label), dashed: str(r.style) === 'dashed', both: r.both === true });
      }
    }
  });

  return {
    provider: p,
    title: str(root.title),
    direction: str(root.direction) === 'down' ? 'down' : 'right',
    items,
    edges,
    unknownTypes: [...unknown].sort(),
  };
}

/** Every group and node of the tree, depth first. */
export function walk(items: DItem[], visit: (item: DItem, parent: DGroup | undefined) => void, parent?: DGroup) {
  for (const it of items) {
    visit(it, parent);
    if (it.kind === 'group') walk(it.children, visit, it);
  }
}
