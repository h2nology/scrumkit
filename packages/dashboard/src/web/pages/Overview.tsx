import { CalendarDays, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, Circle, CircleDot, GitBranch, KanbanSquare, Target } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Empty, PageHeader, STEP_ICON, Stat } from '@/components/bits';
import { SprintBoard, sprintProgress } from '@/components/SprintBoard';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useI18n } from '@/i18n';
import { domId } from '@/lib/ids';
import { useSnapshot } from '@/lib/store';
import type { Status, StepStatus } from '@/lib/types';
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

        {st.setup?.some((x) => x.status !== 'done') ? (
          <Card id="overview-setup">
            <CardHeader id="overview-setup-header">
              <CardTitle id="overview-setup-title" className="flex flex-wrap items-baseline gap-2">
                {t('overview.setupTitle')}
                <span id="overview-setup-progress" className="text-xs font-normal tabular-nums text-muted-foreground">{t('overview.setupProgress', { done: st.setup.filter((x) => x.status === 'done').length, total: st.setup.length })}</span>
              </CardTitle>
              <CardDescription id="overview-setup-hint">{t('overview.setupHint')}</CardDescription>
            </CardHeader>
            <CardContent>
              <SetupStories stories={st.setup} />
            </CardContent>
          </Card>
        ) : null}
      </div>
    </div>
  );
}

/** The setup Stories with where each one stands: done, in a Sprint, or waiting in the Backlog. */
function SetupStories({ stories }: { stories: NonNullable<Status['setup']> }) {
  const { t, tx } = useI18n();
  return (
    <ol id="overview-setup-stories" className="grid gap-1.5">
      {stories.map((x) => {
        const status: StepStatus = x.status === 'done' ? 'done' : x.status === 'in_progress' ? 'in_progress' : 'pending';
        const m = STEP_ICON[status];
        return (
          <li key={x.id} id={domId('overview-setup-story', x.id)} data-status={x.status} className={cn('flex items-center gap-2.5 rounded-md border px-3 py-2', status === 'in_progress' && 'border-warning/50 bg-warning-soft/40')}>
            <m.icon className={cn('size-4 shrink-0', m.cls)} aria-hidden />
            <Link id={domId('overview-setup-story-link', x.id)} to={`/stories/${x.id}`} className="min-w-0 flex-1 text-sm hover:underline">
              <span className="mr-2 font-mono text-xs text-muted-foreground">{x.id}</span>{x.title}
            </Link>
            {x.status === 'in_progress' && x.step && <span className="shrink-0 whitespace-nowrap text-xs font-medium">{tx('storyStep', x.step)}</span>}
            <span className="shrink-0 whitespace-nowrap text-xs text-muted-foreground">
              {x.status === 'done' ? tx('storyStatus', 'done') : x.sprint != null ? t('common.sprintN', { n: x.sprint }) : t('overview.setupInBacklog')}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
