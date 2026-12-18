import { BarChart3, CheckCircle2, XCircle } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { FileView } from '@/components/Artifact';
import { Empty, PageHeader, Stat, StoryLink } from '@/components/bits';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useI18n } from '@/i18n';
import { domId } from '@/lib/ids';
import { useSnapshot, useStore } from '@/lib/store';
import type { Sprint } from '@/lib/types';
import { cn } from '@/lib/utils';
import { AcceptanceResult } from './Story';

const axis = { fontSize: 11, fill: 'var(--muted-foreground)' };
const tooltipStyle = {
  contentStyle: { background: 'var(--popover)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 12, color: 'var(--popover-foreground)' },
  labelStyle: { color: 'var(--popover-foreground)', fontWeight: 600 },
  itemStyle: { color: 'var(--popover-foreground)' },
};

/** Approximate rendered width of an 11px chart label: CJK characters are about twice as wide as Latin ones. */
const labelWidth = (text: string) => [...text].reduce((w, c) => w + (c.charCodeAt(0) > 0x2e80 ? 11 : 6.5), 0);

function Trends({ sprints, threshold }: { sprints: Sprint[]; threshold: number }) {
  const { t, num } = useI18n();
  const closed = sprints.filter((s) => s.status === 'done' || s.report);
  const nameOf = (s: Sprint) => t('common.sprintN', { n: s.number });
  const velocity = closed.map((s) => ({
    name: nameOf(s),
    planned: s.report?.points?.planned ?? s.plannedPoints ?? null,
    done: s.report?.points?.done ?? s.velocity ?? null,
  }));
  const coverage = closed.filter((s) => s.report?.tests?.lineCoverage != null).map((s) => ({ name: nameOf(s), coverage: s.report!.tests!.lineCoverage as number }));
  const minCov = Math.min(threshold, ...coverage.map((c) => c.coverage));
  const separator = t('common.listSeparator');
  const value = (v: number | null) => (v == null ? t('reports.ariaNoValue') : num(v, 1));
  const velocityAria = t('reports.velocityAria', {
    items: velocity.map((v) => t('reports.velocityAriaItem', { sprint: v.name, planned: value(v.planned), done: value(v.done) })).join(separator),
  });
  const coverageAria = t('reports.coverageAria', { items: coverage.map((c) => `${c.name} ${num(c.coverage, 1)}%`).join(separator), threshold });
  const thresholdLabel = t('reports.thresholdLabel', { threshold });
  return (
    <div id="reports-trends" className="grid gap-4 lg:grid-cols-2">
      <Card id="reports-velocity" className="min-w-0">
        <CardHeader id="reports-velocity-header"><CardTitle id="reports-velocity-title">{t('sprint.velocity')}</CardTitle><CardDescription id="reports-velocity-description">{t('reports.velocityDescription')}</CardDescription></CardHeader>
        <CardContent>
          {velocity.length ? (
            <div id="reports-velocity-chart" className="h-56" role="img" aria-label={velocityAria}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={velocity} barGap={2} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
                  <XAxis dataKey="name" tick={axis} tickLine={false} axisLine={{ stroke: 'var(--chart-grid)' }} />
                  <YAxis tick={axis} tickLine={false} axisLine={false} allowDecimals={false} />
                  <Tooltip cursor={{ fill: 'var(--muted)' }} {...tooltipStyle} />
                  <Legend itemSorter={null} iconType="square" iconSize={9} wrapperStyle={{ fontSize: 12 }} formatter={(v) => <span style={{ color: 'var(--foreground)' }}>{v}</span>} />
                  <Bar dataKey="planned" name={t('reports.planned')} fill="var(--series-muted)" radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
                  <Bar dataKey="done" name={t('reports.completed')} fill="var(--series-1)" radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : <p id="reports-velocity-empty" className="py-8 text-center text-xs text-muted-foreground">{t('reports.velocityEmpty')}</p>}
        </CardContent>
      </Card>
      <Card id="reports-coverage" className="min-w-0">
        <CardHeader id="reports-coverage-header"><CardTitle id="reports-coverage-title">{t('reports.coverageTitle')}</CardTitle><CardDescription id="reports-coverage-description">{t('reports.coverageDescription', { threshold })}</CardDescription></CardHeader>
        <CardContent>
          {coverage.length ? (
            <div id="reports-coverage-chart" className="h-56" role="img" aria-label={coverageAria}>
              <ResponsiveContainer width="100%" height="100%">
                {/* The right margin leaves room for the threshold label, whose length depends on the language. */}
                <LineChart data={coverage} margin={{ top: 8, right: Math.ceil(labelWidth(thresholdLabel)) + 14, left: -18, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
                  <XAxis dataKey="name" tick={axis} tickLine={false} axisLine={{ stroke: 'var(--chart-grid)' }} padding={{ left: 24, right: 24 }} />
                  <YAxis tick={axis} tickLine={false} axisLine={false} domain={[Math.max(0, Math.floor((minCov - 10) / 10) * 10), 100]} unit="%" />
                  <Tooltip {...tooltipStyle} formatter={(v) => [`${v}%`, t('reports.lineCoverage')]} />
                  <ReferenceLine y={threshold} stroke="var(--muted-foreground)" strokeDasharray="4 4" label={{ value: thresholdLabel, position: 'right', fontSize: 11, fill: 'var(--muted-foreground)' }} />
                  <Line type="linear" dataKey="coverage" name={t('reports.lineCoverage')} stroke="var(--series-1)" strokeWidth={2} dot={{ r: 4, fill: 'var(--series-1)', stroke: 'var(--card)', strokeWidth: 2 }} activeDot={{ r: 6 }} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : <p id="reports-coverage-empty" className="py-8 text-center text-xs text-muted-foreground">{t('reports.coverageEmpty')}</p>}
        </CardContent>
      </Card>
    </div>
  );
}

function ReportBody({ sprint, threshold }: { sprint: Sprint; threshold: number }) {
  const { fileMap } = useStore();
  const { t, num } = useI18n();
  const r = sprint.report;
  const cov = r?.tests?.lineCoverage;
  // DOM ids of this report's elements: `reports-sprint-<n>-<element>`.
  const id = domId('reports-sprint', sprint.number);
  const docs = [
    { key: 'code-review', label: t('storyStep.code-review'), empty: t('reports.codeReviewEmpty'), path: `${sprint.dir}/code-review.md` },
    { key: 'ui-review', label: t('storyStep.ui-review'), empty: t('reports.uiReviewEmpty'), path: `${sprint.dir}/ui-review.md` },
    { key: 'retrospective', label: t('sprintStep.retrospective'), empty: t('reports.retrospectiveEmpty'), path: `${sprint.dir}/retrospective.md` },
  ];
  const goalAchieved = r?.goalAchieved ?? sprint.goalAchieved;
  const label = 'text-muted-foreground';
  return (
    <div id={id} className="space-y-4">
      <div id={`${id}-goal`} className="flex flex-wrap items-center gap-3 rounded-lg border bg-card px-4 py-3">
        <div className="min-w-0 flex-1">
          <div className="text-xs text-muted-foreground">{t('sprint.goal')}</div>
          <div id={`${id}-goal-text`} className="break-words text-sm font-medium">{r?.goal ?? sprint.goal ?? t('common.notRecorded')}</div>
        </div>
        {goalAchieved != null && (
          <Badge id={`${id}-goal-badge`} variant={goalAchieved ? 'success' : 'danger'} className="px-2 py-1 text-sm">
            {goalAchieved ? <CheckCircle2 /> : <XCircle />}{goalAchieved ? t('reports.goalAchieved') : t('reports.goalNotAchieved')}
          </Badge>
        )}
        <Link id={`${id}-board-link`} to={`/sprint/${sprint.number}`} className="text-xs text-info hover:underline">{t('common.board')}</Link>
      </div>

      {r ? (
        <>
          <div id={`${id}-stats`} className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat id={`${id}-stories`} label={t('reports.storiesDone')} value={`${num(r.stories?.done)} / ${num(r.stories?.planned)}`}
              sub={r.stories?.carriedOver?.length ? <span className="flex flex-wrap items-center gap-1">{t('reports.carriedOver')} {r.stories.carriedOver.map((story) => <StoryLink key={story} linkId={domId(id, 'carried-over', story)} id={story} />)}</span> : t('reports.allDone')} />
            <Stat id={`${id}-points`} label={t('reports.pointsDone')} value={`${num(r.points?.done, 1)} / ${num(r.points?.planned, 1)}`} sub={t('reports.doneOverPlanned')} />
            <Stat id={`${id}-coverage`} label={t('reports.coverageTitle')} value={cov != null ? `${num(cov, 1)}%` : '—'} tone={cov == null ? undefined : cov >= threshold ? 'success' : 'danger'}
              sub={cov == null ? t('reports.noData') : cov >= threshold ? t('reports.aboveThreshold', { threshold }) : t('reports.belowThreshold', { threshold })} />
            <Stat id={`${id}-acceptance-failures`} label={t('reports.acceptanceFailures')} value={num(r.acceptanceFailures)} tone={r.acceptanceFailures ? 'warning' : undefined} sub={t('reports.acceptanceFailuresSub')} />
          </div>
          <div id={`${id}-details`} className="grid gap-4 lg:grid-cols-3">
            <Card id={`${id}-code`}>
              <CardHeader id={`${id}-code-header`}><CardTitle id={`${id}-code-title`}>{t('reports.codeTitle')}</CardTitle></CardHeader>
              <CardContent>
                <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-2 text-sm">
                  <dt className={label}>{t('reports.linesOfCode')}</dt><dd id={`${id}-code-lines`} className="text-right font-medium tabular-nums">{num(r.code?.linesOfCode)}</dd>
                  <dt className={label}>{t('reports.linesAdded')}</dt><dd id={`${id}-code-added`} className="text-right tabular-nums text-success">+{num(r.code?.linesAdded)}</dd>
                  <dt className={label}>{t('reports.linesDeleted')}</dt><dd id={`${id}-code-deleted`} className="text-right tabular-nums text-destructive">−{num(r.code?.linesDeleted)}</dd>
                  <dt className={label}>{t('reports.filesChanged')}</dt><dd id={`${id}-code-files`} className="text-right tabular-nums">{num(r.code?.filesChanged)}</dd>
                </dl>
              </CardContent>
            </Card>
            <Card id={`${id}-tests`}>
              <CardHeader id={`${id}-tests-header`}><CardTitle id={`${id}-tests-title`}>{t('reports.testsTitle')}</CardTitle></CardHeader>
              <CardContent>
                <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-2 text-sm">
                  <dt className={label}>{t('reports.unitTests')}</dt><dd id={`${id}-tests-unit`} className="text-right font-medium tabular-nums">{num(r.tests?.unit)}</dd>
                  <dt className={label}>{t('reports.e2eTests')}</dt><dd id={`${id}-tests-e2e`} className="text-right tabular-nums">{num(r.tests?.e2e)}</dd>
                  <dt className={label}>{t('reports.unitDensity')}</dt><dd id={`${id}-tests-density`} className="text-right tabular-nums">{num(r.tests?.unitDensity, 1)} <span className="text-xs text-muted-foreground">{t('reports.unitDensityUnit')}</span></dd>
                  <dt className={label}>{t('reports.lineCoverage')}</dt>
                  <dd id={`${id}-tests-coverage`} className={cn('text-right tabular-nums', cov != null && (cov >= threshold ? 'text-success' : 'text-destructive'))}>{cov != null ? `${num(cov, 1)}%` : '—'} <span className="text-xs text-muted-foreground">/ {threshold}%</span></dd>
                </dl>
              </CardContent>
            </Card>
            <Card id={`${id}-review`}>
              <CardHeader id={`${id}-review-header`}><CardTitle id={`${id}-review-title`}>{t('reports.reviewTitle')}</CardTitle></CardHeader>
              <CardContent>
                <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-2 text-sm">
                  <dt className={cn(label, 'col-span-2')}>{t('reports.codeIssues')}</dt>
                  <dd id={`${id}-review-code-issues`} className="col-span-2 -mt-1 flex flex-wrap gap-1">
                    <Badge variant={r.codeReview?.critical ? 'danger' : 'outline'}>{t('reports.critical', { count: num(r.codeReview?.critical) })}</Badge>
                    <Badge variant={r.codeReview?.major ? 'warning' : 'outline'}>{t('reports.major', { count: num(r.codeReview?.major) })}</Badge>
                    <Badge variant="outline">{t('reports.minor', { count: num(r.codeReview?.minor) })}</Badge>
                  </dd>
                  <dt className={label}>{t('reports.unresolved')}</dt><dd id={`${id}-review-code-unresolved`} className={cn('text-right tabular-nums', r.codeReview?.unresolved ? 'font-medium text-destructive' : '')}>{num(r.codeReview?.unresolved)}</dd>
                  <dt className={label}>{t('reports.uiIssues')}</dt><dd id={`${id}-review-ui-issues`} className="text-right tabular-nums">{num(r.uiReview?.issues)}</dd>
                  <dt className={label}>{t('reports.unresolved')}</dt><dd id={`${id}-review-ui-unresolved`} className={cn('text-right tabular-nums', r.uiReview?.unresolved ? 'font-medium text-warning' : '')}>{num(r.uiReview?.unresolved)}</dd>
                </dl>
              </CardContent>
            </Card>
          </div>
        </>
      ) : (
        <Empty id={`${id}-no-report`} icon={BarChart3} title={t('reports.noReportTitle')} hint={t('reports.noReportHint')} />
      )}

      <Tabs idPrefix={id} defaultValue="acceptance">
        <TabsList>
          <TabsTrigger value="acceptance">{t('reports.tabAcceptance')}</TabsTrigger>
          {docs.map((d) => <TabsTrigger key={d.key} value={d.key} className={cn(!fileMap.has(d.path) && 'opacity-60')}>{d.label}</TabsTrigger>)}
        </TabsList>
        <TabsContent value="acceptance">
          {sprint.acceptance?.stories?.length ? (
            <div id={`${id}-acceptance`} className="space-y-3">
              {sprint.acceptance.stories.map((a) => (
                <div key={a.id} id={domId(id, 'acceptance-item', a.id)}>
                  <div className="mb-1"><StoryLink linkId={domId(id, 'acceptance-link', a.id)} id={a.id} /></div>
                  <AcceptanceResult id={domId(id, 'acceptance-result', a.id)} result={a} sprint={sprint.number} />
                </div>
              ))}
            </div>
          ) : <Empty id={`${id}-acceptance-empty`} title={t('reports.acceptanceEmpty')} />}
        </TabsContent>
        {docs.map((d) => (
          <TabsContent key={d.key} value={d.key}><Card id={`${id}-doc-${d.key}-card`}><CardContent className="pt-4"><FileView id={`${id}-doc-${d.key}`} path={d.path} emptyTitle={d.empty} /></CardContent></Card></TabsContent>
        ))}
      </Tabs>
    </div>
  );
}

export function Reports() {
  const s = useSnapshot();
  const { t } = useI18n();
  const { number } = useParams();
  const threshold = s.config?.coverageThreshold ?? 80;
  if (!s.sprints.length) {
    return <div id="reports-page"><PageHeader id="reports-header" title={t('nav.reports')} /><Empty id="reports-empty" icon={BarChart3} title={t('reports.emptyTitle')} hint={t('reports.emptyHint')} /></div>;
  }
  const withReport = s.sprints.filter((x) => x.report);
  const selected = s.sprints.find((x) => x.number === Number(number)) ?? withReport[withReport.length - 1] ?? s.sprints[s.sprints.length - 1];
  return (
    <div id="reports-page" className="space-y-5">
      <PageHeader id="reports-header" title={t('nav.reports')} description={t('reports.description')} />
      <Trends sprints={s.sprints} threshold={threshold} />
      <section id="reports-report">
        <div id="reports-selector" className="mb-3 flex flex-wrap items-center gap-2">
          <h2 id="reports-report-title" className="mr-2 text-base font-semibold">{t('reports.reportOf', { n: selected.number })}</h2>
          {s.sprints.map((x) => (
            <Link key={x.number} id={`reports-select-${x.number}`} to={`/reports/${x.number}`} aria-current={x.number === selected.number ? 'page' : undefined}
              className={cn('whitespace-nowrap rounded-md border px-2.5 py-1 text-xs font-medium', x.number === selected.number ? 'border-primary bg-primary/10' : 'bg-card text-muted-foreground hover:text-foreground')}>
              {x.report ? t('common.sprintN', { n: x.number }) : t('reports.sprintInProgress', { n: x.number })}
            </Link>
          ))}
        </div>
        <ReportBody key={selected.number} sprint={selected} threshold={threshold} />
      </section>
    </div>
  );
}
