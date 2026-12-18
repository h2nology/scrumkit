import { Maximize2 } from 'lucide-react';
import { useEffect, useId, useMemo, useState, type ComponentType, type SVGProps } from 'react';
import { useI18n } from '@/i18n';
import { domId } from '@/lib/ids';
import { cn } from '@/lib/utils';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../ui/dialog';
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

function roundedPath(points: { x: number; y: number }[], r = 6) {
  if (points.length < 2) return '';
  let d = `M${points[0].x},${points[0].y}`;
  for (let i = 1; i < points.length - 1; i++) {
    const [a, b, c] = [points[i - 1], points[i], points[i + 1]];
    const r1 = Math.min(r, Math.hypot(b.x - a.x, b.y - a.y) / 2, Math.hypot(c.x - b.x, c.y - b.y) / 2);
    const p1 = { x: b.x + Math.sign(a.x - b.x) * r1, y: b.y + Math.sign(a.y - b.y) * r1 };
    const p2 = { x: b.x + Math.sign(c.x - b.x) * r1, y: b.y + Math.sign(c.y - b.y) * r1 };
    d += ` L${p1.x},${p1.y} Q${b.x},${b.y} ${p2.x},${p2.y}`;
  }
  const last = points[points.length - 1];
  return `${d} L${last.x},${last.y}`;
}

function Drawing({ id, diagram, layout, loaded, fit }: { id: string; diagram: Diagram; layout: Layout; loaded: Map<IconRef, Loaded | null>; fit?: boolean }) {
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
  const pad = 4;
  const { width: w, height: h } = layout;
  const groups = [...layout.groups].sort((a, b) => a.depth - b.depth);

  return (
    <svg
      id={id}
      viewBox={`${-pad} ${-pad} ${w + 2 * pad} ${h + 2 * pad}`}
      width={w + 2 * pad}
      height={h + 2 * pad}
      style={fit ? { width: '100%', height: '100%' } : { width: w + 2 * pad, maxWidth: '100%', minWidth: Math.min(w, Math.max(640, w * 0.6)), height: 'auto' }}
      className="text-foreground select-none"
      role="img"
      aria-label={t('cloud.aria', { provider: PROVIDER_NAME[diagram.provider] })}
    >
      <defs>
        <marker id={`${uid}-arrow`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0,1 L9,5 L0,9 z" className="fill-muted-foreground" />
        </marker>
        <marker id={`${uid}-arrow-on`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0,1 L9,5 L0,9 z" className="fill-primary" />
        </marker>
      </defs>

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
            d={roundedPath(e.points)}
            fill="none"
            strokeWidth={on ? 2 : 1.4}
            strokeDasharray={e.dashed ? '5 4' : undefined}
            markerEnd={`url(#${uid}-arrow${on ? '-on' : ''})`}
            markerStart={e.both ? `url(#${uid}-arrow${on ? '-on' : ''})` : undefined}
            className={cn('transition-opacity', on ? 'stroke-primary' : 'stroke-muted-foreground', linked && !on && 'opacity-20')}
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

      {layout.edges.map((e) => {
        if (!e.label) return null;
        const b = e.label.box;
        const on = !!linked && (e.from === hover || e.to === hover);
        return (
          <g key={`${e.id}-l`} className={cn('pointer-events-none transition-opacity', linked && !on && 'opacity-20')}>
            <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={3} className="fill-card" fillOpacity={0.92} />
            <text x={b.x + b.w / 2} y={b.y + b.h / 2 + 4} textAnchor="middle" fontSize={M.edgeLabelSize} className={on ? 'fill-primary' : 'fill-muted-foreground'}>{e.label.text}</text>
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
  const [open, setOpen] = useState(false);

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

  if (state.status === 'error') {
    return (
      <div id={id} className="not-prose rounded-md border border-dashed p-3">
        <p id={`${id}-error`} className="mb-2 text-xs text-destructive">{state.message}</p>
        <pre id={`${id}-source`} className="overflow-x-auto font-mono text-xs text-muted-foreground">{code}</pre>
      </div>
    );
  }
  if (state.status === 'loading') return <div id={id} className="not-prose h-48 animate-pulse rounded-md bg-muted" role="status" aria-label={t('cloud.rendering')} />;

  const { diagram, layout, loaded } = state;
  const title = diagram.title ?? PROVIDER_NAME[diagram.provider];
  return (
    <div id={id} className="not-prose rounded-md border bg-card">
      <div className="flex items-center justify-between gap-2 border-b px-3 py-1.5">
        <span id={`${id}-title`} className="truncate text-xs font-medium text-muted-foreground">{title}</span>
        <Button id={`${id}-enlarge`} variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => setOpen(true)}>
          <Maximize2 className="size-3" /> {t('artifact.enlarge')}
        </Button>
      </div>
      <div className="overflow-x-auto p-4">
        <Drawing id={`${id}-svg`} diagram={diagram} layout={layout} loaded={loaded} />
      </div>
      {diagram.unknownTypes.length > 0 && (
        <p id={`${id}-unknown`} className="border-t px-3 py-1.5 text-xs text-warning">
          {t('cloud.unknownTypes', { types: diagram.unknownTypes.join(', ') })}
        </p>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent id={`${id}-dialog`} closeId={`${id}-dialog-close`} className="h-[92vh] max-h-[92vh] w-[96vw] max-w-[96vw] grid-rows-[auto_1fr] sm:max-w-[96vw]">
          <DialogHeader>
            <DialogTitle id={`${id}-dialog-title`}>{title}</DialogTitle>
            <DialogDescription id={`${id}-dialog-description`} className="text-xs">{t('cloud.aria', { provider: PROVIDER_NAME[diagram.provider] })}</DialogDescription>
          </DialogHeader>
          <div className="min-h-0 overflow-auto">
            <Drawing id={`${id}-dialog-svg`} diagram={diagram} layout={layout} loaded={loaded} fit />
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
