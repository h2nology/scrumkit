import { Activity, CircleDot, DatabaseZap, FileDiff, FlaskConical, Hammer, Hand, Lock, MonitorPlay, Package, Rocket, ScanSearch, ShieldCheck, Tag, type LucideIcon } from 'lucide-react';
import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import type { ElkNode } from 'elkjs/lib/elk-api';
import { useI18n } from '@/i18n';
import { loadElk, wrap } from '@/lib/diagram';
import { domId } from '@/lib/ids';
import { cn } from '@/lib/utils';
import { DiagramCanvas } from '../diagram/DiagramCanvas';
import { arrow, ArrowDefs, edgePaths } from '../diagram/edges';
import type { Job, JobKind, Pipeline } from './parse';

export const KIND_ICON: Record<JobKind, LucideIcon> = {
  install: Package,
  lint: ScanSearch,
  test: FlaskConical,
  build: Hammer,
  e2e: MonitorPlay,
  security: ShieldCheck,
  plan: FileDiff,
  approval: Hand,
  migrate: DatabaseZap,
  deploy: Rocket,
  verify: Activity,
  release: Tag,
  other: CircleDot,
};

/** Fill and border of the box of each kind of job. */
const KIND_BOX: Record<JobKind, string> = {
  install: 'fill-diagram-gray stroke-diagram-gray-line',
  lint: 'fill-diagram-blue stroke-diagram-blue-line',
  test: 'fill-diagram-blue stroke-diagram-blue-line',
  build: 'fill-diagram-blue stroke-diagram-blue-line',
  e2e: 'fill-diagram-blue stroke-diagram-blue-line',
  security: 'fill-diagram-blue stroke-diagram-blue-line',
  plan: 'fill-diagram-blue stroke-diagram-blue-line',
  approval: 'fill-diagram-yellow stroke-diagram-yellow-line',
  migrate: 'fill-diagram-green stroke-diagram-green-line',
  deploy: 'fill-diagram-green stroke-diagram-green-line',
  verify: 'fill-diagram-green stroke-diagram-green-line',
  release: 'fill-diagram-green stroke-diagram-green-line',
  other: 'fill-diagram-gray stroke-diagram-gray-line',
};

const W = 200;
const PAD = 10;
const LINE = 15;

interface Node {
  id: string;
  job: Job;
  /** The gate, wrapped to the card's width. */
  gate: string[];
  sub?: string;
  h: number;
}
interface Laid {
  width: number;
  height: number;
  nodes: (Node & { x: number; y: number })[];
  edges: { id: string; from: string; to: string; points: { x: number; y: number }[] }[];
}

function nodesOf(p: Pipeline, subtitle: (job: Job) => string | undefined): Node[] {
  return p.jobs.map((job, i) => {
    const gate = job.gate ? wrap(job.gate, 11, W - 2 * PAD - 16) : [];
    const sub = subtitle(job);
    return { id: `j${i}`, job, gate, sub, h: PAD + 20 + (sub ? LINE : 0) + gate.length * LINE + PAD };
  });
}

/** Chains of this many jobs or more are wrapped onto several rows. */
const WRAP_FROM = 6;

/** The number of jobs on the longest chain of `needs`. */
function depth(p: Pipeline): number {
  const memo = new Map<string, number>();
  const of = (name: string): number => {
    if (!memo.has(name)) memo.set(name, 1 + Math.max(0, ...(p.jobs.find((j) => j.name === name)?.needs ?? []).map(of)));
    return memo.get(name)!;
  };
  return Math.max(0, ...p.jobs.map((j) => of(j.name)));
}

async function layout(p: Pipeline, subtitle: (job: Job) => string | undefined): Promise<Laid> {
  const nodes = nodesOf(p, subtitle);
  const idOf = new Map(nodes.map((n) => [n.job.name, n.id]));
  const links = p.jobs.flatMap((j) => j.needs.map((n) => ({ from: n, to: j.name })));
  const graph: ElkNode = {
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'RIGHT',
      'elk.edgeRouting': 'ORTHOGONAL',
      'elk.spacing.nodeNode': '18',
      'elk.layered.spacing.nodeNodeBetweenLayers': '44',
      'elk.layered.spacing.edgeNodeBetweenLayers': '16',
      'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF',
      'elk.layered.nodePlacement.bk.fixedAlignment': 'BALANCED',
      'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
      'elk.padding': '[top=8,left=8,bottom=8,right=8]',
      // A long chain (dev → staging → prod) is wrapped onto several rows instead of becoming too small to read.
      ...(depth(p) >= WRAP_FROM ? { 'elk.layered.wrapping.strategy': 'MULTI_EDGE', 'elk.aspectRatio': '3.2', 'elk.layered.wrapping.additionalEdgeSpacing': '12' } : {}),
    },
    children: nodes.map((n) => ({ id: n.id, width: W, height: n.h })),
    edges: links.map((l, i) => ({ id: `e${i}`, sources: [idOf.get(l.from)!], targets: [idOf.get(l.to)!] })),
  };
  const out = await (await loadElk()).layout(graph);
  const pos = new Map((out.children ?? []).map((n) => [n.id, n]));
  return {
    width: out.width ?? 0,
    height: out.height ?? 0,
    nodes: nodes.map((n) => ({ ...n, x: pos.get(n.id)?.x ?? 0, y: pos.get(n.id)?.y ?? 0 })),
    edges: (out.edges ?? []).map((e, i) => {
      const sec = e.sections?.[0];
      return { id: e.id, from: links[i].from, to: links[i].to, points: sec ? [sec.startPoint, ...(sec.bendPoints ?? []), sec.endPoint] : [] };
    }),
  };
}

/** Every job that `name` waits for, and every job that waits for it. */
function chain(p: Pipeline, name: string): Set<string> {
  const out = new Set([name]);
  const up = (n: string) => p.jobs.find((j) => j.name === n)?.needs.forEach((x) => !out.has(x) && (out.add(x), up(x)));
  const down = (n: string) => p.jobs.filter((j) => j.needs.includes(n)).forEach((j) => !out.has(j.name) && (out.add(j.name), down(j.name)));
  up(name);
  down(name);
  return out;
}

function Drawing({ id, pipeline, laid, label, selected, onSelect }: { id: string; pipeline: Pipeline; laid: Laid; label: string; selected?: string; onSelect?: (job: string) => void }) {
  const { t, tx } = useI18n();
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [hover, setHover] = useState<string | null>(null);
  const paths = useMemo(() => edgePaths(laid.edges), [laid]);
  const focus = hover ?? selected ?? null;
  const lit = useMemo(() => (focus ? chain(pipeline, focus) : null), [focus, pipeline]);

  return (
    <svg id={`${id}-svg`} viewBox={`0 0 ${laid.width} ${laid.height}`} className="block size-full text-muted-foreground" role="img" aria-label={label}>
      <ArrowDefs id={uid} />
      {laid.edges.map((e) => {
        const on = !!lit && lit.has(e.from) && lit.has(e.to);
        if (e.points.length < 2) return null;
        return <path key={e.id} d={paths.get(e.id)} fill="none" className={cn('transition-opacity', on ? 'stroke-primary' : 'stroke-diagram-stroke', lit && !on && 'opacity-20')} strokeWidth={on ? 2 : 1} markerEnd={arrow(uid, on)} />;
      })}
      {laid.nodes.map((n) => {
        const j = n.job;
        const Icon = KIND_ICON[j.kind];
        const name = j.name.length > 22 ? `${j.name.slice(0, 21)}…` : j.name;
        const isSel = selected === j.name;
        return (
          <g
            key={n.id}
            id={domId(id, 'job', j.name)}
            transform={`translate(${n.x},${n.y})`}
            className={cn('cursor-pointer transition-opacity', lit && !lit.has(j.name) && 'opacity-30')}
            onMouseEnter={() => setHover(j.name)}
            onMouseLeave={() => setHover(null)}
            onClick={() => onSelect?.(j.name)}
            role="button"
            aria-pressed={isSel}
            aria-label={`${j.name} (${tx('cicd.kind', j.kind)})`}
          >
            <title>{[j.name, j.run, j.description].filter(Boolean).join('\n')}</title>
            <rect
              width={W}
              height={n.h}
              rx={8}
              className={cn(KIND_BOX[j.kind], (isSel || hover === j.name) && 'stroke-primary')}
              strokeWidth={isSel || hover === j.name ? 2 : 1}
              strokeDasharray={j.kind === 'approval' ? '5 3' : undefined}
            />
            <Icon x={PAD + 2} y={PAD + 2} width={16} height={16} className="text-foreground" strokeWidth={1.8} />
            <text x={PAD + 27} y={PAD + 14} fontSize={12.5} fontWeight={700} className="fill-foreground">{name}</text>
            {j.required && (
              <g className="text-muted-foreground">
                <title>{t('cicd.requiredHint')}</title>
                <Lock x={W - PAD - 12} y={PAD + 4} width={12} height={12} strokeWidth={2} />
              </g>
            )}
            {n.sub && <text x={PAD + 27} y={PAD + 20 + 11} fontSize={11} className="fill-muted-foreground">{n.sub}</text>}
            {n.gate.map((line, i) => (
              <text key={i} x={PAD + 16} y={PAD + 20 + (n.sub ? LINE : 0) + 11 + i * LINE} fontSize={11} className="fill-warning">
                {line}
              </text>
            ))}
            {n.gate.length > 0 && <ShieldCheck x={PAD} y={PAD + 20 + (n.sub ? LINE : 0) + 1} width={12} height={12} className="text-warning" strokeWidth={2} />}
          </g>
        );
      })}
    </svg>
  );
}

/** The jobs of a pipeline from left to right in the order they run; jobs side by side run in parallel. */
export function PipelineDiagram({ id, pipeline, selected, onSelect, subtitle }: { id: string; pipeline: Pipeline; selected?: string; onSelect?: (job: string) => void; subtitle: (job: Job) => string | undefined }) {
  const { t } = useI18n();
  const [laid, setLaid] = useState<Laid | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    layout(pipeline, subtitle).then(
      (l) => !cancelled && setLaid(l),
      () => !cancelled && setFailed(true),
    );
    return () => {
      cancelled = true;
    };
  }, [pipeline, subtitle]);

  const label = t('cicd.diagramAria', { name: pipeline.name });
  const draw = useCallback(
    (prefix: string) => laid && <Drawing id={prefix} pipeline={pipeline} laid={laid} label={label} selected={selected} onSelect={onSelect} />,
    [laid, pipeline, label, selected, onSelect],
  );

  if (failed) return <p id={`${id}-error`} className="text-sm text-destructive">{t('cicd.diagramFailed')}</p>;
  if (!laid) return <div id={id} className="h-32 animate-pulse rounded-md bg-muted" role="status" aria-label={t('cicd.diagramRendering')} />;
  return <DiagramCanvas id={id} label={label} width={laid.width} height={laid.height}>{draw}</DiagramCanvas>;
}
