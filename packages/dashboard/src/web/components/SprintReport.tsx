import { CheckCircle2, XCircle } from 'lucide-react';
import { Fragment, type ReactNode } from 'react';
import { useI18n } from '@/i18n';
import { coverageOf, modulesOf } from '@/lib/sprintReport';
import { useSnapshot } from '@/lib/store';
import { COVERAGE_KINDS, type Report } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Stat, StoryLink } from './bits';
import { Badge } from './ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';

/** The Sprint Goal and whether it was achieved. */
export function SprintGoal({ id, goal, achieved, link }: { id: string; goal?: string; achieved?: boolean | null; link?: ReactNode }) {
  const { t } = useI18n();
  return (
    <div id={id} className="flex flex-wrap items-center gap-3 rounded-lg border bg-card px-4 py-3">
      <div className="min-w-0 flex-1">
        <div className="text-xs text-muted-foreground">{t('sprint.goal')}</div>
        <div id={`${id}-text`} className="break-words text-sm font-medium">{goal ?? t('common.notRecorded')}</div>
      </div>
      {achieved != null && (
        <Badge id={`${id}-badge`} variant={achieved ? 'success' : 'danger'} className="px-2 py-1 text-sm">
          {achieved ? <CheckCircle2 /> : <XCircle />}{achieved ? t('reports.goalAchieved') : t('reports.goalNotAchieved')}
        </Badge>
      )}
      {link}
    </div>
  );
}

/** What was finished, the tests, the reviews and the code of a Sprint. */
export function ReportDetails({ id, report: r }: { id: string; report: Report }) {
  const { t, tx, num } = useI18n();
  const threshold = useSnapshot().config?.coverageThreshold ?? 80;
  const coverage = coverageOf(r);
  const kinds = COVERAGE_KINDS.filter((k) => coverage[k] != null);
  const modules = modulesOf(r, t('reports.allCode'));
  const carriedOver = r.stories?.carriedOver ?? [];
  const label = 'text-muted-foreground';
  const cell = 'px-2 py-1.5 text-right tabular-nums';
  const of = (x?: { planned?: number; done?: number }) => `${num(x?.done)} / ${num(x?.planned)}`;
  return (
    <div id={`${id}-report`} className="space-y-4">
      <div id={`${id}-stats`} className="grid gap-3 sm:grid-cols-3">
        <Stat id={`${id}-stat-stories`} label={t('reports.statStories')} value={of(r.stories)}
          sub={carriedOver.length ? <span className="flex flex-wrap gap-x-2">{t('reports.carriedOver')} {carriedOver.map((s) => <StoryLink key={s} linkId={`${id}-carried-${s}`} id={s} />)}</span> : undefined} />
        <Stat id={`${id}-stat-points`} label={t('reports.statPoints')} value={of(r.points)} />
        <Stat id={`${id}-stat-failures`} label={t('reports.statFailures')} value={num(r.acceptanceFailures)} tone={r.acceptanceFailures ? 'warning' : undefined} />
      </div>
      <div id={`${id}-details`} className="grid gap-4 lg:grid-cols-2">
        <Card id={`${id}-tests`}>
          <CardHeader id={`${id}-tests-header`}><CardTitle id={`${id}-tests-title`}>{t('reports.testsTitle')}</CardTitle></CardHeader>
          <CardContent>
            <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-2 text-sm">
              <dt className={label}>{t('reports.unitTests')}</dt><dd id={`${id}-tests-unit`} className="text-right font-medium tabular-nums">{num(r.tests?.unit)}</dd>
              <dt className={label}>{t('reports.e2eTests')}</dt><dd id={`${id}-tests-e2e`} className="text-right tabular-nums">{num(r.tests?.e2e)}</dd>
              <dt className={label}>{t('reports.unitDensity')}</dt><dd id={`${id}-tests-density`} className="text-right tabular-nums">{num(r.tests?.unitDensity, 1)} <span className="text-xs text-muted-foreground">{t('reports.unitDensityUnit')}</span></dd>
              {kinds.map((k) => (
                <Fragment key={k}>
                  <dt className={label}>{t('reports.coverageOfKind', { kind: tx('reports.coverageKind', k) })}</dt>
                  <dd id={`${id}-tests-coverage-${k}`} className={cn('text-right tabular-nums', coverage[k]! < threshold && 'font-medium text-destructive')}>{num(coverage[k], 1)}%</dd>
                </Fragment>
              ))}
            </dl>
            {kinds.length > 0 && <p id={`${id}-tests-threshold`} className="mt-2 text-xs text-muted-foreground">{t('reports.thresholdLabel', { threshold })}</p>}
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
      {modules.length > 0 && (
        <Card id={`${id}-code`}>
          <CardHeader id={`${id}-code-header`}><CardTitle id={`${id}-code-title`}>{t('reports.codeTitle')}</CardTitle></CardHeader>
          <CardContent className="overflow-x-auto">
            <table id={`${id}-code-table`} className="w-full text-sm">
              <thead className="border-b text-xs text-muted-foreground">
                <tr>
                  <th className="py-1.5 pr-2 text-left font-medium">{t('reports.codeTipModule')}</th>
                  <th className={cn(cell, 'font-medium')}>{t('reports.codeTipLines')}</th>
                  <th className={cn(cell, 'font-medium')}>{t('reports.codeTipAdded')}</th>
                  <th className={cn(cell, 'font-medium')}>{t('reports.codeTipDeleted')}</th>
                  <th className={cn(cell, 'pr-0 font-medium')}>{t('reports.codeTipFiles')}</th>
                </tr>
              </thead>
              <tbody>
                {modules.map((m) => (
                  <tr key={m.name} className="border-b last:border-0">
                    <td className="py-1.5 pr-2">{m.name}{!!m.paths?.length && <span className="ml-2 font-mono text-xs text-muted-foreground">{m.paths.join(', ')}</span>}</td>
                    <td className={cn(cell, 'font-medium')}>{num(m.linesOfCode)}</td>
                    <td className={cell}>{m.linesAdded != null ? `+${num(m.linesAdded)}` : '—'}</td>
                    <td className={cell}>{m.linesDeleted != null ? `−${num(m.linesDeleted)}` : '—'}</td>
                    <td className={cn(cell, 'pr-0')}>{num(m.filesChanged)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-xs text-muted-foreground">{t('reports.codeTipHint')}</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

/** A whole report (report.json), as shown in an approval. */
export function SprintReportView({ id, report }: { id: string; report: Report }) {
  return (
    <div id={id} className="space-y-4">
      <SprintGoal id={`${id}-goal`} goal={report.goal} achieved={report.goalAchieved} />
      <ReportDetails id={id} report={report} />
    </div>
  );
}
