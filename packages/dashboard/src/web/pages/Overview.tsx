import { CalendarDays, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, Circle, CircleDot, Clock, GitBranch, KanbanSquare, Target } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Empty, PageHeader, STEP_ICON, Stat } from '@/components/bits';
import { SprintBoard, sprintProgress } from '@/components/SprintBoard';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useI18n } from '@/i18n';
import { domId } from '@/lib/ids';
import { useSnapshot } from '@/lib/store';
import type { Status } from '@/lib/types';
import { cn } from '@/lib/utils';

const SPRINT_STEPS = ['planning', 'implement', 'acceptance', 'retrospective'];

export function Overview() {
  const s = useSnapshot();
  const { t, tx, ago, date, num } = useI18n();
  const { number } = useParams();
  const navigate = useNavigate();
  const st = s.status;
  if (!st) return <Empty id="overview-status-failed" title={t('overview.statusFailedTitle')} hint={t('overview.statusFailedHint')} />;
  const b = st.backlog;
  // The Sprint shown is the one in the address (/sprint/2), otherwise the running one, otherwise the latest.
  const currentNo = s.state?.sprint ?? null;
  const wanted = number ? Number(number) : (currentNo ?? s.sprints[s.sprints.length - 1]?.number);
  const sprint = s.sprints.find((x) => x.number === wanted);
  const at = sprint ? s.sprints.indexOf(sprint) : -1;
  const older = at > 0 ? s.sprints[at - 1] : undefined;
  const newer = at >= 0 ? s.sprints[at + 1] : undefined;
  const isCurrent = sprint != null && sprint.number === currentNo;
  const progress = sprint ? sprintProgress(s, sprint) : null;
  // Until the Sprint has ended, its end date is the deadline decided in Sprint Planning.
  const sprintEnd = sprint?.endedAt ?? sprint?.deadline;
  const lastVelocity = st.velocity?.length ? st.velocity[st.velocity.length - 1] : null;
  const lastEvent = s.events[s.events.length - 1];
  // Each Story is worked on in its own branch; a Sprint from before that had one branch of its own.
  const branch = sprint?.branch ?? (isCurrent && s.state?.story ? `story/${s.state.story}` : undefined);

  return (
    <div id="overview-page">
      <PageHeader id="overview-header" title={t('nav.overview')} description={lastEvent?.ts ? t('overview.lastActivity', { time: ago(lastEvent.ts) }) : t('overview.description')} />

      <div id="overview-main" className="min-w-0 space-y-4">
        <div id="overview-stats" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat id="overview-stat-backlog" label={t('overview.statBacklog')} value={num(b?.total ?? 0)} sub={t('overview.statBacklogSub', { draft: b?.draft ?? 0, ready: b?.ready ?? 0 })} />
          <Stat id="overview-stat-in-progress" label={t('overview.statInProgress')} value={num((b?.inProgress ?? 0) + (b?.planned ?? 0))} sub={t('overview.statInProgressSub', { planned: b?.planned ?? 0, inProgress: b?.inProgress ?? 0 })} />
          <Stat id="overview-stat-done" label={t('overview.statDone')} value={num(b?.done ?? 0)} sub={b?.total ? `${Math.round(((b.done ?? 0) / b.total) * 100)}%` : undefined} />
          <Stat id="overview-stat-velocity" label={t('overview.statVelocity')} value={num(lastVelocity?.velocity, 1)} sub={lastVelocity ? t('common.sprintN', { n: lastVelocity.sprint }) : t('overview.statVelocityNone')} />
        </div>

        {st.deployment && (
          <div id="overview-deployment" className="flex items-start gap-2.5 rounded-lg border bg-card px-4 py-3 text-sm">
            <Clock className="mt-0.5 size-4 shrink-0 text-info" aria-hidden />
            <div className="min-w-0">
              <p id="overview-deployment-title" className="font-medium">{t('overview.deploymentDeferred')}</p>
              <p id="overview-deployment-hint" className="mt-0.5 text-xs text-muted-foreground">
                {t('overview.deploymentDeferredHint', { story: st.deployment.story, tasks: st.deployment.tasks.map((k) => tx('sprint0Task', k.task, k.label)).join(' / ') })}
              </p>
              <Link id="overview-deployment-link" to={`/stories/${st.deployment.story}`} className="mt-1 inline-block text-xs font-medium text-info hover:underline">{st.deployment.story} {st.deployment.title}</Link>
            </div>
          </div>
        )}

        {number && !sprint && <Empty id="overview-sprint-not-found" icon={KanbanSquare} title={t('sprint.notFound', { n: number })} hint={<Link id="overview-sprint-not-found-link" to="/" className="text-info hover:underline">{t('nav.overview')}</Link>} />}

        {sprint && progress && (
          <Card id="overview-sprint">
            <CardHeader id="overview-sprint-header" className="flex-row flex-wrap items-start justify-between gap-2 space-y-0">
              <div className="min-w-0">
                <CardTitle id="overview-sprint-title" className="flex flex-wrap items-center gap-2">
                  {t('common.sprintN', { n: sprint.number })}
                  <Badge id="overview-sprint-status" variant={progress.closed ? 'secondary' : 'info'}>{tx('sprintStatus', sprint.status)}</Badge>
                  {progress.closed && sprint.goalAchieved != null && <Badge id="overview-sprint-goal-badge" variant={sprint.goalAchieved ? 'success' : 'danger'}>{sprint.goalAchieved ? t('reports.goalAchieved') : t('reports.goalNotAchieved')}</Badge>}
                </CardTitle>
                <CardDescription id="overview-sprint-goal" className="mt-1 flex items-start gap-1.5 text-foreground/80"><Target className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden /> {sprint.goal ?? t('common.notRecorded')}</CardDescription>
                <dl id="overview-sprint-dates" className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  <div className="flex items-center gap-1.5">
                    <CalendarDays className="size-3.5 shrink-0" aria-hidden />
                    <dt>{t('sprint.startDate')}</dt>
                    <dd id="overview-sprint-start" className="font-medium text-foreground"><time dateTime={sprint.startedAt ?? undefined}>{date(sprint.startedAt) || t('common.notRecorded')}</time></dd>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <dt>{t('sprint.endDate')}</dt>
                    <dd id="overview-sprint-end" className="font-medium text-foreground">{sprintEnd ? <time dateTime={sprintEnd}>{date(sprintEnd)}</time> : t('common.notRecorded')}</dd>
                  </div>
                  {branch && <div id="overview-sprint-branch" className="flex items-center gap-1 font-mono"><GitBranch className="size-3" aria-hidden />{branch}</div>}
                  {sprint.report && <Link id="overview-sprint-report-link" className="font-medium text-info hover:underline" to={`/reports/${sprint.number}`}>{t('sprint.report')}</Link>}
                </dl>
              </div>
              {s.sprints.length > 1 && (
                // A menu with a step to either side, so that it stays the same size with a hundred Sprints.
                <nav id="overview-sprint-selector" className="flex items-center gap-1" aria-label={t('sprint.select')}>
                  <Button id="overview-sprint-prev" variant="outline" size="icon" className="size-8" disabled={!older} aria-label={t('sprint.previous')} title={t('sprint.previous')} onClick={() => older && navigate(`/sprint/${older.number}`)}>
                    <ChevronLeft />
                  </Button>
                  {/* The browser's own arrow sits against the edge, so the menu draws its own. */}
                  <span className="relative flex items-center">
                    <select id="overview-sprint-select" aria-label={t('sprint.select')} value={sprint.number} onChange={(e) => navigate(`/sprint/${e.target.value}`)}
                      className="h-8 cursor-pointer appearance-none rounded-md border bg-card pl-2.5 pr-8 text-xs font-medium text-foreground transition-colors duration-150 hover:bg-accent">
                      {[...s.sprints].reverse().map((x) => (
                        <option key={x.number} value={x.number}>{t('common.sprintN', { n: x.number })} · {tx('sprintStatus', x.status)}</option>
                      ))}
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-2.5 size-3.5 text-muted-foreground" aria-hidden />
                  </span>
                  <Button id="overview-sprint-next" variant="outline" size="icon" className="size-8" disabled={!newer} aria-label={t('sprint.next')} title={t('sprint.next')} onClick={() => newer && navigate(`/sprint/${newer.number}`)}>
                    <ChevronRight />
                  </Button>
                </nav>
              )}
            </CardHeader>
            <CardContent className="space-y-3">
              {isCurrent && (
                <ol id="overview-sprint-steps" className="flex flex-wrap gap-1.5" aria-label={t('overview.sprintStepsAria')}>
                  {SPRINT_STEPS.map((x, i) => {
                    const cur = SPRINT_STEPS.indexOf(s.state?.sprintStep ?? '');
                    return (
                      <li key={x} id={`overview-sprint-step-${x}`} aria-current={i === cur ? 'step' : undefined}
                        className={cn('flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs', i === cur ? 'border-primary bg-primary/10 font-semibold text-foreground' : i < cur ? 'text-foreground' : 'text-muted-foreground')}>
                        {i < cur ? <CheckCircle2 className="size-3 text-success" aria-hidden /> : i === cur ? <CircleDot className="size-3 text-primary" aria-hidden /> : <Circle className="size-3 opacity-50" aria-hidden />}
                        {tx('sprintStep', x)}
                      </li>
                    );
                  })}
                </ol>
              )}
              <div id="overview-sprint-points">
                <div className="mb-1 flex justify-between text-xs text-muted-foreground">
                  <span>{t('overview.pointsDone')}</span>
                  <span className="tabular-nums">
                    <span id="overview-sprint-points-value">{num(progress.donePoints, 1)} / {num(progress.plannedPoints, 1)}</span>
                    {progress.closed && <span id="overview-sprint-velocity" className="ml-3">{t('sprint.velocity')} {num(sprint.velocity, 1)}</span>}
                  </span>
                </div>
                <div id="overview-sprint-progress" className="h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={progress.donePoints} aria-valuemin={0} aria-valuemax={progress.plannedPoints} aria-label={t('overview.pointsDone')}>
                  <div className="h-full rounded-full bg-success" style={{ width: `${progress.plannedPoints ? Math.min(100, (progress.donePoints / progress.plannedPoints) * 100) : 0}%` }} />
                </div>
              </div>
              <SprintBoard sprint={sprint} />
            </CardContent>
          </Card>
        )}

        {st.phase === 'sprint0' || !s.sprints.length ? (
          <Card id="overview-sprint0">
            <CardHeader id="overview-sprint0-header">
              <CardTitle id="overview-sprint0-title">{t('overview.sprint0Title')}</CardTitle>
              <CardDescription id="overview-sprint0-progress">{t('overview.sprint0Progress', { done: st.sprint0?.filter((x) => ['done', 'skipped'].includes(x.status)).length ?? 0, total: st.sprint0?.length ?? 0 })}</CardDescription>
            </CardHeader>
            <CardContent>
              <Sprint0Steps steps={st.sprint0 ?? []} />
            </CardContent>
          </Card>
        ) : null}
      </div>
    </div>
  );
}

/** The steps of Sprint 0 with the tasks inside them. The tasks of a finished step are folded away until the user opens them. */
function Sprint0Steps({ steps }: { steps: NonNullable<Status['sprint0']> }) {
  const { t, tx } = useI18n();
  // Only what the user has toggled; every other step follows its status.
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  return (
    <ol id="overview-sprint0-steps" className="grid gap-1.5">
      {steps.map((x, i) => {
        const m = STEP_ICON[x.status] ?? STEP_ICON.pending;
        const tasks = x.tasks ?? [];
        const finished = ['done', 'skipped'].includes(x.status);
        const open = toggled[x.step] ?? !finished;
        const listId = domId('overview-sprint0-tasks', x.step);
        const row = (
          <>
            <m.icon className={cn('size-4 shrink-0', m.cls)} aria-hidden />
            {/* The step name is localized by its key; the server's English label is the fallback for unknown steps. */}
            <span className={cn('min-w-0 flex-1 text-sm', x.status === 'skipped' && 'text-muted-foreground line-through')}>{i + 1}. {tx('sprint0Step', x.step, x.label)}</span>
            {tasks.length > 0 && (
              <span id={domId('overview-sprint0-step-progress', x.step)} className="shrink-0 whitespace-nowrap text-xs tabular-nums text-muted-foreground">
                {t('overview.sprint0Progress', { done: tasks.filter((k) => ['done', 'skipped'].includes(k.status)).length, total: tasks.length })}
              </span>
            )}
            <span className="shrink-0 whitespace-nowrap text-xs text-muted-foreground">{tx('stepStatus', x.status)}</span>
            {/* An empty space of the same width keeps the statuses of all steps in one column. */}
            {tasks.length > 0 ? <ChevronDown className={cn('size-4 shrink-0 text-muted-foreground transition-transform duration-150', !open && '-rotate-90')} aria-hidden /> : <span className="size-4 shrink-0" aria-hidden />}
          </>
        );
        return (
          <li key={x.step} id={domId('overview-sprint0-step', x.step)} className={cn('rounded-md border', x.status === 'in_progress' && 'border-warning/50 bg-warning-soft/40')}>
            {tasks.length > 0 ? (
              <button type="button" id={domId('overview-sprint0-step-toggle', x.step)} aria-expanded={open} aria-controls={listId} onClick={() => setToggled((v) => ({ ...v, [x.step]: !open }))}
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-md px-3 py-2 text-left transition-colors duration-150 hover:bg-accent/50">
                {row}
              </button>
            ) : (
              <div className="flex items-center gap-2.5 px-3 py-2">{row}</div>
            )}
            {tasks.length > 0 && (
              <ol id={listId} hidden={!open} className={cn('mb-2 ml-5 mr-9 gap-1.5 border-l pl-4', open && 'grid')}>
                {tasks.map((k) => {
                  const km = STEP_ICON[k.status] ?? STEP_ICON.pending;
                  return (
                    <li key={k.task} id={domId('overview-sprint0-task', x.step, k.task)} aria-current={k.status === 'in_progress' ? 'step' : undefined} className="flex items-center gap-2 text-xs">
                      <km.icon className={cn('size-3.5 shrink-0', km.cls)} aria-hidden />
                      <span className={cn('min-w-0 flex-1', k.status === 'in_progress' && 'font-semibold', k.status === 'skipped' && 'text-muted-foreground line-through')}>{tx('sprint0Task', k.task, k.label)}</span>
                      <span className="shrink-0 whitespace-nowrap text-muted-foreground">{tx('stepStatus', k.status)}</span>
                    </li>
                  );
                })}
              </ol>
            )}
          </li>
        );
      })}
    </ol>
  );
}
