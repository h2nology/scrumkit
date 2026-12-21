import { fail, flag, list, obj, oneOf, readStrict, text, texts, unique, type Obj, type SchemaError } from '@/lib/strictYaml';

/**
 * Parses and checks the CI/CD design (scrum/tech/cicd.yaml). The format is documented for the plugin in
 * plugin/skills/cicd/pipeline-format.md. Unknown fields are errors, so a typo does not go unnoticed; a secret written
 * with a `value` is one of them.
 */

export const JOB_KINDS = ['install', 'lint', 'test', 'build', 'e2e', 'security', 'plan', 'approval', 'migrate', 'deploy', 'verify', 'release', 'other'] as const;
export type JobKind = (typeof JOB_KINDS)[number];
export const RELEASE_METHODS = ['rolling', 'blue-green', 'canary', 'recreate', 'other'] as const;
/** service-role: a role or service account of the cloud itself (CodeBuild's service role, a Cloud Build service account, a managed identity): no key to store. */
export const ACCESS_METHODS = ['oidc', 'service-role', 'access-key', 'other'] as const;
/** What the access is for: releasing (deploy, the default) or the read-only IaC plan that CI makes on every push (plan). */
export const ACCESS_USES = ['deploy', 'plan'] as const;
export const MERGE_WAYS = ['pull-request', 'direct'] as const;
/** How a change moves to the next environment branch: a pull request a person merges, or a local merge by the agent. */
export const PROMOTION_WAYS = ['pull-request', 'merge'] as const;

export interface Job {
  name: string;
  kind: JobKind;
  run?: string;
  needs: string[];
  /** The condition that fails the job, e.g. "any coverage < 80%". */
  gate?: string;
  /** Must pass before a pull request can be merged. */
  required: boolean;
  environment?: string;
  /** The service that runs the job, when it is not the pipeline's (e.g. CodeBuild or CodeDeploy inside CodePipeline). */
  service?: string;
  description?: string;
}

export interface Pipeline {
  name: string;
  /** The service that runs the pipeline, when it is not the design's (e.g. GitHub Actions for CI, CodePipeline for CD). */
  service?: string;
  file?: string;
  on: string[];
  description?: string;
  jobs: Job[];
}

export interface Release {
  environment: string;
  trigger: string;
  /** Who approves the release; absent means the release is automatic. */
  approval?: string;
  method?: (typeof RELEASE_METHODS)[number];
  migrations?: string;
  verify?: string;
  rollback?: string;
}

export interface Branches {
  /** The environment branches, development first, production last (the same order as `branches` in scrum/config.json). */
  environments: string[];
  /** A design from before environment branches: the one branch the Sprint branches merge into. */
  main?: string;
  work?: string;
  /** How the Sprint branch is merged into the development branch. */
  merge?: (typeof MERGE_WAYS)[number];
  /** How a change moves from one environment branch to the next. */
  promotion?: (typeof PROMOTION_WAYS)[number];
  protection: string[];
}

export interface CloudAccess {
  environment: string;
  use: (typeof ACCESS_USES)[number];
  method: (typeof ACCESS_METHODS)[number];
  identity?: string;
  permissions?: string;
}

export interface Secret {
  name: string;
  purpose?: string;
  store: string;
  environments: string[];
  access?: string;
  rotation?: string;
}

export interface CicdDesign {
  name: string;
  /** A known id (see services.ts) or the product's name. */
  service: string;
  description?: string;
  pipelines: Pipeline[];
  releases: Release[];
  branches?: Branches;
  cloudAccess: CloudAccess[];
  secrets: Secret[];
}

export type CicdResult = { ok: true; design: CicdDesign } | { ok: false; error: SchemaError };

export function parseCicd(source: string): CicdResult {
  const r = readStrict(source, build);
  return r.ok ? { ok: true, design: r.value } : r;
}

function build(doc: Obj): CicdDesign {
  const root = obj(doc, '$', ['name', 'service', 'description', 'pipelines', 'releases', 'branches', 'cloudAccess', 'secrets']);
  const name = text(root, 'name', '$', true);
  const service = text(root, 'service', '$', true);

  const pipelines: Pipeline[] = list(root, 'pipelines', '$').map((rp, pi) => {
    const w = `pipelines[${pi}]`;
    const p = obj(rp, w, ['name', 'service', 'file', 'on', 'description', 'jobs']);
    const jobs: Job[] = list(p, 'jobs', w).map((rj, ji) => {
      const jw = `${w}.jobs[${ji}]`;
      const j = obj(rj, jw, ['name', 'kind', 'service', 'run', 'needs', 'gate', 'required', 'environment', 'description']);
      return {
        name: text(j, 'name', jw, true),
        kind: oneOf(text(j, 'kind', jw) ?? 'other', JOB_KINDS, `${jw}.kind`)!,
        run: text(j, 'run', jw),
        needs: texts(j, 'needs', jw),
        gate: text(j, 'gate', jw),
        required: flag(j, 'required', jw),
        environment: text(j, 'environment', jw),
        service: text(j, 'service', jw),
        description: text(j, 'description', jw),
      };
    });
    if (!jobs.length) fail('required', `${w}.jobs`);
    unique(jobs, (j) => j.name, `${w}.jobs`);
    const names = new Set(jobs.map((j) => j.name));
    jobs.forEach((j, ji) => j.needs.forEach((n, ni) => names.has(n) || fail('unknownRef', `${w}.jobs[${ji}].needs[${ni}]`, n)));
    checkCycles(jobs, `${w}.jobs`);
    return { name: text(p, 'name', w, true), service: text(p, 'service', w), file: text(p, 'file', w), on: texts(p, 'on', w), description: text(p, 'description', w), jobs };
  });
  unique(pipelines, (p) => p.name, 'pipelines');

  const releases: Release[] = list(root, 'releases', '$').map((rr, ri) => {
    const w = `releases[${ri}]`;
    const r = obj(rr, w, ['environment', 'trigger', 'approval', 'method', 'migrations', 'verify', 'rollback']);
    return {
      environment: text(r, 'environment', w, true),
      trigger: text(r, 'trigger', w, true),
      approval: text(r, 'approval', w),
      method: oneOf(text(r, 'method', w), RELEASE_METHODS, `${w}.method`),
      migrations: text(r, 'migrations', w),
      verify: text(r, 'verify', w),
      rollback: text(r, 'rollback', w),
    };
  });
  unique(releases, (r) => r.environment, 'releases');

  let branches: Branches | undefined;
  if (root.branches != null) {
    const b = obj(root.branches, 'branches', ['environments', 'main', 'work', 'merge', 'promotion', 'protection']);
    const environments = texts(b, 'environments', 'branches');
    unique(environments, (x) => x, 'branches.environments');
    if (environments.length && b.main != null) fail('badValue', 'branches.main', 'give either environments (the environment branches) or main (a single branch), not both');
    branches = {
      environments,
      main: text(b, 'main', 'branches'),
      work: text(b, 'work', 'branches'),
      merge: oneOf(text(b, 'merge', 'branches'), MERGE_WAYS, 'branches.merge'),
      promotion: oneOf(text(b, 'promotion', 'branches'), PROMOTION_WAYS, 'branches.promotion'),
      protection: texts(b, 'protection', 'branches'),
    };
  }

  const cloudAccess: CloudAccess[] = list(root, 'cloudAccess', '$').map((ra, ai) => {
    const w = `cloudAccess[${ai}]`;
    const a = obj(ra, w, ['environment', 'use', 'method', 'identity', 'permissions']);
    return { environment: text(a, 'environment', w, true), use: oneOf(text(a, 'use', w), ACCESS_USES, `${w}.use`) ?? 'deploy', method: oneOf(text(a, 'method', w, true), ACCESS_METHODS, `${w}.method`)!, identity: text(a, 'identity', w), permissions: text(a, 'permissions', w) };
  });
  unique(cloudAccess, (a) => `${a.environment} (${a.use})`, 'cloudAccess');

  const secrets: Secret[] = list(root, 'secrets', '$').map((rs, si) => {
    const w = `secrets[${si}]`;
    const x = obj(rs, w, ['name', 'purpose', 'store', 'environments', 'access', 'rotation']);
    return { name: text(x, 'name', w, true), purpose: text(x, 'purpose', w), store: text(x, 'store', w, true), environments: texts(x, 'environments', w), access: text(x, 'access', w), rotation: text(x, 'rotation', w) };
  });
  unique(secrets, (x) => x.name, 'secrets');

  return { name, service, description: text(root, 'description', '$'), pipelines, releases, branches, cloudAccess, secrets };
}

/**
 * The deploy jobs that no smoke test checks: no `verify` job for the same environment runs after them
 * (directly or through other jobs). Every release must be followed by a smoke test.
 */
export function unverifiedDeploys(pipeline: Pipeline): string[] {
  const byName = new Map(pipeline.jobs.map((j) => [j.name, j]));
  const after = (job: string, target: string, seen = new Set<string>()): boolean => {
    if (seen.has(job)) return false;
    seen.add(job);
    return byName.get(job)!.needs.some((n) => n === target || after(n, target, seen));
  };
  return pipeline.jobs
    .filter((d) => d.kind === 'deploy')
    .filter((d) => !pipeline.jobs.some((v) => v.kind === 'verify' && (!v.environment || !d.environment || v.environment === d.environment) && after(v.name, d.name)))
    .map((d) => d.name);
}

/** Fails when jobs wait for each other in a circle. */
function checkCycles(jobs: Job[], where: string) {
  const byName = new Map(jobs.map((j) => [j.name, j]));
  const state = new Map<string, 'visiting' | 'done'>();
  const visit = (name: string, path: string[]) => {
    if (state.get(name) === 'done') return;
    if (state.get(name) === 'visiting') fail('cycle', where, [...path.slice(path.indexOf(name)), name].join(' → '));
    state.set(name, 'visiting');
    for (const n of byName.get(name)!.needs) visit(n, [...path, name]);
    state.set(name, 'done');
  };
  for (const j of jobs) visit(j.name, []);
}
