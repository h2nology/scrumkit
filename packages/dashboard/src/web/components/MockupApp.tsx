import { ArrowRight, ExternalLink, MousePointerClick } from 'lucide-react';
import { useMemo } from 'react';
import { useI18n } from '@/i18n';
import { domId } from '@/lib/ids';
import { MOCKUP_APP, MOCKUP_PAGES, groupByStory, mockupUrl, parseMockupPages, type MockupPage, type MockupPages } from '@/lib/mockups';
import { useFileText, useSnapshot, useStore } from '@/lib/store';
import { HtmlPreview } from './Artifact';
import { Empty, ErrorNote, Loading, StoryLink } from './bits';
import { Button } from './ui/button';

/** pages.json, parsed. `pages` is null while it loads, when it is missing, or when it cannot be read (`error`). */
export function useMockupPages(): { exists: boolean; pages: MockupPages | null; error: unknown; loading: boolean } {
  const { fileMap } = useStore();
  const exists = fileMap.has(MOCKUP_PAGES);
  const file = useFileText(exists ? MOCKUP_PAGES : null);
  return useMemo(() => {
    if (!exists || file.text === null) return { exists, pages: null, error: file.error, loading: exists && file.error == null };
    try {
      return { exists, pages: parseMockupPages(file.text), error: null, loading: false };
    } catch (e) {
      return { exists, pages: null, error: e, loading: false };
    }
  }, [exists, file.text, file.error]);
}

/** The number of pages the mockup app has, for the counts on tabs. */
export function useMockupPageCount(story?: string): number {
  const { pages } = useMockupPages();
  return (pages?.pages ?? []).filter((p) => !story || p.stories.includes(story)).length;
}

function OpenApp({ id }: { id: string }) {
  const { t } = useI18n();
  return (
    <Button id={id} size="sm" asChild>
      <a href={mockupUrl()} target="_blank" rel="noreferrer noopener">
        <MousePointerClick /> {t('mockupApp.open')}
      </a>
    </Button>
  );
}

function PageCard({ id, page, byId, showStories }: { id: string; page: MockupPage; byId: Map<string, MockupPage>; showStories: boolean }) {
  const { t } = useI18n();
  return (
    <li id={id} className="rounded-lg border bg-card p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <a id={`${id}-title`} href={mockupUrl(page.route)} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 text-sm font-semibold hover:underline">
            {page.title} <ExternalLink className="size-3 text-muted-foreground" aria-hidden />
          </a>
          <div id={`${id}-route`} className="truncate font-mono text-xs text-muted-foreground">{page.route}</div>
        </div>
        {showStories && page.stories.length > 0 && (
          <div id={`${id}-stories`} className="flex flex-wrap items-center gap-1.5">
            {page.stories.map((s) => <StoryLink key={s} linkId={domId(id, 'story', s)} id={s} />)}
          </div>
        )}
      </div>
      {page.states.length > 0 && (
        <div id={`${id}-states`} className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-muted-foreground">{t('mockupApp.states')}</span>
          {page.states.map((s) => (
            <a
              key={s.id}
              id={domId(id, 'state', s.id)}
              href={mockupUrl(page.route, s.id)}
              target="_blank"
              rel="noreferrer noopener"
              title={s.id}
              className="rounded-md border px-1.5 py-0.5 hover:border-primary hover:text-primary"
            >
              {s.label}
            </a>
          ))}
        </div>
      )}
      {page.links.length > 0 && (
        <ul id={`${id}-links`} className="mt-2 space-y-0.5 text-xs" aria-label={t('mockupApp.leadsTo')}>
          {page.links.map((l, i) => {
            const target = byId.get(l.to);
            return (
              <li key={`${l.to}-${i}`} id={domId(id, 'link', i)} className="flex min-w-0 items-start gap-1.5">
                <ArrowRight className="mt-0.5 size-3 shrink-0 text-muted-foreground" aria-hidden />
                <span className="min-w-0">
                  {target ? (
                    <a href={mockupUrl(target.route)} target="_blank" rel="noreferrer noopener" className="font-medium text-info hover:underline">{target.title}</a>
                  ) : <span className="font-mono">{l.to}</span>}
                  {l.trigger && <span className="text-muted-foreground"> · {l.trigger}</span>}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </li>
  );
}

/**
 * The pages of the project's mockup app, each opening the app at that page (or in one of its states) in a
 * new tab. With `story`, only the pages that Story added or changed; otherwise grouped by Story.
 * Renders nothing when the project has no mockup app.
 */
export function MockupAppPages({ id, story }: { id: string; story?: string }) {
  const { t, errorText } = useI18n();
  const s = useSnapshot();
  const { fileMap } = useStore();
  const { exists, pages, error, loading } = useMockupPages();
  if (!exists && !fileMap.has(MOCKUP_APP)) return null;

  const header = (
    <header id={`${id}-header`} className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <div className="min-w-0">
        <h3 id={`${id}-title`} className="text-sm font-semibold">{t('mockupApp.title')}</h3>
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">{t('mockupApp.hint')}</p>
      </div>
      {fileMap.has(MOCKUP_APP) && <OpenApp id={`${id}-open`} />}
    </header>
  );

  let body;
  if (!exists) body = <Empty id={`${id}-no-pages`} title={t('mockupApp.noPagesTitle')} hint={MOCKUP_PAGES} />;
  else if (error != null) body = <ErrorNote id={`${id}-error`} message={error instanceof SyntaxError ? `${MOCKUP_PAGES}: ${error.message}` : errorText(error)} />;
  else if (loading || !pages) body = <Loading id={`${id}-loading`} />;
  else {
    const byId = new Map(pages.pages.map((p) => [p.id, p]));
    const card = (p: MockupPage, prefix: string, showStories: boolean) => (
      <PageCard key={p.id} id={domId(prefix, 'page', p.id)} page={p} byId={byId} showStories={showStories} />
    );
    if (story) {
      const mine = pages.pages.filter((p) => p.stories.includes(story));
      body = mine.length
        ? <ul id={`${id}-pages`} className="grid gap-3 lg:grid-cols-2">{mine.map((p) => card(p, id, true))}</ul>
        : <Empty id={`${id}-none`} title={t('mockupApp.noPagesForStory', { id: story })} hint={t('mockupApp.noPagesForStoryHint')} />;
    } else {
      const groups = groupByStory(pages.pages, s.backlog.map((i) => i.id));
      body = groups.length ? (
        <div id={`${id}-groups`} className="space-y-5">
          {groups.map((g) => {
            const groupId = g.story === null ? `${id}-group-other` : domId(id, 'group', g.story);
            const title = g.story ? s.backlog.find((i) => i.id === g.story)?.title : undefined;
            return (
              <section key={g.story ?? ''} id={groupId}>
                <h4 id={`${groupId}-title`} className="mb-2 flex flex-wrap items-center gap-2 text-sm font-semibold">
                  {g.story === null ? t('design.other') : <StoryLink linkId={`${groupId}-link`} id={g.story} className="text-sm" />}
                  {title && <span className="font-normal text-muted-foreground">{title}</span>}
                </h4>
                <ul className="grid gap-3 lg:grid-cols-2">{g.pages.map((p) => card(p, groupId, false))}</ul>
              </section>
            );
          })}
        </div>
      ) : <Empty id={`${id}-empty`} title={t('mockupApp.noPagesTitle')} hint={MOCKUP_PAGES} />;
    }
  }

  return <section id={id}>{header}{body}</section>;
}

/**
 * The mockup app in a frame. With `story`, it opens at the first page that Story added or changed, so an approval
 * shows what it is about; the panel inside the app reaches every other page.
 */
export function MockupAppPreview({ id, story }: { id: string; story?: string }) {
  const { pages } = useMockupPages();
  const first = story ? pages?.pages.find((p) => p.stories.includes(story)) : undefined;
  return <HtmlPreview id={id} path={MOCKUP_APP} height={560} hash={first?.route} title={first?.title} />;
}
