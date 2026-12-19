import { BarChart3, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, XCircle } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { FileView } from '@/components/Artifact';
import { Empty, PageHeader, StoryLink } from '@/components/bits';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useI18n } from '@/i18n';
import { domId } from '@/lib/ids';
import { useSnapshot, useStore } from '@/lib/store';
import { COVERAGE_KINDS, type CodeModule, type CoverageKind, type Sprint } from '@/lib/types';
import { cn } from '@/lib/utils';
import { AcceptanceResult } from './Story';

const axis = { fontSize: 11, fill: 'var(--muted-foreground)' };
const tooltipStyle = {
  contentStyle: { background: 'var(--popover)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 12, color: 'var(--popover-foreground)' },
  labelStyle: { color: 'var(--popover-foreground)', fontWeight: 600 },
  itemStyle: { color: 'var(--popover-foreground)' },
};

/** Series colour of each kind of coverage, in the fixed order of the categorical palette. */
const KIND_COLOR: Record<CoverageKind, string> = { line: 'var(--series-1)', branch: 'var(--series-2)', function: 'var(--series-3)', statement: 'var(--series-4)' };

/** The coverage of a report by kind (only the kinds it measured). Older reports only have `lineCoverage`. */
function coverageOf(sprint: Sprint): Partial<Record<CoverageKind, number>> {
  const tests = sprint.report?.tests;
  const raw = { line: tests?.lineCoverage ?? undefined, ...tests?.coverage };
  return Object.fromEntries(COVERAGE_KINDS.filter((k) => raw[k] != null).map((k) => [k, raw[k] as number]));
}

/** The categorical series colours, in their fixed order. A ninth module would reuse none of them: it is left out of the chart. */
const SERIES = Array.from({ length: 8 }, (_, i) => `var(--series-${i + 1})`);

/** The modules of a report. Older reports counted the whole product as one: it is shown under `allName`. */
function modulesOf(sprint: Sprint, allName: string): CodeModule[] {
  const code = sprint.report?.code;
  if (code?.modules?.length) return code.modules;
  if (code && (code.linesOfCode != null || code.linesAdded != null)) return [{ name: allName, linesOfCode: code.linesOfCode, linesAdded: code.linesAdded, linesDeleted: code.linesDeleted, filesChanged: code.filesChanged }];
  return [];
}

/** Every module name, in the order the modules first appear: a module keeps its colour from Sprint to Sprint. */
function moduleNames(sprints: Sprint[], allName: string): string[] {
  return [...new Set(sprints.flatMap((s) => modulesOf(s, allName).map((m) => m.name)))];
}

/** Approximate rendered width of an 11px chart label: CJK characters are about twice as wide as Latin ones. */
const labelWidth = (text: string) => [...text].reduce((w, c) => w + (c.charCodeAt(0) > 0x2e80 ? 11 : 6.5), 0);

function Trends({ sprints, threshold }: { sprints: Sprint[]; threshold: number }) {
  const { t, tx, num } = useI18n();
  const closed = sprints.filter((s) => s.status === 'done' || s.report);
  const nameOf = (s: Sprint) => t('common.sprintN', { n: s.number });
  const velocity = closed.map((s) => ({
    name: nameOf(s),
    planned: s.report?.points?.planned ?? s.plannedPoints ?? null,
    done: s.report?.points?.done ?? s.velocity ?? null,
  }));
  const coverage = closed.map((s) => ({ name: nameOf(s), ...coverageOf(s) })).filter((c) => Object.keys(c).length > 1);
  // Only the kinds some report measured get a line.
  const kinds = COVERAGE_KINDS.filter((k) => coverage.some((c) => c[k] != null));
  const minCov = Math.min(threshold, ...coverage.flatMap((c) => kinds.map((k) => c[k] ?? 100)));
  // The axis starts at a multiple of 10 below every value and has a tick every 10%.
  const covFloor = Math.max(0, Math.floor((minCov - 10) / 10) * 10);
  const covTicks = Array.from({ length: (100 - covFloor) / 10 + 1 }, (_, i) => covFloor + i * 10);
  const separator = t('common.listSeparator');
  const value = (v: number | null) => (v == null ? t('reports.ariaNoValue') : num(v, 1));
  const velocityAria = t('reports.velocityAria', {
    items: velocity.map((v) => t('reports.velocityAriaItem', { sprint: v.name, planned: value(v.planned), done: value(v.done) })).join(separator),
  });
  const coverageAria = t('reports.coverageAria', { items: coverage.map((c) => `${c.name} ${kinds.filter((k) => c[k] != null).map((k) => `${tx('reports.coverageKind', k)} ${num(c[k]!, 1)}%`).join(separator)}`).join(separator), threshold });
  const thresholdLabel = t('reports.thresholdLabel', { threshold });
  const allName = t('reports.allCode');
  const modules = moduleNames(closed, allName).slice(0, SERIES.length);
  // One row per Sprint: { name, <module>: lines of code, ... }
  const code = closed
    .map((s) => {
      const measured = modulesOf(s, allName).filter((m) => m.linesOfCode != null);
      return { sprint: nameOf(s), lines: Object.fromEntries(measured.map((m) => [m.name, m.linesOfCode as number])) as Record<string, number>, modules: new Map(measured.map((m) => [m.name, m])) };
    })
    .filter((c) => c.modules.size > 0);
  // The tooltip: one row per module, its size at the end of the Sprint and what changed in it during the Sprint, with every column named.
  const codeTooltip = ({ active, label }: { active?: boolean; label?: unknown }) => {
    const row = active ? code.find((c) => c.sprint === label) : undefined;
    if (!row) return null;
    const measured = modules.filter((m) => row.modules.has(m));
    const cell = 'px-2 py-1 text-right tabular-nums';
    return (
      <div id="reports-code-tooltip" className="rounded-lg border bg-popover p-3 text-xs text-popover-foreground shadow-md">
        <div className="mb-1 font-semibold">{row.sprint}</div>
        <p className="mb-2 max-w-80 text-muted-foreground">{t('reports.codeTipHint')}</p>
        <table>
          <thead className="text-muted-foreground">
            <tr>
              <th className="py-1 pr-2 text-left font-medium">{t('reports.codeTipModule')}</th>
              <th className={cn(cell, 'font-medium')}>{t('reports.codeTipLines')}</th>
              <th className={cn(cell, 'font-medium')}>{t('reports.codeTipAdded')}</th>
              <th className={cn(cell, 'font-medium')}>{t('reports.codeTipDeleted')}</th>
              <th className={cn(cell, 'pr-0 font-medium')}>{t('reports.codeTipFiles')}</th>
            </tr>
          </thead>
          <tbody>
            {measured.map((name) => {
              const m = row.modules.get(name)!;
              return (
                <tr key={name}>
                  <td className="py-1 pr-2"><span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-3 rounded-full" style={{ background: SERIES[modules.indexOf(name)] }} aria-hidden />{name}</span></td>
                  <td className={cn(cell, 'font-medium')}>{num(m.linesOfCode)}</td>
                  <td className={cell}>{m.linesAdded != null ? `+${num(m.linesAdded)}` : '—'}</td>
                  <td className={cell}>{m.linesDeleted != null ? `−${num(m.linesDeleted)}` : '—'}</td>
                  <td className={cn(cell, 'pr-0')}>{num(m.filesChanged)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  };
  const codeRows = code.map((c) => ({ ...c.lines, name: c.sprint }));
  const codeAria = t('reports.codeAria', {
    items: code.map((c) => `${c.sprint} ${modules.filter((m) => c.lines[m] != null).map((m) => `${m} ${num(c.lines[m])}`).join(separator)}`).join(separator),
  });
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
                  {/* No hover band: the chart keeps its background and grid, and the tooltip names the Sprint. */}
                  <Tooltip cursor={false} {...tooltipStyle} itemSorter={(item) => (item.dataKey === 'planned' ? 0 : 1)} />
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
                  <YAxis tick={axis} tickLine={false} axisLine={false} domain={[covFloor, 100]} ticks={covTicks} unit="%" />
                  <Tooltip {...tooltipStyle} formatter={(v, name) => [`${num(Number(v), 1)}%`, name]} itemSorter={(item) => kinds.indexOf(item.dataKey as CoverageKind)} />
                  {kinds.length > 1 && <Legend itemSorter={null} iconType="plainline" iconSize={14} wrapperStyle={{ fontSize: 12 }} formatter={(v) => <span style={{ color: 'var(--foreground)' }}>{v}</span>} />}
                  <ReferenceLine y={threshold} stroke="var(--muted-foreground)" strokeDasharray="4 4" label={{ value: thresholdLabel, position: 'right', fontSize: 11, fill: 'var(--muted-foreground)' }} />
                  {kinds.map((k) => (
                    <Line key={k} type="linear" dataKey={k} name={tx('reports.coverageKind', k)} stroke={KIND_COLOR[k]} strokeWidth={2} dot={{ r: 4, fill: KIND_COLOR[k], stroke: 'var(--card)', strokeWidth: 2 }} activeDot={{ r: 6 }} connectNulls isAnimationActive={false} />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : <p id="reports-coverage-empty" className="py-8 text-center text-xs text-muted-foreground">{t('reports.coverageEmpty')}</p>}
        </CardContent>
      </Card>
      <Card id="reports-code" className="min-w-0 lg:col-span-2">
        <CardHeader id="reports-code-header"><CardTitle id="reports-code-title">{t('reports.codeTitle')}</CardTitle><CardDescription id="reports-code-description">{t('reports.codeDescription')}</CardDescription></CardHeader>
        <CardContent>
          {code.length ? (
            <div id="reports-code-chart" className="h-64" role="img" aria-label={codeAria}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={codeRows} margin={{ top: 8, right: 12, left: -6, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
                  <XAxis dataKey="name" tick={axis} tickLine={false} axisLine={{ stroke: 'var(--chart-grid)' }} padding={{ left: 24, right: 24 }} />
                  <YAxis tick={axis} tickLine={false} axisLine={false} allowDecimals={false} tickFormatter={(v: number) => num(v)} />
                  <Tooltip content={codeTooltip} />
                  {modules.length > 1 && <Legend itemSorter={null} iconType="plainline" iconSize={14} wrapperStyle={{ fontSize: 12 }} formatter={(v) => <span style={{ color: 'var(--foreground)' }}>{v}</span>} />}
                  {modules.map((m, i) => (
                    <Line key={m} type="linear" dataKey={m} name={m} stroke={SERIES[i]} strokeWidth={2} dot={{ r: 4, fill: SERIES[i], stroke: 'var(--card)', strokeWidth: 2 }} activeDot={{ r: 6 }} isAnimationActive={false} />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : <p id="reports-code-empty" className="py-8 text-center text-xs text-muted-foreground">{t('reports.codeEmpty')}</p>}
        </CardContent>
      </Card>
    </div>
  );
}

function ReportBody({ sprint }: { sprint: Sprint }) {
  const { fileMap } = useStore();
  const { t, num } = useI18n();
  const r = sprint.report;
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
          <div id={`${id}-details`} className="grid gap-4 lg:grid-cols-2">
            <Card id={`${id}-tests`}>
              <CardHeader id={`${id}-tests-header`}><CardTitle id={`${id}-tests-title`}>{t('reports.testsTitle')}</CardTitle></CardHeader>
              <CardContent>
                <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-2 text-sm">
                  <dt className={label}>{t('reports.unitTests')}</dt><dd id={`${id}-tests-unit`} className="text-right font-medium tabular-nums">{num(r.tests?.unit)}</dd>
                  <dt className={label}>{t('reports.e2eTests')}</dt><dd id={`${id}-tests-e2e`} className="text-right tabular-nums">{num(r.tests?.e2e)}</dd>
                  <dt className={label}>{t('reports.unitDensity')}</dt><dd id={`${id}-tests-density`} className="text-right tabular-nums">{num(r.tests?.unitDensity, 1)} <span className="text-xs text-muted-foreground">{t('reports.unitDensityUnit')}</span></dd>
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
  const { t, tx } = useI18n();
  const { number } = useParams();
  const navigate = useNavigate();
  const threshold = s.config?.coverageThreshold ?? 80;
  if (!s.sprints.length) {
    return <div id="reports-page"><PageHeader id="reports-header" title={t('nav.reports')} /><Empty id="reports-empty" icon={BarChart3} title={t('reports.emptyTitle')} hint={t('reports.emptyHint')} /></div>;
  }
  const withReport = s.sprints.filter((x) => x.report);
  const selected = s.sprints.find((x) => x.number === Number(number)) ?? withReport[withReport.length - 1] ?? s.sprints[s.sprints.length - 1];
  const at = s.sprints.indexOf(selected);
  const older = at > 0 ? s.sprints[at - 1] : undefined;
  const newer = s.sprints[at + 1];
  return (
    <div id="reports-page" className="space-y-5">
      <PageHeader id="reports-header" title={t('nav.reports')} description={t('reports.description')} />
      <Trends sprints={s.sprints} threshold={threshold} />
      <section id="reports-report">
        <div id="reports-selector" className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 id="reports-report-title" className="text-base font-semibold">{t('reports.reportOf', { n: selected.number })}</h2>
          {s.sprints.length > 1 && (
            // The same control as the Overview's: a menu with a step to either side, the same size with a hundred Sprints.
            <nav id="reports-sprint-selector" className="flex items-center gap-1" aria-label={t('sprint.select')}>
              <Button id="reports-sprint-prev" variant="outline" size="icon" className="size-8" disabled={!older} aria-label={t('sprint.previous')} title={t('sprint.previous')} onClick={() => older && navigate(`/reports/${older.number}`)}>
                <ChevronLeft />
              </Button>
              {/* The browser's own arrow sits against the edge, so the menu draws its own. */}
              <span className="relative flex items-center">
                <select id="reports-sprint-select" aria-label={t('sprint.select')} value={selected.number} onChange={(e) => navigate(`/reports/${e.target.value}`)}
                  className="h-8 cursor-pointer appearance-none rounded-md border bg-card pl-2.5 pr-8 text-xs font-medium text-foreground transition-colors duration-150 hover:bg-accent">
                  {[...s.sprints].reverse().map((x) => (
                    <option key={x.number} value={x.number}>{t('common.sprintN', { n: x.number })} · {tx('sprintStatus', x.status)}</option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-2.5 size-3.5 text-muted-foreground" aria-hidden />
              </span>
              <Button id="reports-sprint-next" variant="outline" size="icon" className="size-8" disabled={!newer} aria-label={t('sprint.next')} title={t('sprint.next')} onClick={() => newer && navigate(`/reports/${newer.number}`)}>
                <ChevronRight />
              </Button>
            </nav>
          )}
        </div>
        <ReportBody key={selected.number} sprint={selected} />
      </section>
    </div>
  );
}
