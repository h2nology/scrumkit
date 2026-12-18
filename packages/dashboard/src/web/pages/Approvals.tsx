import { CheckCheck, Inbox } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { ApprovalDetail, ApprovalStatusBadge, RiskBadge } from '@/components/ApprovalDetail';
import { Empty, PageHeader } from '@/components/bits';
import { Badge } from '@/components/ui/badge';
import { useI18n } from '@/i18n';
import { domId } from '@/lib/ids';
import { useSnapshot } from '@/lib/store';
import type { Approval } from '@/lib/types';
import { cn } from '@/lib/utils';

function Item({ a, active }: { a: Approval; active: boolean }) {
  const { tx, ago } = useI18n();
  const high = a.type === 'cloud-change' && a.payload?.risk === 'high';
  return (
    <li id={domId('approvals-item', a.id)}>
      <Link
        id={domId('approvals-link', a.id)}
        to={`/approvals/${a.id}`}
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
          {a.type === 'cloud-change' && <RiskBadge risk={a.payload?.risk} />}
          {a.status !== 'pending' && <ApprovalStatusBadge approval={a} />}
          {a.context?.story && <Badge variant="outline" className="font-mono">{a.context.story}</Badge>}
        </div>
      </Link>
    </li>
  );
}

export function Approvals() {
  const { approvals } = useSnapshot();
  const { t } = useI18n();
  const { id } = useParams();
  const pending = approvals.filter((a) => a.status === 'pending');
  const history = approvals.filter((a) => a.status !== 'pending').sort((a, b) => (b.decidedAt ?? '').localeCompare(a.decidedAt ?? ''));
  const selected = approvals.find((a) => a.id === id) ?? (id ? null : (pending[0] ?? null));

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
        <aside id="approvals-sidebar" className="lg:sticky lg:top-4 lg:max-h-[calc(100vh-6rem)] lg:self-start lg:overflow-y-auto">
          <h2 id="approvals-pending-heading" className="mb-1 px-1 text-xs font-semibold text-muted-foreground">{t('approvals.pendingHeading', { count: pending.length })}</h2>
          {pending.length ? (
            <ul id="approvals-pending-list" className="space-y-0.5">{pending.map((a) => <Item key={a.id} a={a} active={selected?.id === a.id} />)}</ul>
          ) : (
            <p id="approvals-pending-empty" className="flex items-center gap-2 rounded-md border border-dashed px-3 py-3 text-xs text-muted-foreground"><CheckCheck className="size-4 shrink-0 text-success" aria-hidden /> {t('approvals.allDone')}</p>
          )}
          {history.length > 0 && (
            <>
              <h2 id="approvals-history-heading" className="mb-1 mt-4 px-1 text-xs font-semibold text-muted-foreground">{t('approvals.historyHeading', { count: history.length })}</h2>
              <ul id="approvals-history-list" className="space-y-0.5">{history.map((a) => <Item key={a.id} a={a} active={selected?.id === a.id} />)}</ul>
            </>
          )}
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
