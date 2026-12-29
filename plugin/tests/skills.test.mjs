// The skills named in the documents exist, so that nobody is sent to a command that is not there.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const plugin = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repo = path.dirname(plugin);
const { name } = JSON.parse(fs.readFileSync(path.join(plugin, '.claude-plugin/plugin.json'), 'utf8'));
const known = new Set([
  ...fs.readdirSync(path.join(plugin, 'skills')),
  ...fs.readdirSync(path.join(plugin, 'agents')).map((f) => path.basename(f, '.md')),
]);
const markdown = (dir) => fs.readdirSync(dir, { recursive: true }).filter((f) => f.endsWith('.md')).map((f) => path.join(dir, f));
const readmes = fs.readdirSync(repo).filter((f) => /^README.*\.md$/.test(f)).map((f) => path.join(repo, f));
const documents = [...readmes, ...markdown(path.join(plugin, 'skills')), ...markdown(path.join(plugin, 'docs'))];

test('every skill named in the documents exists', () => {
  for (const file of documents) {
    for (const [, skill] of fs.readFileSync(file, 'utf8').matchAll(new RegExp(`\\b${name}:([a-z][a-z0-9-]*)`, 'g'))) {
      assert.ok(known.has(skill), `${path.relative(repo, file)}: ${name}:${skill} does not exist`);
    }
  }
});

test('no document uses the old plugin name to call a skill', () => {
  for (const file of documents) {
    const text = fs.readFileSync(file, 'utf8').replaceAll('scrum:allow-secret', '');
    assert.doesNotMatch(text, /(?<![\w.-])scrum:[a-z<]/, path.relative(repo, file));
  }
});

test('the READMEs tell users to call skills, not the scrum CLI', () => {
  for (const file of readmes) {
    assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /(^|`)scrum [a-z]/m, path.relative(repo, file));
  }
});

// Skills in the / menu: commands, and the parts of the process a user starts on their own.
const FOR_USERS = ['acceptance', 'commit', 'config', 'constitution', 'dashboard', 'implement', 'init', 'next', 'product-goal', 'refinement', 'retrospective', 'sprint-planning', 'status'];
// Steps that other skills, or Claude itself, call; hidden from the / menu.
const INTERNAL = ['api-design', 'architecture', 'cicd', 'code-review', 'db-design', 'e2e', 'git', 'iac', 'mockup', 'nfr', 'setup-story', 'sprint-report', 'tdd', 'tech-selection', 'ui-design', 'ui-review'];
const frontmatter = (skill) => fs.readFileSync(path.join(plugin, 'skills', skill, 'SKILL.md'), 'utf8').split(/^---$/m)[1];

test('every skill is either for users or internal', () => {
  assert.deepEqual(fs.readdirSync(path.join(plugin, 'skills')).sort(), [...FOR_USERS, ...INTERNAL].sort());
});

test('only internal skills are hidden from the / menu, and Claude can still call them', () => {
  for (const skill of FOR_USERS) assert.doesNotMatch(frontmatter(skill), /^user-invocable:\s*false/m, skill);
  for (const skill of INTERNAL) {
    assert.match(frontmatter(skill), /^user-invocable: false$/m, skill);
    assert.doesNotMatch(frontmatter(skill), /^disable-model-invocation:\s*true/m, skill);
  }
});

test('nothing tells users to type the command of an internal skill', () => {
  const scripts = ['scripts', 'hooks'].flatMap((dir) => fs.readdirSync(path.join(plugin, dir), { recursive: true }).filter((f) => /\.(mjs|json)$/.test(f)).map((f) => path.join(plugin, dir, f)));
  for (const file of [...documents, ...scripts]) {
    for (const [, skill] of fs.readFileSync(file, 'utf8').matchAll(new RegExp(`/${name}:([a-z][a-z0-9-]*)`, 'g'))) {
      assert.ok(!INTERNAL.includes(skill), `${path.relative(repo, file)}: /${name}:${skill} is hidden from users`);
    }
  }
});

test('no skill requests an approval for the architecture or the CI/CD design', () => {
  for (const file of documents) {
    assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /(\(type|--type) `?(architecture|cicd)\b/, path.relative(repo, file));
  }
});
