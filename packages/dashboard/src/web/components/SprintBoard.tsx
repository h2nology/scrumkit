import { Link } from 'react-router-dom';
import { STEP_ICON, StoryLink } from '@/components/bits';
import { Badge } from '@/components/ui/badge';
import { useI18n, type MessageKey } from '@/i18n';
import { domId } from '@/lib/ids';
import { useSnapshot } from '@/lib/store';
import type { BacklogItem, Snapshot, Sprint, StepStatus } from '@/lib/types';
import { cn } from '@/lib/utils';

const STORY_STEPS = ['mockup', 'design', 'iac', 'tdd', 'code-review', 'ui-review'];
const UI_STEPS = ['mockup', 'ui-review'];
const COLUMNS: { key: string; label: MessageKey; tone: string }[] = [
  { key: 'planned', label: 'sprint.columnTodo', tone: 'bg-muted-foreground/40' },
  { key: 'in_progress', label: 'sprint.columnInProgress', tone: 'bg-warning' },
  { key: 'done', label: 'sprint.columnDone', tone: 'bg-success' },
];

/**
 * The status of each step of a Story, in order. Only the current step is recorded (`item.step`), so the
 * steps before it count as done. A Story in progress without a step has either just been started (the
 * agent is on it) or has finished implementation and waits for acceptance.
 */
function storySteps(item: BacklogItem | undefined, column: string, active: boolean): { step: string; status: StepStatus }[] {
  const current = column === 'in_progress' ? STORY_STEPS.indexOf(item?.step ?? '') : -1;
  const allDone = column === 'done' || (column === 'in_progress' && current < 0 && !active);
  return STORY_STEPS.map((step, i) => {
    // Mockup and UI review only apply to a Story with a UI.
    if (item?.hasUi === false && UI_STEPS.includes(step)) return { step, status: 'skipped' };
    if (allDone || (current >= 0 && i < current)) return { step, status: 'done' };
    return { step, status: i === current ? 'in_progress' : 'pending' };
  });
}

function Card({ item, id, column, active, pendingCount }: { item?: BacklogItem; id: string; column: string; active: boolean; pendingCount: number }) {
  const { t, tx } = useI18n();
  const steps = storySteps(item, column, active);
  const note = column !== 'in_progress' || item?.step ? null : active ? t('sprint.justStarted') : t('sprint.awaitingAcceptance');
  return (
    <Link id={domId('sprint-card', id)} to={`/stories/${id}`} className={cn('block rounded-lg border bg-card p-3 shadow-xs transition-colors hover:border-input', active && 'border-primary ring-1 ring-primary/40')}>
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <StoryLink linkId={domId('sprint-card-link', id)} id={id} />
        <span className="flex items-center gap-1.5">
          {pendingCount > 0 && <Badge id={domId('sprint-card-approvals', id)} variant="warning">{t('sprint.awaitingApproval', { count: pendingCount })}</Badge>}
          {item?.points != null && <span className="whitespace-nowrap text-xs tabular-nums text-muted-foreground">{t('common.points', { count: item.points })}</span>}
        </span>
      </div>
      <div id={domId('sprint-card-title', id)} className="mt-1.5 break-words text-sm font-medium leading-snug">{item?.title ?? t('sprint.deleted')}</div>
      {item && (
        <ol id={domId('sprint-card-steps', id)} className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1 border-t pt-2.5" aria-label={t('sprint.stepsAria', { story: id })}>
          {steps.map(({ step, status }) => {
            const m = STEP_ICON[status];
            return (
              <li key={step} id={domId('sprint-card-step', id, step)} data-status={status} aria-current={status === 'in_progress' ? 'step' : undefined} title={tx('stepStatus', status)}
                className={cn('flex min-w-0 items-center gap-1.5 text-xs', status === 'in_progress' ? 'font-semibold text-foreground' : status === 'done' ? 'text-foreground' : 'text-muted-foreground', status === 'skipped' && 'line-through')}>
                <m.icon className={cn('size-3.5 shrink-0', m.cls)} aria-hidden />
                <span className="truncate">{tx('storyStep', step)}</span>
                <span className="sr-only">{tx('stepStatus', status)}</span>
              </li>
            );
          })}
        </ol>
      )}
      {(note || active) && (
        <div id={domId('sprint-card-note', id)} className="mt-2 text-xs text-muted-foreground">
          {note}
          {active && <span className={cn('text-primary', note && 'ml-1.5')}>{note ? '· ' : ''}{t('sprint.agentWorking')}</span>}
        </div>
      )}
    </Link>
  );
}

/** Where each Story of a Sprint stands, and the points planned and done. */
export function sprintProgress(s: Snapshot, sprint: Sprint) {
  const byId = new Map(s.backlog.map((i) => [i.id, i]));
  const ids = sprint.stories ?? [];
  const closed = ['done', 'aborted'].includes(sprint.status ?? '');
  // Unfinished Stories of a closed Sprint are back in the Backlog; their status no longer belongs to this Sprint.
  const statusOf = (id: string) => {
    const item = byId.get(id);
    if (!item) return 'planned';
    if (closed) return item.status === 'done' && item.sprint === sprint.number ? 'done' : 'planned';
    return ['planned', 'in_progress', 'done'].includes(item.status) ? item.status : 'planned';
  };
  const points = (list: string[]) => list.reduce((n, id) => n + (byId.get(id)?.points ?? 0), 0);
  return { byId, ids, closed, statusOf, plannedPoints: sprint.plannedPoints ?? points(ids), donePoints: points(ids.filter((id) => statusOf(id) === 'done')) };
}

/** The Stories of a Sprint grouped by status, one group below the other. Ids start with `sprint-`: `sprint-board`, `sprint-column-<status>`, `sprint-card-<story id>`. */
export function SprintBoard({ sprint }: { sprint: Sprint }) {
  const s = useSnapshot();
  const { t } = useI18n();
  const { byId, ids, closed, statusOf } = sprintProgress(s, sprint);
  const isCurrent = sprint.number === (s.state?.sprint ?? null);
  return (
    <div id="sprint-board" className="flex flex-col gap-3">
      {COLUMNS.map((c) => {
        const list = ids.filter((id) => statusOf(id) === c.key);
        const columnId = domId('sprint-column', c.key);
        const label = closed && c.key === 'planned' ? t('sprint.columnNotDone') : t(c.label);
        return (
          <section key={c.key} id={columnId} className="min-w-0 rounded-lg bg-muted/50 p-2.5" aria-label={label}>
            <h2 id={`${columnId}-heading`} className="mb-2 flex items-center gap-2 px-1 text-xs font-semibold">
              <span className={cn('size-2 shrink-0 rounded-full', c.tone)} aria-hidden />
              <span className="min-w-0">{label}</span>
              <span id={`${columnId}-count`} className="font-normal text-muted-foreground">{list.length}</span>
            </h2>
            <div id={`${columnId}-cards`} className="space-y-2">
              {list.map((id) => (
                <Card key={id} id={id} item={byId.get(id)} column={c.key} active={isCurrent && s.state?.story === id}
                  pendingCount={s.approvals.filter((a) => a.status === 'pending' && a.context?.story === id).length} />
              ))}
              {!list.length && <p id={`${columnId}-empty`} className="rounded-md border border-dashed px-3 py-2 text-center text-xs text-muted-foreground">{t('sprint.noStories')}</p>}
            </div>
          </section>
        );
      })}
    </div>
  );
}
