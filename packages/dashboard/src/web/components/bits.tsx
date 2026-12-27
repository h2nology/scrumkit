import { AlertCircle, CheckCircle2, ChevronLeft, ChevronRight, Circle, CircleDot, Clock, ExternalLink, FileQuestion, Loader2, MinusCircle, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useI18n } from '@/i18n';
import { fileUrl } from '@/lib/api';
import { STORY_STATUS_VARIANT } from '@/lib/format';
import type { StepStatus } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Badge } from './ui/badge';
import { Button } from './ui/button';

/** The icon and color of a step (of Sprint 0 or of a Story) by its status. */
export const STEP_ICON: Record<StepStatus, { icon: LucideIcon; cls: string }> = {
  pending: { icon: Circle, cls: 'text-muted-foreground/50' },
  in_progress: { icon: CircleDot, cls: 'text-warning' },
  done: { icon: CheckCircle2, cls: 'text-success' },
  skipped: { icon: MinusCircle, cls: 'text-muted-foreground' },
  deferred: { icon: Clock, cls: 'text-info' },
};

/** The ids below are derived from `id`: `<id>-title`, `<id>-description`, `<id>-actions`. The other components here follow the same pattern. */
export function PageHeader({ id, title, description, actions }: { id: string; title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div id={id} className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 id={`${id}-title`} className="break-words text-xl font-semibold tracking-tight">{title}</h1>
        {description && <p id={`${id}-description`} className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div id={`${id}-actions`} className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Empty({ id, icon: Icon = FileQuestion, title, hint, className }: { id: string; icon?: LucideIcon; title: string; hint?: ReactNode; className?: string }) {
  return (
    <div id={id} className={cn('flex flex-col items-center justify-center rounded-lg border border-dashed px-6 py-10 text-center', className)}>
      <Icon className="mb-3 size-7 text-muted-foreground/60" aria-hidden />
      <p id={`${id}-title`} className="text-sm font-medium">{title}</p>
      {hint && <p id={`${id}-hint`} className="mt-1 max-w-md break-words text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function Loading({ id, label }: { id: string; label?: string }) {
  const { t } = useI18n();
  return (
    <div id={id} className="flex items-center gap-2 py-6 text-sm text-muted-foreground" role="status">
      <Loader2 className="size-4 animate-spin" aria-hidden /> {label ?? t('common.loading')}
    </div>
  );
}

export function ErrorNote({ id, message }: { id: string; message: string }) {
  return (
    <div id={id} className="flex items-start gap-2 rounded-md border border-destructive/30 bg-danger-soft px-3 py-2 text-sm text-destructive" role="alert">
      <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span className="whitespace-pre-wrap">{message}</span>
    </div>
  );
}

/** Moves through a list that is sorted from new to old. `page` counts from 0; nothing is shown when there is only one page. */
export function Pager({ id, label, page, pages, onPage, className }: { id: string; label: string; page: number; pages: number; onPage: (page: number) => void; className?: string }) {
  const { t } = useI18n();
  if (pages < 2) return null;
  return (
    <nav id={id} aria-label={label} className={cn('flex items-center justify-between gap-3', className)}>
      <Button id={`${id}-newer`} variant="outline" size="icon" className="size-8" disabled={page === 0} aria-label={t('common.pageNewer')} title={t('common.pageNewer')} onClick={() => onPage(page - 1)}><ChevronLeft /></Button>
      <span id={`${id}-current`} className="text-xs tabular-nums text-muted-foreground">{page + 1} / {pages}</span>
      <Button id={`${id}-older`} variant="outline" size="icon" className="size-8" disabled={page === pages - 1} aria-label={t('common.pageOlder')} title={t('common.pageOlder')} onClick={() => onPage(page + 1)}><ChevronRight /></Button>
    </nav>
  );
}

export function StoryStatusBadge({ id, status }: { id?: string; status: string }) {
  const { tx } = useI18n();
  return <Badge id={id} variant={STORY_STATUS_VARIANT[status] ?? 'outline'}>{tx('storyStatus', status)}</Badge>;
}

/** `id` is the Story id; `linkId` is the DOM id of the link, given by the parent because the same Story can be linked several times on a page. */
export function StoryLink({ id, linkId, className }: { id: string; linkId: string; className?: string }) {
  return (
    <Link id={linkId} to={`/stories/${id}`} className={cn('font-mono text-xs font-medium text-info hover:underline', className)}>
      {id}
    </Link>
  );
}

export function OpenInNewTab({ id, path, label }: { id: string; path: string; label?: string }) {
  const { t } = useI18n();
  return (
    <a id={id} href={fileUrl(path)} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 text-xs text-info hover:underline">
      <ExternalLink className="size-3" aria-hidden /> {label ?? t('common.openInNewTab')}
    </a>
  );
}

export function Stat({ id, label, value, sub, tone }: { id: string; label: string; value: ReactNode; sub?: ReactNode; tone?: 'success' | 'warning' | 'danger' }) {
  return (
    <div id={id} className="rounded-lg border bg-card px-4 py-3">
      <div id={`${id}-label`} className="text-xs text-muted-foreground">{label}</div>
      <div
        id={`${id}-value`}
        className={cn(
          'mt-1 text-2xl font-semibold tabular-nums leading-tight',
          tone === 'success' && 'text-success',
          tone === 'warning' && 'text-warning',
          tone === 'danger' && 'text-destructive',
        )}
      >
        {value}
      </div>
      {sub && <div id={`${id}-sub`} className="mt-0.5 text-xs text-muted-foreground">{sub}</div>}
    </div>
  );
}
