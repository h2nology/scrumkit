import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const PLUGIN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const BIN = path.join(PLUGIN, 'bin', 'scrum');
const CLI = path.join(PLUGIN, 'scripts', 'cli.mjs');

/** Create a temporary project directory. Its Backlog is empty unless `setup` asks for the setup Stories. */
export function tmpProject({ init = true, setup = false } = {}) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'scrum-test-')));
  if (init) scrum(dir, ['init', '--name', 'demo', ...(setup ? [] : ['--no-setup'])]);
  return dir;
}

/** Run the scrum CLI. */
export function scrum(cwd, args) {
  const env = { ...process.env, SCRUM_PROJECT_DIR: '', CLAUDE_PROJECT_DIR: '' };
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf8', env });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr, json: () => JSON.parse(r.stdout) };
}

/** Take a Story all the way to ready. */
export function readyStory(dir, title, points = 3) {
  const id = scrum(dir, ['backlog', 'add', '--title', title]).json().id;
  fs.writeFileSync(path.join(dir, 'scrum/backlog/features', `${id}.feature`), `Feature: ${title}\n`);
  const r = scrum(dir, ['backlog', 'update', id, `points=${points}`, 'changes=behavior', 'hasUi=false', 'steps=tdd,code-review', 'status=ready']);
  if (r.code !== 0) throw new Error(r.stderr);
  return id;
}

export function git(cwd, args) {
  return spawnSync('git', args, { cwd, encoding: 'utf8' });
}
