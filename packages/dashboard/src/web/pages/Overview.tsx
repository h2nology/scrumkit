import { ArrowRight, CheckCircle2, Circle, CircleDashed, CircleDot, Compass, GitBranch, MinusCircle, Target } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ApprovalStatusBadge, RiskBadge } from '@/components/ApprovalDetail';
import { Empty, PageHeader, Stat, StoryLink, StoryStatusBadge } from '@/components/bits';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useI18n } from '@/i18n';
import { describeEvent, describeNext, type EventContext } from '@/i18n/describe';
import { domId } from '@/lib/ids';
import { useSnapshot } from '@/lib/store';
import type { ScrumEvent, StepStatus } from '@/lib/types';
import { cn } from '@/lib/utils';

const STEP_ICON: Record<StepStatus, { icon: typeof Circle; cls: string }> = {
  pending: { icon: Circle, cls: 'text-muted-foreground/50' },
  in_progress: { icon: CircleDot, cls: 'text-warning' },
  done: { icon: CheckCircle2, cls: 'text-success' },
  skipped: { icon: MinusCircle, cls: 'text-muted-foreground' },
};

const PHASES = ['sprint0', 'refinement', 'sprint'] as const;
const SPRINT_STEPS = ['planning', 'implement', 'acceptance', 'retrospective'];

function eventTone(type = '') {
  if (type.includes('rejected') || type.includes('aborted') || type.includes('reopened')) return 'bg-destructive';
  if (type.includes('requested')) return 'bg-warning';
  if (type.includes('approved') || type.includes('closed') || type.includes('checked')) return 'bg-success';
  return 'bg-muted-foreground/40';
}

/** An event row is `<id>-event-<n>`, where n is the position of the event in the log (0 is the oldest), so it stays the same as new events arrive. */
export function ActivityFeed({ id, events, context, limit = 40 }: { id: string; events: ScrumEvent[]; context?: EventContext; limit?: number }) {
  const i18n = useI18n();
  const { t, time } = i18n;
  const list = [...events].reverse().slice(0, limit);
  if (!list.length) return <Empty id={`${id}-empty`} icon={CircleDashed} title={t('overview.activityEmptyTitle')} hint={t('overview.activityEmptyHint')} className="border-0 py-6" />;
  return (
    <ol id={id} className="space-y-0" aria-live="polite">
      {list.map((e, i) => {
        const eventId = `${id}-event-${events.length - 1 - i}`;
        return (
        <li key={`${e.ts}-${i}`} id={eventId} className="relative flex gap-3 pb-3 last:pb-0">
          {i < list.length - 1 && <span className="absolute left-[4.5px] top-3 h-full w-px bg-border" aria-hidden />}
          <span className={cn('relative mt-1.5 size-2.5 shrink-0 rounded-full ring-2 ring-card', eventTone(e.type))} aria-hidden />
          <div className="min-w-0 flex-1">
            <p id={`${eventId}-text`} className="break-words text-[13px] leading-snug">{describeEvent(e, i18n, context)}</p>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-muted-foreground">
              <time id={`${eventId}-time`} dateTime={e.ts ?? undefined} title={e.ts ?? ''}>{time(e.ts)}</time>
              {e.story && <StoryLink linkId={`${eventId}-story`} id={e.story} className="text-[11px]" />}
              {e.approval && <Link id={`${eventId}-approval`} to={`/approvals/${e.approval}`} className="font-mono text-info hover:underline">{e.approval}</Link>}
            </p>
          </div>
        </li>
        );
      })}
    </ol>
  );
}

export function Overview() {
  const s = useSnapshot();
  const i18n = useI18n();
  const { t, tx, rich, ago, num } = i18n;
  const st = s.status;
  if (!st) return <Empty id="overview-status-failed" title={t('overview.statusFailedTitle')} hint={t('overview.statusFailedHint')} />;
  const pending = s.approvals.filter((a) => a.status === 'pending');
  const b = st.backlog;
  const sprint = st.sprint;
  const donePoints = sprint?.stories.filter((x) => x.status === 'done').reduce((n, x) => n + (x.points ?? 0), 0) ?? 0;
  const totalPoints = sprint?.stories.reduce((n, x) => n + (x.points ?? 0), 0) ?? 0;
  const lastVelocity = st.velocity?.length ? st.velocity[st.velocity.length - 1] : null;
  const lastEvent = s.events[s.events.length - 1];
  const command = (skill: string) => <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-foreground">/scrum:{skill}</code>;

  return (
    <div id="overview-page">
      <PageHeader id="overview-header" title={t('nav.overview')} description={lastEvent?.ts ? t('overview.lastActivity', { time: ago(lastEvent.ts) }) : t('overview.description')} />

      <ol id="overview-phases" className="mb-4 grid gap-2 sm:grid-cols-3" aria-label={t('overview.phasesAria')}>
        {PHASES.map((p, i) => {
          const cur = PHASES.indexOf(st.phase ?? 'sprint0');
          const state = i < cur ? 'done' : i === cur ? 'current' : 'todo';
          return (
            <li key={p} id={`overview-phase-${p}`} aria-current={state === 'current' ? 'step' : undefined}
              className={cn('flex items-center gap-2.5 rounded-lg border px-3 py-2.5', state === 'current' ? 'border-primary bg-primary/8' : 'bg-card')}>
              {state === 'done' ? <CheckCircle2 className="size-4 shrink-0 text-success" aria-hidden /> : state === 'current' ? <CircleDot className="size-4 shrink-0 text-primary" aria-hidden /> : <Circle className="size-4 shrink-0 text-muted-foreground/50" aria-hidden />}
              <span className={cn('min-w-0 text-sm font-medium', state === 'todo' && 'text-muted-foreground')}>{t(`phase.${p}`)}</span>
              {state === 'current' && <Badge className="ml-auto">{t('overview.currentPhase')}</Badge>}
              {p === 'sprint' && state !== 'current' && lastVelocity && <span className="ml-auto text-right text-xs text-muted-foreground">{t('overview.sprintsDone', { count: st.velocity?.length ?? 0 })}</span>}
            </li>
          );
        })}
      </ol>

      <div id="overview-layout" className="grid gap-4 xl:grid-cols-3">
        <div id="overview-main" className="min-w-0 space-y-4 xl:col-span-2">
          <Card id="overview-next" className={cn(st.next?.waiting?.length && 'border-warning/50')}>
            <CardHeader id="overview-next-header" className="flex-row items-center gap-2 space-y-0">
              <Compass className="size-4 text-primary" aria-hidden />
              <CardTitle id="overview-next-title">{t('overview.nextTitle')}</CardTitle>
            </CardHeader>
            <CardContent>
              <p id="overview-next-text" className="break-words text-sm">{describeNext(st, i18n)}</p>
              <div id="overview-next-commands" className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                {st.next?.skill && command(st.next.skill)}
                {st.next?.alternative && <span>{rich('overview.nextOr', { command: command(st.next.alternative) })}</span>}
                {st.next?.waiting?.length ? <Link id="overview-next-review" to={`/approvals/${st.next.waiting[0]}`} className="inline-flex items-center gap-1 font-medium text-info hover:underline">{t('app.review')} <ArrowRight className="size-3" aria-hidden /></Link> : null}
              </div>
            </CardContent>
          </Card>

          {pending.length > 0 && (
            <Card id="overview-pending">
              <CardHeader id="overview-pending-header">
                <CardTitle id="overview-pending-title">{t('overview.pendingTitle', { count: pending.length })}</CardTitle>
                <CardDescription>{t('overview.pendingDescription')}</CardDescription>
              </CardHeader>
              <CardContent className="pt-0">
                <ul id="overview-pending-list" className="divide-y">
                  {pending.map((a) => (
                    <li key={a.id} id={domId('overview-pending-item', a.id)}>
                      <Link id={domId('overview-pending-link', a.id)} to={`/approvals/${a.id}`} className="-mx-2 flex items-center gap-3 rounded-md px-2 py-2 transition-colors hover:bg-accent/60">
                        <span className="shrink-0 font-mono text-xs text-muted-foreground">{a.id}</span>
                        <span className="min-w-0 flex-1 truncate text-sm font-medium">{a.title}</span>
                        {a.type === 'cloud-change' ? <RiskBadge risk={a.payload?.risk} /> : <Badge variant="outline" className="hidden sm:inline-flex">{tx('approvalType', a.type)}</Badge>}
                        <span className="hidden sm:inline"><ApprovalStatusBadge approval={a} /></span>
                        <ArrowRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                      </Link>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}

          {st.phase === 'sprint0' || !sprint ? (
            <Card id="overview-sprint0">
              <CardHeader id="overview-sprint0-header">
                <CardTitle id="overview-sprint0-title">{t('overview.sprint0Title')}</CardTitle>
                <CardDescription id="overview-sprint0-progress">{t('overview.sprint0Progress', { done: st.sprint0?.filter((x) => ['done', 'skipped'].includes(x.status)).length ?? 0, total: st.sprint0?.length ?? 0 })}</CardDescription>
              </CardHeader>
              <CardContent>
                <ol id="overview-sprint0-steps" className="grid gap-1.5 sm:grid-cols-2">
                  {(st.sprint0 ?? []).map((x, i) => {
                    const m = STEP_ICON[x.status] ?? STEP_ICON.pending;
                    return (
                      <li key={x.step} id={domId('overview-sprint0-step', x.step)} className={cn('flex items-center gap-2.5 rounded-md border px-3 py-2', x.status === 'in_progress' && 'border-warning/50 bg-warning-soft/40')}>
                        <m.icon className={cn('size-4 shrink-0', m.cls)} aria-hidden />
                        {/* The step name is localized by its key; the server's English label is the fallback for unknown steps. */}
                        <span className={cn('min-w-0 flex-1 text-sm', x.status === 'skipped' && 'text-muted-foreground line-through')}>{i + 1}. {tx('sprint0Step', x.step, x.label)}</span>
                        <span className="shrink-0 whitespace-nowrap text-xs text-muted-foreground">{tx('stepStatus', x.status)}</span>
                      </li>
                    );
                  })}
                </ol>
              </CardContent>
            </Card>
          ) : null}

          {sprint && (
            <Card id="overview-sprint">
              <CardHeader id="overview-sprint-header" className="flex-row flex-wrap items-start justify-between gap-2 space-y-0">
                <div className="min-w-0">
                  <CardTitle id="overview-sprint-title">{t('common.sprintN', { n: sprint.number })}</CardTitle>
                  <CardDescription id="overview-sprint-goal" className="mt-1 flex items-start gap-1.5 text-foreground/80"><Target className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden /> {sprint.goal}</CardDescription>
                </div>
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  {sprint.branch && <span id="overview-sprint-branch" className="flex items-center gap-1 font-mono"><GitBranch className="size-3" aria-hidden />{sprint.branch}</span>}
                  <Link id="overview-sprint-board-link" to="/sprint" className="font-medium text-info hover:underline">{t('common.board')}</Link>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <ol id="overview-sprint-steps" className="flex flex-wrap gap-1.5" aria-label={t('overview.sprintStepsAria')}>
                  {SPRINT_STEPS.map((x, i) => {
                    const cur = SPRINT_STEPS.indexOf(sprint.step ?? '');
                    return (
                      <li key={x} id={`overview-sprint-step-${x}`} aria-current={i === cur ? 'step' : undefined}
                        className={cn('flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs', i === cur ? 'border-primary bg-primary/10 font-semibold text-foreground' : i < cur ? 'text-foreground' : 'text-muted-foreground')}>
                        {i < cur ? <CheckCircle2 className="size-3 text-success" aria-hidden /> : i === cur ? <CircleDot className="size-3 text-primary" aria-hidden /> : <Circle className="size-3 opacity-50" aria-hidden />}
                        {tx('sprintStep', x)}
                      </li>
                    );
                  })}
                </ol>
                {sprint.story && (
                  <p id="overview-sprint-working-on" className="text-sm">
                    {rich(sprint.storyStep ? 'overview.workingOnStep' : 'overview.workingOn', {
                      story: <StoryLink linkId="overview-sprint-working-on-link" id={sprint.story} className="text-sm" />,
                      step: sprint.storyStep ? <Badge variant="warning">{tx('storyStep', sprint.storyStep)}</Badge> : null,
                    })}
                  </p>
                )}
                <div id="overview-sprint-points">
                  <div className="mb-1 flex justify-between text-xs text-muted-foreground"><span>{t('overview.pointsDone')}</span><span id="overview-sprint-points-value" className="tabular-nums">{num(donePoints, 1)} / {num(totalPoints, 1)}</span></div>
                  <div id="overview-sprint-progress" className="h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={donePoints} aria-valuemin={0} aria-valuemax={totalPoints} aria-label={t('overview.pointsDone')}>
                    <div className="h-full rounded-full bg-success" style={{ width: `${totalPoints ? (donePoints / totalPoints) * 100 : 0}%` }} />
                  </div>
                </div>
                <ul id="overview-sprint-stories" className="divide-y">
                  {sprint.stories.map((x) => (
                    <li key={x.id} id={domId('overview-sprint-story', x.id)} className="flex items-center gap-3 py-1.5">
                      <StoryLink linkId={domId('overview-sprint-story-link', x.id)} id={x.id} className="shrink-0" />
                      <span className="min-w-0 flex-1 truncate text-sm">{x.title}</span>
                      {x.step && <span className="hidden shrink-0 whitespace-nowrap text-xs text-muted-foreground sm:inline">{tx('storyStep', x.step)}</span>}
                      {x.points != null && <span className="shrink-0 whitespace-nowrap text-xs tabular-nums text-muted-foreground">{t('common.points', { count: x.points })}</span>}
                      <StoryStatusBadge status={x.status} />
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}

          <div id="overview-stats" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat id="overview-stat-backlog" label={t('overview.statBacklog')} value={num(b?.total ?? 0)} sub={t('overview.statBacklogSub', { draft: b?.draft ?? 0, ready: b?.ready ?? 0 })} />
            <Stat id="overview-stat-in-progress" label={t('overview.statInProgress')} value={num((b?.inProgress ?? 0) + (b?.planned ?? 0))} sub={t('overview.statInProgressSub', { planned: b?.planned ?? 0, inProgress: b?.inProgress ?? 0 })} />
            <Stat id="overview-stat-done" label={t('overview.statDone')} value={num(b?.done ?? 0)} sub={b?.total ? `${Math.round(((b.done ?? 0) / b.total) * 100)}%` : undefined} />
            <Stat id="overview-stat-velocity" label={t('overview.statVelocity')} value={num(lastVelocity?.velocity, 1)} sub={lastVelocity ? t('common.sprintN', { n: lastVelocity.sprint }) : t('overview.statVelocityNone')} />
          </div>
        </div>

        <Card id="overview-activity" className="min-w-0 xl:sticky xl:top-4 xl:max-h-[calc(100vh-2rem)] xl:self-start xl:overflow-hidden">
          <CardHeader id="overview-activity-header">
            <CardTitle id="overview-activity-title">{t('overview.activityTitle')}</CardTitle>
            <CardDescription>{t('overview.activityDescription')}</CardDescription>
          </CardHeader>
          <CardContent className="xl:max-h-[calc(100vh-8rem)] xl:overflow-y-auto">
            <ActivityFeed id="overview-activity-feed" events={s.events} context={s} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
