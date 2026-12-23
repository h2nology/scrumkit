import { useCallback, useEffect, useId, useMemo, useState, type ComponentType, type SVGProps } from 'react';
import { useI18n } from '@/i18n';
import { domId } from '@/lib/ids';
import { cn } from '@/lib/utils';
import { DiagramCanvas } from '../diagram/DiagramCanvas';
import { arrow, ArrowDefs, edgePaths } from '../diagram/edges';
import { FALLBACK_NODE, GROUP_KINDS, NODE_KINDS, type GroupKind, type IconRef, type Provider } from './catalog';
import { layoutDiagram, M, type Layout } from './layout';
import { parseCloudDiagram, type Diagram } from './parse';

const PROVIDER_NAME: Record<Provider, string> = { aws: 'AWS', gcp: 'Google Cloud', azure: 'Microsoft Azure' };

// ---------------------------------------------------------------- icons

type Loaded = { kind: 'svg'; viewBox: string; inner: string } | { kind: 'component'; C: ComponentType<SVGProps<SVGSVGElement>> };
const cache = new Map<IconRef, Promise<Loaded | null>>();
let instance = 0;

/** Prepares raw SVG markup for inlining: keeps the viewBox and the content, and makes ids unique. */
function inlineSvg(markup: string, mono: boolean): Loaded {
  const viewBox = /viewBox="([^"]+)"/.exec(markup)?.[1] ?? '0 0 48 48';
  let inner = markup.slice(markup.indexOf('>', markup.indexOf('<svg')) + 1, markup.lastIndexOf('</svg>')).replace(/<title>[\s\S]*?<\/title>/g, '');
  const prefix = `ci${++instance}-`;
  inner = inner.replace(/id="([^"]+)"/g, `id="${prefix}$1"`).replace(/url\(#([^)]+)\)/g, `url(#${prefix}$1)`).replace(/href="#([^"]+)"/g, `href="#${prefix}$1"`);
  // The general icons are drawn in AWS squid ink; use the text colour instead so they show in dark mode.
  if (mono) inner = inner.replace(/#2[34]2f3[def]/gi, 'currentColor');
  return { kind: 'svg', viewBox, inner };
}

function loadIcon(ref: IconRef): Promise<Loaded | null> {
  if (ref.kind === 'lucide') return Promise.resolve(null);
  let p = cache.get(ref);
  if (!p) {
    p = ref.kind === 'svg' ? ref.load().then((s) => inlineSvg(s, !!ref.mono)) : ref.load().then((C) => ({ kind: 'component' as const, C }));
    p = p.catch(() => null);
    cache.set(ref, p);
  }
  return p;
}

function Icon({ icon, loaded, x, y, size }: { icon: IconRef; loaded: Map<IconRef, Loaded | null>; x: number; y: number; size: number }) {
  if (icon.kind === 'lucide') {
    const L = icon.icon;
    const pad = size * 0.14;
    return <L x={x + pad} y={y + pad} width={size - 2 * pad} height={size - 2 * pad} strokeWidth={1.6} className="text-foreground/80" />;
  }
  const l = loaded.get(icon);
  if (!l) return <rect x={x} y={y} width={size} height={size} rx={4} className="fill-muted" />;
  if (l.kind === 'component') return <l.C x={x} y={y} width={size} height={size} />;
  return <svg x={x} y={y} width={size} height={size} viewBox={l.viewBox} dangerouslySetInnerHTML={{ __html: l.inner }} />;
}

// ---------------------------------------------------------------- drawing

const colorOf = (k: GroupKind) => (k.color === 'fg' ? 'currentColor' : k.color);
const FALLBACK_GROUP: GroupKind = { label: '', color: 'fg', dashed: true };

function Drawing({ id, diagram, layout, loaded }: { id: string; diagram: Diagram; layout: Layout; loaded: Map<IconRef, Loaded | null> }) {
  const { t } = useI18n();
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [hover, setHover] = useState<string | null>(null);
  const nodes = NODE_KINDS[diagram.provider];
  const groupKinds = GROUP_KINDS[diagram.provider];
  const linked = useMemo(() => {
    if (!hover) return null;
    const s = new Set([hover]);
    for (const e of layout.edges) if (e.from === hover || e.to === hover) (s.add(e.from), s.add(e.to));
    return s;
  }, [hover, layout.edges]);
  const { width: w, height: h } = layout;
  const paths = useMemo(() => edgePaths(layout.edges), [layout.edges]);
  const groups = [...layout.groups].sort((a, b) => a.depth - b.depth);

  return (
    <svg
      id={id}
      viewBox={`0 0 ${w} ${h}`}
      className="block size-full text-foreground"
      role="img"
      aria-label={t('cloud.aria', { provider: PROVIDER_NAME[diagram.provider] })}
    >
      <ArrowDefs id={uid} />

      {groups.map(({ group: g, box: b }) => {
        const k = groupKinds[g.type] ?? FALLBACK_GROUP;
        const c = colorOf(k);
        const icon = k.icon;
        const tx = b.x + (icon ? M.groupIcon + 8 : 12);
        return (
          <g key={g.id} id={domId(id, 'group', g.id)} data-type={g.type}>
            <rect x={b.x} y={b.y} width={b.w} height={b.h} fill={k.tint ? c : 'none'} fillOpacity={k.tint ? 0.07 : undefined} stroke={c} strokeWidth={k.color === 'fg' ? 1 : 1.5} strokeOpacity={k.color === 'fg' ? 0.55 : 1} strokeDasharray={k.dashed ? '6 4' : undefined} />
            {icon && <Icon icon={icon} loaded={loaded} x={b.x} y={b.y} size={M.groupIcon} />}
            <text x={tx} y={b.y + 18} fontSize={12} fontWeight={600} fill={c}>
              {g.label}
              {g.note && <tspan dx={8} fontSize={11} fontWeight={400} className="fill-muted-foreground">{g.note}</tspan>}
            </text>
          </g>
        );
      })}

      {layout.edges.map((e) => {
        const on = !!linked && (e.from === hover || e.to === hover);
        return (
          <path
            key={e.id}
            d={paths.get(e.id)}
            fill="none"
            strokeWidth={on ? 2 : 1}
            strokeDasharray={e.dashed ? '5 4' : undefined}
            markerEnd={arrow(uid, on)}
            markerStart={e.both ? arrow(uid, on) : undefined}
            className={cn('transition-opacity', on ? 'stroke-primary' : 'stroke-diagram-stroke', linked && !on && 'opacity-20')}
          />
        );
      })}

      {layout.nodes.map(({ node: n, box: b, lines, noteLines }) => {
        const k = nodes[n.type] ?? FALLBACK_NODE;
        const cx = b.x + b.w / 2;
        const ly = b.y + M.icon + 6 + M.labelSize;
        return (
          <g
            key={n.id}
            id={domId(id, 'node', n.id)}
            data-type={n.type}
            className={cn('cursor-default transition-opacity', linked && !linked.has(n.id) && 'opacity-30')}
            onMouseEnter={() => setHover(n.id)}
            onMouseLeave={() => setHover(null)}
          >
            <rect x={b.x} y={b.y} width={b.w} height={b.h} fill="transparent" />
            <Icon icon={k.icon} loaded={loaded} x={cx - M.icon / 2} y={b.y} size={M.icon} />
            <text textAnchor="middle" fontSize={M.labelSize} fontWeight={500} className="fill-foreground">
              {lines.map((l, i) => <tspan key={i} x={cx} y={ly + i * M.labelLine}>{l}</tspan>)}
            </text>
            {noteLines.length > 0 && (
              <text textAnchor="middle" fontSize={M.noteSize} className="fill-muted-foreground">
                {noteLines.map((l, i) => <tspan key={i} x={cx} y={ly + lines.length * M.labelLine + i * M.noteLine}>{l}</tspan>)}
              </text>
            )}
          </g>
        );
      })}

      {layout.labels.map((l) => {
        const b = l.box;
        const on = !!linked && layout.edges.some((e) => l.edges.includes(e.id) && (e.from === hover || e.to === hover));
        return (
          <g key={`${l.edges[0]}-l`} className={cn('pointer-events-none transition-opacity', linked && !on && 'opacity-20')}>
            <rect x={b.x} y={b.y} width={b.w} height={b.h} className="fill-diagram-canvas" />
            <text x={b.x + b.w / 2} y={b.y + b.h / 2 + 4} textAnchor="middle" fontSize={M.edgeLabelSize} className={on ? 'fill-primary' : 'fill-foreground'}>{l.text}</text>
          </g>
        );
      })}
    </svg>
  );
}

// ---------------------------------------------------------------- component

type State = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; diagram: Diagram; layout: Layout; loaded: Map<IconRef, Loaded | null> };

/** Renders a ```cloud block: a deployment diagram drawn with the cloud provider's own icons and group styles. */
export function CloudDiagram({ id, code }: { id: string; code: string }) {
  const { t, tx } = useI18n();
  const [state, setState] = useState<State>({ status: 'loading' });

  useEffect(() => {
    let cancelled = false;
    const parsed = parseCloudDiagram(code);
    if (!parsed.ok) {
      setState({ status: 'error', message: tx('cloud.error', parsed.error.code, undefined, { detail: parsed.error.detail }) });
      return;
    }
    const d = parsed.diagram;
    setState({ status: 'loading' });
    (async () => {
      try {
        const icons = new Set<IconRef>();
        const visit = (items: Diagram['items']) =>
          items.forEach((it) => {
            if (it.kind === 'group') {
              const icon = GROUP_KINDS[d.provider][it.type]?.icon;
              if (icon) icons.add(icon);
              visit(it.children);
            } else icons.add((NODE_KINDS[d.provider][it.type] ?? FALLBACK_NODE).icon);
          });
        visit(d.items);
        const [layout, ...loaded] = await Promise.all([layoutDiagram(d), ...[...icons].map(loadIcon)]);
        if (!cancelled) setState({ status: 'ready', diagram: d, layout: layout as Layout, loaded: new Map([...icons].map((ic, i) => [ic, loaded[i] as Loaded | null])) });
      } catch (e) {
        if (!cancelled) setState({ status: 'error', message: tx('cloud.error', 'layout', undefined, { detail: e instanceof Error ? e.message : String(e) }) });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [code, tx]);

  const draw = useCallback(
    (prefix: string) => (state.status === 'ready' ? <Drawing id={`${prefix}-svg`} diagram={state.diagram} layout={state.layout} loaded={state.loaded} /> : null),
    [state],
  );

  if (state.status === 'error') {
    return (
      <div id={id} className="not-prose rounded-md border border-dashed p-3">
        <p id={`${id}-error`} className="mb-2 text-xs text-destructive">{state.message}</p>
        <pre id={`${id}-source`} className="overflow-x-auto font-mono text-xs text-muted-foreground">{code}</pre>
      </div>
    );
  }
  if (state.status === 'loading') return <div id={id} className="not-prose h-48 animate-pulse rounded-md bg-muted" role="status" aria-label={t('cloud.rendering')} />;

  const { diagram, layout } = state;
  return (
    <DiagramCanvas
      id={id}
      title={diagram.title ?? PROVIDER_NAME[diagram.provider]}
      label={t('cloud.aria', { provider: PROVIDER_NAME[diagram.provider] })}
      className="my-4"
      width={layout.width}
      height={layout.height}
      footer={
        diagram.unknownTypes.length > 0 && (
          <p id={`${id}-unknown`} className="border-t px-3 py-1.5 text-xs text-warning">
            {t('cloud.unknownTypes', { types: diagram.unknownTypes.join(', ') })}
          </p>
        )
      }
    >
      {draw}
    </DiagramCanvas>
  );
}
