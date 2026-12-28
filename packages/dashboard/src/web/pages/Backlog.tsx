import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, ListOrdered, Map as MapIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Empty, PageHeader, StoryLink, StoryStatusBadge } from '@/components/bits';
import { StoryMap } from '@/components/StoryMap';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useI18n } from '@/i18n';
import { api } from '@/lib/api';
import { domId } from '@/lib/ids';
import { useSnapshot, useStore } from '@/lib/store';
import type { BacklogItem } from '@/lib/types';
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
