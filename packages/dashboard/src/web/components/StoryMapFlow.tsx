import { Background, BackgroundVariant, BaseEdge, ControlButton, Controls, Handle, MarkerType, MiniMap, Position, ReactFlow, useNodesInitialized, useNodesState, useReactFlow, type Edge, type EdgeProps, type Node, type NodeProps, type ReactFlowInstance } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { Maximize2, Minimize2, Route, UserRound } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useI18n } from '@/i18n';
import { domId } from '@/lib/ids';
import { CARD_H, CARD_W, NOTE_LINES, REGION_NOTE_LINES, type Board, type BoardActivity, type BoardCard, type BoardRegion } from '@/lib/storyMap';
import { useTheme } from '@/lib/theme';
import type { BacklogItem } from '@/lib/types';
import { cn } from '@/lib/utils';
import { StoryStatusBadge } from './bits';
import { Badge } from './ui/badge';

const ID = 'story-map-board';

type ActivityNode = Node<{ activity: BoardActivity; persona: string | null; shared: string; noStories: string }, 'activity'>;
type StoryNode = Node<{ card: BoardCard; item?: BacklogItem }, 'story'>;
type RegionNode = Node<{ region: BoardRegion; title: string; empty: string }, 'region'>;

/** The frame of a happy path, with its name and what it is about; of the activities that belong to none; or of the Stories that are on no step. */
function RegionBox({ data }: NodeProps<RegionNode>) {
  const r = data.region;
  const id = domId(ID, r.kind === 'path' ? 'path' : r.kind, r.id);
  return (
    <div id={id} className={cn('rounded-2xl border-2 px-5 pt-4', r.kind === 'path' ? 'border-primary/30 bg-primary/[0.03]' : 'border-dashed bg-transparent')} style={{ width: r.w, height: r.h }}>
      <div id={`${id}-title`} className={cn('flex items-center gap-1.5 truncate text-sm font-bold leading-5', r.kind === 'path' ? 'text-foreground' : 'text-muted-foreground')}>
        {r.kind === 'path' && <Route className="size-4 shrink-0 text-primary" aria-hidden />}
        {data.title}
      </div>
      {r.description && <p id={`${id}-description`} title={r.description} className="mt-1 text-xs leading-[17px] text-muted-foreground" style={{ display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: REGION_NOTE_LINES, overflow: 'hidden' }}>{r.description}</p>}
      {r.kind === 'path' && !r.activities.length && <div id={`${id}-empty`} className="mt-3 text-xs text-muted-foreground">{data.empty}</div>}
    </div>
  );
}

/** The box of an activity, with its place in the flow, who does it, and the titles of its steps. */
function ActivityBox({ data }: NodeProps<ActivityNode>) {
  const a = data.activity;
  return (
    <div id={domId(ID, 'activity', a.id)} className="relative rounded-xl border bg-muted/50" style={{ width: a.w, height: a.h }}>
      <div className="px-3 pt-2.5">
        <div className="flex items-baseline gap-1.5 text-[13px] font-bold leading-[17px] text-foreground">
          <span id={domId(ID, 'activity', a.id, 'position')} className="font-mono text-[11px] font-normal text-muted-foreground">{a.position}</span>
          <span className="line-clamp-2">{a.lines.join(' ')}</span>
        </div>
        <div className="mt-1">
          {data.persona !== null
            ? <Badge id={domId(ID, 'activity', a.id, 'persona')} variant="info"><UserRound className="size-3" aria-hidden /> {data.persona}</Badge>
            : <Badge id={domId(ID, 'activity', a.id, 'persona')} variant="outline" className="border-dashed">{data.shared}</Badge>}
        </div>
        {!a.steps.length && <div className="mt-4 text-[11px] text-muted-foreground">{data.noStories}</div>}
      </div>
      {a.steps.map((st) => (
        <div key={st.id} id={domId(ID, 'step', a.id, st.id)} className="absolute overflow-hidden" style={{ left: st.x - a.x, top: st.y - a.y, width: CARD_W, height: st.h }}>
          <div className="line-clamp-2 text-xs font-semibold leading-[15px] text-foreground">{st.lines.join(' ')}</div>
          {st.description && <p id={domId(ID, 'step', a.id, st.id, 'description')} title={st.description} className="mt-[3px] text-[11px] leading-[14px] text-muted-foreground" style={{ display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: NOTE_LINES, overflow: 'hidden' }}>{st.description}</p>}
        </div>
      ))}
    </div>
  );
}

/** The card of a Story. The handles are where the lines arrive and leave: the happy path at the sides, the line to the card above and below at the top and bottom. Nothing can be connected by hand. */
function StoryBox({ data }: NodeProps<StoryNode>) {
  const { t } = useI18n();
  const { card, item } = data;
  const id = domId(ID, 'card', card.key);
  const handles = (
    <>
      <Handle id="in" type="target" position={Position.Left} isConnectable={false} className="opacity-0" />
      <Handle id="out" type="source" position={Position.Right} isConnectable={false} className="opacity-0" />
      <Handle id="up" type="target" position={Position.Top} isConnectable={false} className="opacity-0" />
      <Handle id="down" type="source" position={Position.Bottom} isConnectable={false} className="opacity-0" />
    </>
  );
  if (!item) return <div id={id} className="flex items-center rounded-md border border-dashed bg-card px-2 font-mono text-xs text-muted-foreground" style={{ width: CARD_W, height: CARD_H }}>{handles}{t('backlog.notInBacklog', { id: card.story })}</div>;
  return (
    <div id={id} title={item.title} className={cn('flex cursor-pointer flex-col rounded-md border bg-card px-2 py-1.5 shadow-xs transition-colors hover:border-primary', card.happy && 'border-primary')} style={{ width: CARD_W, height: CARD_H }}>
      {handles}
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1 font-mono text-[11px] text-info">
          {card.story}
          {card.happy && <span id={`${id}-happy`} role="img" aria-label={t('backlog.happyPath')} title={t('backlog.happyPath')} className="text-primary"><Route className="size-3" aria-hidden /></span>}
        </span>
        {item.points != null && <span className="whitespace-nowrap text-[11px] tabular-nums text-muted-foreground">{t('common.points', { count: item.points })}</span>}
      </div>
      <div className="mt-0.5 line-clamp-2 break-words text-xs font-medium leading-[15px] text-foreground">{item.title}</div>
      <div className="mt-auto flex items-center gap-1">
        {/* Only the MVP is marked: a card without the tag is for later. */}
        {item.release !== 'later' && <Badge id={`${id}-release`} className="bg-foreground text-background">{t('backlog.mvp')}</Badge>}
        <StoryStatusBadge id={`${id}-status`} status={item.status} />
      </div>
    </div>
  );
}

type BranchEdge = Edge<{ points: { x: number; y: number }[] }, 'branch'>;

/** The line from the first card of a step to one of its other Stories: through the points of the layout, with round corners. */
function BranchLine({ data, style, markerEnd }: EdgeProps<BranchEdge>) {
  const points = data?.points ?? [];
  if (points.length < 2) return null;
  let d = `M${points[0].x},${points[0].y}`;
  for (let i = 1; i < points.length - 1; i++) {
    const [a, b, c] = [points[i - 1], points[i], points[i + 1]];
    const r = Math.min(6, Math.hypot(b.x - a.x, b.y - a.y) / 2, Math.hypot(c.x - b.x, c.y - b.y) / 2);
    const toward = (p: { x: number; y: number }) => { const l = Math.hypot(p.x - b.x, p.y - b.y) || 1; return { x: b.x + ((p.x - b.x) / l) * r, y: b.y + ((p.y - b.y) / l) * r }; };
    const [p, q] = [toward(a), toward(c)];
    d += ` L${p.x},${p.y} Q${b.x},${b.y} ${q.x},${q.y}`;
  }
  const last = points[points.length - 1];
  return <BaseEdge path={`${d} L${last.x},${last.y}`} style={style} markerEnd={markerEnd} />;
}

const nodeTypes = { region: RegionBox, activity: ActivityBox, story: StoryBox };
const edgeTypes = { branch: BranchLine };
const FIT = { padding: '20px', maxZoom: 1 } as const;
/** A board is not opened smaller than this, because its text could not be read; the fit button still shows all of it. */
const MIN_READABLE = 0.6;

/** Shows all of the board, or its top left part at a readable size when all of it would be too small. */
function open(flow: ReactFlowInstance, board: Board) {
  const el = document.getElementById(ID);
  if (!el) return;
  const fit = Math.min((el.clientWidth - 40) / board.width, (el.clientHeight - 40) / board.height);
  if (fit >= MIN_READABLE) void flow.fitView(FIT);
  else void flow.setViewport({ x: Math.max(20, (el.clientWidth - board.width * MIN_READABLE) / 2), y: 20, zoom: MIN_READABLE });
}
/** A board wider than this gets the minimap on the page too; a smaller one is all on the screen anyway. */
const MINIMAP_FROM = 2400;

/** The buttons in the corner: zoom and fit come from xyflow; the last one fills the window with the board. */
function BoardControls({ board, full, onToggle }: { board: Board; full: boolean; onToggle: () => void }) {
  const { t } = useI18n();
  const flow = useReactFlow();
  const ready = useNodesInitialized();
  // Once the nodes are measured, and again when the board gets another size or other content.
  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => open(flow, board), 60);
    return () => clearTimeout(timer);
  }, [ready, full, flow, board]);
  const label = t(full ? 'backlog.boardExit' : 'artifact.enlarge');
  return (
    <Controls showInteractive={false} fitViewOptions={FIT}>
      <ControlButton id={`${ID}-enlarge`} onClick={onToggle} title={label} aria-label={label}>{full ? <Minimize2 /> : <Maximize2 />}</ControlButton>
    </Controls>
  );
}

/**
 * The board of the Story Map, drawn with xyflow. The places come from layoutStoryMap: a frame for each happy path,
 * its activities inside, the line of the happy path from card to card, a dashed line from each other card of a step
 * to the card above it, and a last frame with the Stories that are on
 * no step. The board is read-only: it can be moved and zoomed, but no card can be dragged. A wide board, and every
 * board that fills the window, has a minimap.
 */
export default function StoryMapFlow({ board, items, personas, shared, label, focus }: { board: Board; items: Map<string, BacklogItem>; personas: Map<string, string>; shared: string; label: string; focus: string | null }) {
  const { t } = useI18n();
  const { dark } = useTheme();
  const navigate = useNavigate();
  const [full, setFull] = useState(false);
  const noStories = t('sprint.noStories');
  const other = t('backlog.otherActivities');
  const loose = t('backlog.unmapped');
  const empty = t('backlog.pathEmpty');

  const laid = useMemo(() => {
    const dim = (a: BoardActivity) => (focus !== null && a.persona !== focus ? 'opacity-30 transition-opacity' : 'transition-opacity');
    return [
      ...board.regions.filter((r) => r.kind !== 'plain').map((r): RegionNode => ({
        id: `region:${r.key}`, type: 'region', position: { x: r.x, y: r.y }, width: r.w, height: r.h, zIndex: -1, draggable: false, selectable: false, focusable: false,
        data: { region: r, title: r.kind === 'path' ? r.title : r.kind === 'stories' ? loose : other, empty },
      })),
      ...board.activities.map((a): ActivityNode => ({
        id: `activity:${a.id}`, type: 'activity', position: { x: a.x, y: a.y }, width: a.w, height: a.h, zIndex: 0, draggable: false, selectable: false, focusable: false, className: dim(a),
        data: { activity: a, persona: a.persona !== null ? personas.get(a.persona) ?? a.persona : null, shared, noStories },
      })),
      ...board.activities.flatMap((a) => a.steps.flatMap((st) => st.cards.map((c): StoryNode => ({
        id: c.key, type: 'story', position: { x: c.x, y: c.y }, width: CARD_W, height: CARD_H, zIndex: 2, selectable: false, className: dim(a), data: { card: c, item: items.get(c.story) },
      })))),
      // The Stories that are on no step: dimmed with the others unless they name the persona themselves.
      ...board.regions.flatMap((r) => r.cards.map((c): StoryNode => ({
        id: c.key, type: 'story', position: { x: c.x, y: c.y }, width: CARD_W, height: CARD_H, zIndex: 2, selectable: false, data: { card: c, item: items.get(c.story) },
        className: focus !== null && items.get(c.story)?.persona !== focus ? 'opacity-30 transition-opacity' : 'transition-opacity',
      }))),
    ];
  }, [board, items, personas, shared, noStories, other, loose, empty, focus]);
  const [nodes, setNodes, onNodesChange] = useNodesState<RegionNode | ActivityNode | StoryNode>(laid);
  // New data or another persona: the nodes of the new layout.
  useEffect(() => setNodes(laid), [laid, setNodes]);

  const edges = useMemo(() => [
    ...board.path.map((p): Edge => ({
      id: `path:${p.id}`, source: p.from, sourceHandle: 'out', target: p.to, targetHandle: 'in', type: 'smoothstep', zIndex: 1, selectable: false, focusable: false,
      style: { stroke: 'var(--primary)', strokeWidth: 2 },
      markerEnd: { type: MarkerType.ArrowClosed, color: 'var(--primary)', width: 16, height: 16 },
    })),
    // Grey and dashed, with a smaller arrow: it says "this also happens at the step", not "comes next in the flow".
    // Every one starts at the first card of the step, so the Stories below it are side by side and not a chain.
    ...board.branches.map((b): Edge => ({
      id: `branch:${b.id}`, source: b.from, sourceHandle: 'down', target: b.to, targetHandle: 'in', type: 'branch', data: { points: b.points }, zIndex: 1, selectable: false, focusable: false,
      style: { stroke: 'var(--muted-foreground)', strokeWidth: 1.5, strokeDasharray: '4 3' },
      markerEnd: { type: MarkerType.ArrowClosed, color: 'var(--muted-foreground)', width: 14, height: 14 },
    })),
  ], [board]);

  useEffect(() => {
    if (!full) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setFull(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [full]);

  return (
    <div id={ID} role="group" aria-label={label} className={cn('overflow-hidden bg-card', full ? 'fixed inset-0 z-50' : 'rounded-md border')} style={full ? undefined : { height: Math.round(Math.min(Math.max(board.height + 60, 260), Math.max(260, Math.min(680, window.innerHeight * 0.75)))) }}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={onNodesChange}
        // Right away, so that the board does not show at another size first; BoardControls does it again once the nodes are measured.
        onInit={(flow) => open(flow as unknown as ReactFlowInstance, board)}
        onNodeClick={(_, node) => node.type === 'story' && items.has(node.data.card.story) && navigate(`/stories/${node.data.card.story}`)}
        forceColorMode={dark ? 'dark' : 'light'}
        minZoom={0.1}
        maxZoom={2}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        // On the page the wheel keeps scrolling the page (Ctrl/⌘ + wheel zooms); filling the window, the wheel zooms.
        zoomOnScroll={full}
        preventScrolling={full}
        zoomOnDoubleClick={false}
        proOptions={{ hideAttribution: false }}
      >
        <Background variant={BackgroundVariant.Dots} gap={16} />
        {(full || board.width > MINIMAP_FROM) && <MiniMap pannable zoomable style={{ width: 160, height: 100 }} nodeClassName={(n) => (n.type === 'story' ? 'fill-primary/60' : n.type === 'region' ? 'fill-transparent' : 'fill-muted')} />}
        <BoardControls board={board} full={full} onToggle={() => setFull((v) => !v)} />
      </ReactFlow>
    </div>
  );
}
