import { AlertTriangle, CheckCircle2, ChevronRight, CircleSlash, MinusCircle, XCircle } from 'lucide-react';
import { useI18n } from '@/i18n';
import { domId } from '@/lib/ids';
import { openItems, passedCount } from '@/lib/sprintReport';
import { useSnapshot } from '@/lib/store';
import type { Acceptance, AcceptanceStory } from '@/lib/types';
import { cn } from '@/lib/utils';
import { StoryLink } from './bits';
import { Badge } from './ui/badge';

const SCENARIO = {
  passed: { icon: CheckCircle2, cls: 'text-success' },
  failed: { icon: XCircle, cls: 'text-destructive' },
  skipped: { icon: MinusCircle, cls: 'text-muted-foreground' },
};

export function AcceptanceResult({ id, result, sprint }: { id: string; result: AcceptanceStory; sprint: number }) {
  const { t, tx } = useI18n();
  return (
    <div id={id} className="rounded-lg border bg-card">
      <div id={`${id}-header`} className="flex flex-wrap items-center gap-2 border-b px-3 py-2 text-sm">
        <span className="font-medium">{t('common.sprintN', { n: sprint })}</span>
        <Badge id={`${id}-result`} variant={result.passed ? 'success' : 'danger'}>{result.passed ? <CheckCircle2 /> : <XCircle />}{result.passed ? t('story.acceptancePassed') : t('story.acceptanceFailed')}</Badge>
        {result.attempts != null && <span className="text-xs text-muted-foreground">{t('story.attempts', { count: result.attempts })}</span>}
      </div>
      <div className="grid gap-4 p-3 md:grid-cols-2">
        <div id={`${id}-scenarios`} className="min-w-0">
          {!!result.criteria?.length && (
            <>
              <h4 className="mb-1.5 text-xs font-semibold text-muted-foreground">{t('story.criteria')}</h4>
              <ul id={`${id}-criteria-list`} className={cn('space-y-1.5', !!result.scenarios?.length && 'mb-4')}>
                {result.criteria.map((c, i) => (
                  <li key={i} id={`${id}-criterion-${i + 1}`} className="flex items-start gap-2 text-sm">
                    {c.passed ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden /> : <XCircle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />}
                    <span className="min-w-0 flex-1 break-words">{c.item}{c.note && <span className="mt-0.5 block text-xs text-muted-foreground">{c.note}</span>}</span>
                    <span className="sr-only">{c.passed ? t('story.dodPassed') : t('story.dodFailed')}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
          {(!result.criteria?.length || !!result.scenarios?.length) && <h4 className="mb-1.5 text-xs font-semibold text-muted-foreground">{t('story.scenarios')}</h4>}
          <ul id={`${id}-scenarios-list`} className="space-y-1.5" hidden={!!result.criteria?.length && !result.scenarios?.length}>
            {(result.scenarios ?? []).map((sc, i) => {
              const m = SCENARIO[sc.status] ?? SCENARIO.skipped;
              return (
                <li key={i} id={`${id}-scenario-${i + 1}`} className="text-sm">
                  <div className="flex items-start gap-2"><m.icon className={cn('mt-0.5 size-4 shrink-0', m.cls)} aria-hidden /><span className="min-w-0 flex-1 break-words">{sc.name}</span><span className={cn('shrink-0 whitespace-nowrap text-xs', m.cls)}>{tx('scenarioStatus', sc.status)}</span></div>
                  {sc.error && <pre id={`${id}-scenario-${i + 1}-error`} className="ml-6 mt-1 overflow-x-auto whitespace-pre-wrap rounded border border-destructive/30 bg-danger-soft px-2 py-1 font-mono text-xs text-destructive">{sc.error}</pre>}
                </li>
              );
            })}
            {!(result.scenarios ?? []).length && <li className="text-xs text-muted-foreground">{t('common.notRecorded')}</li>}
          </ul>
        </div>
        <div id={`${id}-dod`} className="min-w-0">
          <h4 className="mb-1.5 text-xs font-semibold text-muted-foreground">{t('governance.tabDod')}</h4>
          <ul id={`${id}-dod-list`} className="space-y-1.5">
            {(result.dod ?? []).map((d, i) => {
              const Icon = d.passed === true ? CheckCircle2 : d.passed === false ? XCircle : CircleSlash;
              return (
                <li key={i} id={`${id}-dod-${i + 1}`} className="flex items-start gap-2 text-sm">
                  <Icon className={cn('mt-0.5 size-4 shrink-0', d.passed === true ? 'text-success' : d.passed === false ? 'text-destructive' : 'text-muted-foreground')} aria-hidden />
                  <span className="min-w-0 flex-1 break-words">{d.item}{d.note && <span className="ml-2 text-xs text-muted-foreground">{d.note}</span>}</span>
                  <span className="sr-only">{d.passed === true ? t('story.dodPassed') : d.passed === false ? t('story.dodFailed') : t('story.dodUnconfirmed')}</span>
                </li>
              );
            })}
            {!(result.dod ?? []).length && <li className="text-xs text-muted-foreground">{t('common.notRecorded')}</li>}
          </ul>
        </div>
      </div>
    </div>
  );
}

/** One Story as a line that opens to its full result. */
function StoryRow({ id, result, sprint, title, defaultOpen }: { id: string; result: AcceptanceStory; sprint: number; title?: string; defaultOpen: boolean }) {
  const { t } = useI18n();
  const scenarios = result.scenarios ?? [];
  const counts = [
    { label: t('story.criteria'), ...passedCount(result.criteria) },
    { label: t('story.scenarios'), passed: scenarios.filter((s) => s.status === 'passed').length, total: scenarios.length },
    { label: t('governance.tabDod'), ...passedCount(result.dod) },
  ].filter((c) => c.total > 0);
  return (
    <details id={id} open={defaultOpen} className="group rounded-lg border bg-card">
      <summary id={`${id}-summary`} className="flex cursor-pointer list-none flex-wrap items-center gap-x-2 gap-y-1 px-3 py-2 text-sm [&::-webkit-details-marker]:hidden">
        <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" aria-hidden />
        <StoryLink linkId={`${id}-link`} id={result.id} />
        <span className="min-w-0 flex-1 break-words">{title}</span>
        <span id={`${id}-counts`} className="flex flex-wrap gap-x-3 text-xs tabular-nums text-muted-foreground">
          {counts.map((c) => <span key={c.label} className={cn(c.passed < c.total && 'font-medium text-warning')}>{c.label} {c.passed}/{c.total}</span>)}
        </span>
        <Badge id={`${id}-badge`} variant={result.passed ? 'success' : 'danger'}>{result.passed ? <CheckCircle2 /> : <XCircle />}{result.passed ? t('story.acceptancePassed') : t('story.acceptanceFailed')}</Badge>
      </summary>
      <div className="p-3 pt-0"><AcceptanceResult id={`${id}-result`} result={result} sprint={sprint} /></div>
    </details>
  );
}

/**
 * The acceptance record of a Sprint: the final regression, what did not pass or could not be confirmed, then each Story.
 * `story` narrows it to that Story.
 */
export function AcceptanceView({ id, acceptance, story }: { id: string; acceptance: Acceptance; story?: string }) {
  const { t, num, time } = useI18n();
  const { backlog } = useSnapshot();
  const all = acceptance.stories ?? [];
  const own = story ? all.filter((s) => s.id === story) : [];
  const stories = own.length ? own : all;
  const final = own.length ? undefined : acceptance.final;
  const open = openItems(stories);
  return (
    <div id={id} className="space-y-3">
      {final && (
        <div id={`${id}-final`} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border bg-card px-3 py-2.5 text-sm">
          <span className="font-medium">{t('reports.finalTitle')}</span>
          <Badge id={`${id}-final-badge`} variant={final.passed ? 'success' : 'danger'}>{final.passed ? <CheckCircle2 /> : <XCircle />}{final.passed ? t('story.dodPassed') : t('story.dodFailed')}</Badge>
          {final.scenarios?.total != null && <span className="tabular-nums">{t('reports.finalScenarios', { passed: num(final.scenarios.passed), total: num(final.scenarios.total) })}</span>}
          <span className="text-xs text-muted-foreground"><span className="font-mono">{final.branch}@{final.commit.slice(0, 7)}</span>{final.checkedAt && <> · {time(final.checkedAt)}</>}</span>
          {final.note && <p id={`${id}-final-note`} className="w-full break-words text-xs text-muted-foreground">{final.note}</p>}
        </div>
      )}
      {open.length > 0 && (
        <section id={`${id}-open`} className="rounded-lg border border-warning/50 bg-warning-soft/30 px-3 py-2.5">
          <h4 id={`${id}-open-title`} className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-warning"><AlertTriangle className="size-4 shrink-0" aria-hidden />{t('reports.openItems', { count: open.length })}</h4>
          <ul className="space-y-2">
            {open.map((o, i) => (
              <li key={i} id={`${id}-open-${i + 1}`} className="flex flex-wrap items-start gap-x-2 gap-y-1 text-sm">
                <Badge variant={o.failed ? 'danger' : 'warning'} className="shrink-0">{o.failed ? t('story.dodFailed') : t('story.dodUnconfirmed')}</Badge>
                <span className="min-w-0 flex-1 break-words">{o.item}{o.note && <span className="mt-0.5 block text-xs text-muted-foreground">{o.note}</span>}</span>
                <StoryLink linkId={`${id}-open-${i + 1}-story`} id={o.story} className="mt-0.5" />
              </li>
            ))}
          </ul>
        </section>
      )}
      {stories.map((r) => (
        <StoryRow key={r.id} id={domId(id, 'story', r.id)} result={r} sprint={acceptance.sprint} title={backlog.find((b) => b.id === r.id)?.title} defaultOpen={stories.length === 1 || !r.passed} />
      ))}
    </div>
  );
}
