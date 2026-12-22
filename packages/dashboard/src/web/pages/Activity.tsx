import { CircleDashed } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { Empty, PageHeader, Pager, StoryLink } from '@/components/bits';
import { Card, CardContent } from '@/components/ui/card';
import { useI18n } from '@/i18n';
import { describeEvent, type EventContext } from '@/i18n/describe';
import { pageOf } from '@/lib/format';
import { useSnapshot } from '@/lib/store';
import type { ScrumEvent } from '@/lib/types';
import { cn } from '@/lib/utils';

const PAGE_SIZE = 20;

function eventTone(type = '') {
  if (type.includes('rejected') || type.includes('aborted') || type.includes('reopened')) return 'bg-destructive';
  if (type.includes('requested')) return 'bg-warning';
  if (type.includes('approved') || type.includes('closed') || type.includes('checked')) return 'bg-success';
  return 'bg-muted-foreground/40';
}

/**
 * One page of the events, the latest first. `page` counts from 0.
 * An event row is `<id>-event-<n>`, where n is the position of the event in the log (0 is the oldest), so it stays the same as new events arrive.
 */
export function ActivityFeed({ id, events, page: wanted, onPage, context }: { id: string; events: ScrumEvent[]; page: number; onPage: (page: number) => void; context?: EventContext }) {
  const i18n = useI18n();
  const { t, time } = i18n;
  const { items: list, page, pages } = pageOf([...events].reverse(), wanted, PAGE_SIZE);
  if (!list.length) return <Empty id={`${id}-empty`} icon={CircleDashed} title={t('activity.emptyTitle')} hint={t('activity.emptyHint')} className="border-0 py-6" />;
  return (
    <>
    <ol id={id} className="space-y-0" aria-live="polite">
      {list.map((e, i) => {
        const eventId = `${id}-event-${events.length - 1 - page * PAGE_SIZE - i}`;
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
    <Pager id={`${id}-pages`} label={t('activity.pages')} page={page} pages={pages} onPage={onPage} className="mt-4 justify-center border-t pt-3" />
    </>
  );
}

export function Activity() {
  const s = useSnapshot();
  const { t } = useI18n();
  // The page is kept in the URL (counted from 1), so that coming back from a Story or an approval returns to it.
  const [params, setParams] = useSearchParams();
  const page = (Number.parseInt(params.get('page') ?? '', 10) || 1) - 1;
  const onPage = (n: number) => {
    setParams(n > 0 ? { page: String(n + 1) } : {}, { replace: true });
    window.scrollTo({ top: 0 });
  };
  return (
    <div id="activity-page">
      <PageHeader id="activity-header" title={t('nav.activity')} description={t('activity.description')} />
      <Card id="activity-card" className="w-full">
        <CardContent className="pt-4">
          <ActivityFeed id="activity-feed" events={s.events} page={page} onPage={onPage} context={s} />
        </CardContent>
      </Card>
    </div>
  );
}
