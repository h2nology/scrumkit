// Reads and writes the scrum/ directory. Every skill, hook and the CLI goes through this module.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validate } from './schema.mjs';

export const SCHEMA_VERSION = 1;
export const PLUGIN_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export const SPRINT0_STEPS = [
  'product-goal',
  'nfr',
  'tech-foundation',
  'ui-theme',
  'constitution',
  'definitions',
  'environment',
];

/** The tasks inside the steps of Sprint 0, in order. A step that is not listed has none. A task name is used in one step only. */
export const SPRINT0_TASKS = {
  'product-goal': ['personas', 'scenarios', 'story-map', 'backlog', 'platforms', 'languages'],
  nfr: ['availability', 'performance', 'operations', 'security', 'regulations'],
  'tech-foundation': ['repository', 'technology'],
  'ui-theme': ['ui-requirements', 'ui-library', 'workbench', 'themes', 'design-system'],
  environment: ['architecture', 'iac', 'diagram', 'cicd', 'skeleton', 'local-checks', 'remote', 'ci', 'cloud', 'release'],
};
/** Tasks that a project without cloud services does not have. */
const CLOUD_TASKS = ['iac', 'cloud', 'release'];
/** Tasks that need the cloud account, so they can be deferred to a Story when it is not available in Sprint 0 (`ci` only when the CI service runs in that account). */
export const DEFERRABLE_TASKS = ['ci', 'cloud', 'release'];

/**
 * The status of each task of a Sprint 0 step. A task without a record is skipped when it needs the cloud
 * and the project uses none; otherwise it follows its step, so a step completed before tasks were
 * recorded shows them as done.
 */
export function sprint0Tasks(state, config, step) {
  const recorded = state.sprint0Tasks?.[step] ?? {};
  return (SPRINT0_TASKS[step] ?? []).map((task) => {
    if (recorded[task]) return { task, status: recorded[task] };
    if (config.usesCloud === false && CLOUD_TASKS.includes(task)) return { task, status: 'skipped' };
    return { task, status: ['done', 'skipped'].includes(state.sprint0[step]) ? state.sprint0[step] : 'pending' };
  });
}

/** The deployment deferred from Sprint 0: the Story that carries it and the tasks still open. Null when nothing was deferred or all of it is finished. */
export function deferredDeployment(state) {
  if (!state.deploymentStory) return null;
  const recorded = state.sprint0Tasks?.environment ?? {};
  const tasks = DEFERRABLE_TASKS.filter((t) => recorded[t] && !['done', 'skipped'].includes(recorded[t]));
  return tasks.length ? { story: state.deploymentStory, tasks } : null;
}

export class ScrumError extends Error {}

// The environment branches, from development to production. A Story branch (and the Sprint 0 branch) is cut
// from the first and merged back into it; a change is promoted one branch at a time; the last one is what production runs.
export const DEFAULT_BRANCHES = [
  { name: 'dev', environment: 'dev' },
  { name: 'test', environment: 'test' },
  { name: 'main', environment: 'prod' },
];
export const PROMOTION_WAYS = ['pull-request', 'merge'];
// The prefixes of the branches work is done on; an environment branch cannot start with one of them.
const WORK_BRANCH_KINDS = { 'story/': 'Story', 'setup/': 'Sprint 0', 'hotfix/': 'hotfix' };
const WORK_BRANCH_PREFIXES = Object.keys(WORK_BRANCH_KINDS);

/** The project's environment branches: `branches` in the config, else a project from before it existed (`mainBranch` only), else the default. */
export function branchChain(config) {
  if (Array.isArray(config?.branches) && config.branches.length) return config.branches;
  if (config?.mainBranch) return [{ name: config.mainBranch, environment: null }];
  return DEFAULT_BRANCHES;
}

/** Parse `dev:dev,test:test,main:prod` (the environment after the colon is optional) into the branch chain. */
export function parseBranchChain(text) {
  const chain = String(text).split(',').map((s) => s.trim()).filter(Boolean).map((entry) => {
    const [name, environment = '', ...extra] = entry.split(':').map((s) => s.trim());
    if (extra.length || !name) throw new ScrumError(`Expected <branch>[:<environment>]: ${entry}`);
    if (!/^[A-Za-z0-9._/-]+$/.test(name) || name.startsWith('/') || name.endsWith('/') || name.includes('..')) throw new ScrumError(`Not a valid branch name: ${name}`);
    const prefix = WORK_BRANCH_PREFIXES.find((p) => name.startsWith(p));
    if (prefix) throw new ScrumError(`${name}: ${prefix} is the prefix of the ${WORK_BRANCH_KINDS[prefix]} branches; an environment branch cannot use it`);
    return { name, environment: environment || null };
  });
  if (!chain.length) throw new ScrumError('branches needs at least one branch');
  const names = chain.map((b) => b.name);
  const dup = names.find((n, i) => names.indexOf(n) !== i);
  if (dup) throw new ScrumError(`Branch listed twice: ${dup}`);
  const envs = chain.map((b) => b.environment).filter(Boolean);
  const dupEnv = envs.find((e, i) => envs.indexOf(e) !== i);
  if (dupEnv) throw new ScrumError(`Environment released from two branches: ${dupEnv}`);
  return chain;
}

/** Find the project root: env var first, then walk up looking for scrum/config.json, then the current directory. */
export function findProjectRoot(start = process.cwd()) {
  if (process.env.SCRUM_PROJECT_DIR) return path.resolve(process.env.SCRUM_PROJECT_DIR);
  let dir = path.resolve(start);
  for (;;) {
    if (fs.existsSync(path.join(dir, 'scrum', 'config.json'))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  if (process.env.CLAUDE_PROJECT_DIR) return path.resolve(process.env.CLAUDE_PROJECT_DIR);
  return path.resolve(start);
}

export function scrumDir(root) {
  return path.join(root, 'scrum');
}

export function isInitialized(root) {
  return fs.existsSync(path.join(scrumDir(root), 'config.json'));
}

export function requireInitialized(root) {
  if (!isInitialized(root)) {
    throw new ScrumError('This project is not initialized yet. Run /scrumkit:init first.');
  }
}

export function now() {
  return new Date().toISOString();
}

export function readJson(file, fallback) {
  if (!fs.existsSync(file)) {
    if (fallback !== undefined) return fallback;
    throw new ScrumError(`File not found: ${file}`);
  }
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    throw new ScrumError(`Failed to parse JSON: ${file}: ${e.message}`);
  }
}

/** Write to a temp file, then rename, so the dashboard never reads a half-written file. */
export function writeFileAtomic(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, content);
  fs.renameSync(tmp, file);
}

/** Write JSON. When a schema name is given, validate first and refuse to write invalid data. */
export function writeJson(file, data, schemaName) {
  if (schemaName) {
    const errors = validate(schemaName, data);
    if (errors.length) {
      throw new ScrumError(`${path.basename(file)} does not match the schema (${schemaName}):\n  - ${errors.join('\n  - ')}`);
    }
  }
  writeFileAtomic(file, JSON.stringify(data, null, 2) + '\n');
}

// ---- file paths ----

export const files = {
  config: (root) => path.join(scrumDir(root), 'config.json'),
  state: (root) => path.join(scrumDir(root), 'state.json'),
  events: (root) => path.join(scrumDir(root), 'events.jsonl'),
  backlog: (root) => path.join(scrumDir(root), 'backlog', 'backlog.json'),
  story: (root, id) => path.join(scrumDir(root), 'backlog', 'stories', `${id}.md`),
  feature: (root, id) => path.join(scrumDir(root), 'backlog', 'features', `${id}.feature`),
  storyMap: (root) => path.join(scrumDir(root), 'product', 'story-map.json'),
  environments: (root) => path.join(scrumDir(root), 'tech', 'environments.json'),
  constitution: (root) => path.join(scrumDir(root), 'governance', 'constitution.json'),
  mockupApp: (root) => path.join(scrumDir(root), 'design', 'mockups', 'index.html'),
  mockupPages: (root) => path.join(scrumDir(root), 'design', 'mockups', 'pages.json'),
  approvalsDir: (root) => path.join(scrumDir(root), 'approvals'),
  approval: (root, id) => path.join(scrumDir(root), 'approvals', `${id}.json`),
  sprintDir: (root, n) => path.join(scrumDir(root), 'sprints', `sprint-${String(n).padStart(2, '0')}`),
  sprint: (root, n) => path.join(files.sprintDir(root, n), 'sprint.json'),
  acceptance: (root, n) => path.join(files.sprintDir(root, n), 'acceptance.json'),
  report: (root, n) => path.join(files.sprintDir(root, n), 'report.json'),
  localDir: (root) => path.join(scrumDir(root), '.local'),
};

// ---- config / state ----

export function readConfig(root) {
  return readJson(files.config(root));
}

export function readState(root) {
  return readJson(files.state(root));
}

export function writeState(root, state) {
  state.updatedAt = now();
  writeJson(files.state(root), state, 'state');
}

// ---- activity log ----

/** Append a record to events.jsonl. The dashboard uses it to show live progress. */
export function appendEvent(root, event) {
  const file = files.events(root);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  let context = {};
  try {
    const s = readState(root);
    context = { phase: s.phase, sprint: s.sprint ?? null, story: s.story ?? null };
  } catch {
    // state does not exist yet during init
  }
  const record = { ts: now(), ...context, ...event };
  fs.appendFileSync(file, JSON.stringify(record) + '\n');
  return record;
}

export function readEvents(root, limit = 20) {
  const file = files.events(root);
  if (!fs.existsSync(file)) return [];
  const lines = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean);
  return lines.slice(-limit).map((l) => {
    try {
      return JSON.parse(l);
    } catch {
      return { ts: null, type: 'invalid', message: l };
    }
  });
}

/** Normalize a path relative to the project root (always with /). */
export function relPath(root, p) {
  const abs = path.isAbsolute(p) ? p : path.join(root, p);
  return path.relative(root, abs).split(path.sep).join('/');
}
