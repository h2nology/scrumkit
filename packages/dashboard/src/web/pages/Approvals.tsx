import { CheckCheck, ChevronDown, ChevronLeft, ChevronRight, Inbox, Search, X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ApprovalDetail, ApprovalStatusBadge, RiskBadge } from '@/components/ApprovalDetail';
import { Empty, PageHeader } from '@/components/bits';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useI18n } from '@/i18n';
import { NO_FILTER, approvalHistory, filterHistory, filterSearch, isFiltered, pageOf, readFilter, sprintKey, type HistoryFilter } from '@/lib/approvals';
import { domId } from '@/lib/ids';
import { useSnapshot } from '@/lib/store';
import type { Approval } from '@/lib/types';
import { cn } from '@/lib/utils';

/** How many decided approvals are on one page of the history: few enough that the list needs no scrollbar of its own. */
const PAGE_SIZE = 8;

function Item({ a, active, search }: { a: Approval; active: boolean; search: string }) {
  const { tx, ago } = useI18n();
  const high = a.type === 'cloud-change' && a.payload?.risk === 'high';
  return (
    <li id={domId('approvals-item', a.id)}>
      <Link
        id={domId('approvals-link', a.id)}
        to={{ pathname: `/approvals/${a.id}`, search }}
        aria-current={active ? 'page' : undefined}
        className={cn(
          'block rounded-md border-l-[3px] px-3 py-2 transition-colors duration-150',
          active ? 'bg-accent' : 'hover:bg-accent/50',
          a.status !== 'pending' ? 'border-l-transparent' : high ? 'border-l-destructive' : 'border-l-warning',
        )}
      >
        <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
          <span className="shrink-0 font-mono">{a.id}</span>
          <span className="truncate">{tx('approvalType', a.type)}</span>
          <span className="ml-auto shrink-0 whitespace-nowrap">{ago(a.status === 'pending' ? a.requestedAt : a.decidedAt)}</span>
        </div>
        <div className={cn('mt-0.5 line-clamp-2 break-words text-[13px] leading-snug', a.status === 'pending' ? 'font-semibold' : 'text-foreground/80')}>{a.title}</div>
        <div className="mt-1 flex flex-wrap gap-1">
          {a.type === 'cloud-change' && <RiskBadge />}
          {a.status !== 'pending' && <ApprovalStatusBadge approval={a} />}
          {a.context?.story && <Badge variant="outline" className="font-mono">{a.context.story}</Badge>}
        </div>
      </Link>
    </li>
  );
}

function FilterSelect({ id, label, value, onChange, children }: { id: string; label: string; value: string; onChange: (v: string) => void; children: ReactNode }) {
  return (
    <span className="relative flex min-w-0 items-center">
      <select
        id={id}
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn(
          'h-8 w-full min-w-0 cursor-pointer appearance-none truncate rounded-md border bg-card pl-2.5 pr-7 text-xs transition-colors duration-150 hover:bg-accent',
          value ? 'border-primary font-medium text-foreground' : 'text-muted-foreground',
        )}
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2 size-3.5 text-muted-foreground" aria-hidden />
    </span>
  );
}

/** The decided approvals, the latest first, page by page, with a search and filters to find an older one. */
function History({ history, openId, filter, onFilter, search }: { history: Approval[]; openId?: string; filter: HistoryFilter; onFilter: (f: HistoryFilter) => void; search: string }) {
  const { t, tx } = useI18n();
  const filtered = isFiltered(filter);
  const matches = filterHistory(history, filter, (type) => tx('approvalType', type));
  // Starts on the page of the open approval, so the list shows where you are.
  const [wanted, setWanted] = useState(() => Math.floor(Math.max(matches.findIndex((a) => a.id === openId), 0) / PAGE_SIZE));
  const { items, page, pages } = pageOf(matches, wanted, PAGE_SIZE);
  const set = (change: Partial<HistoryFilter>) => {
    setWanted(0);
    onFilter({ ...filter, ...change });
  };
  // Only values that occur; the current one stays in the list even when nothing has it any more.
  const values = (of: (a: Approval) => string, current: string) => [...new Set([...history.map(of), ...(current ? [current] : [])])];
  const types = values((a) => a.type, filter.type).sort((a, b) => tx('approvalType', a).localeCompare(tx('approvalType', b)));
  const sprints = values(sprintKey, filter.sprint).sort((a, b) => (Number(b) || 0) - (Number(a) || 0));

  return (
    <div id="approvals-history">
      {(history.length > PAGE_SIZE || filtered) && (
        <div id="approvals-history-filter" role="search" className="mb-2 space-y-1.5">
          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute left-2.5 size-3.5 text-muted-foreground" aria-hidden />
            <input
              id="approvals-history-search"
              type="text"
              aria-label={t('approvals.search')}
              placeholder={t('approvals.search')}
              value={filter.q}
              onChange={(e) => set({ q: e.target.value })}
              autoComplete="off"
              spellCheck={false}
              className="h-8 w-full rounded-md border border-input bg-card pl-8 pr-2.5 text-xs placeholder:text-muted-foreground"
            />
          </div>
          <FilterSelect id="approvals-history-type" label={t('approvals.filterType')} value={filter.type} onChange={(type) => set({ type })}>
            <option value="">{t('approvals.allTypes')}</option>
            {types.map((v) => <option key={v} value={v}>{tx('approvalType', v)}</option>)}
          </FilterSelect>
          <div className="grid grid-cols-2 gap-1.5">
            <FilterSelect id="approvals-history-status" label={t('approvals.filterStatus')} value={filter.status} onChange={(status) => set({ status })}>
              <option value="">{t('approvals.allStatuses')}</option>
              <option value="approved">{t('approvalStatus.approved')}</option>
              <option value="rejected">{t('approvalStatus.rejected')}</option>
            </FilterSelect>
            <FilterSelect id="approvals-history-sprint" label={t('approvals.filterSprint')} value={filter.sprint} onChange={(sprint) => set({ sprint })}>
              <option value="">{t('approvals.allSprints')}</option>
              {sprints.map((v) => <option key={v} value={v}>{v === 'none' ? t('approvals.noSprint') : t('common.sprintN', { n: v })}</option>)}
            </FilterSelect>
          </div>
          {filtered && (
            <div className="flex items-center justify-between gap-2 pl-1 text-xs text-muted-foreground">
              <span id="approvals-history-matches" role="status">{t('approvals.historyMatches', { count: matches.length, total: history.length })}</span>
              <Button id="approvals-history-clear" variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => set(NO_FILTER)}><X /> {t('approvals.clearFilter')}</Button>
            </div>
          )}
        </div>
      )}
      {items.length ? (
        <ul id="approvals-history-list" className="space-y-0.5">{items.map((a) => <Item key={a.id} a={a} active={openId === a.id} search={search} />)}</ul>
      ) : (
        <p id="approvals-history-empty" className="rounded-md border border-dashed px-3 py-3 text-xs text-muted-foreground">{t('approvals.noMatches')}</p>
      )}
      {pages > 1 && (
        <nav id="approvals-history-pages" aria-label={t('approvals.pages')} className="mt-2 flex items-center justify-between">
          <Button id="approvals-history-newer" variant="outline" size="icon" className="size-8" disabled={page === 0} aria-label={t('approvals.pageNewer')} title={t('approvals.pageNewer')} onClick={() => setWanted(page - 1)}><ChevronLeft /></Button>
          <span id="approvals-history-page" className="text-xs tabular-nums text-muted-foreground">{page + 1} / {pages}</span>
          <Button id="approvals-history-older" variant="outline" size="icon" className="size-8" disabled={page === pages - 1} aria-label={t('approvals.pageOlder')} title={t('approvals.pageOlder')} onClick={() => setWanted(page + 1)}><ChevronRight /></Button>
        </nav>
      )}
    </div>
  );
}

export function Approvals() {
  const { approvals } = useSnapshot();
  const { t } = useI18n();
  const { id } = useParams();
  const pending = approvals.filter((a) => a.status === 'pending');
  const history = approvalHistory(approvals);
  const [params, setParams] = useSearchParams();
  // The URL is updated in a transition, which would disturb typing (IME input above all), so the inputs use this state and the URL follows it.
  const [filter, setFilter] = useState(() => readFilter(params));
  const search = filterSearch(filter);
  const onFilter = (f: HistoryFilter) => {
    setFilter(f);
    setParams(new URLSearchParams(filterSearch(f)), { replace: true });
  };
  const selected = approvals.find((a) => a.id === id) ?? (id ? null : (pending[0] ?? null));
  const tabFor = () => {
    if (id && selected) return selected.status === 'pending' ? 'pending' : 'history';
    // The URL, not the state: the link in the main navigation has no filter and leads to what is pending.
    return history.length && (!pending.length || isFiltered(readFilter(params))) ? 'history' : 'pending';
  };
  const [tab, setTab] = useState(tabFor);
  // Follows the approval that is opened, but not its status: after a decision the list of what is still pending stays.
  useEffect(() => setTab(tabFor()), [id]);

  if (!approvals.length) {
    return (
      <div id="approvals-page">
        <PageHeader id="approvals-header" title={t('nav.approvals')} />
        <Empty id="approvals-empty" icon={Inbox} title={t('approvals.emptyTitle')} hint={t('approvals.emptyHint')} />
      </div>
    );
  }

  return (
    <div id="approvals-page">
      <PageHeader id="approvals-header" title={t('nav.approvals')} description={pending.length ? t('approvals.descPending', { count: pending.length }) : t('approvals.descNone')} />
      <div id="approvals-layout" className="grid gap-4 lg:grid-cols-[19rem_minmax(0,1fr)]">
        <aside id="approvals-sidebar" className="min-w-0">
          <Tabs idPrefix="approvals" value={tab} onValueChange={setTab}>
            <TabsList className="w-full">
              <TabsTrigger value="pending" className="flex-1">{t('approvals.pendingHeading', { count: pending.length })}</TabsTrigger>
              <TabsTrigger value="history" className="flex-1">{t('approvals.historyHeading', { count: history.length })}</TabsTrigger>
            </TabsList>
            <TabsContent value="pending">
              {pending.length ? (
                <ul id="approvals-pending-list" className="space-y-0.5">{pending.map((a) => <Item key={a.id} a={a} active={selected?.id === a.id} search={search} />)}</ul>
              ) : (
                <p id="approvals-pending-empty" className="flex items-center gap-2 rounded-md border border-dashed px-3 py-3 text-xs text-muted-foreground"><CheckCheck className="size-4 shrink-0 text-success" aria-hidden /> {t('approvals.allDone')}</p>
              )}
            </TabsContent>
            <TabsContent value="history">
              {history.length ? (
                <History history={history} openId={selected?.id} filter={filter} onFilter={onFilter} search={search} />
              ) : (
                <p id="approvals-history-none" className="rounded-md border border-dashed px-3 py-3 text-xs text-muted-foreground">{t('approvals.historyNone')}</p>
              )}
            </TabsContent>
          </Tabs>
        </aside>
        <section id="approvals-detail" className="min-w-0 rounded-lg border bg-card px-4 pt-4 md:px-6 md:pt-5 [&>article]:pb-5">
          {selected ? (
            <ApprovalDetail key={selected.id} approval={selected} />
          ) : (
            <Empty id="approvals-detail-empty" className="mb-5 border-0" icon={id ? Inbox : CheckCheck} title={id ? t('approvals.notFound', { id }) : t('approvals.nonePending')} hint={id ? undefined : t('approvals.nonePendingHint')} />
          )}
        </section>
      </div>
    </div>
  );
}
