import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { spawn, spawnSync } from 'node:child_process';
import { decideApproval } from '../scripts/lib/approvals.mjs';
import { BIN, PLUGIN, readyStory, scrum, tmpProject } from './helpers.mjs';

// A deadline that is never in the past.
const DEADLINE = '2999-12-31';

test('bin/scrum can be executed directly', () => {
  const r = spawnSync(BIN, ['help'], { encoding: 'utf8' });
  assert.equal(r.status, 0);
  assert.match(r.stdout, /scrum init/);
});

test('before init, next points to init and other commands fail', () => {
  const dir = tmpProject({ init: false });
  assert.equal(scrum(dir, ['next', '--json']).json().skill, 'init');
  const r = scrum(dir, ['backlog', 'list']);
  assert.equal(r.code, 1);
  assert.match(r.stderr, /not initialized/);
});

test('init creates the directory structure and never overwrites existing files', () => {
  const dir = tmpProject();
  for (const f of ['config.json', 'state.json', 'backlog/backlog.json', 'governance/definition-of-done.md', '.gitignore']) {
    assert.ok(fs.existsSync(path.join(dir, 'scrum', f)), f);
  }
  scrum(dir, ['config', 'set', 'projectName=\u8003\u8bd5\u7cfb\u7edf renamed']);
  assert.match(scrum(dir, ['init']).stdout, /Already initialized/);
  assert.equal(scrum(dir, ['config', 'get']).json().projectName, '\u8003\u8bd5\u7cfb\u7edf renamed');
  assert.equal(scrum(dir, ['validate']).code, 0);
});

test('the coverage threshold cannot go below 80', () => {
  const dir = tmpProject();
  assert.equal(scrum(dir, ['config', 'set', 'coverageThreshold=79']).code, 1);
  assert.equal(scrum(dir, ['config', 'set', 'coverageThreshold=90']).json().coverageThreshold, 90);
});

test('the environment branches default to dev, test, main and can be configured', () => {
  const dir = tmpProject();
  const def = scrum(dir, ['config', 'branches']).json();
  assert.deepEqual(def.branches.map((b) => [b.name, b.environment]), [['dev', 'dev'], ['test', 'test'], ['main', 'prod']]);
  assert.equal(def.promotion, 'pull-request');

  const set = scrum(dir, ['config', 'set', 'branches=develop:dev,staging:stg,main:prod', 'promotion=merge']).json();
  assert.deepEqual(set.branches, [{ name: 'develop', environment: 'dev' }, { name: 'staging', environment: 'stg' }, { name: 'main', environment: 'prod' }]);
  assert.equal(set.promotion, 'merge');
  assert.deepEqual(scrum(dir, ['config', 'set', 'branches=develop,main:prod']).json().branches[0], { name: 'develop', environment: null });
  assert.equal(scrum(dir, ['validate']).code, 0);

  assert.match(scrum(dir, ['config', 'set', 'branches=dev,dev']).stderr, /listed twice/);
  assert.match(scrum(dir, ['config', 'set', 'branches=dev:x,test:x']).stderr, /two branches/);
  assert.match(scrum(dir, ['config', 'set', 'branches=story/main']).stderr, /prefix of the Story branches/);
  assert.match(scrum(dir, ['config', 'set', 'branches=dev,setup/x']).stderr, /prefix of the Sprint 0 branches/);
  assert.match(scrum(dir, ['config', 'set', 'promotion=rebase']).stderr, /promotion must be one of/);
  assert.match(scrum(dir, ['config', 'set', 'mainBranch=main']).stderr, /replaced by branches/);
});

test('a project configured before environment branches keeps its main branch as a one-branch chain', () => {
  const dir = tmpProject();
  const file = path.join(dir, 'scrum', 'config.json');
  const config = JSON.parse(fs.readFileSync(file, 'utf8'));
  delete config.branches;
  delete config.promotion;
  config.mainBranch = 'trunk';
  fs.writeFileSync(file, JSON.stringify(config));
  assert.deepEqual(scrum(dir, ['config', 'branches']).json(), { branches: [{ name: 'trunk', environment: null }], promotion: 'pull-request' });
  assert.equal(scrum(dir, ['validate']).code, 0);
});

test('Sprint 0 advances in order and moves on to refinement when complete', () => {
  const dir = tmpProject();
  let next = scrum(dir, ['next', '--json']).json();
  assert.deepEqual([next.skill, next.step], ['sprint0', 'product-goal']);
  scrum(dir, ['sprint0', 'product-goal', 'done']);
  assert.equal(scrum(dir, ['next', '--json']).json().step, 'nfr');
  for (const s of ['nfr', 'tech-foundation', 'definitions', 'environment']) scrum(dir, ['sprint0', s, 'done']);
  for (const s of ['ui-theme', 'constitution']) scrum(dir, ['sprint0', s, 'skipped']);
  next = scrum(dir, ['next', '--json']).json();
  assert.equal(next.skill, 'refinement');
});

test('the tasks inside a Sprint 0 step are recorded and shown', () => {
  const dir = tmpProject();
  const tasks = (step) => Object.fromEntries(scrum(dir, ['status', '--json']).json().sprint0.find((x) => x.step === step).tasks.map((x) => [x.task, x.status]));
  for (const s of ['product-goal', 'nfr']) scrum(dir, ['sprint0', s, 'done']);
  assert.equal(scrum(dir, ['sprint0', 'tech-foundation', 'repository', 'in_progress']).code, 0);
  assert.equal(scrum(dir, ['state', 'get']).json().sprint0['tech-foundation'], 'in_progress');
  scrum(dir, ['sprint0', 'tech-foundation', 'repository', 'done']);
  assert.equal(scrum(dir, ['next', '--json']).json().task, 'technology');
  assert.match(scrum(dir, ['status']).stdout, /\[x\] Repository organization/);

  // a step whose tasks are tracked is not complete before they are
  const r = scrum(dir, ['sprint0', 'tech-foundation', 'done']);
  assert.equal(r.code, 1);
  assert.match(r.stderr, /unfinished tasks: technology\./);
  scrum(dir, ['sprint0', 'tech-foundation', 'technology', 'done']);
  assert.equal(scrum(dir, ['sprint0', 'tech-foundation', 'done']).code, 0);

  // without cloud services, the tasks that need them are skipped
  scrum(dir, ['config', 'set', 'usesCloud=false']);
  assert.deepEqual([tasks('environment').iac, tasks('environment').architecture], ['skipped', 'pending']);

  // a step completed without task records shows its tasks as done
  assert.equal(scrum(dir, ['sprint0', 'environment', 'done']).code, 0);
  assert.deepEqual([tasks('environment').ci, tasks('environment').cloud], ['done', 'skipped']);

  assert.notEqual(scrum(dir, ['sprint0', 'tech-foundation', 'nope', 'done']).code, 0);
  assert.notEqual(scrum(dir, ['sprint0', 'environment', 'iac', 'finished']).code, 0);
  assert.notEqual(scrum(dir, ['sprint0', 'nfr', 'iac', 'done']).code, 0);
  assert.notEqual(scrum(dir, ['sprint0', 'constitution', 'iac', 'done']).code, 0);
  // every task has a label, and its name belongs to one step only
  const all = scrum(dir, ['status', '--json']).json().sprint0.flatMap((x) => x.tasks);
  assert.ok(all.every((x) => x.label));
  assert.equal(new Set(all.map((x) => x.task)).size, all.length);
  assert.equal(scrum(dir, ['validate']).code, 0);
});

test('a Story that does not meet the Definition of Ready cannot be set to ready', () => {
  const dir = tmpProject();
  const id = scrum(dir, ['backlog', 'add', '--title', 'Auto-submit']).json().id;
  const r = scrum(dir, ['backlog', 'update', id, 'status=ready']);
  assert.equal(r.code, 1);
  assert.match(r.stderr, /not estimated yet/);
  assert.match(r.stderr, /Gherkin/);
  fs.writeFileSync(path.join(dir, 'scrum/backlog/features', `${id}.feature`), 'Feature: x\n');
  // involves pages but none are listed
  assert.equal(scrum(dir, ['backlog', 'update', id, 'points=13', 'hasUi=true', 'status=ready']).code, 1);
  // the steps are not decided yet
  const noSteps = scrum(dir, ['backlog', 'update', id, 'points=13', 'hasUi=true', 'pages=exam page,submitted page', 'status=ready']);
  assert.equal(noSteps.code, 1);
  assert.match(noSteps.stderr, /steps/);
  // story points have no upper limit
  const ok = scrum(dir, ['backlog', 'update', id, 'points=13', 'hasUi=true', 'pages=exam page,submitted page', 'steps=mockup,tdd,code-review,ui-review', 'status=ready']);
  assert.equal(ok.code, 0);
  assert.deepEqual(ok.json().pages, ['exam page', 'submitted page']);
});

test('validate checks the mockup app: pages.json against its schema, and what its pages point to', () => {
  const dir = tmpProject();
  const id = readyStory(dir, 'Take an exam');
  const mockups = path.join(dir, 'scrum/design/mockups');
  fs.mkdirSync(mockups, { recursive: true });
  const write = (pages) => fs.writeFileSync(path.join(mockups, 'pages.json'), JSON.stringify(pages));
  const out = () => {
    const r = scrum(dir, ['validate']);
    return { code: r.code, text: r.stdout + r.stderr };
  };
  const page = (extra) => ({ id: 'exam', title: 'Exam', route: '/exam', stories: [id], states: [{ id: 'default', label: 'Answering' }], ...extra });

  // A built app without pages.json
  fs.writeFileSync(path.join(mockups, 'index.html'), '<!doctype html>');
  assert.match(out().text, /pages\.json: file not found/);

  write({ schemaVersion: 1, entry: 'exam', pages: [page({ links: [{ to: 'submitted', trigger: 'Click Submit' }] }), page({ id: 'submitted', route: '/submitted' })] });
  assert.equal(out().code, 0);

  write({ schemaVersion: 1, entry: 'home', pages: [page({ stories: ['US-999'], states: [], links: [{ to: 'result', trigger: 'Click' }] }), page({ route: '/exam' })] });
  const r = out();
  assert.equal(r.code, 1);
  for (const p of [/entry "home" is not a page/, /page "exam" is listed more than once/, /route "\/exam" is used by more than one page/, /names US-999, which is not in the backlog/, /page "exam" has no states/, /links to "result", which is not a page/]) assert.match(r.text, p);

  write({ schemaVersion: 1, entry: 'exam', pages: [page({ route: 'exam' })] });
  assert.match(out().text, /route: does not match the pattern/);

  fs.rmSync(path.join(mockups, 'index.html'));
  write({ schemaVersion: 1, entry: 'exam', pages: [page()] });
  assert.match(out().text, /index\.html: file not found/);
});

test('Gherkin must use the English keywords; the step text can be in any language', () => {
  const dir = tmpProject();
  const id = scrum(dir, ['backlog', 'add', '--title', 'x']).json().id;
  const feature = path.join(dir, 'scrum/backlog/features', `${id}.feature`);
  const ready = () => scrum(dir, ['backlog', 'update', id, 'points=1', 'hasUi=false', 'steps=tdd', 'status=ready']);
  fs.writeFileSync(feature, '# language: zh-CN\n@US-001\n\u529f\u80fd: \u767b\u5f55\n\n  \u573a\u666f: \u6b63\u5e38\n    \u5047\u5982 \u7528\u6237\u5df2\u6ce8\u518c\n');
  const r = ready();
  assert.equal(r.code, 1);
  assert.match(r.stderr, /# language: zh-CN/);
  assert.match(r.stderr, /must start with "Feature:"/);
  assert.match(r.stderr, /line 5 uses a non-English keyword/);
  assert.ok(scrum(dir, ['validate']).stdout.includes('non-English keyword') || scrum(dir, ['validate']).stderr.includes('non-English keyword'));
  fs.writeFileSync(feature, '@US-001\nFeature: \u767b\u5f55\n\n  Scenario: \u6b63\u5e38\n    Given \u7528\u6237\u5df2\u6ce8\u518c\n');
  assert.equal(ready().code, 0);
});

test('steps are kept in order, always include tdd and code-review, and follow hasUi', () => {
  const dir = tmpProject();
  const id = scrum(dir, ['backlog', 'add', '--title', 'x']).json().id;
  assert.deepEqual(scrum(dir, ['backlog', 'update', id, 'steps=iac,design']).json().steps, ['design', 'iac', 'tdd', 'code-review', 'acceptance']);
  assert.match(scrum(dir, ['backlog', 'update', id, 'steps=deploy']).stderr, /Unknown step: deploy/);
  assert.match(scrum(dir, ['backlog', 'update', id, 'hasUi=false', 'steps=mockup']).stderr, /cannot have the steps: mockup/);
  assert.equal(scrum(dir, ['backlog', 'update', id, 'steps=null']).json().steps, null);
});

test('a Story can only move to a step in its own plan', () => {
  const dir = tmpProject();
  const a = readyStory(dir, 'A', 3);
  scrum(dir, ['sprint', 'create', '--goal', 'g', '--stories', a, '--deadline', DEADLINE]);
  scrum(dir, ['story', 'start', a]);
  const r = scrum(dir, ['story', 'step', a, 'iac']);
  assert.equal(r.code, 1);
  assert.match(r.stderr, new RegExp(`scrum backlog update ${a} steps=iac,tdd,code-review,acceptance`));
  assert.equal(scrum(dir, ['story', 'step', a, 'tdd']).code, 0);
  scrum(dir, ['backlog', 'update', a, 'steps=iac,tdd,code-review']);
  assert.equal(scrum(dir, ['story', 'step', a, 'iac']).code, 0);
});

test('reorder moves the listed Stories to the front', () => {
  const dir = tmpProject();
  for (const t of ['a', 'b', 'c']) scrum(dir, ['backlog', 'add', '--title', t]);
  assert.deepEqual(scrum(dir, ['backlog', 'reorder', 'US-003', 'US-001']).json(), ['US-003', 'US-001', 'US-002']);
});

test('only ready Stories can be pulled into a Sprint; dependencies must be done or placed earlier', () => {
  const dir = tmpProject();
  const a = readyStory(dir, 'A', 3);
  const b = readyStory(dir, 'B', 5);
  const draft = scrum(dir, ['backlog', 'add', '--title', 'C']).json().id;
  scrum(dir, ['backlog', 'update', b, `dependsOn=${a}`]);
  assert.match(scrum(dir, ['sprint', 'create', '--goal', 'g', '--stories', draft, '--deadline', DEADLINE]).stderr, /only Stories that meet the Definition of Ready/);
  assert.match(scrum(dir, ['sprint', 'create', '--goal', 'g', '--stories', `${b},${a}`, '--deadline', DEADLINE]).stderr, /depends on/);
  const s = scrum(dir, ['sprint', 'create', '--goal', 'g', '--stories', `${a},${b}`, '--deadline', DEADLINE]).json();
  assert.equal(s.number, 1);
  assert.equal(s.plannedPoints, 8);
  assert.equal(s.branch, undefined);
  assert.match(scrum(dir, ['sprint', 'create', '--goal', 'g2', '--stories', a, '--deadline', DEADLINE]).stderr, /has not ended yet/);
});

test('the UI component library is recorded in the configuration', () => {
  const dir = tmpProject();
  assert.equal(scrum(dir, ['config', 'set', 'uiLibrary=shadcn/ui']).json().uiLibrary, 'shadcn/ui');
  assert.equal(scrum(dir, ['config', 'set', 'uiLibrary=null']).json().uiLibrary, null);
  assert.equal(scrum(dir, ['validate']).code, 0);
});

test('a Sprint is created with a deadline that is a real date and not in the past', () => {
  const dir = tmpProject();
  const a = readyStory(dir, 'A', 3);
  const create = (...deadline) => scrum(dir, ['sprint', 'create', '--goal', 'g', '--stories', a, ...deadline]);
  assert.match(create().stderr, /requires --deadline/);
  assert.match(create('--deadline', 'next friday').stderr, /YYYY-MM-DD/);
  assert.match(create('--deadline', '2999-02-30').stderr, /YYYY-MM-DD/);
  assert.match(create('--deadline', '2001-01-01').stderr, /in the past/);
  assert.equal(create('--deadline', DEADLINE).json().deadline, DEADLINE);
  assert.equal(scrum(dir, ['status', '--json']).json().sprint.deadline, DEADLINE);
  assert.match(scrum(dir, ['status']).stdout, /Deadline: 2999-12-31/);
});

test('closing a Sprint: done Stories count toward Velocity, unfinished ones return to the Backlog', () => {
  const dir = tmpProject();
  const a = readyStory(dir, 'A', 3);
  const b = readyStory(dir, 'B', 5);
  scrum(dir, ['sprint', 'create', '--goal', 'g', '--stories', `${a},${b}`, '--deadline', DEADLINE]);
  scrum(dir, ['story', 'start', a]);
  scrum(dir, ['story', 'step', a, 'tdd']);
  assert.equal(scrum(dir, ['state', 'get']).json().storyStep, 'tdd');
  scrum(dir, ['story', 'done', a]);
  scrum(dir, ['story', 'start', b]);
  const r = scrum(dir, ['sprint', 'close', '--goal-achieved', 'false']).json();
  assert.equal(r.sprint.velocity, 3);
  assert.deepEqual(r.carriedOver, [b]);
  const item = scrum(dir, ['backlog', 'show', b]).json();
  assert.deepEqual([item.status, item.sprint], ['ready', null]);
  assert.equal(scrum(dir, ['state', 'get']).json().phase, 'refinement');
  assert.deepEqual(scrum(dir, ['sprint', 'velocity']).json(), [{ sprint: 1, velocity: 3 }]);
  assert.equal(scrum(dir, ['validate']).code, 0);
});

test('reopen sends a Story back to implementation when acceptance fails', () => {
  const dir = tmpProject();
  const a = readyStory(dir, 'A');
  scrum(dir, ['sprint', 'create', '--goal', 'g', '--stories', a, '--deadline', DEADLINE]);
  scrum(dir, ['story', 'start', a]);
  scrum(dir, ['sprint', 'step', 'acceptance']);
  scrum(dir, ['story', 'reopen', a]);
  const s = scrum(dir, ['state', 'get']).json();
  assert.deepEqual([s.sprintStep, s.story, s.storyStep], ['implement', a, 'tdd']);
});

test('approval: wait, reject needs a reason, options need a choice, no second decision', () => {
  const dir = tmpProject();
  fs.writeFileSync(path.join(dir, 'scrum/design/themes/a.html'), '<html></html>');
  const a = scrum(dir, ['approval', 'request', '--type', 'theme', '--title', 'Choose a theme',
    '--option', 'a=Minimal=scrum/design/themes/a.html', '--option', 'b=Playful']).json();
  assert.equal(a.id, 'APR-0001');
  assert.equal(a.options[0].artifact, 'scrum/design/themes/a.html');
  assert.equal(scrum(dir, ['approval', 'wait', a.id, '--timeout', '0']).code, 3);
  assert.equal(scrum(dir, ['next', '--json']).json().waiting[0], a.id);
  assert.match(scrum(dir, ['approval', 'decide', a.id, 'rejected']).stderr, /reason is required/);
  assert.match(scrum(dir, ['approval', 'decide', a.id, 'approved']).stderr, /choosing one of the options/);
  assert.match(scrum(dir, ['approval', 'decide', a.id, 'approved', '--choice', 'z']).stderr, /Option not found/);
  assert.equal(scrum(dir, ['approval', 'decide', a.id, 'approved', '--choice', 'b']).json().choice, 'b');
  const w = scrum(dir, ['approval', 'wait', a.id]);
  assert.equal(w.code, 0);
  assert.equal(w.json().status, 'approved');
  assert.match(scrum(dir, ['approval', 'decide', a.id, 'rejected', '--comment', 'x']).stderr, /cannot be decided again/);
  assert.match(scrum(dir, ['approval', 'request', '--type', 'mockup', '--title', 't', '--artifact', 'nope.html']).stderr, /Artifact not found/);
});

test('approval wait: no timeout waits until decided and marks the decision as read', async () => {
  const dir = tmpProject();
  const a = scrum(dir, ['approval', 'request', '--type', 'backlog', '--title', 'Backlog']).json();
  assert.equal(a.acknowledgedAt, null);
  assert.match(scrum(dir, ['approval', 'wait', a.id, '--timeout', 'soon']).stderr, /--timeout must be a number/);
  const child = spawn(process.execPath, [path.join(PLUGIN, 'scripts/cli.mjs'), 'approval', 'wait', a.id], {
    cwd: dir, env: { ...process.env, SCRUM_PROJECT_DIR: '', CLAUDE_PROJECT_DIR: '' },
  });
  let stdout = '';
  child.stdout.on('data', (d) => { stdout += d; });
  const exited = new Promise((resolve) => child.on('exit', resolve));
  await new Promise((r) => setTimeout(r, 1500));
  assert.equal(child.exitCode, null, 'still waiting while pending');
  decideApproval(dir, a.id, 'approved', { via: 'dashboard' });
  assert.equal(scrum(dir, ['approval', 'show', a.id]).json().acknowledgedAt, null);
  assert.equal(await exited, 0);
  assert.equal(JSON.parse(stdout).status, 'approved');
  assert.ok(scrum(dir, ['approval', 'show', a.id]).json().acknowledgedAt);
  const b = scrum(dir, ['approval', 'request', '--type', 'nfr', '--title', 'NFR']).json();
  assert.ok(scrum(dir, ['approval', 'decide', b.id, 'approved']).json().acknowledgedAt, 'a decision from the chat is already read');
});

test('data that does not match the schema is rejected', () => {
  const dir = tmpProject();
  assert.equal(scrum(dir, ['state', 'set', 'phase=unknown']).code, 1);
  assert.equal(scrum(dir, ['state', 'get']).json().phase, 'sprint0');
  assert.equal(scrum(dir, ['backlog', 'add', '--title', 'x', '--release', 'someday']).code, 1);
});

test('a ready Story can be added to a running Sprint', () => {
  const dir = tmpProject();
  const a = readyStory(dir, 'A', 3);
  const b = readyStory(dir, 'B', 2);
  const draft = scrum(dir, ['backlog', 'add', '--title', 'C']).json().id;
  scrum(dir, ['sprint', 'create', '--goal', 'g', '--stories', a, '--deadline', DEADLINE]);
  assert.equal(scrum(dir, ['sprint', 'add', draft]).code, 1);
  const s = scrum(dir, ['sprint', 'add', b]).json();
  assert.deepEqual([s.stories, s.plannedPoints], [[a, b], 5]);
  assert.equal(scrum(dir, ['backlog', 'show', b]).json().status, 'planned');
});
