import { Maximize2, Scan, ZoomIn, ZoomOut, type LucideIcon } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { useI18n } from '@/i18n';
import { cn } from '@/lib/utils';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../ui/dialog';
import { canvasHeight, fitView, initialView, keepVisible, zoomAt, ZOOM_STEP, type Size, type View } from './view';

/** The pointer has to move this far before a press becomes a drag instead of a click. */
const DRAG_FROM = 4;
const GRID = 10;

function Tool({ id, icon: Icon, label, onClick }: { id: string; icon: LucideIcon; label: string; onClick: () => void }) {
  return (
    <Button id={id} type="button" variant="ghost" size="icon" className="size-7" title={label} aria-label={label} onClick={onClick}>
      <Icon className="size-3.5" />
    </Button>
  );
}

interface ViewportProps {
  id: string;
  title?: string;
  size: Size;
  /** Fill the parent (in the dialog) instead of taking the height the drawing needs. */
  fill?: boolean;
  onEnlarge?: () => void;
  children: ReactNode;
}

/** The toolbar and the grid canvas. It owns the view, so that moving around does not render the drawing again. */
function Viewport({ id, title, size, fill, onEnlarge, children }: ViewportProps) {
  const { t } = useI18n();
  const ref = useRef<HTMLDivElement>(null);
  const [canvas, setCanvas] = useState<Size | null>(null);
  // Null until the user moves or zooms: the drawing then follows the size of the canvas.
  const [moved, setMoved] = useState<View | null>(null);
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ pointer: number; x: number; y: number; view: View; active: boolean } | null>(null);
  const suppressClick = useRef(false);
  const { w, h } = size;
  const drawing = useMemo(() => ({ w, h }), [w, h]);
  const maxZoom = fill ? 1.5 : 1;

  useEffect(() => {
    const el = ref.current!;
    // clientWidth, unlike getBoundingClientRect, is not affected by the opening animation of the dialog.
    const measure = () => el.clientWidth > 0 && setCanvas({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useEffect(() => setMoved(null), [drawing]);

  const view = useMemo(() => moved ?? (canvas ? initialView(canvas, drawing, maxZoom) : null), [moved, canvas, drawing, maxZoom]);
  const latest = useRef({ view, canvas });
  latest.current = { view, canvas };

  const change = useCallback(
    (next: (view: View, canvas: Size) => View) => {
      const { view, canvas } = latest.current;
      if (!view || !canvas) return;
      const v = keepVisible(next(view, canvas), canvas, drawing);
      // Several wheel events can arrive before the next render.
      latest.current = { view: v, canvas };
      setMoved(v);
    },
    [drawing],
  );
  const zoomTo = (zoom: (k: number) => number) => change((v, c) => zoomAt(v, zoom(v.k), { x: c.w / 2, y: c.h / 2 }));
  const fit = () => change((_, c) => fitView(c, drawing, maxZoom));

  // React attaches wheel listeners as passive, and a passive listener cannot stop the page from scrolling.
  useEffect(() => {
    const el = ref.current!;
    const onWheel = (e: WheelEvent) => {
      const pinch = e.ctrlKey || e.metaKey;
      // On a page the plain wheel keeps scrolling the page.
      if (!pinch && !fill) return;
      e.preventDefault();
      const delta = e.deltaY * (e.deltaMode === 1 ? 16 : 1);
      const amount = pinch ? Math.max(-20, Math.min(20, delta)) * 0.01 : Math.max(-100, Math.min(100, delta)) * 0.002;
      const box = el.getBoundingClientRect();
      change((v) => zoomAt(v, v.k * Math.exp(-amount), { x: e.clientX - box.left, y: e.clientY - box.top }));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [fill, change]);

  const onPointerDown = (e: PointerEvent) => {
    suppressClick.current = false;
    if (!view || drag.current || (e.button !== 0 && e.button !== 1)) return;
    drag.current = { pointer: e.pointerId, x: e.clientX, y: e.clientY, view, active: false };
  };
  const onPointerMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.pointer !== e.pointerId) return;
    // The button was released outside the canvas before the drag began.
    if (!e.buttons) return endDrag();
    const [dx, dy] = [e.clientX - d.x, e.clientY - d.y];
    if (!d.active) {
      if (Math.hypot(dx, dy) < DRAG_FROM) return;
      d.active = true;
      // Captured only now: capturing on press would take the click away from the shapes.
      ref.current?.setPointerCapture(e.pointerId);
      setDragging(true);
    }
    change(() => ({ k: d.view.k, x: d.view.x + dx, y: d.view.y + dy }));
  };
  const endDrag = () => {
    suppressClick.current = !!drag.current?.active;
    drag.current = null;
    setDragging(false);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const pan = { ArrowLeft: [40, 0], ArrowRight: [-40, 0], ArrowUp: [0, 40], ArrowDown: [0, -40] }[e.key];
    if (pan) change((v) => ({ ...v, x: v.x + pan[0], y: v.y + pan[1] }));
    else if (e.key === '+' || e.key === '=') zoomTo((k) => k * ZOOM_STEP);
    else if (e.key === '-') zoomTo((k) => k / ZOOM_STEP);
    else if (e.key === '0') fit();
    else return;
    e.preventDefault();
  };

  const k = view?.k ?? 1;
  // Zoomed out, the fine grid would become a grey surface: only every fifth line is left then.
  const major = 5 * GRID * k;
  const minor = k < 0.6 ? major : GRID * k;
  const hint = t(fill ? 'diagram.hintEnlarged' : 'diagram.hint');

  return (
    <div className={cn('flex min-w-0 flex-col', fill && 'h-full min-h-0')}>
      <div id={`${id}-toolbar`} className="flex items-center gap-0.5 border-b bg-muted/60 px-2 py-1">
        {title && <span id={`${id}-title`} className="mr-3 truncate pl-1 text-xs font-medium text-foreground">{title}</span>}
        <span id={`${id}-hint`} className="mr-auto hidden truncate pl-1 text-[11px] text-muted-foreground md:inline">{hint}</span>
        <span className="ml-auto" />
        <Tool id={`${id}-zoom-out`} icon={ZoomOut} label={t('diagram.zoomOut')} onClick={() => zoomTo((z) => z / ZOOM_STEP)} />
        <Button id={`${id}-zoom`} type="button" variant="ghost" size="sm" className="h-7 w-12 px-0 text-xs tabular-nums" title={t('diagram.actualSize')} aria-label={`${t('diagram.actualSize')} (${Math.round(k * 100)}%)`} onClick={() => zoomTo(() => 1)}>
          {Math.round(k * 100)}%
        </Button>
        <Tool id={`${id}-zoom-in`} icon={ZoomIn} label={t('diagram.zoomIn')} onClick={() => zoomTo((z) => z * ZOOM_STEP)} />
        <Tool id={`${id}-fit`} icon={Scan} label={t('diagram.fit')} onClick={fit} />
        {onEnlarge && <Tool id={`${id}-enlarge`} icon={Maximize2} label={t('artifact.enlarge')} onClick={onEnlarge} />}
      </div>
      <div
        id={`${id}-canvas`}
        ref={ref}
        tabIndex={0}
        role="group"
        aria-label={hint}
        className={cn('diagram-canvas relative overflow-hidden outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring', fill && 'min-h-0 flex-1', dragging ? 'cursor-grabbing [&_*]:cursor-grabbing!' : 'cursor-grab')}
        style={{
          height: fill ? undefined : canvasHeight(canvas?.w ?? 1000, drawing, Math.min(680, window.innerHeight * 0.75)),
          touchAction: fill ? 'none' : 'pan-y',
          backgroundSize: [major, major, minor, minor].map((c) => `${c}px ${c}px`).join(', '),
          backgroundPosition: `${view?.x ?? 0}px ${view?.y ?? 0}px`,
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onClickCapture={(e) => {
          if (suppressClick.current) e.stopPropagation();
          suppressClick.current = false;
        }}
        onKeyDown={onKeyDown}
      >
        {/* The size is set instead of a CSS scale, so the browser draws the SVG sharp at every zoom. */}
        <div className="absolute left-0 top-0 select-none" style={{ width: w * k, height: h * k, transform: `translate(${view?.x ?? 0}px, ${view?.y ?? 0}px)`, visibility: view ? undefined : 'hidden' }}>
          {children}
        </div>
      </div>
    </div>
  );
}

/**
 * A read-only canvas in the style of draw.io, shared by every diagram of the dashboard: a grid, dragging to move,
 * zooming, and an enlarged view. `children` draws the diagram as an SVG that fills its parent; it is called with the
 * id prefix to use, because the diagram is on the page twice while the enlarged view is open. Keep `children` stable
 * (useCallback) so that opening the enlarged view does not draw the diagram again.
 */
export function DiagramCanvas({ id, title, label, width, height, footer, className, children }: { id: string; title?: string; label: string; width: number; height: number; footer?: ReactNode; className?: string; children: (prefix: string) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const size = { w: Math.max(1, width), h: Math.max(1, height) };
  const inline = useMemo(() => children(id), [children, id]);
  const enlarged = useMemo(() => (open ? children(`${id}-dialog`) : null), [children, id, open]);
  return (
    <div id={id} className={cn('not-prose overflow-hidden rounded-md border bg-card', className)}>
      <Viewport id={id} title={title} size={size} onEnlarge={() => setOpen(true)}>{inline}</Viewport>
      {footer}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent id={`${id}-dialog`} closeId={`${id}-dialog-close`} className="h-[94vh] max-h-[94vh] w-[96vw] max-w-[96vw] grid-rows-[auto_minmax(0,1fr)] gap-3 overflow-hidden p-4 sm:max-w-[96vw]">
          <DialogHeader>
            <DialogTitle id={`${id}-dialog-heading`}>{title ?? label}</DialogTitle>
            <DialogDescription id={`${id}-dialog-description`} className="sr-only">{label}</DialogDescription>
          </DialogHeader>
          <div className="min-h-0 overflow-hidden rounded-md border">
            <Viewport id={`${id}-dialog`} size={size} fill>{enlarged}</Viewport>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
