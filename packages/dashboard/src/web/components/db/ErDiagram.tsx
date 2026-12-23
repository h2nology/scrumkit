import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ElkNode } from 'elkjs/lib/elk-api';
import { useI18n } from '@/i18n';
import { loadElk, textWidth } from '@/lib/diagram';
import { domId } from '@/lib/ids';
import { cn } from '@/lib/utils';
import { DiagramCanvas } from '../diagram/DiagramCanvas';
import { edgePaths } from '../diagram/edges';
import { erNodes, type DbSchema, type Relation } from './parse';

const HEADER = 30;
const ROW = 22;
const MAX_ROWS = 14;
const FONT = 12;
/** Width of the PK / FK column. Item types have none: their key rows are named PK, SK and so on already. */
const KEY = 34;
const keyWidth = (c: { caption?: string }) => (c.caption ? 0 : KEY);

interface Row {
  name: string;
  type: string;
  pk?: boolean;
  fk?: boolean;
}
interface Card {
  id: string;
  name: string;
  /** The table to open when the card is clicked. */
  table: string;
  caption?: string;
  rows: Row[];
  more: number;
  w: number;
  h: number;
}
type End = 'one' | 'zeroOrOne' | 'many';
interface Laid {
  width: number;
  height: number;
  cards: (Card & { x: number; y: number })[];
  edges: { id: string; from: string; to: string; points: { x: number; y: number }[]; fromEnd: End; toEnd: End; label?: { text: string; x: number; y: number; w: number; h: number } }[];
}

function cardsOf(s: DbSchema): Card[] {
  return erNodes(s).map(({ name, table, entity }, i) => {
    let rows: Row[];
    if (entity) {
      const keys: Row[] = [
        ...(entity.pk ? [{ name: table.key?.pk ?? 'PK', type: entity.pk, pk: true }] : []),
        ...(entity.sk ? [{ name: table.key?.sk ?? 'SK', type: entity.sk, pk: true }] : []),
        ...entity.indexKeys.map((k) => ({ name: k.name.toUpperCase(), type: k.value })),
      ];
      const attrs = entity.attributes.map((a) => ({ name: a, type: table.columns.find((c) => c.name === a)?.type ?? '' }));
      rows = [...keys, ...attrs];
    } else {
      rows = table.columns.map((c) => ({ name: c.name, type: c.type, pk: c.pk || c.name === table.key?.pk || c.name === table.key?.sk, fk: !!c.ref }));
    }
    const shown = rows.slice(0, MAX_ROWS);
    const nameW = Math.max(0, ...shown.map((r) => textWidth(r.name, FONT, r.pk ? 600 : 400)));
    const typeW = Math.max(0, ...shown.map((r) => textWidth(r.type, 11)));
    const titleW = textWidth(name, 13, 600) + (entity ? textWidth(table.name, 11) + 16 : 0);
    const w = Math.min(380, Math.max(180, (entity ? 0 : KEY) + 8 + nameW + 18 + typeW + 10, titleW + 24));
    const more = rows.length - shown.length;
    return { id: `n${i}`, name, table: table.name, caption: entity ? table.name : undefined, rows: shown, more, w: Math.ceil(w), h: HEADER + Math.max(1, shown.length + (more ? 1 : 0)) * ROW };
  });
}

function ends(r: Relation): [End, End] {
  if (r.type === 'many-to-many') return ['many', 'many'];
  const from: End = r.optional ? 'zeroOrOne' : 'one';
  return [from, r.type === 'one-to-one' ? 'zeroOrOne' : 'many'];
}

async function layout(s: DbSchema): Promise<Laid> {
  const cards = cardsOf(s);
  const idOf = new Map(cards.map((c) => [c.name, c.id]));
  const rels = s.relations.filter((r) => idOf.has(r.from) && idOf.has(r.to));
  const graph: ElkNode = {
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'RIGHT',
      'elk.edgeRouting': 'ORTHOGONAL',
      'elk.spacing.nodeNode': '36',
      'elk.layered.spacing.nodeNodeBetweenLayers': '80',
      'elk.spacing.edgeNode': '20',
      // Room for the crow's foot before an edge bends.
      'elk.layered.spacing.edgeNodeBetweenLayers': '28',
      'elk.spacing.componentComponent': '48',
      'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
      'elk.edgeLabels.placement': 'CENTER',
      'elk.padding': '[top=16,left=16,bottom=16,right=16]',
    },
    children: cards.map((c) => ({ id: c.id, width: c.w, height: c.h })),
    edges: rels.map((r, i) => ({
      id: `e${i}`,
      sources: [idOf.get(r.from)!],
      targets: [idOf.get(r.to)!],
      labels: r.label ? [{ id: `e${i}-l`, text: r.label, width: textWidth(r.label, 11) + 10, height: 18 }] : [],
    })),
  };
  const out = await (await loadElk()).layout(graph);
  const pos = new Map((out.children ?? []).map((n) => [n.id, n]));
  return {
    width: out.width ?? 0,
    height: out.height ?? 0,
    cards: cards.map((c) => ({ ...c, x: pos.get(c.id)?.x ?? 0, y: pos.get(c.id)?.y ?? 0 })),
    edges: (out.edges ?? []).map((e, i) => {
      const sec = e.sections?.[0];
      const [fromEnd, toEnd] = ends(rels[i]);
      const l = e.labels?.[0];
      return {
        id: e.id,
        from: rels[i].from,
        to: rels[i].to,
        points: sec ? [sec.startPoint, ...(sec.bendPoints ?? []), sec.endPoint] : [],
        fromEnd,
        toEnd,
        label: l && rels[i].label ? { text: rels[i].label!, x: l.x ?? 0, y: l.y ?? 0, w: l.width ?? 0, h: l.height ?? 0 } : undefined,
      };
    }),
  };
}

/** Crow's foot notation at the end of an edge. `at` is on the card's border, `toward` is the next point of the edge. */
function EndMark({ kind, at, toward }: { kind: End; at: { x: number; y: number }; toward: { x: number; y: number } }) {
  const angle = (Math.atan2(toward.y - at.y, toward.x - at.x) * 180) / Math.PI;
  return (
    <g transform={`translate(${at.x},${at.y}) rotate(${angle})`} className="stroke-current" fill="none" strokeWidth={1}>
      {kind === 'many' ? (
        <>
          <path d="M0,-7 L11,0 M0,7 L11,0 M0,0 L11,0" />
          <circle cx={17} cy={0} r={4} className="fill-diagram-canvas" />
        </>
      ) : kind === 'one' ? (
        <path d="M7,-6 L7,6 M12,-6 L12,6" />
      ) : (
        <>
          <path d="M7,-6 L7,6" />
          <circle cx={16} cy={0} r={4} className="fill-diagram-canvas" />
        </>
      )}
    </g>
  );
}

function Drawing({ id, laid, label, onSelect }: { id: string; laid: Laid; label: string; onSelect?: (table: string) => void }) {
  const { t } = useI18n();
  const [hover, setHover] = useState<string | null>(null);
  const paths = useMemo(() => edgePaths(laid.edges), [laid]);
  const linked = useMemo(() => {
    if (!hover) return null;
    const s = new Set([hover]);
    for (const e of laid.edges) if (e.from === hover || e.to === hover) (s.add(e.from), s.add(e.to));
    return s;
  }, [hover, laid]);

  return (
    <svg id={`${id}-svg`} viewBox={`0 0 ${laid.width} ${laid.height}`} className="block size-full text-diagram-stroke" role="img" aria-label={label}>
      {laid.edges.map((e) => {
        const on = !!linked && (e.from === hover || e.to === hover);
        const p = e.points;
        if (p.length < 2) return null;
        return (
          <g key={e.id} className={cn('transition-opacity', on && 'text-primary', linked && !on && 'opacity-20')}>
            <path d={paths.get(e.id)} fill="none" className="stroke-current" strokeWidth={on ? 2 : 1} />
            <EndMark kind={e.fromEnd} at={p[0]} toward={p[1]} />
            <EndMark kind={e.toEnd} at={p[p.length - 1]} toward={p[p.length - 2]} />
            {e.label && (
              <g>
                <rect x={e.label.x} y={e.label.y} width={e.label.w} height={e.label.h} className="fill-diagram-canvas" />
                <text x={e.label.x + e.label.w / 2} y={e.label.y + 13} textAnchor="middle" fontSize={11} className="fill-current">{e.label.text}</text>
              </g>
            )}
          </g>
        );
      })}

      {laid.cards.map((c) => {
        // Items of a single-table design are green, ordinary tables blue.
        const line = hover === c.name ? 'stroke-primary' : c.caption ? 'stroke-diagram-green-line' : 'stroke-diagram-blue-line';
        const key = keyWidth(c);
        return (
          <g
            key={c.id}
            id={domId(id, 'card', c.name)}
            transform={`translate(${c.x},${c.y})`}
            className={cn('cursor-pointer transition-opacity', linked && !linked.has(c.name) && 'opacity-30')}
            onMouseEnter={() => setHover(c.name)}
            onMouseLeave={() => setHover(null)}
            onClick={() => onSelect?.(c.table)}
            role="button"
            aria-label={c.name}
          >
            <rect width={c.w} height={c.h} className="fill-diagram-canvas" />
            <rect width={c.w} height={HEADER} className={cn(line, c.caption ? 'fill-diagram-green' : 'fill-diagram-blue')} />
            <text x={c.caption ? 8 : c.w / 2} y={20} fontSize={13} fontWeight={700} textAnchor={c.caption ? 'start' : 'middle'} className="fill-foreground">{c.name}</text>
            {c.caption && <text x={c.w - 10} y={20} fontSize={11} textAnchor="end" className="fill-muted-foreground">{c.caption}</text>}
            {c.rows.map((r, i) => {
              const y = HEADER + i * ROW;
              const mark = r.pk ? 'PK' : r.fk ? 'FK' : '';
              return (
                <g key={i}>
                  {/* As in draw.io's table shape, a line separates the key from the other columns. */}
                  {i > 0 && !!c.rows[i - 1].pk && !r.pk && <line x2={c.w} y1={y} y2={y} className={line} />}
                  {mark && key > 0 && <text x={key / 2} y={y + 15} fontSize={11} fontWeight={700} textAnchor="middle" className="fill-foreground">{mark}</text>}
                  <text x={key + 8} y={y + 15} fontSize={FONT} fontWeight={r.pk ? 700 : 400} textDecoration={r.pk ? 'underline' : undefined} className="fill-foreground">{r.name}</text>
                  <text x={c.w - 10} y={y + 15} fontSize={11} textAnchor="end" className="fill-muted-foreground">{r.type}</text>
                </g>
              );
            })}
            {c.more > 0 && <text x={key + 8} y={HEADER + c.rows.length * ROW + 15} fontSize={11} className="fill-muted-foreground">{t('db.moreColumns', { count: c.more })}</text>}
            {key > 0 && <line x1={key} x2={key} y1={HEADER} y2={c.h} className={line} />}
            <rect width={c.w} height={c.h} fill="none" className={line} strokeWidth={hover === c.name ? 2 : 1} />
          </g>
        );
      })}
    </svg>
  );
}

/** The ER diagram of a schema: tables (or single-table entities) as cards, relations in crow's foot notation. */
export function ErDiagram({ id, schema, onSelect }: { id: string; schema: DbSchema; onSelect?: (table: string) => void }) {
  const { t } = useI18n();
  const [laid, setLaid] = useState<Laid | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    layout(schema).then(
      (l) => !cancelled && setLaid(l),
      () => !cancelled && setFailed(true),
    );
    return () => {
      cancelled = true;
    };
  }, [schema]);

  const label = t('db.erAria', { name: schema.name });
  const draw = useCallback((prefix: string) => laid && <Drawing id={prefix} laid={laid} label={label} onSelect={onSelect} />, [laid, label, onSelect]);

  if (failed) return <p id={`${id}-error`} className="text-sm text-destructive">{t('db.erFailed')}</p>;
  if (!laid) return <div id={id} className="h-64 animate-pulse rounded-md bg-muted" role="status" aria-label={t('db.erRendering')} />;
  return <DiagramCanvas id={id} label={label} width={laid.width} height={laid.height}>{draw}</DiagramCanvas>;
}
