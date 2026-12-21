import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseCicd, unverifiedDeploys } from '../src/web/components/cicd/parse';
import { SERVICE_IDS, serviceInfo } from '../src/web/components/cicd/services';

const parse = (src: string) => {
  const r = parseCicd(src);
  if (!r.ok) throw new Error(`${r.error.code} at ${r.error.where}: ${r.error.detail ?? ''}`);
  return r.design;
};
const errorOf = (src: string) => {
  const r = parseCicd(src);
  return r.ok ? 'ok' : `${r.error.code} ${r.error.where}${r.error.detail ? ` ${r.error.detail}` : ''}`;
};
const HEAD = 'name: x\nservice: github-actions\n';

describe('parseCicd', () => {
  it('reads pipelines, releases, branches, cloud access and secrets', () => {
    const d = parse(`${HEAD}pipelines:
  - name: CI
    on: pull request
    jobs:
      - { name: install, kind: install }
      - { name: test, kind: test, needs: [install], gate: "coverage < 80%, from config", required: true }
      - { name: build, needs: install }
releases:
  - { environment: prod, trigger: tag, approval: PO, method: blue-green }
branches: { main: main, work: story/<Story ID>, merge: pull-request, protection: [CI must pass] }
cloudAccess: [{ environment: prod, method: oidc }]
secrets: [{ name: TOKEN, store: Secrets Manager, environments: prod }]
`);
    const [ci] = d.pipelines;
    expect(ci.on).toEqual(['pull request']);
    expect(ci.jobs.map((j) => [j.name, j.kind, j.needs, j.required])).toEqual([
      ['install', 'install', [], false],
      ['test', 'test', ['install'], true],
      ['build', 'other', ['install'], false],
    ]);
    expect(ci.jobs[1].gate).toBe('coverage < 80%, from config');
    expect(d.releases[0]).toMatchObject({ environment: 'prod', approval: 'PO', method: 'blue-green' });
    expect(d.branches).toMatchObject({ main: 'main', merge: 'pull-request', protection: ['CI must pass'] });
    expect(d.secrets[0]).toMatchObject({ name: 'TOKEN', environments: ['prod'] });
  });

  it('reads the environment branches and how a change is promoted', () => {
    const d = parse(`${HEAD}branches: { environments: [dev, test, main], work: story/<Story ID>, merge: direct, promotion: merge, protection: No direct pushes }\n`);
    expect(d.branches).toEqual({ environments: ['dev', 'test', 'main'], main: undefined, work: 'story/<Story ID>', merge: 'direct', promotion: 'merge', protection: ['No direct pushes'] });
    expect(errorOf(`${HEAD}branches: { environments: [dev, dev] }\n`)).toBe('duplicate branches.environments[1] dev');
    expect(errorOf(`${HEAD}branches: { environments: [dev, main], main: main }\n`)).toMatch(/^badValue branches.main/);
    expect(errorOf(`${HEAD}branches: { promotion: rebase }\n`)).toMatch(/^badValue branches.promotion/);
  });

  it('keeps a read-only plan access apart from the deploy access of the same environment', () => {
    const d = parse(`${HEAD}cloudAccess:\n  - { environment: dev, method: oidc }\n  - { environment: dev, use: plan, method: oidc }\n`);
    expect(d.cloudAccess.map((a) => [a.environment, a.use])).toEqual([['dev', 'deploy'], ['dev', 'plan']]);
    expect(errorOf(`${HEAD}cloudAccess:\n  - { environment: dev, method: oidc }\n  - { environment: dev, use: deploy, method: oidc }\n`)).toBe('duplicate cloudAccess[1] dev (deploy)');
    expect(errorOf(`${HEAD}cloudAccess: [{ environment: dev, use: apply, method: oidc }]\n`)).toMatch(/^badValue cloudAccess\[0\].use/);
  });

  it('takes a known service id or any product name, for the design, a pipeline or a job', () => {
    const d = parse(`name: x
service: Woodpecker CI
pipelines:
  - name: Release
    service: aws-codepipeline
    jobs:
      - { name: build, kind: build, service: aws-codebuild }
      - { name: deploy, kind: deploy, service: aws-codedeploy, needs: [build] }
cloudAccess: [{ environment: dev, method: service-role }]
`);
    expect(d.service).toBe('Woodpecker CI');
    expect(serviceInfo(d.service)).toEqual({ name: 'Woodpecker CI' });
    expect(d.pipelines[0].service).toBe('aws-codepipeline');
    expect(d.pipelines[0].jobs.map((j) => serviceInfo(j.service!).name)).toEqual(['AWS CodeBuild', 'AWS CodeDeploy']);
    expect(d.cloudAccess[0].method).toBe('service-role');
  });

  it('documents exactly the service ids the dashboard knows', () => {
    const doc = fs.readFileSync(path.resolve(__dirname, '../../../plugin/skills/cicd/pipeline-format.md'), 'utf8');
    const table = doc.slice(doc.indexOf('## Services'), doc.indexOf('## Pipelines'));
    const ids = [...table.matchAll(/^\| `([a-z0-9-]+)` \| (.+?) \|$/gm)].map((m) => [m[1], m[2]]);
    expect(ids).toEqual(SERVICE_IDS.map((id) => [id, serviceInfo(id).name]));
  });

  it.each([
    ['name: x', 'required $.service'],
    [`${HEAD}pipelines: [{ name: CI, jobs: [] }]`, 'required pipelines[0].jobs'],
    [`${HEAD}pipelines: [{ name: CI, jobs: [{ name: a, kind: compile }] }]`, 'badValue pipelines[0].jobs[0].kind one of install, lint, test, build, e2e, security, plan, approval, migrate, deploy, verify, release, other'],
    [`${HEAD}pipelines: [{ name: CI, jobs: [{ name: a, needs: [b] }] }]`, 'unknownRef pipelines[0].jobs[0].needs[0] b'],
    [`${HEAD}pipelines: [{ name: CI, jobs: [{ name: a, needs: [b] }, { name: b, needs: [a] }] }]`, 'cycle pipelines[0].jobs a → b → a'],
    [`${HEAD}pipelines: [{ name: CI, jobs: [{ name: a }, { name: a }] }]`, 'duplicate pipelines[0].jobs[1] a'],
    [`${HEAD}releases: [{ environment: prod }]`, 'required releases[0].trigger'],
    [`${HEAD}releases: [{ environment: prod, trigger: tag, method: big-bang }]`, 'badValue releases[0].method one of rolling, blue-green, canary, recreate, other'],
    [`${HEAD}cloudAccess: [{ environment: dev, method: password }]`, 'badValue cloudAccess[0].method one of oidc, service-role, access-key, other'],
    [`${HEAD}secrets: [{ name: TOKEN, store: CI, value: abc }]`, 'unknownField secrets[0].value'],
    [`${HEAD}secrets: [{ name: TOKEN, store: CI, rotation: 90 days, automatic }]`, 'unquotedComma secrets[0] automatic'],
  ])('rejects %j', (src, expected) => {
    expect(errorOf(src)).toBe(expected);
  });

  it('accepts every example of the format documentation', () => {
    const doc = fs.readFileSync(path.resolve(__dirname, '../../../plugin/skills/cicd/pipeline-format.md'), 'utf8');
    const blocks = [...doc.matchAll(/```yaml\n([\s\S]*?)```/g)].map((m) => m[1]);
    expect(blocks.length).toBeGreaterThan(5);
    for (const block of blocks) {
      const src = /^name:/m.test(block) ? block : HEAD + block;
      expect(errorOf(src), block).toBe('ok');
      // Every example follows the rule it teaches: each deploy is followed by a smoke test.
      for (const p of parse(src).pipelines) expect(unverifiedDeploys(p), block).toEqual([]);
    }
  });

  it('accepts the design of the fixture project', () => {
    const src = fs.readFileSync(path.resolve(__dirname, '../scripts/make-fixture.mjs'), 'utf8').match(/const CICD = `([\s\S]*?)`;/)![1];
    const d = parse(src);
    expect(d.pipelines.map((p) => p.jobs.length)).toEqual([7, 3, 2, 3]);
    expect(d.branches?.environments).toEqual(['dev', 'staging', 'main']);
    expect(d.releases.map((r) => r.environment)).toEqual(['dev', 'staging', 'prod']);
    for (const p of d.pipelines) expect(unverifiedDeploys(p)).toEqual([]);
  });
});

describe('unverifiedDeploys', () => {
  const pipeline = (jobs: string) => parse(`${HEAD}pipelines:\n  - name: D\n    jobs:\n${jobs}`).pipelines[0];
  it('accepts a deploy followed by a smoke test for its environment, directly or through other jobs', () => {
    expect(unverifiedDeploys(pipeline([
      '      - { name: deploy-dev, kind: deploy, environment: dev }',
      '      - { name: wait, kind: other, needs: [deploy-dev] }',
      '      - { name: smoke-dev, kind: verify, environment: dev, needs: [wait] }',
    ].join('\n')))).toEqual([]);
  });
  it('flags a deploy with no smoke test, or only one for another environment', () => {
    expect(unverifiedDeploys(pipeline([
      '      - { name: deploy-dev, kind: deploy, environment: dev }',
      '      - { name: smoke-dev, kind: verify, environment: dev, needs: [deploy-dev] }',
      '      - { name: deploy-prod, kind: deploy, environment: prod, needs: [smoke-dev] }',
    ].join('\n')))).toEqual(['deploy-prod']);
    expect(unverifiedDeploys(pipeline([
      '      - { name: deploy-prod, kind: deploy, environment: prod }',
      '      - { name: smoke-dev, kind: verify, environment: dev, needs: [deploy-prod] }',
    ].join('\n')))).toEqual(['deploy-prod']);
  });
});
