import { Blocks, Images, Palette } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { FileView, HtmlPreview } from '@/components/Artifact';
import { MockupAppPages, useMockupPageCount } from '@/components/MockupApp';
import { Empty, PageHeader, StoryLink } from '@/components/bits';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useI18n } from '@/i18n';
import { stripExt } from '@/lib/format';
import { domId } from '@/lib/ids';
import { MOCKUP_APP, MOCKUP_PAGES } from '@/lib/mockups';
import { useFiles, useSnapshot, useStore } from '@/lib/store';

export function Design() {
  const s = useSnapshot();
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();
  const tab = ['themes', 'system', 'mockups'].includes(params.get('view') ?? '') ? params.get('view')! : 'themes';
  const themeDir = 'scrum/design/themes/';
  const mockupDir = 'scrum/design/mockups/';
  const themes = useFiles(themeDir, ['.html', '.htm']);
  // The mockup app is listed by its pages; the other HTML files are single-page mockups from before it.
  const mockups = useFiles(mockupDir, ['.html', '.htm']).filter((f) => f.path !== MOCKUP_APP);
  const appPages = useMockupPageCount();
  const { fileMap } = useStore();
  const hasApp = fileMap.has(MOCKUP_APP) || fileMap.has(MOCKUP_PAGES);

  // The outcome of theme approvals: which theme was chosen and which are still waiting for a choice.
  const themeApprovals = s.approvals.filter((a) => a.type === 'theme');
  const chosen = new Set<string>();
  const waiting = new Set<string>();
  const latestApproved = [...themeApprovals].reverse().find((a) => a.status === 'approved');
  const picked = latestApproved?.options?.find((o) => o.id === latestApproved.choice)?.artifact;
  if (picked) chosen.add(picked);
  for (const a of themeApprovals.filter((x) => x.status === 'pending')) for (const o of a.options ?? []) if (o.artifact) waiting.add(o.artifact);
  const labelOf = (path: string) => themeApprovals.flatMap((a) => a.options ?? []).find((o) => o.artifact === path)?.label ?? stripExt(path);

  // Mockups are grouped by Story; `null` collects the ones that are not under a Story directory.
  const groups = new Map<string | null, typeof mockups>();
  for (const m of mockups) {
    const parts = m.path.split('/');
    const story = parts.length > 4 ? parts[3] : null;
    groups.set(story, [...(groups.get(story) ?? []), m]);
  }
  const titleOf = (id: string) => s.backlog.find((i) => i.id === id)?.title;

  return (
    <div id="design-page">
      <PageHeader id="design-header" title={t('nav.design')} description={t('design.description')} />
      {s.config?.uiLibrary && (
        <p id="design-library" className="mb-4 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border bg-card px-4 py-2.5 text-sm">
          <Blocks className="size-4 shrink-0 text-primary" aria-hidden />
          <span className="text-muted-foreground">{t('design.library')}</span>
          <b id="design-library-name">{s.config.uiLibrary}</b>
          <span className="text-xs text-muted-foreground">{t('design.libraryHint')}</span>
        </p>
      )}
      <Tabs idPrefix="design" value={tab} onValueChange={(v) => setParams(v === 'themes' ? {} : { view: v }, { replace: true })}>
        <TabsList>
          <TabsTrigger value="themes"><Palette /> {t('design.tabThemes', { count: themes.length })}</TabsTrigger>
          <TabsTrigger value="system">{t('design.tabSystem')}</TabsTrigger>
          <TabsTrigger value="mockups"><Images /> {t('design.tabMockups', { count: appPages + mockups.length })}</TabsTrigger>
        </TabsList>
        <TabsContent value="themes">
          {themes.length ? (
            <div id="design-themes" className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
              {themes.map((th) => {
                const themeId = domId('design-theme', th.path.slice(themeDir.length));
                return (
                <section key={th.path} id={themeId} className="rounded-lg border bg-card p-3">
                  <h3 id={`${themeId}-title`} className="mb-2 flex flex-wrap items-center gap-2 text-sm font-semibold">
                    {labelOf(th.path)}
                    {chosen.has(th.path) && <Badge variant="success">{t('design.chosen')}</Badge>}
                    {waiting.has(th.path) && <Badge variant="warning">{t('design.waiting')}</Badge>}
                  </h3>
                  <HtmlPreview id={`${themeId}-preview`} path={th.path} height={520} title={labelOf(th.path)} />
                </section>
                );
              })}
            </div>
          ) : <Empty id="design-themes-empty" icon={Palette} title={t('design.themesEmptyTitle')} hint={t('design.themesEmptyHint')} />}
        </TabsContent>
        <TabsContent value="system">
          <Card id="design-system-card"><CardContent className="pt-4"><FileView id="design-system" path="scrum/design/design-system.md" emptyTitle={t('design.systemEmptyTitle')} emptyHint={t('design.systemEmptyHint')} /></CardContent></Card>
        </TabsContent>
        <TabsContent value="mockups">
          {hasApp || groups.size ? (
            <div id="design-mockups" className="space-y-6">
              <MockupAppPages id="design-mockup-app" />
              {hasApp && groups.size > 0 && (
                <h3 id="design-mockups-legacy-title" className="border-t pt-4 text-sm font-semibold text-muted-foreground">{t('mockupApp.legacy')}</h3>
              )}
              {[...groups.entries()].map(([story, list]) => {
                const groupId = story === null ? 'design-mockup-group-other' : domId('design-mockup-group', 'story', story);
                return (
                <section key={story ?? ''} id={groupId}>
                  <h3 id={`${groupId}-title`} className="mb-2 flex flex-wrap items-center gap-2 text-sm font-semibold">
                    {story === null ? t('design.other') : /^US-\d+$/.test(story) ? <StoryLink linkId={`${groupId}-link`} id={story} className="text-sm" /> : story}
                    {story && <span className="font-normal text-muted-foreground">{titleOf(story)}</span>}
                  </h3>
                  <div className="grid gap-4 lg:grid-cols-2">
                    {list.map((m) => {
                      const mockupId = domId('design-mockup', m.path.slice(mockupDir.length));
                      return (
                      <div key={m.path} id={mockupId} className="rounded-lg border bg-card p-3">
                        <div id={`${mockupId}-title`} className="mb-2 font-mono text-xs text-muted-foreground">{stripExt(m.path)}</div>
                        <HtmlPreview id={`${mockupId}-preview`} path={m.path} height={360} />
                      </div>
                      );
                    })}
                  </div>
                </section>
                );
              })}
            </div>
          ) : <Empty id="design-mockups-empty" icon={Images} title={t('design.mockupsEmptyTitle')} hint={t('design.mockupsEmptyHint')} />}
        </TabsContent>
      </Tabs>
    </div>
  );
}
