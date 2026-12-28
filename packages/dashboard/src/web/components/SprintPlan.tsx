import { useI18n } from '@/i18n';
import type { ScrumRecord } from '@/lib/records';
import { useSnapshot } from '@/lib/store';
import { Empty, Stat, StoryLink, StoryStatusBadge } from './bits';
import { SprintGoal } from './SprintReport';

/** A Sprint (sprint.json): its goal, its dates and the Stories selected for it, with their status now. */
export function SprintPlan({ id, sprint }: { id: string; sprint: Extract<ScrumRecord, { kind: 'sprint' }>['data'] }) {
  const { t, num, date } = useI18n();
  const { backlog } = useSnapshot();
  const byId = new Map(backlog.map((b) => [b.id, b]));
  const stories = sprint.stories ?? [];
  const day = (ts?: string | null) => <span className="text-base">{date(ts) || t('common.notRecorded')}</span>;
  return (
    <div id={id} className="space-y-4">
      <SprintGoal id={`${id}-goal`} goal={sprint.goal} achieved={sprint.goalAchieved} />
      <div id={`${id}-stats`} className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat id={`${id}-stat-stories`} label={t('sprint.storyCount')} value={num(stories.length)} />
        <Stat id={`${id}-stat-points`} label={t('sprint.plannedPoints')} value={num(sprint.plannedPoints, 1)} />
        <Stat id={`${id}-stat-start`} label={t('sprint.startDate')} value={day(sprint.startedAt)} />
        <Stat id={`${id}-stat-deadline`} label={t('sprint.deadline')} value={day(sprint.deadline)} />
      </div>
      {stories.length ? (
        <ol id={`${id}-stories`} className="divide-y rounded-lg border bg-card">
          {stories.map((s) => {
            const item = byId.get(s);
            return (
              <li key={s} id={`${id}-story-${s}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm">
                <StoryLink linkId={`${id}-story-${s}-link`} id={s} />
                <span className="min-w-0 flex-1 break-words">{item?.title ?? <span className="text-muted-foreground">{t('sprint.deleted')}</span>}</span>
                {item?.points != null && <span className="text-xs tabular-nums text-muted-foreground">{t('common.points', { count: item.points })}</span>}
                {item && <StoryStatusBadge status={item.status} />}
              </li>
            );
          })}
        </ol>
      ) : <Empty id={`${id}-empty`} title={t('sprint.noStories')} />}
    </div>
  );
}
