import { AlertTriangle, Check, CheckCircle2, Clock, Cloud, Hash, MessageSquare, ShieldAlert, Terminal, X, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useI18n } from '@/i18n';
import { api } from '@/lib/api';
import { domId } from '@/lib/ids';
import { useStore } from '@/lib/store';
import type { Approval, ApprovalOption } from '@/lib/types';
import { cn } from '@/lib/utils';
import { ArtifactCard, FileView, HtmlFrame } from './Artifact';
import { OpenInNewTab, StoryLink } from './bits';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Checkbox } from './ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './ui/dialog';
import { Label } from './ui/label';
import { Textarea } from './ui/textarea';

export function ApprovalStatusBadge({ id, approval }: { id?: string; approval: Approval }) {
  const { t } = useI18n();
  if (approval.status === 'approved') return <Badge id={id} variant="success"><CheckCircle2 /> {t('approvalStatus.approved')}</Badge>;
  if (approval.status === 'rejected') return <Badge id={id} variant="danger"><XCircle /> {t('approvalStatus.rejected')}</Badge>;
  return <Badge id={id} variant="warning"><Clock /> {t('approvalStatus.pending')}</Badge>;
}

export function RiskBadge({ id, risk }: { id?: string; risk?: string }) {
  const { t } = useI18n();
  if (risk === 'high') return <Badge id={id} variant="destructive"><ShieldAlert /> {t('risk.high')}</Badge>;
  return <Badge id={id} variant="warning"><Cloud /> {t('risk.change')}</Badge>;
}

function Field({ id, label, children, className }: { id: string; label: string; children: React.ReactNode; className?: string }) {
  return (
    <div id={id} className={className}>
      <dt className="mb-1 text-xs font-medium text-muted-foreground">{label}</dt>
      <dd className="text-sm">{children}</dd>
    </div>
  );
}

/** A cloud resource change: everything the user needs to know before deciding, in one place. */
function CloudPanel({ approval }: { approval: Approval }) {
  const { t } = useI18n();
  const id = domId('approval-cloud', approval.id);
  const p = approval.payload ?? {};
  const high = p.risk === 'high';
  return (
    <section
      id={id}
      className={cn('overflow-hidden rounded-lg border-2', high ? 'border-destructive bg-danger-soft/40' : 'border-warning/50 bg-warning-soft/30')}
      aria-label={t('approvals.cloud.aria')}
    >
      <header id={`${id}-header`} className={cn('flex flex-wrap items-center gap-2 px-4 py-2.5 text-sm font-semibold', high ? 'bg-destructive text-destructive-foreground' : 'bg-warning-soft text-warning')}>
        {high ? <ShieldAlert className="size-4 shrink-0" aria-hidden /> : <Cloud className="size-4 shrink-0" aria-hidden />}
        <span className="min-w-0">{high ? t('approvals.cloud.titleHigh') : t('approvals.cloud.title')}</span>
        <span className="ml-auto flex items-center gap-2 font-normal">
          {t('approvals.cloud.env')} <span id={`${id}-env`} className={cn('rounded px-1.5 py-0.5 font-mono text-xs font-semibold', high ? 'bg-black/20' : 'bg-card text-foreground')}>{p.env ?? t('approvals.cloud.envUnknown')}</span>
        </span>
      </header>
      <dl className="grid gap-4 p-4 sm:grid-cols-2">
        <Field id={`${id}-command`} label={t('approvals.cloud.command')} className="sm:col-span-2">
          <code className="flex items-start gap-2 rounded-md border bg-card px-3 py-2 font-mono text-[13px]">
            <Terminal className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-hidden />
            <span className="break-all">
              {p.cwd && p.cwd !== '.' && <span id={`${id}-cwd`} className="text-muted-foreground">{p.cwd}/ $ </span>}
              {p.command ?? t('common.notRecorded')}
            </span>
          </code>
        </Field>
        <Field id={`${id}-risk`} label={t('approvals.cloud.risk')}>
          <div className="flex flex-wrap items-center gap-2">
            <RiskBadge id={`${id}-risk-badge`} risk={p.risk} />
          </div>
          {!!p.reasons?.length && (
            <ul id={`${id}-reasons`} className="mt-2 list-disc space-y-0.5 pl-4 text-xs text-muted-foreground">
              {p.reasons.map((r, i) => <li key={i}>{r}</li>)}
            </ul>
          )}
        </Field>
        <Field id={`${id}-cost`} label={t('approvals.cloud.cost')}>{p.cost ? <span className="font-medium">{p.cost}</span> : <span className="text-muted-foreground">{t('approvals.cloud.costNone')}</span>}</Field>
        {(high || p.loss) && (
          <Field id={`${id}-loss`} label={t('approvals.cloud.loss')} className="sm:col-span-2">
            <div className={cn('flex items-start gap-2 rounded-md border px-3 py-2', high ? 'border-destructive/50 bg-card font-medium text-destructive' : 'bg-card')}>
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>{p.loss ?? t('approvals.cloud.lossNone')}</span>
            </div>
          </Field>
        )}
        <Field id={`${id}-plan`} label={t('approvals.cloud.plan')} className="sm:col-span-2">
          {p.planHash ? (
            <div className="space-y-1 text-xs">
              {p.planFile && <div className="break-all font-mono text-muted-foreground">{p.planFile}</div>}
              <div className="flex items-center gap-1.5 font-mono"><Hash className="size-3 shrink-0 text-muted-foreground" aria-hidden /><span className="break-all">{p.planHash}</span></div>
              <p className="text-muted-foreground">{t('approvals.cloud.planHashed')}</p>
            </div>
          ) : (
            <span className="text-xs text-muted-foreground">{t('approvals.cloud.planNone')}</span>
          )}
        </Field>
      </dl>
    </section>
  );
}

function OptionCards({ approvalId, options, value, onChange, disabled, chosen }: { approvalId: string; options: ApprovalOption[]; value: string | null; onChange: (id: string) => void; disabled: boolean; chosen?: string | null }) {
  const { t } = useI18n();
  const name = domId('approval-choice', approvalId);
  return (
    <fieldset id={domId('approval-options', approvalId)} disabled={disabled}>
      <legend id={domId('approval-options-legend', approvalId)} className="mb-2 text-sm font-semibold">{disabled ? t('approvals.optionsLegendDone') : t('approvals.optionsLegend')}</legend>
      <div className={cn('grid gap-3', options.length >= 3 ? 'xl:grid-cols-3 md:grid-cols-2' : options.length === 2 ? 'md:grid-cols-2' : '')}>
        {options.map((o) => {
          const selected = (disabled ? chosen : value) === o.id;
          const isHtml = /\.html?$/i.test(o.artifact ?? '');
          const id = domId('approval-option', approvalId, o.id);
          return (
            <div key={o.id} id={id} className={cn('flex flex-col overflow-hidden rounded-lg border-2 bg-card transition-colors', selected ? 'border-primary' : 'border-border', !disabled && !selected && 'hover:border-input')}>
              <label className={cn('flex items-center gap-2.5 px-3 py-2.5', !disabled && 'cursor-pointer', selected && 'bg-primary/8')}>
                <input id={`${id}-radio`} type="radio" name={name} value={o.id} checked={selected} onChange={() => onChange(o.id)} className="size-4 shrink-0 accent-[var(--primary)]" />
                <span className="min-w-0 flex-1">
                  <span id={`${id}-label`} className="block truncate text-sm font-semibold">{o.label}</span>
                  {o.description && <span className="block text-xs text-muted-foreground">{o.description}</span>}
                </span>
                {selected && <Badge className="shrink-0">{disabled ? t('approvals.optionChosen') : t('approvals.optionCurrent')}</Badge>}
              </label>
              {o.artifact && (
                <div id={`${id}-preview`} className="border-t p-2">
                  {isHtml ? <HtmlFrame id={`${id}-frame`} path={o.artifact} height={280} title={o.label} className="rounded" /> : <div className="max-h-72 overflow-auto"><FileView id={`${id}-file`} path={o.artifact} /></div>}
                  <div className="mt-1.5 flex justify-end"><OpenInNewTab id={`${id}-open`} path={o.artifact} /></div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </fieldset>
  );
}

export function ApprovalDetail({ approval }: { approval: Approval }) {
  const { refresh } = useStore();
  const { t, tx, rich, time, ago, errorText } = useI18n();
  const options = approval.options ?? [];
  const pending = approval.status === 'pending';
  const isCloud = approval.type === 'cloud-change';
  const high = isCloud && approval.payload?.risk === 'high';
  const envName = String(approval.payload?.env ?? '');

  const [choice, setChoice] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [comment, setComment] = useState('');
  const [commentError, setCommentError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [understood, setUnderstood] = useState(false);
  const [typed, setTyped] = useState('');
  // DOM ids of this approval's elements: `approval-<element>-<approval id>`.
  const el = (element: string) => domId('approval', element, approval.id);
  const commentId = el('reject-comment');

  useEffect(() => {
    setChoice(null);
    setRejecting(false);
    setComment('');
    setCommentError(false);
    setConfirmOpen(false);
    setUnderstood(false);
    setTyped('');
  }, [approval.id]);

  async function decide(status: 'approved' | 'rejected') {
    setBusy(true);
    try {
      await api.decide(approval.id, { status, comment: status === 'rejected' ? comment.trim() : '', choice: status === 'approved' ? choice : null });
      toast.success(t(status === 'approved' ? 'approvals.toastApproved' : 'approvals.toastRejected', { id: approval.id }), { description: approval.title });
      setConfirmOpen(false);
      setRejecting(false);
      await refresh();
    } catch (e) {
      toast.error(t('errors.actionFailed'), { description: errorText(e) });
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  function onApprove() {
    if (options.length && !choice) {
      toast.error(t('approvals.toastChooseFirst'));
      return;
    }
    if (high) setConfirmOpen(true);
    else void decide('approved');
  }

  function onReject() {
    if (!comment.trim()) {
      setCommentError(true);
      return;
    }
    void decide('rejected');
  }

  const chosenLabel = options.find((o) => o.id === (pending ? choice : approval.choice))?.label;
  const env = <b className="font-mono text-foreground">{envName}</b>;

  return (
    <article id={el('card')} className="flex min-h-0 flex-col">
      <header id={el('header')} className="mb-4">
        <div id={el('meta')} className="mb-1.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span className="font-mono font-medium text-foreground">{approval.id}</span>
          <Badge id={el('type')} variant="outline">{tx('approvalType', approval.type)}</Badge>
          {isCloud && <RiskBadge id={el('risk')} risk={approval.payload?.risk} />}
          <ApprovalStatusBadge id={el('status')} approval={approval} />
          {approval.context?.story && <StoryLink linkId={el('story-link')} id={approval.context.story} />}
          {approval.context?.sprint != null && <span>{t('common.sprintN', { n: approval.context.sprint })}</span>}
          <span title={approval.requestedAt ?? ''}>{t('approvals.requested', { time: ago(approval.requestedAt) })}</span>
        </div>
        <h2 id={el('title')} className="break-words text-lg font-semibold leading-snug">{approval.title}</h2>
        {approval.summary && <p id={el('summary')} className="mt-1.5 whitespace-pre-wrap break-words text-sm text-foreground/85">{approval.summary}</p>}
      </header>

      <div id={el('body')} className="space-y-4">
        {!pending && (
          <div id={el('decision')} className={cn('rounded-lg border px-4 py-3 text-sm', approval.status === 'approved' ? 'border-success/30 bg-success-soft' : 'border-destructive/30 bg-danger-soft')}>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className={cn('flex items-center gap-1.5 font-semibold', approval.status === 'approved' ? 'text-success' : 'text-destructive')}>
                {approval.status === 'approved' ? <CheckCircle2 className="size-4" aria-hidden /> : <XCircle className="size-4" aria-hidden />}
                {tx('approvalStatus', approval.status)}
              </span>
              <span className="text-xs text-muted-foreground">
                {time(approval.decidedAt)} · {tx('approvals.decidedVia', approval.decidedVia, t('approvals.decidedVia.unknown'))}
              </span>
              {chosenLabel && <Badge>{t('approvals.chose', { label: chosenLabel })}</Badge>}
              {isCloud && approval.status === 'approved' && (
                <Badge variant={approval.consumedAt ? 'secondary' : 'info'}>{approval.consumedAt ? t('approvals.executedAt', { time: time(approval.consumedAt) }) : t('approvals.notExecuted')}</Badge>
              )}
            </div>
            {approval.comment && (
              <p id={el('decision-comment')} className="mt-2 flex items-start gap-2"><MessageSquare className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-hidden /><span className="whitespace-pre-wrap break-words">{approval.comment}</span></p>
            )}
          </div>
        )}

        {isCloud && <CloudPanel approval={approval} />}
        {options.length > 0 && <OptionCards approvalId={approval.id} options={options} value={choice} onChange={setChoice} disabled={!pending || busy} chosen={approval.choice} />}
        {(approval.artifacts ?? []).map((p) => <ArtifactCard key={p} id={domId('approval-artifact', approval.id, p)} path={p} docsBase={`/approvals/${approval.id}`} story={approval.context?.story ?? undefined} />)}
        {!isCloud && !options.length && !(approval.artifacts ?? []).length && (
          <p id={el('no-artifacts')} className="rounded-md border border-dashed px-3 py-4 text-center text-xs text-muted-foreground">{t('approvals.noArtifacts')}</p>
        )}
      </div>

      {pending && (
        <footer id={el('actions')} className="sticky bottom-0 z-10 -mx-4 mt-5 border-t bg-card/95 px-4 py-3 backdrop-blur md:-mx-6 md:px-6">
          {rejecting ? (
            <div id={el('reject-form')} className="space-y-2">
              <Label id={el('reject-label')} htmlFor={commentId}>{t('approvals.rejectReason')} <span className="text-destructive">*</span></Label>
              <Textarea
                id={commentId}
                autoFocus
                value={comment}
                aria-invalid={commentError}
                aria-describedby={el('reject-help')}
                placeholder={t('approvals.rejectPlaceholder')}
                onChange={(e) => {
                  setComment(e.target.value);
                  if (e.target.value.trim()) setCommentError(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) onReject();
                }}
              />
              <p id={el('reject-help')} className={cn('text-xs', commentError ? 'text-destructive' : 'text-muted-foreground')} role={commentError ? 'alert' : undefined}>
                {commentError ? t('approvals.rejectRequired') : t('approvals.rejectHelp')}
              </p>
              <div className="flex flex-wrap justify-end gap-2">
                <Button id={el('reject-cancel')} variant="ghost" disabled={busy} onClick={() => { setRejecting(false); setCommentError(false); }}>{t('common.cancel')}</Button>
                <Button id={el('reject-confirm')} variant="destructive" disabled={busy} onClick={onReject}><X /> {t('approvals.rejectConfirm')}</Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p id={el('hint')} className="min-w-0 text-xs text-muted-foreground">
                {options.length ? (choice ? t('approvals.hintChosen', { label: chosenLabel ?? '' }) : t('approvals.hintChoose')) : high ? t('approvals.hintHigh') : t('approvals.hintWaiting')}
              </p>
              <div className="ml-auto flex flex-wrap justify-end gap-2">
                <Button id={el('reject')} variant="outline" disabled={busy} onClick={() => setRejecting(true)}><X /> {t('approvals.reject')}</Button>
                <Button id={el('approve')} variant={high ? 'destructive' : 'default'} disabled={busy || (options.length > 0 && !choice)} onClick={onApprove}>
                  {high ? <ShieldAlert /> : <Check />} {options.length ? t('approvals.approveChoice') : high ? t('approvals.approveHigh') : isCloud ? t('approvals.approveRun') : t('approvals.approve')}
                </Button>
              </div>
            </div>
          )}
        </footer>
      )}

      <Dialog open={confirmOpen} onOpenChange={(o) => !busy && setConfirmOpen(o)}>
        <DialogContent id={el('confirm-dialog')} closeId={el('confirm-close')}>
          <DialogHeader>
            <DialogTitle id={el('confirm-title')} className="flex items-center gap-2 text-destructive"><ShieldAlert className="size-5 shrink-0" aria-hidden /> {t('approvals.confirm.title')}</DialogTitle>
            <DialogDescription id={el('confirm-description')}>{rich('approvals.confirm.description', { env })}</DialogDescription>
          </DialogHeader>
          <code id={el('confirm-command')} className="block break-all rounded-md border bg-muted px-3 py-2 font-mono text-xs">{approval.payload?.command}</code>
          <div id={el('confirm-loss')} className="rounded-md border border-destructive/40 bg-danger-soft px-3 py-2 text-sm">
            <div className="mb-0.5 text-xs font-medium text-destructive">{t('approvals.cloud.loss')}</div>
            {approval.payload?.loss ?? t('approvals.cloud.lossNone')}
          </div>
          <div className="flex items-start gap-2.5">
            <Checkbox id={el('confirm-ack')} checked={understood} onCheckedChange={(v) => setUnderstood(v === true)} className="mt-0.5" />
            <Label id={el('confirm-ack-label')} htmlFor={el('confirm-ack')} className="font-normal">{t('approvals.confirm.ack')}</Label>
          </div>
          <div className="space-y-1.5">
            <Label id={el('confirm-env-label')} htmlFor={el('confirm-env')} className="block font-normal">{rich('approvals.confirm.typeEnv', { env: <b className="font-mono">{envName}</b> })}</Label>
            <input
              id={el('confirm-env')}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              spellCheck={false}
              className="h-9 w-full rounded-md border border-input bg-card px-3 font-mono text-sm"
            />
          </div>
          <DialogFooter>
            <Button id={el('confirm-cancel')} variant="ghost" disabled={busy} onClick={() => setConfirmOpen(false)}>{t('common.cancel')}</Button>
            <Button id={el('confirm-approve')} variant="destructive" disabled={busy || !understood || typed.trim() !== envName} onClick={() => void decide('approved')}>
              <ShieldAlert /> {t('approvals.approveRun')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </article>
  );
}
