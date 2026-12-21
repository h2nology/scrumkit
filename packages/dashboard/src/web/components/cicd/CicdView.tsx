import { AlertTriangle, ArrowRight, Check, CheckCircle2, GitBranch, GitMerge, Hand, KeyRound, Lock, NotebookText, Rocket, ShieldCheck, Workflow, Zap, type LucideIcon } from 'lucide-react';
import { Suspense, useCallback, useMemo, useState, type ReactNode } from 'react';
import { useI18n } from '@/i18n';
import { domId } from '@/lib/ids';
import { useSnapshot } from '@/lib/store';
import { cn } from '@/lib/utils';
import { Grid, Mono, SchemaErrorView, td } from '../spec';
import { Badge } from '../ui/badge';
import { parseCicd, unverifiedDeploys, type CicdDesign, type Pipeline, type Release } from './parse';
import { serviceInfo } from './services';
import { KIND_ICON, PipelineDiagram } from './PipelineDiagram';

/** The icon of a service, or a generic one for a service the dashboard does not know. */
function ServiceIcon({ service, className }: { service: string; className?: string }) {
  const Icon = serviceInfo(service).icon;
  if (!Icon) return <Workflow className={cn('text-muted-foreground', className)} aria-hidden />;
  return (
    <Suspense fallback={<Workflow className={cn('text-muted-foreground', className)} aria-hidden />}>
      <Icon className={className} width="100%" height="100%" aria-hidden />
    </Suspense>
  );
}

function useServiceName() {
  const { t } = useI18n();
  return useCallback((service: string) => (service === 'other' ? t('cicd.serviceOther') : serviceInfo(service).name), [t]);
}

/** Access methods that store no long-lived key. */
const SAFE_ACCESS = new Set(['oidc', 'service-role']);

const ENV_TONE: Record<string, string> = { dev: 'border-t-success', staging: 'border-t-warning', prod: 'border-t-destructive' };

/** A production-like environment: registered as prod, or named so. */
const isProd = (name: string, kind?: string) => kind === 'prod' || (!kind && /^(prod|production|prd|live)$/i.test(name));

function Section({ id, icon: Icon, title, hint, children }: { id: string; icon: LucideIcon; title: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="space-y-2.5">
      <div>
        <h3 id={`${id}-title`} className="flex items-center gap-2 text-sm font-semibold">
          <Icon className="size-4 text-muted-foreground" aria-hidden /> {title}
        </h3>
        {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

function PipelineCard({ id, pipeline }: { id: string; pipeline: Pipeline }) {
  const { t, tx } = useI18n();
  const serviceName = useServiceName();
  const [selected, setSelected] = useState<string | undefined>();
  // The second line of a job's card: where it releases to, and the service that runs it when that is not the pipeline's.
  const subtitle = useCallback(
    (job: Pipeline['jobs'][number]) => [job.environment && t('cicd.toEnv', { env: job.environment }), job.service && serviceName(job.service)].filter(Boolean).join(' · ') || undefined,
    [t, serviceName],
  );
  const toggle = (job: string) => setSelected((cur) => (cur === job ? undefined : job));
  const unverified = useMemo(() => unverifiedDeploys(pipeline), [pipeline]);

  return (
    <div id={id} className="space-y-3 rounded-lg border bg-card p-4">
      <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h4 id={`${id}-name`} className="font-semibold">{pipeline.name}</h4>
        {pipeline.service && (
          <Badge id={`${id}-service`} variant="outline" className="gap-1.5">
            <span className="inline-flex size-3.5"><ServiceIcon service={pipeline.service} className="size-3.5" /></span> {serviceName(pipeline.service)}
          </Badge>
        )}
        {pipeline.file && <Mono className="text-muted-foreground">{pipeline.file}</Mono>}
        {pipeline.on.length > 0 && (
          <span id={`${id}-on`} className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            <Zap className="size-3.5" aria-hidden /> {t('cicd.on')}
            {pipeline.on.map((o) => <Badge key={o} variant="outline">{o}</Badge>)}
          </span>
        )}
      </header>
      {pipeline.description && <p className="text-sm text-muted-foreground">{pipeline.description}</p>}
      {unverified.length > 0 && (
        <p id={`${id}-no-smoke`} className="flex items-start gap-1.5 rounded-md bg-danger-soft px-2.5 py-1.5 text-[13px] text-destructive">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden /> {t('cicd.noSmoke', { jobs: unverified.join(', ') })}
        </p>
      )}
      <PipelineDiagram id={`${id}-diagram`} pipeline={pipeline} selected={selected} onSelect={toggle} subtitle={subtitle} />
      <Grid id={`${id}-jobs`} head={[t('cicd.job'), t('cicd.run'), t('cicd.gate'), t('cicd.needs')]}>
        {pipeline.jobs.map((j) => {
          const Icon = KIND_ICON[j.kind];
          return (
            <tr key={j.name} id={domId(id, 'job', j.name)} onClick={() => toggle(j.name)} className={cn('cursor-pointer transition-colors hover:bg-accent/40', selected === j.name && 'bg-accent')}>
              <td className={cn(td, 'whitespace-nowrap')}>
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Icon className="size-3.5 text-muted-foreground" aria-hidden /> {j.name}
                  {j.required && <Lock className="size-3 text-muted-foreground" aria-label={t('cicd.requiredHint')} />}
                </span>
                <span className="block pl-5 text-[11px] text-muted-foreground">
                  {tx('cicd.kind', j.kind)}
                  {j.environment && ` · ${j.environment}`}
                  {j.service && ` · ${serviceName(j.service)}`}
                </span>
              </td>
              <td className={td}>
                {j.run ? <Mono className="whitespace-pre-wrap break-all">{j.run}</Mono> : '—'}
                {j.description && <p className="mt-1 text-xs text-muted-foreground">{j.description}</p>}
              </td>
              <td className={cn(td, 'text-[13px]')}>{j.gate ? <span className="inline-flex items-start gap-1 text-warning"><ShieldCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden />{j.gate}</span> : '—'}</td>
              <td className={td}><div className="flex flex-wrap gap-1">{j.needs.length ? j.needs.map((n) => <Badge key={n} variant="outline">{n}</Badge>) : '—'}</div></td>
            </tr>
          );
        })}
      </Grid>
    </div>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-[11px] font-medium text-muted-foreground">{label}</dt>
      <dd className="text-[13px]">{children}</dd>
    </div>
  );
}

function ReleaseCard({ id, release, design }: { id: string; release: Release; design: CicdDesign }) {
  const { t, tx } = useI18n();
  const s = useSnapshot();
  const env = s.environments?.environments?.find((e) => e.name === release.environment);
  const accesses = design.cloudAccess.filter((a) => a.environment === release.environment);
  const unguarded = !release.approval && isProd(release.environment, env?.kind);

  return (
    <div id={id} className={cn('flex w-full min-w-0 flex-1 flex-col gap-3 rounded-lg border border-t-4 bg-card p-3.5', ENV_TONE[env?.kind ?? (isProd(release.environment) ? 'prod' : '')] ?? 'border-t-border')}>
      <header className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h4 className="font-mono text-[15px] font-semibold">{release.environment}</h4>
          {env && <Badge variant="outline">{tx('envKind', env.kind)}</Badge>}
        </div>
        {env && (
          <p className="text-[11px] text-muted-foreground">
            <span className="uppercase">{env.provider}</span>
            {env.accountId && <> · <span className="font-mono">{env.accountId}</span></>}
            {env.region && <> · <span className="font-mono">{env.region}</span></>}
          </p>
        )}
      </header>

      {release.approval ? (
        <p id={`${id}-approval`} className="flex items-start gap-1.5 rounded-md bg-warning-soft px-2.5 py-1.5 text-[13px] text-warning">
          <Hand className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <span><span className="font-medium">{t('cicd.approvalBy')}</span> {release.approval}</span>
        </p>
      ) : unguarded ? (
        <p id={`${id}-approval`} className="flex items-start gap-1.5 rounded-md bg-danger-soft px-2.5 py-1.5 text-[13px] text-destructive">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden /> {t('cicd.noApprovalProd')}
        </p>
      ) : (
        <p id={`${id}-approval`} className="flex items-center gap-1.5 text-[13px] text-success">
          <Zap className="size-3.5" aria-hidden /> {t('cicd.automatic')}
        </p>
      )}

      <dl className="space-y-2">
        <Fact label={t('cicd.trigger')}>{release.trigger}</Fact>
        {release.method && <Fact label={t('cicd.method')}>{tx('cicd.methodName', release.method)}</Fact>}
        {release.migrations && <Fact label={t('cicd.migrations')}>{release.migrations}</Fact>}
        {release.verify && <Fact label={t('cicd.verify')}>{release.verify}</Fact>}
        {release.rollback && <Fact label={t('cicd.rollback')}>{release.rollback}</Fact>}
        {accesses.map((access) => (
          <Fact key={access.use} label={access.use === 'plan' ? t('cicd.cloudAccessPlan') : t('cicd.cloudAccess')}>
            <span className="flex flex-wrap items-center gap-1.5">
              {SAFE_ACCESS.has(access.method) ? (
                <Badge variant="success" className="gap-1"><ShieldCheck className="size-3" /> {tx('cicd.accessMethod', access.method)}</Badge>
              ) : access.method === 'access-key' ? (
                <Badge variant="danger" className="gap-1" title={t('cicd.accessKeyHint')}><AlertTriangle className="size-3" /> {tx('cicd.accessMethod', access.method)}</Badge>
              ) : (
                <Badge variant="outline">{tx('cicd.accessMethod', access.method)}</Badge>
              )}
              {access.identity && <Mono className="break-all text-muted-foreground">{access.identity}</Mono>}
            </span>
            {access.permissions && <span className="mt-0.5 block text-xs text-muted-foreground">{access.permissions}</span>}
          </Fact>
        ))}
      </dl>
    </div>
  );
}

/** The CI/CD design: pipelines as diagrams, the release flow through the environments, branching, and the secrets. */
export function CicdView({ id, source, notes }: { id: string; source: string; notes?: ReactNode }) {
  const { t, tx } = useI18n();
  const serviceName = useServiceName();
  const parsed = useMemo(() => parseCicd(source), [source]);
  if (!parsed.ok) return <SchemaErrorView id={id} error={parsed.error} source={source} />;
  const d = parsed.design;
  // Every service the design uses: its own first, then those of single pipelines and jobs.
  const services = [...new Set([d.service, ...d.pipelines.flatMap((p) => [p.service, ...p.jobs.map((j) => j.service)])].filter((x): x is string => !!x))];
  const jobCount = d.pipelines.reduce((n, p) => n + p.jobs.length, 0);
  // Cloud access for environments that have no release card is listed on its own.
  const looseAccess = d.cloudAccess.filter((a) => !d.releases.some((r) => r.environment === a.environment));
  const b = d.branches;
  // The environment branches in order; a design from before them has the one `main`.
  const chain = b ? (b.environments.length ? b.environments : b.main ? [b.main] : []) : [];
  const target = chain[0];

  return (
    <div id={id} className="space-y-6">
      <header id={`${id}-header`} className="flex flex-wrap items-start gap-3">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border bg-card p-1.5">
          <ServiceIcon service={d.service} className="size-full" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 id={`${id}-name`} className="text-base font-semibold">{d.name}</h2>
          <p id={`${id}-services`} className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground">
            {services.map((x, i) => (
              <span key={x} className="inline-flex items-center gap-1">
                {i > 0 && <span className="inline-flex size-3.5"><ServiceIcon service={x} className="size-3.5" /></span>}
                {serviceName(x)}
              </span>
            ))}
          </p>
          {d.description && <p className="mt-1 text-sm text-muted-foreground">{d.description}</p>}
        </div>
        <div id={`${id}-stats`} className="flex flex-wrap gap-1.5">
          {d.pipelines.length > 0 && <Badge variant="outline">{t('cicd.statPipelines', { count: d.pipelines.length })}</Badge>}
          {jobCount > 0 && <Badge variant="outline">{t('cicd.statJobs', { count: jobCount })}</Badge>}
          {d.releases.length > 0 && <Badge variant="outline">{t('cicd.statEnvironments', { count: d.releases.length })}</Badge>}
          {d.secrets.length > 0 && <Badge variant="outline">{t('cicd.statSecrets', { count: d.secrets.length })}</Badge>}
        </div>
      </header>

      {d.pipelines.length > 0 && (
        <Section id={`${id}-pipelines`} icon={Workflow} title={t('cicd.pipelines')} hint={t('cicd.pipelinesHint')}>
          <div className="space-y-4">
            {d.pipelines.map((p) => <PipelineCard key={p.name} id={domId(id, 'pipeline', p.name)} pipeline={p} />)}
          </div>
        </Section>
      )}

      {(d.releases.length > 0 || looseAccess.length > 0) && (
        <Section id={`${id}-releases`} icon={Rocket} title={t('cicd.releases')} hint={t('cicd.releasesHint')}>
          {d.releases.length > 0 && (
            <ol className="flex flex-col gap-2 lg:flex-row lg:items-stretch">
              {d.releases.map((r, i) => (
                <li key={r.environment} className="flex min-w-0 flex-col items-center gap-2 lg:flex-1 lg:flex-row lg:items-stretch">
                  {i > 0 && <ArrowRight className="size-5 shrink-0 rotate-90 text-muted-foreground lg:rotate-0 lg:self-center" aria-hidden />}
                  <ReleaseCard id={domId(id, 'release', r.environment)} release={r} design={d} />
                </li>
              ))}
            </ol>
          )}
          {looseAccess.length > 0 && (
            <Grid id={`${id}-access`} head={[t('cicd.environment'), t('cicd.cloudAccess'), t('cicd.identity'), t('cicd.permissions')]}>
              {looseAccess.map((a) => (
                <tr key={`${a.environment}-${a.use}`}>
                  <td className={td}><Mono>{a.environment}</Mono>{a.use === 'plan' && <Badge variant="outline" className="ml-1.5">{t('cicd.usePlan')}</Badge>}</td>
                  <td className={td}><Badge variant={SAFE_ACCESS.has(a.method) ? 'success' : a.method === 'access-key' ? 'danger' : 'outline'}>{tx('cicd.accessMethod', a.method)}</Badge></td>
                  <td className={td}>{a.identity ? <Mono className="break-all">{a.identity}</Mono> : '—'}</td>
                  <td className={cn(td, 'text-[13px]')}>{a.permissions ?? '—'}</td>
                </tr>
              ))}
            </Grid>
          )}
        </Section>
      )}

      {b && (
        <Section id={`${id}-branches`} icon={GitBranch} title={t('cicd.branches')}>
          <div className="grid gap-4 rounded-lg border bg-card p-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
            <div className="space-y-3">
              <div id={`${id}-branch-flow`} className="flex flex-wrap items-center gap-2 text-sm">
                {b.work && <Badge variant="outline" className="gap-1 font-mono"><GitBranch className="size-3" /> {b.work}</Badge>}
                {b.work && target && <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><ArrowRight className="size-3.5" aria-hidden />{b.merge && tx('cicd.mergeWay', b.merge)}</span>}
                {chain.map((name, i) => (
                  <span key={name} className="inline-flex items-center gap-2">
                    {i > 0 && <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><ArrowRight className="size-3.5" aria-hidden />{b.promotion && tx('cicd.promotionWay', b.promotion)}</span>}
                    <Badge variant="secondary" className="gap-1 font-mono"><GitMerge className="size-3" /> {name}</Badge>
                  </span>
                ))}
              </div>
              {!b.work && b.merge && <p className="text-[13px]">{tx('cicd.mergeWay', b.merge)}</p>}
              {b.environments.length > 1 && <p className="text-[13px] text-muted-foreground">{t('cicd.environmentBranchesHint')}</p>}
            </div>
            {b.protection.length > 0 && (
              <div>
                <p className="mb-1.5 text-[11px] font-medium text-muted-foreground">{b.environments.length ? t('cicd.protectionAll') : t('cicd.protection', { branch: b.main ?? 'main' })}</p>
                <ul id={`${id}-protection`} className="space-y-1">
                  {b.protection.map((x) => (
                    <li key={x} className="flex items-start gap-1.5 text-[13px]"><Check className="mt-0.5 size-3.5 shrink-0 text-success" aria-hidden />{x}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </Section>
      )}

      {d.secrets.length > 0 && (
        <Section id={`${id}-secrets`} icon={KeyRound} title={t('cicd.secrets')} hint={t('cicd.secretsHint')}>
          <Grid id={`${id}-secret-list`} head={[t('cicd.secretName'), t('cicd.secretPurpose'), t('cicd.secretStore'), t('cicd.secretEnvironments'), t('cicd.secretAccess'), t('cicd.secretRotation')]}>
            {d.secrets.map((x) => (
              <tr key={x.name} id={domId(id, 'secret', x.name)}>
                <td className={cn(td, 'whitespace-nowrap')}><Mono className="font-medium">{x.name}</Mono></td>
                <td className={cn(td, 'text-[13px]')}>{x.purpose ?? '—'}</td>
                <td className={cn(td, 'text-[13px]')}>{x.store}</td>
                <td className={td}><div className="flex flex-wrap gap-1">{x.environments.length ? x.environments.map((e) => <Badge key={e} variant="outline" className="font-mono">{e}</Badge>) : '—'}</div></td>
                <td className={cn(td, 'text-[13px]')}>{x.access ?? '—'}</td>
                <td className={cn(td, 'text-[13px]')}>{x.rotation ?? <span className="text-muted-foreground">{t('cicd.noRotation')}</span>}</td>
              </tr>
            ))}
          </Grid>
        </Section>
      )}

      {notes && (
        <Section id={`${id}-notes`} icon={NotebookText} title={t('cicd.notes')}>
          <div className="rounded-lg border bg-card p-4">{notes}</div>
        </Section>
      )}

      {!d.pipelines.length && !d.releases.length && !d.secrets.length && !b && (
        <p id={`${id}-empty`} className="flex items-center gap-1.5 text-sm text-muted-foreground"><CheckCircle2 className="size-4" /> {t('cicd.nothing')}</p>
      )}
    </div>
  );
}
