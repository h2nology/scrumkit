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
  assert.match(scrum(dir, ['config', 'set', 'branches=dev,hotfix/x']).stderr, /prefix of the hotfix branches/);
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

test('a new project starts with the setup Stories, ready and in dependency order', () => {
  const dir = tmpProject({ setup: true });
  const items = scrum(dir, ['backlog', 'list', '--json']).json();
  assert.deepEqual(items.map((i) => i.key), ['product-goal', 'nfr', 'definitions', 'constitution', 'tech-selection', 'ui-theme', 'architecture', 'cicd-design', 'skeleton', 'remote-ci', 'cloud-env', 'release']);
  assert.ok(items.every((i) => i.status === 'ready' && i.points > 0 && i.type === 'setup'));
  // Each depends only on Stories before it, and its steps follow from what it changes
  for (const [n, i] of items.entries()) for (const d of i.dependsOn) assert.ok(items.findIndex((x) => x.id === d) < n, `${i.key} -> ${d}`);
  const by = Object.fromEntries(items.map((i) => [i.key, i]));
  assert.deepEqual([by.nfr.steps, by.skeleton.steps, by['cloud-env'].steps], [['work', 'acceptance'], ['tdd', 'code-review', 'acceptance'], ['iac', 'code-review', 'acceptance']]);
  assert.match(fs.readFileSync(path.join(dir, 'scrum/backlog/stories', `${by.release.id}.md`), 'utf8'), /- \[ \] The smoke tests pass/);
  assert.equal(scrum(dir, ['validate']).code, 0);
  const next = scrum(dir, ['next', '--json']).json();
  assert.deepEqual([next.skill, next.setup.length], ['sprint-planning', 12]);
  // Running init again adds nothing
  scrum(dir, ['init']);
  assert.equal(scrum(dir, ['backlog', 'list', '--json']).json().length, 12);
});

test('the setup Stories and the DoR / DoD are created in the project language', () => {
  const init = (...args) => {
    const dir = tmpProject({ init: false });
    const r = scrum(dir, ['init', '--name', 'demo', ...args]);
    assert.equal(r.code, 0, r.stderr);
    const items = scrum(dir, ['backlog', 'list', '--json']).json();
    const read = (rel) => fs.readFileSync(path.join(dir, 'scrum', rel), 'utf8');
    return { dir, items, language: scrum(dir, ['config']).json().language, titles: items.map((i) => i.title), stories: items.map((i) => read(`backlog/stories/${i.id}.md`)), governance: ['ready', 'done'].map((d) => read(`governance/definition-of-${d}.md`)) };
  };
  const boxes = (texts) => texts.map((t) => t.match(/^- \[ \] /gm).length);
  const en = init();
  assert.equal(en.language, 'en');
  for (const [tag, script] of [['ja', /[\u3040-\u30ff]/], ['zh-CN', /[\u4e00-\u9fff]/]]) {
    const p = init('--language', tag);
    assert.equal(p.language, tag);
    // The same Stories with the same number of criteria; every text of them in the language
    assert.deepEqual(p.items.map((i) => [i.id, i.key, i.dependsOn, i.steps]), en.items.map((i) => [i.id, i.key, i.dependsOn, i.steps]));
    assert.deepEqual([boxes(p.stories), boxes(p.governance)], [boxes(en.stories), boxes(en.governance)]);
    for (const [n, i] of p.items.entries()) {
      assert.match(i.summary, script, i.key);
      assert.ok(p.stories[n].startsWith(`# ${i.id} ${i.title}\n\n${i.summary}\n`), i.key);
      for (const line of p.stories[n].split('\n').filter((l) => l.startsWith('- [ ]'))) assert.match(line, script);
      assert.ok(p.stories[n].includes(`\`${i.key}\``), 'the note names the key');
    }
    for (const g of p.governance) assert.match(g, script);
    assert.equal(scrum(p.dir, ['validate']).code, 0);
  }
  // Variants of a tag; English when there is no text for the language
  assert.deepEqual(init('--language', 'ja-JP').titles, init('--language', 'ja').titles);
  assert.deepEqual(init('--language', 'zh-Hans').titles, init('--language', 'zh-CN').titles);
  for (const tag of ['zh-TW', 'fr']) {
    const p = init('--language', tag);
    assert.deepEqual([p.language, p.titles, p.governance], [tag, en.titles, en.governance]);
  }
  // An existing configuration is kept
  assert.match(scrum(en.dir, ['init', '--language', 'ja']).stderr, /already has the language en/);
  assert.equal(scrum(en.dir, ['config']).json().language, 'en');
  assert.match(scrum(tmpProject({ init: false }), ['init', '--language']).stderr, /requires a language/);
});

test('the user decides what Sprint 0 does; the rest waits in the Backlog, and dependencies hold', () => {
  const dir = tmpProject({ setup: true });
  const by = () => Object.fromEntries(scrum(dir, ['backlog', 'list', '--json']).json().map((i) => [i.key ?? i.id, i]));
  const id = (...keys) => keys.map((k) => by()[k].id).join(',');
  const create = (stories) => scrum(dir, ['sprint', 'create', '--goal', 'g', '--stories', stories, '--deadline', DEADLINE]);

  // Not without what it depends on, and not in the wrong order
  assert.match(create(id('nfr')).stderr, /depends on US-001/);
  assert.match(create(id('nfr', 'product-goal')).stderr, /depends on US-001/);
  // The design part only: the skeleton and the cloud wait
  const s0 = create(id('product-goal', 'nfr', 'definitions', 'tech-selection', 'ui-theme', 'architecture'));
  assert.equal(s0.code, 0, s0.stderr);
  assert.equal(s0.json().number, 0);
  assert.equal(s0.json().plannedPoints, 16);
  assert.equal(scrum(dir, ['state', 'get']).json().sprint, 0);
  assert.equal(scrum(dir, ['sprint', 'step', 'implement']).code, 0);

  // A Story that changes code needs the skeleton; one that changes none only the definitions, which are in this Sprint
  const feature = readyStory(dir, 'Take an exam');
  assert.match(scrum(dir, ['sprint', 'add', feature]).stderr, /needs the setup Story US-009/);
  const spike = scrum(dir, ['backlog', 'add', '--title', 'Compare two libraries']).json().id;
  fs.appendFileSync(path.join(dir, 'scrum/backlog/stories', `${spike}.md`), '\n- [ ] The comparison is written down\n');
  scrum(dir, ['backlog', 'update', spike, 'type=spike', 'points=2', 'hasUi=false', 'status=ready']);
  assert.equal(scrum(dir, ['sprint', 'add', spike]).code, 0);
  for (const k of ['product-goal', 'nfr', 'definitions', 'tech-selection', 'ui-theme', 'architecture', spike]) {
    scrum(dir, ['story', 'start', by()[k].id]);
    assert.equal(scrum(dir, ['story', 'done', by()[k].id]).code, 0);
  }
  assert.match(scrum(dir, ['status']).stdout, /6 \/ 12 done/);
  assert.match(scrum(dir, ['status']).stdout, /US-011 Dev environment in the cloud - in the Backlog/);

  // Sprint 0 has a Velocity but is no reference; the next Sprint is Sprint 1 and can mix them with Stories of the product
  assert.equal(scrum(dir, ['sprint', 'close']).json().sprint.velocity, 18);
  assert.deepEqual(scrum(dir, ['sprint', 'velocity']).json(), []);
  assert.match(create(`${feature},${id('skeleton')}`).stderr, /needs the setup Story US-009/);
  const next = create(`${id('skeleton')},${feature},${id('cicd-design', 'remote-ci')}`);
  assert.equal(next.code, 0, next.stderr);
  assert.equal(next.json().number, 1);
  // A setup Story done after Sprint 0 counts toward Velocity
  scrum(dir, ['story', 'start', by().skeleton.id]);
  assert.equal(scrum(dir, ['story', 'done', by().skeleton.id]).code, 0);
  scrum(dir, ['sprint', 'close']);
  assert.deepEqual(scrum(dir, ['sprint', 'velocity']).json(), [{ sprint: 1, velocity: 5 }]);
});

test('setup Stories without points get their default ones, except in a Sprint or done', () => {
  const dir = tmpProject({ setup: true });
  scrum(dir, ['sprint', 'create', '--goal', 'g', '--stories', 'US-001,US-002', '--deadline', DEADLINE]);
  scrum(dir, ['story', 'start', 'US-001']);
  assert.equal(scrum(dir, ['story', 'done', 'US-001']).code, 0);
  const file = path.join(dir, 'scrum/backlog/backlog.json');
  const old = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const i of old.items) i.points = i.key === 'release' ? 13 : 0;
  fs.writeFileSync(file, JSON.stringify(old));
  const story = path.join(dir, 'scrum/backlog/stories/US-009.md');
  fs.writeFileSync(story, `${fs.readFileSync(story, 'utf8').trimEnd()} It has no points, so it does not count toward Velocity.\n`);

  const r = scrum(dir, ['backlog', 'list', '--json']);
  assert.match(r.stderr, /now have points/);
  assert.deepEqual(r.json().map((i) => i.points), [0, 0, 1, 2, 3, 3, 5, 2, 5, 3, 8, 13]);
  assert.doesNotMatch(fs.readFileSync(story, 'utf8'), /no points/);
  assert.equal(scrum(dir, ['backlog', 'list']).stderr, '');
  assert.equal(scrum(dir, ['migrate']).stdout.trim(), 'Nothing to migrate');
  assert.equal(scrum(dir, ['validate']).code, 0);
});

test('the points of a Story cannot change while it is in a Sprint or once it is done', () => {
  const dir = tmpProject();
  const [a, b] = [readyStory(dir, 'A'), readyStory(dir, 'B')];
  const points = (id, n) => scrum(dir, ['backlog', 'update', id, `points=${n}`]);
  assert.equal(points(a, 4).code, 0);
  assert.equal(scrum(dir, ['sprint', 'create', '--goal', 'g', '--stories', `${a},${b}`, '--deadline', DEADLINE]).code, 0);
  assert.match(points(a, 9).stderr, /only before it is in a Sprint/);
  assert.equal(points(a, 4).code, 0, 'the same value is no change');
  assert.equal(scrum(dir, ['backlog', 'update', a, 'title=A2']).code, 0);
  scrum(dir, ['story', 'start', a]);
  assert.equal(scrum(dir, ['story', 'done', a]).code, 0);
  assert.match(points(a, 9).stderr, /status done/);
  // An unfinished Story returns to the Backlog and can be estimated again
  scrum(dir, ['sprint', 'close']);
  assert.equal(points(b, 9).code, 0);
});

test('Sprint 0 says nothing about Velocity', () => {
  const dir = tmpProject({ setup: true });
  scrum(dir, ['sprint', 'create', '--goal', 'g', '--stories', 'US-001', '--deadline', DEADLINE]);
  scrum(dir, ['story', 'start', 'US-001']);
  scrum(dir, ['story', 'done', 'US-001']);
  scrum(dir, ['sprint', 'close']);
  assert.deepEqual(scrum(dir, ['sprint', 'velocity']).json(), []);
  assert.deepEqual(scrum(dir, ['status', '--json']).json().velocity, []);
});

test('a first Sprint with Stories of the product is Sprint 1', () => {
  const dir = tmpProject();
  const a = readyStory(dir, 'A');
  assert.equal(scrum(dir, ['sprint', 'create', '--goal', 'g', '--stories', a, '--deadline', DEADLINE]).json().number, 1);
});

test('a setup Story can be removed only when the project can do without it', () => {
  const dir = tmpProject({ setup: true });
  const by = () => Object.fromEntries(scrum(dir, ['backlog', 'list', '--json']).json().map((i) => [i.key ?? i.id, i]));
  const remove = (key, ...more) => scrum(dir, ['backlog', 'remove', by()[key]?.id ?? key, ...more]);
  assert.match(remove('constitution').stderr, /requires --reason/);
  assert.equal(remove('constitution', '--reason', 'No rules of its own').code, 0);
  assert.match(remove('skeleton', '--reason', 'x').stderr, /part of the project's foundation/);
  assert.match(remove('cloud-env', '--reason', 'x').stderr, /unless usesCloud is false/);
  scrum(dir, ['config', 'set', 'usesCloud=false', 'hasUi=false']);
  for (const k of ['release', 'cloud-env', 'ui-theme']) assert.equal(remove(k, '--reason', 'Not used').code, 0, k);
  // The skeleton no longer waits for the UI theme
  assert.deepEqual(by().skeleton.dependsOn, [by().architecture.id]);
  assert.ok(!fs.existsSync(path.join(dir, 'scrum/backlog/stories/US-006.md')));
  assert.equal(scrum(dir, ['validate']).code, 0);

  // Other Stories: not when something depends on them, and not once they are in a Sprint
  const a = scrum(dir, ['backlog', 'add', '--title', 'a']).json().id;
  const b = scrum(dir, ['backlog', 'add', '--title', 'b']).json().id;
  scrum(dir, ['backlog', 'update', b, `dependsOn=${a}`]);
  assert.match(remove(a, '--reason', 'x').stderr, new RegExp(`${b} depend on it`));
  assert.equal(remove(b, '--reason', 'Duplicate').code, 0);
  assert.equal(remove(a, '--reason', 'Duplicate').code, 0);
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
  // what it changes is not stated yet
  assert.match(noSteps.stderr, /not stated what it changes/);
  // story points have no upper limit
  const ok = scrum(dir, ['backlog', 'update', id, 'points=13', 'changes=behavior,ui', 'hasUi=true', 'pages=exam page,submitted page', 'steps=mockup,tdd,code-review,ui-review', 'status=ready']);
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
  const ready = () => scrum(dir, ['backlog', 'update', id, 'points=1', 'changes=behavior', 'hasUi=false', 'steps=tdd', 'status=ready']);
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

test('the mandatory steps and the form of the acceptance criteria follow from what the Story changes', () => {
  const dir = tmpProject();
  const id = scrum(dir, ['backlog', 'add', '--title', 'x']).json().id;
  const update = (...pairs) => scrum(dir, ['backlog', 'update', id, ...pairs]);
  const story = path.join(dir, 'scrum/backlog/stories', `${id}.md`);

  // A change brings the changes it always comes with, and its steps
  assert.deepEqual(update('changes=ui', 'steps=work').json().changes, ['code', 'ui']);
  assert.deepEqual([update().json().steps, update().json().hasUi], [['work', 'code-review', 'ui-review', 'acceptance'], true]);
  assert.match(update('changes=ui', 'hasUi=false').stderr, /cannot have hasUi=false/);
  assert.deepEqual(update('changes=db,cloud').json().steps, ['design', 'iac', 'work', 'code-review', 'ui-review', 'acceptance']);
  assert.match(update('changes=speed').stderr, /Unknown change: speed/);

  // No code: no review, and a checklist instead of Gherkin
  assert.deepEqual([update('changes=none', 'steps=work', 'hasUi=false').json().changes, update().json().steps], [[], ['work', 'acceptance']]);
  assert.match(update('points=1', 'status=ready').stderr, /write them as a checklist/);
  fs.appendFileSync(story, '\n## Acceptance criteria\n\n- [ ] The comparison is written down as an ADR\n');
  assert.match(update('steps=', 'points=1', 'status=ready').stderr, /steps are not decided/);
  assert.equal(update('points=1', 'status=ready').code, 0);
  assert.equal(scrum(dir, ['validate']).code, 0);

  // Behavior a user can perceive needs Gherkin and TDD, whatever the type
  const b = scrum(dir, ['backlog', 'add', '--title', 'y']).json().id;
  fs.appendFileSync(path.join(dir, 'scrum/backlog/stories', `${b}.md`), '\n- [ ] works\n');
  const r = scrum(dir, ['backlog', 'update', b, 'type=bugfix', 'changes=behavior', 'points=1', 'hasUi=false', 'status=ready']);
  assert.match(r.stderr, /no Gherkin yet/);
  assert.deepEqual(scrum(dir, ['backlog', 'update', b, 'changes=behavior', 'steps=work']).json().steps, ['tdd', 'work', 'code-review', 'acceptance']);

  // A plan needs a step that does the work
  const c = scrum(dir, ['backlog', 'add', '--title', 'z']).json().id;
  fs.appendFileSync(path.join(dir, 'scrum/backlog/stories', `${c}.md`), '\n- [ ] done\n');
  assert.match(scrum(dir, ['backlog', 'update', c, 'changes=code', 'steps=code-review', 'points=1', 'hasUi=false', 'status=ready']).stderr, /no step does the work/);
});

test('a type fills in the changes and the steps, which can then be edited', () => {
  const dir = tmpProject();
  const id = scrum(dir, ['backlog', 'add', '--title', 'x']).json().id;
  const update = (...pairs) => scrum(dir, ['backlog', 'update', id, ...pairs]).json();
  assert.deepEqual([update('type=style').changes, update().steps], [['code', 'ui'], ['work', 'code-review', 'ui-review', 'acceptance']]);
  assert.deepEqual([update('type=spike').changes, update().steps], [[], ['work', 'acceptance']]);
  assert.deepEqual(update('type=improvement', 'steps=design,tdd').steps, ['design', 'tdd', 'code-review', 'acceptance']);
  // A type of the project's own is kept and fills in nothing
  assert.deepEqual([update('type=dependency-update').type, update().steps], ['dependency-update', ['design', 'tdd', 'code-review', 'acceptance']]);
  const t = scrum(dir, ['backlog', 'templates']).json().templates;
  assert.deepEqual(Object.keys(t), ['feature', 'bugfix', 'style', 'improvement', 'spike', 'infrastructure', 'other']);
  assert.deepEqual(t.infrastructure.steps, ['iac', 'code-review', 'acceptance']);
});

test('a Story from before changes existed keeps tdd and code-review, and follows hasUi', () => {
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
  assert.equal(scrum(dir, ['state', 'get']).json().phase, 'refinement');
  assert.equal(scrum(dir, ['backlog', 'add', '--title', 'x', '--release', 'someday']).code, 1);
});

test('validate checks the happy paths of the Story Map', () => {
  const dir = tmpProject();
  const main = scrum(dir, ['backlog', 'add', '--title', 'Submit manually']).json().id;
  const later = scrum(dir, ['backlog', 'add', '--title', 'Export the answers', '--release', 'later']).json().id;
  // Not every Story is on the map: this one changes no step of a flow
  scrum(dir, ['backlog', 'add', '--title', 'Move the database to another region']);
  const file = path.join(dir, 'scrum/product/story-map.json');
  const write = (step, { happyPaths = [{ id: 'exam', title: 'Hold an exam', description: 'An author publishes an exam and examinees take it.' }], happyPath = 'exam' } = {}) => fs.writeFileSync(file, JSON.stringify({
    schemaVersion: 1,
    personas: [{ id: 'examinee', name: 'Examinee' }],
    happyPaths,
    activities: [{ id: 'take', title: 'Take an exam', persona: 'examinee', happyPath, steps: [{ id: 'submit', title: 'Submit the exam', description: 'The examinee submits the exam.', stories: [main, later], ...step }] }],
  }));
  const problems = () => { const r = scrum(dir, ['validate']); return r.stdout + r.stderr; };

  write({ happyStory: main });
  assert.equal(scrum(dir, ['validate']).code, 0);
  write({});
  assert.equal(scrum(dir, ['validate']).code, 0, 'a step does not have to name one');
  write({}, { happyPath: null });
  assert.equal(scrum(dir, ['validate']).code, 0, 'an activity can be part of no happy path');
  write({ happyStory: main }, { happyPaths: [], happyPath: null });
  assert.equal(scrum(dir, ['validate']).code, 0, 'a map without happy paths is one flow');

  write({ happyStory: 'US-999' });
  assert.match(problems(), /step "submit" of activity "take": happyStory US-999 is not one of the step's stories/);
  write({ happyStory: later });
  assert.match(problems(), new RegExp(`happyStory ${later} is for a later release`));
  write({ happyStory: 7 });
  assert.notEqual(scrum(dir, ['validate']).code, 0, 'the schema wants an id');
  write({}, { happyPath: 'grading' });
  assert.match(problems(), /activity "take": happyPath "grading" is not one of the happy paths of the map/);
  write({ happyStory: main }, { happyPath: null });
  assert.match(problems(), /step "submit" of activity "take": has a happyStory, but its activity is part of no happy path/);

  // A Story of a step can follow another one of it
  write({ happyStory: main, follows: { [later]: main } });
  assert.equal(scrum(dir, ['validate']).code, 0);
  write({ follows: { 'US-999': main } });
  assert.match(problems(), /step "submit" of activity "take": follows names US-999, which is not one of the step's stories/);
  write({ follows: { [later]: 'US-999' } });
  assert.match(problems(), new RegExp(`${later} follows US-999, which is not one of the step's stories`));
  write({ happyStory: main, follows: { [main]: later } });
  assert.match(problems(), new RegExp(`${main} is the happyStory of the step, so it follows no other Story`));
  write({ follows: { [later]: later } });
  assert.match(problems(), new RegExp(`${later} follows itself`));
  write({ follows: { [later]: main, [main]: later } });
  assert.match(problems(), new RegExp(`${later} follows itself \\(through ${main}\\)`));
  write({ follows: { [later]: 7 } });
  assert.notEqual(scrum(dir, ['validate']).code, 0, 'the schema wants ids');

  write({}, { happyPaths: [{ id: 'exam', title: 'A' }, { id: 'exam', title: 'B' }] });
  assert.match(problems(), /two happy paths have the id "exam"/);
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
