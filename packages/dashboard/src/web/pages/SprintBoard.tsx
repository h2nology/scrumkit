import { GitBranch, KanbanSquare, Target } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { Empty, PageHeader, StoryLink } from '@/components/bits';
import { Badge } from '@/components/ui/badge';
import { useI18n, type MessageKey } from '@/i18n';
import { domId } from '@/lib/ids';
import { useSnapshot } from '@/lib/store';
import type { BacklogItem } from '@/lib/types';
import { cn } from '@/lib/utils';

const STORY_STEPS = ['mockup', 'design', 'iac', 'tdd', 'code-review', 'ui-review'];
const COLUMNS: { key: string; label: MessageKey; tone: string }[] = [
  { key: 'planned', label: 'sprint.columnTodo', tone: 'bg-muted-foreground/40' },
  { key: 'in_progress', label: 'sprint.columnInProgress', tone: 'bg-warning' },
  { key: 'done', label: 'sprint.columnDone', tone: 'bg-success' },
];

function Card({ item, id, active, pendingCount }: { item?: BacklogItem; id: string; active: boolean; pendingCount: number }) {
  const { t, tx, rich } = useI18n();
  const stepIdx = STORY_STEPS.indexOf(item?.step ?? '');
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
      {item?.status === 'in_progress' && (
        <div className="mt-2.5">
          <div className="flex gap-0.5" aria-hidden>
            {STORY_STEPS.map((s, i) => <span key={s} className={cn('h-1 flex-1 rounded-full', i < stepIdx ? 'bg-success' : i === stepIdx ? 'bg-warning' : 'bg-muted')} />)}
          </div>
          <div id={domId('sprint-card-step', id)} className="mt-1.5 text-xs text-muted-foreground">
            {rich('sprint.currentStepIs', { step: <span className="font-medium text-foreground">{item.step ? tx('storyStep', item.step) : t('sprint.justStarted')}</span> })}
            {active && <span className="ml-1.5 text-primary">· {t('sprint.agentWorking')}</span>}
          </div>
        </div>
      )}
    </Link>
  );
}

export function SprintBoard() {
  const s = useSnapshot();
  const { t, tx, time, num } = useI18n();
  const { number } = useParams();
  const currentNo = s.state?.sprint ?? null;
  const wanted = number ? Number(number) : (currentNo ?? s.sprints[s.sprints.length - 1]?.number);
  const sprint = s.sprints.find((x) => x.number === wanted);

  if (!s.sprints.length || !sprint) {
    return (
      <div id="sprint-page">
        <PageHeader id="sprint-header" title={t('nav.sprint')} />
        <Empty id="sprint-empty" icon={KanbanSquare} title={s.sprints.length ? t('sprint.notFound', { n: number ?? '' }) : t('sprint.emptyTitle')} hint={t('sprint.emptyHint')} />
      </div>
    );
  }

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
  const total = ids.reduce((n, id) => n + (byId.get(id)?.points ?? 0), 0);
  const donePts = ids.filter((id) => statusOf(id) === 'done').reduce((n, id) => n + (byId.get(id)?.points ?? 0), 0);
  const isCurrent = sprint.number === currentNo;
  const description = [
    tx('sprintStatus', sprint.status),
    sprint.startedAt ? t('sprint.startedAt', { time: time(sprint.startedAt) }) : '',
    sprint.endedAt ? t('sprint.endedAt', { time: time(sprint.endedAt) }) : '',
  ].filter(Boolean).join(' · ');

  return (
    <div id="sprint-page">
      <PageHeader
        id="sprint-header"
        title={t('common.sprintN', { n: sprint.number })}
        description={description}
        actions={
          s.sprints.length > 1 ? (
            <nav id="sprint-selector" className="flex flex-wrap gap-1" aria-label={t('sprint.select')}>
              {s.sprints.map((x) => (
                <Link key={x.number} id={`sprint-select-${x.number}`} to={`/sprint/${x.number}`} aria-current={x.number === sprint.number ? 'page' : undefined}
                  className={cn('whitespace-nowrap rounded-md border px-2.5 py-1 text-xs font-medium', x.number === sprint.number ? 'border-primary bg-primary/10' : 'bg-card text-muted-foreground hover:text-foreground')}>
                  {t('common.sprintN', { n: x.number })}
                </Link>
              ))}
            </nav>
          ) : null
        }
      />
      <div id="sprint-summary" className="mb-4 grid gap-3 rounded-lg border bg-card p-4 md:grid-cols-[1fr_auto]">
        <div id="sprint-goal" className="min-w-0">
          <div className="mb-1 flex items-center gap-1.5 text-xs font-medium text-muted-foreground"><Target className="size-3.5 text-primary" aria-hidden /> {t('sprint.goal')}</div>
          <p id="sprint-goal-text" className="break-words text-sm font-medium">{sprint.goal ?? t('common.notRecorded')}</p>
          {closed && sprint.goalAchieved != null && <Badge id="sprint-goal-badge" className="mt-2" variant={sprint.goalAchieved ? 'success' : 'danger'}>{sprint.goalAchieved ? t('reports.goalAchieved') : t('reports.goalNotAchieved')}</Badge>}
        </div>
        <dl id="sprint-meta" className="flex flex-wrap items-start gap-x-6 gap-y-2 text-xs">
          <div><dt className="text-muted-foreground">{t('sprint.branch')}</dt><dd id="sprint-branch" className="mt-0.5 flex items-center gap-1 font-mono"><GitBranch className="size-3" aria-hidden />{sprint.branch ?? '—'}</dd></div>
          <div><dt className="text-muted-foreground">{t('sprint.points')}</dt><dd id="sprint-points" className="mt-0.5 text-sm font-semibold tabular-nums">{num(donePts, 1)} / {num(sprint.plannedPoints ?? total, 1)}</dd></div>
          {isCurrent && s.state?.sprintStep && <div><dt className="text-muted-foreground">{t('sprint.currentStep')}</dt><dd id="sprint-current-step" className="mt-0.5"><Badge variant="info">{tx('sprintStep', s.state.sprintStep)}</Badge></dd></div>}
          {closed && <div><dt className="text-muted-foreground">{t('sprint.velocity')}</dt><dd id="sprint-velocity" className="mt-0.5 text-sm font-semibold tabular-nums">{num(sprint.velocity, 1)}</dd></div>}
          {sprint.report && <div><dt className="text-muted-foreground">{t('sprint.report')}</dt><dd className="mt-0.5"><Link id="sprint-report-link" className="text-info hover:underline" to={`/reports/${sprint.number}`}>{t('common.view')}</Link></dd></div>}
        </dl>
      </div>
      <div id="sprint-board" className="grid gap-3 md:grid-cols-3">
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
                  <Card key={id} id={id} item={byId.get(id)} active={isCurrent && s.state?.story === id}
                    pendingCount={s.approvals.filter((a) => a.status === 'pending' && a.context?.story === id).length} />
                ))}
                {!list.length && <p id={`${columnId}-empty`} className="rounded-md border border-dashed px-3 py-5 text-center text-xs text-muted-foreground">{t('sprint.noStories')}</p>}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
