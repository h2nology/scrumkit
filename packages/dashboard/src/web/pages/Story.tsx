import { ArrowLeft, FlaskConical } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { AcceptanceResult } from '@/components/Acceptance';
import { ApprovalStatusBadge } from '@/components/ApprovalDetail';
import { FileView, HtmlPreview } from '@/components/Artifact';
import { MockupAppPages, useMockupPageCount } from '@/components/MockupApp';
import { Empty, PageHeader, StoryLink, StoryStatusBadge } from '@/components/bits';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useI18n } from '@/i18n';
import { stripExt } from '@/lib/format';
import { domId } from '@/lib/ids';
import { MOCKUP_APP, MOCKUP_PAGES } from '@/lib/mockups';
import { useFiles, useSnapshot, useStore } from '@/lib/store';
import { cn } from '@/lib/utils';

export function Story() {
  const { id = '' } = useParams();
  const s = useSnapshot();
  const { t, tx } = useI18n();
  const item = s.backlog.find((i) => i.id === id);
  const mockupDir = `scrum/design/mockups/${id}/`;
  const mockups = useFiles(mockupDir, ['.html', '.htm']);
  const appPages = useMockupPageCount(id);
  const { fileMap } = useStore();
  const hasApp = fileMap.has(MOCKUP_APP) || fileMap.has(MOCKUP_PAGES);
  const approvals = s.approvals.filter((a) => a.context?.story === id);
  const results = s.sprints.flatMap((sp) => (sp.acceptance?.stories ?? []).filter((r) => r.id === id).map((r) => ({ sprint: sp.number, r }))).reverse();
  const back = <Link id="story-back" to="/backlog" className="mb-2 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"><ArrowLeft className="size-3" aria-hidden /> {t('nav.backlog')}</Link>;

  if (!item) return <div id="story-page">{back}<Empty id="story-not-found" title={t('story.notFound', { id })} hint={t('story.notFoundHint')} /></div>;
  return (
    <div id="story-page">
      {back}
      <PageHeader
        id="story-header"
        title={`${item.id} ${item.title}`}
        description={
          <span id="story-meta" className="flex flex-wrap items-center gap-2">
            <StoryStatusBadge id="story-status" status={item.status} />
            {item.type && <Badge id="story-type" variant="secondary">{tx('storyType', item.type)}</Badge>}
            {item.step && <Badge id="story-step" variant="warning">{tx('storyStep', item.step)}</Badge>}
            <span id="story-points">{item.points != null ? t('common.points', { count: item.points }) : t('story.notEstimated')}</span>
            {item.sprint != null && <Link id="story-sprint-link" className="text-info hover:underline" to={`/sprint/${item.sprint}`}>{t('common.sprintN', { n: item.sprint })}</Link>}
            {item.release && <span>{item.release === 'mvp' ? t('story.releaseMvp') : t('story.releaseLater')}</span>}
            {item.changes && <span id="story-changes">{t('story.changes')}: {item.changes.length ? item.changes.map((c) => tx('storyChange', c)).join(' / ') : t('story.changesNone')}</span>}
            {item.hasUi != null && <span>{!item.hasUi ? t('story.noUi') : item.pages?.length ? t('story.hasUiPages', { pages: item.pages.join(', ') }) : t('story.hasUi')}</span>}
            {!!item.dependsOn?.length && <span className="flex items-center gap-1">{t('story.dependsOn')} {item.dependsOn.map((d) => <StoryLink key={d} linkId={domId('story-depends-on', d)} id={d} />)}</span>}
          </span>
        }
      />
      <div id="story-layout" className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <Tabs idPrefix="story" defaultValue="story" className="min-w-0">
          <TabsList>
            <TabsTrigger value="story">{t('story.tabStory')}</TabsTrigger>
            <TabsTrigger value="feature">{t('story.tabGherkin')}</TabsTrigger>
            <TabsTrigger value="mockups">{t('story.tabMockups', { count: appPages + mockups.length })}</TabsTrigger>
            <TabsTrigger value="acceptance">{t('story.tabAcceptance', { count: results.length })}</TabsTrigger>
          </TabsList>
          <TabsContent value="story"><Card id="story-body-card"><CardContent className="pt-4"><FileView id="story-body" path={`scrum/backlog/stories/${id}.md`} emptyTitle={t('story.bodyEmpty')} /></CardContent></Card></TabsContent>
          <TabsContent value="feature"><FileView id="story-feature" path={`scrum/backlog/features/${id}.feature`} emptyTitle={t('story.gherkinEmpty')} emptyHint={item.changes && !item.changes.includes('behavior') ? t('story.gherkinNotNeededHint') : t('story.gherkinEmptyHint')} /></TabsContent>
          <TabsContent value="mockups">
            {hasApp || mockups.length ? (
              <div id="story-mockups" className="space-y-4">
                <MockupAppPages id="story-mockup-app" story={id} />
                {mockups.map((m) => {
                  const mockupId = domId('story-mockup', m.path.slice(mockupDir.length));
                  return <section key={m.path} id={mockupId}><h3 id={`${mockupId}-title`} className="mb-1.5 text-sm font-semibold">{stripExt(m.path)}</h3><HtmlPreview id={`${mockupId}-preview`} path={m.path} height={480} /></section>;
                })}
              </div>
            ) : <Empty id="story-mockups-empty" title={t('story.mockupsEmpty')} hint={item.hasUi === false ? t('story.mockupsEmptyNoUi') : t('story.mockupsEmptyHint')} />}
          </TabsContent>
          <TabsContent value="acceptance">
            {results.length ? <div id="story-acceptance" className="space-y-3">{results.map(({ sprint, r }) => <AcceptanceResult key={sprint} id={`story-acceptance-sprint-${sprint}`} sprint={sprint} result={r} />)}</div>
              : <Empty id="story-acceptance-empty" icon={FlaskConical} title={t('story.acceptanceEmpty')} hint={t('story.acceptanceEmptyHint')} />}
          </TabsContent>
        </Tabs>
        <aside id="story-sidebar" className="min-w-0 space-y-4">
          <Card id="story-summary">
            <CardHeader id="story-summary-header"><CardTitle id="story-summary-title">{t('story.summary')}</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-sm">
              <p id="story-summary-text" className="break-words">{item.summary || <span className="text-muted-foreground">{t('story.noSummary')}</span>}</p>
              <dl id="story-details" className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-xs">
                {item.persona && <><dt className="text-muted-foreground">{t('story.persona')}</dt><dd id="story-persona">{s.storyMap?.personas?.find((p) => p.id === item.persona)?.name ?? item.persona}</dd></>}
                {item.activity && <><dt className="text-muted-foreground">{t('story.activity')}</dt><dd id="story-activity">{s.storyMap?.activities?.find((a) => a.id === item.activity)?.title ?? item.activity}</dd></>}
                {!!item.nfr?.length && <><dt className="text-muted-foreground">{t('story.nfr')}</dt><dd id="story-nfr">{item.nfr.join(', ')}</dd></>}
              </dl>
            </CardContent>
          </Card>
          <Card id="story-approvals">
            <CardHeader id="story-approvals-header"><CardTitle id="story-approvals-title">{t('story.relatedApprovals', { count: approvals.length })}</CardTitle></CardHeader>
            <CardContent>
              {approvals.length ? (
                <ul id="story-approvals-list" className="space-y-2">
                  {approvals.map((a) => (
                    <li key={a.id} id={domId('story-approval', a.id)}><Link id={domId('story-approval-link', a.id)} to={`/approvals/${a.id}`} className="block rounded-md border px-2.5 py-2 hover:bg-accent/50">
                      <div className="mb-1 flex items-center justify-between gap-2"><span className="font-mono text-xs text-muted-foreground">{a.id}</span><ApprovalStatusBadge approval={a} /></div>
                      <div className="break-words text-[13px] leading-snug">{a.title}</div>
                    </Link></li>
                  ))}
                </ul>
              ) : <p id="story-approvals-empty" className="text-xs text-muted-foreground">{t('common.none')}</p>}
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  );
}
