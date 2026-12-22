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
