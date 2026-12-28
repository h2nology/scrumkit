import { Map as MapIcon, UserRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useI18n } from '@/i18n';
import { domId } from '@/lib/ids';
import type { BacklogItem, StoryMap as StoryMapData } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Empty, StoryStatusBadge } from './bits';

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
export function StoryMap({ map, items }: { map: StoryMapData | null; items: BacklogItem[] }) {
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
