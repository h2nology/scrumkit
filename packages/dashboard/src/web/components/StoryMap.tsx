import { Map as MapIcon, Route, UserRound } from 'lucide-react';
import { lazy, Suspense, useMemo, useState } from 'react';
import { useI18n } from '@/i18n';
import { domId } from '@/lib/ids';
import { layoutStoryMap, storiesOnMap } from '@/lib/storyMap';
import type { BacklogItem, StoryMap as StoryMapData } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Empty } from './bits';

// xyflow is loaded only when a Story Map is shown.
const StoryMapFlow = lazy(() => import('./StoryMapFlow'));

/**
 * The Story Map as a board that can be moved, zoomed and shown on the whole window (StoryMapFlow, drawn with xyflow).
 * Each happy path is a frame with its name and description. Inside it the activities run from left to right in the
 * order of the file, which is the order they happen in; their steps are side by side inside them, and the Stories of
 * a step are below it. A line joins the happy path Story of each step to the next one, across activities and
 * personas, inside its frame. Activities that belong to no happy path share a frame below those, and the Stories that
 * are on no step (a change to the UI or the infrastructure, work that is not development) are the cards of a last frame. Who does an activity, whether a Story is in the MVP and its status
 * are tags. Choosing a persona above the board dims the activities of the others; the line stays whole.
 */
export function StoryMap({ map, items }: { map: StoryMapData | null; items: BacklogItem[] }) {
  const { t } = useI18n();
  const [focus, setFocus] = useState<string | null>(null);
  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const looseNote = t('backlog.unmappedHint');
  const board = useMemo(() => {
    const onMap = storiesOnMap(map);
    // Setup Stories lay the foundation and are left out: they are the same in every project.
    return layoutStoryMap(map, items.filter((i) => !onMap.has(i.id) && !i.key).map((i) => i.id), looseNote);
  }, [map, items, looseNote]);
  const personas = useMemo(() => new Map((map?.personas ?? []).map((p) => [p.id, p.name])), [map]);

  if (!board.activities.length) return <Empty id="story-map-empty" icon={MapIcon} title={t('backlog.mapEmptyTitle')} hint={t('backlog.mapEmptyHint')} />;
  const active = focus !== null && personas.has(focus) ? focus : null;
  const chip = 'inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-md px-3 text-[13px] font-medium transition-colors duration-150 hover:text-foreground [&_svg]:size-3.5';
  const on = 'bg-card text-foreground shadow-xs';

  return (
    <div id="story-map" className="space-y-3">
      {personas.size > 1 && (
        <div id="story-map-personas" role="group" aria-label={t('backlog.personaFilter')} className="inline-flex min-h-9 w-fit max-w-full flex-wrap items-center gap-0.5 rounded-lg bg-muted p-1 text-muted-foreground">
          <button type="button" id="story-map-persona-all" aria-pressed={active === null} onClick={() => setFocus(null)} className={cn(chip, active === null && on)}>{t('backlog.personaAll')}</button>
          {(map?.personas ?? []).map((p) => (
            <button key={p.id} type="button" id={domId('story-map-persona', p.id)} aria-pressed={active === p.id} title={p.description} onClick={() => setFocus(active === p.id ? null : p.id)} className={cn(chip, active === p.id && on)}>
              <UserRound aria-hidden /> {p.name}
            </button>
          ))}
        </div>
      )}
      <Suspense fallback={<div id="story-map-loading" className="h-64 animate-pulse rounded-md bg-muted" role="status" />}>
        <StoryMapFlow board={board} items={byId} personas={personas} shared={t('backlog.sharedActivities')} label={t('backlog.mapAria')} focus={active} />
      </Suspense>
      <p id="story-map-hint" className="text-xs text-muted-foreground">
        {t('backlog.mapHint')}
        {board.path.length > 0 && <span id="story-map-happy-hint"> <Route className="mb-0.5 inline size-3 text-primary" aria-hidden /> {t('backlog.happyPathHint')}</span>}
        {board.branches.length > 0 && <span id="story-map-branch-hint"> {t('backlog.branchHint')}</span>}
      </p>
    </div>
  );
}
