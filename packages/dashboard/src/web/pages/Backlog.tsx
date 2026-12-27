import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, ListOrdered, Map as MapIcon, UserRound } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Empty, PageHeader, StoryLink, StoryStatusBadge } from '@/components/bits';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useI18n } from '@/i18n';
import { api } from '@/lib/api';
import { domId } from '@/lib/ids';
import { useSnapshot, useStore } from '@/lib/store';
import type { BacklogItem, StoryMap as StoryMapData } from '@/lib/types';
import { cn } from '@/lib/utils';

function RowBody({ item, index }: { item: BacklogItem; index: number | null }) {
  const { t, tx } = useI18n();
  return (
    <>
      <span className="w-6 shrink-0 text-right text-xs tabular-nums text-muted-foreground">{index ?? ''}</span>
      <StoryLink linkId={domId('backlog-link', item.id)} id={item.id} className="shrink-0" />
      {/* On narrow screens the title takes its own line below the id, points and status. */}
      <Link id={domId('backlog-title', item.id)} to={`/stories/${item.id}`} className="order-last w-full min-w-0 sm:order-none sm:w-auto sm:flex-1">
        <span className="block truncate text-sm font-medium hover:underline">{item.title}</span>
        {item.summary && <span className="block truncate text-xs text-muted-foreground">{item.summary}</span>}
      </Link>
      {item.release === 'later' && <Badge variant="outline">{t('backlog.later')}</Badge>}
      {item.step && <span className="hidden shrink-0 whitespace-nowrap text-xs text-muted-foreground lg:inline">{tx('storyStep', item.step)}</span>}
      {item.sprint != null && <span className="hidden w-16 shrink-0 whitespace-nowrap text-xs text-muted-foreground sm:inline">{t('common.sprintN', { n: item.sprint })}</span>}
      <span id={domId('backlog-points', item.id)} className="ml-auto shrink-0 whitespace-nowrap text-right text-xs tabular-nums text-muted-foreground sm:ml-0 sm:w-14">{item.points != null ? t('common.points', { count: item.points }) : t('backlog.notEstimated')}</span>
      <span className="flex shrink-0 justify-end sm:w-28"><StoryStatusBadge id={domId('backlog-status', item.id)} status={item.status} /></span>
    </>
  );
}

function SortableRow({ item, index, disabled }: { item: BacklogItem; index: number; disabled: boolean }) {
  const { t } = useI18n();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.id, disabled });
  return (
    <li
      id={domId('backlog-item', item.id)}
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn('flex flex-wrap items-center gap-x-3 gap-y-1 border-b bg-card px-2 py-2 last:border-b-0 sm:flex-nowrap', isDragging && 'relative z-10 rounded-md border shadow-md')}
    >
      <button
        id={domId('backlog-handle', item.id)}
        type="button"
        className="flex size-7 shrink-0 cursor-grab touch-none items-center justify-center rounded text-muted-foreground hover:bg-accent active:cursor-grabbing"
        aria-label={t('backlog.dragHandle', { id: item.id })}
        {...attributes}
        {...listeners}
      >
        <GripVertical className="size-4" aria-hidden />
      </button>
      <RowBody item={item} index={index} />
    </li>
  );
}

function BacklogList({ items }: { items: BacklogItem[] }) {
  const { refresh } = useStore();
  const { t, errorText } = useI18n();
  const open = items.filter((i) => i.status !== 'done');
  const done = items.filter((i) => i.status === 'done');
  const [order, setOrder] = useState<string[] | null>(null);
  const [saving, setSaving] = useState(false);
  const serverKey = open.map((i) => i.id).join(',');
  // Once the order on the server changes (including after our own save), drop the local draft order.
  useEffect(() => setOrder(null), [serverKey]);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const byId = new Map(open.map((i) => [i.id, i]));
  const ids = (order ?? open.map((i) => i.id)).filter((id) => byId.has(id));

  async function onDragEnd(e: DragEndEvent) {
    if (!e.over || e.active.id === e.over.id) return;
    const next = arrayMove(ids, ids.indexOf(String(e.active.id)), ids.indexOf(String(e.over.id)));
    setOrder(next);
    setSaving(true);
    try {
      await api.reorder(next);
      toast.success(t('backlog.reordered'));
      await refresh();
    } catch (err) {
      setOrder(null);
      toast.error(t('backlog.saveFailed'), { description: errorText(err) });
    } finally {
      setSaving(false);
    }
  }

  if (!items.length) return <Empty id="backlog-empty" icon={ListOrdered} title={t('backlog.emptyTitle')} hint={t('backlog.emptyHint')} />;
  return (
    <div id="backlog-list" className="space-y-5">
      <section id="backlog-open">
        <div id="backlog-open-header" className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
          <h2 id="backlog-open-heading" className="text-sm font-semibold">{t('backlog.openHeading', { count: open.length })}</h2>
          <p id="backlog-open-hint" className="text-xs text-muted-foreground">{t('backlog.orderHint')}</p>
        </div>
        {open.length ? (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext items={ids} strategy={verticalListSortingStrategy}>
              <ol id="backlog-open-list" className={cn('overflow-hidden rounded-lg border bg-card', saving && 'opacity-70')}>
                {ids.map((id, i) => <SortableRow key={id} item={byId.get(id)!} index={i + 1} disabled={saving} />)}
              </ol>
            </SortableContext>
          </DndContext>
        ) : (
          <Empty id="backlog-open-empty" title={t('backlog.allDone')} />
        )}
      </section>
      {done.length > 0 && (
        <section id="backlog-done">
          <h2 id="backlog-done-heading" className="mb-1.5 text-sm font-semibold">{t('backlog.doneHeading', { count: done.length })}</h2>
          <ul id="backlog-done-list" className="overflow-hidden rounded-lg border bg-card">
            {done.map((i) => (
              <li key={i.id} id={domId('backlog-item', i.id)} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b px-2 py-2 pl-12 last:border-b-0 sm:flex-nowrap"><RowBody item={i} index={null} /></li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function StoryCard({ cardId, item, id }: { cardId: string; item?: BacklogItem; id: string }) {
  const { t } = useI18n();
  if (!item) return <div id={cardId} className="flex h-full items-center rounded-md border border-dashed px-2 py-1.5 font-mono text-xs text-muted-foreground">{t('backlog.notInBacklog', { id })}</div>;
  return (
    <Link id={cardId} to={`/stories/${id}`} className={cn('block rounded-md border bg-card px-2 py-1.5 transition-colors hover:border-input hover:bg-accent/50', item.status === 'done' && 'opacity-75')}>
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[11px] text-info">{id}</span>
        {item.points != null && <span className="whitespace-nowrap text-[11px] tabular-nums text-muted-foreground">{t('common.points', { count: item.points })}</span>}
      </div>
      {/* Always two lines high (a longer title is cut, the full one is in the tooltip), so that every card has the same height. */}
      <div className="my-1 line-clamp-2 min-h-[2lh] break-words text-xs font-medium leading-snug" title={item.title}>{item.title}</div>
      <StoryStatusBadge status={item.status} />
    </Link>
  );
}

/**
 * The Story Map turned on its side: one row per step, with the persona and the activity it belongs to on the left,
 * and one column per release on the right. The MVP line is then the single line between the two release columns,
 * and more personas make the table longer, never wider.
 */
function StoryMap({ map, items }: { map: StoryMapData | null; items: BacklogItem[] }) {
  const { t } = useI18n();
  const activities = map?.activities ?? [];
  if (!activities.length) return <Empty id="story-map-empty" icon={MapIcon} title={t('backlog.mapEmptyTitle')} hint={t('backlog.mapEmptyHint')} />;
  const byId = new Map(items.map((i) => [i.id, i]));
  const personas = map?.personas ?? [];
  const known = new Set(personas.map((p) => p.id));
  // Activities that belong to no persona (or to one that is not listed) come last.
  const groups = [
    ...personas.map((p) => ({ id: p.id as string | null, name: p.name, description: p.description, activities: activities.filter((a) => a.persona === p.id) })),
    { id: null, name: t('backlog.sharedActivities'), description: undefined, activities: activities.filter((a) => !a.persona || !known.has(a.persona)) },
  ].filter((g) => g.id !== null || g.activities.length > 0);
  const mapped = new Set(activities.flatMap((a) => (a.steps ?? []).flatMap((s) => s.stories ?? [])));
  // Setup Stories lay the foundation and belong to no activity of a persona.
  const unmapped = items.filter((i) => !mapped.has(i.id) && !i.key);
  const isLater = (id: string) => byId.get(id)?.release === 'later';
  // A Story is normally on the map once; if the data lists it again, the later cards get a number so that ids stay unique.
  const used = new Map<string, number>();
  const cardId = (id: string) => {
    const n = (used.get(id) ?? 0) + 1;
    used.set(id, n);
    return domId('story-map-card', id, n > 1 ? n : null);
  };
  const cards = (ids: string[]) => (
    <div className="flex flex-wrap gap-1.5">
      {ids.map((id) => <div key={id} className="w-44 max-w-full"><StoryCard cardId={cardId(id)} id={id} item={byId.get(id)} /></div>)}
    </div>
  );
  // An activity without steps, and a persona without activities, still take one row so that they are visible.
  const rowsOf = (a: (typeof activities)[number]) => Math.max((a.steps ?? []).length, 1);
  // The header stays in place while the rows scroll below it, so its background is opaque (the same color as muted at 60% on the card).
  const th = 'sticky top-0 z-10 border-b bg-[color-mix(in_srgb,var(--color-muted)_60%,var(--color-card))] px-3 py-2 text-left text-xs font-semibold text-muted-foreground';
  const cell = 'border-b px-3 py-2 align-top';
  // The MVP line: the left edge of the "later" column, from the header to the last row.
  const line = 'border-l-2 [border-left-style:dashed] border-l-foreground/50';

  return (
    <div id="story-map" className="space-y-3">
      {/* The board scrolls in both directions itself and fits on the screen: a header can only stick to the element that scrolls. */}
      <div id="story-map-board" className="max-h-[max(24rem,calc(100dvh-14rem))] scroll-pt-10 overflow-auto rounded-lg border bg-card">
        <table id="story-map-table" className="w-full min-w-[52rem] border-separate border-spacing-0 text-sm">
          <colgroup><col className="w-40" /><col className="w-44" /><col className="w-40" /><col /><col /></colgroup>
          <thead>
            <tr>
              <th scope="col" className={th}>{t('backlog.colPersona')}</th>
              <th scope="col" className={th}>{t('backlog.colActivity')}</th>
              <th scope="col" className={th}>{t('backlog.colStep')}</th>
              <th scope="col" id="story-map-mvp-heading" className={th}>{t('backlog.colMvp')}</th>
              <th scope="col" id="story-map-later-heading" className={cn(th, line)}>
                <span id="story-map-mvp-line" className="absolute left-0 top-1/2 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded bg-foreground px-1.5 py-0.5 text-[11px] text-background">{t('backlog.mvpLine')}</span>
                <span className="pl-8">{t('backlog.colLater')}</span>
              </th>
            </tr>
          </thead>
          {groups.map((g) => {
            const groupId = g.id === null ? 'story-map-shared' : domId('story-map-persona', g.id);
            const span = Math.max(g.activities.reduce((n, a) => n + rowsOf(a), 0), 1);
            const persona = (
              <th scope="rowgroup" rowSpan={span} id={`${groupId}-cell`} className={cn(cell, 'bg-muted/30 text-left font-normal')}>
                <div id={`${groupId}-name`} className="flex items-center gap-1.5 font-semibold">{g.id !== null && <UserRound className="size-4 shrink-0 text-primary" aria-hidden />}{g.name}</div>
                {g.description && <div id={`${groupId}-description`} className="mt-0.5 text-xs text-muted-foreground">{g.description}</div>}
              </th>
            );
            return (
              // One tbody per persona; the heavier line above it separates the personas.
              <tbody key={g.id ?? ''} id={groupId} className="[&:not(:first-of-type)>tr:first-child>*]:border-t-2 [&:not(:first-of-type)>tr:first-child>*]:border-t-border">
                {!g.activities.length && <tr>{persona}<td colSpan={4} id={`${groupId}-empty`} className={cn(cell, 'text-xs text-muted-foreground')}>{t('backlog.noActivities')}</td></tr>}
                {g.activities.map((a, ai) => {
                  const steps = a.steps ?? [];
                  const activity = <th scope="row" rowSpan={rowsOf(a)} id={domId('story-map-activity', a.id)} className={cn(cell, 'bg-primary/8 text-left font-semibold')}>{a.title}</th>;
                  if (!steps.length) return <tr key={a.id}>{ai === 0 && persona}{activity}<td colSpan={3} className={cn(cell, 'text-xs text-muted-foreground')}>{t('sprint.noStories')}</td></tr>;
                  return steps.map((st, si) => {
                    const ids = st.stories ?? [];
                    return (
                      <tr key={a.id + st.id} id={domId('story-map-row', a.id, st.id)}>
                        {ai === 0 && si === 0 && persona}
                        {si === 0 && activity}
                        <th scope="row" id={domId('story-map-step', a.id, st.id)} className={cn(cell, 'text-left text-[13px] font-medium')}>{st.title}</th>
                        <td id={domId('story-map-mvp', a.id, st.id)} className={cell}>{cards(ids.filter((id) => !isLater(id)))}</td>
                        <td id={domId('story-map-later', a.id, st.id)} className={cn(cell, line)}>{cards(ids.filter(isLater))}</td>
                      </tr>
                    );
                  });
                })}
              </tbody>
            );
          })}
        </table>
      </div>
      <p id="story-map-hint" className="text-xs text-muted-foreground">{t('backlog.mvpHint')}</p>
      {unmapped.length > 0 && (
        <div id="story-map-unmapped">
          <h3 id="story-map-unmapped-heading" className="mb-1.5 text-xs font-semibold text-muted-foreground">{t('backlog.unmapped', { count: unmapped.length })}</h3>
          <div id="story-map-unmapped-list" className="grid gap-2 sm:grid-cols-3 lg:grid-cols-5">{unmapped.map((i) => <StoryCard key={i.id} cardId={cardId(i.id)} id={i.id} item={i} />)}</div>
        </div>
      )}
    </div>
  );
}

export function Backlog() {
  const s = useSnapshot();
  const { t, num } = useI18n();
  const [params, setParams] = useSearchParams();
  const tab = params.get('view') === 'map' ? 'map' : 'list';
  const points = s.backlog.filter((i) => i.status !== 'done').reduce((n, i) => n + (i.points ?? 0), 0);
  return (
    <div id="backlog-page">
      <PageHeader id="backlog-header" title={t('nav.backlog')} description={t('backlog.description', { count: s.backlog.length, points: num(points, 1) })} />
      <Tabs idPrefix="backlog" value={tab} onValueChange={(v) => setParams(v === 'map' ? { view: 'map' } : {}, { replace: true })}>
        <TabsList>
          <TabsTrigger value="list"><ListOrdered /> {t('backlog.tabList')}</TabsTrigger>
          <TabsTrigger value="map"><MapIcon /> {t('backlog.tabMap')}</TabsTrigger>
        </TabsList>
        <TabsContent value="list"><BacklogList items={s.backlog} /></TabsContent>
        <TabsContent value="map"><StoryMap map={s.storyMap} items={s.backlog} /></TabsContent>
      </Tabs>
    </div>
  );
}
