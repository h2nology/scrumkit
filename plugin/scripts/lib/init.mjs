// Initializes the scrum/ directory. Safe to run again: existing files are never overwritten.
import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_BRANCHES, PLUGIN_ROOT, SCHEMA_VERSION, SPRINT0_STEPS, appendEvent, files, now, scrumDir, writeJson } from './store.mjs';

const DIRS = [
  'product',
  'backlog/stories',
  'backlog/features',
  'tech/adr',
  'tech/architecture',
  'tech/api',
  'tech/db',
  'design/themes',
  'design/mockups',
  'governance/checks',
  'sprints',
  'approvals',
];

export function initProject(root, { name } = {}) {
  const base = scrumDir(root);
  const created = [];
  const ensureJson = (file, data, schema) => {
    if (fs.existsSync(file)) return;
    writeJson(file, data, schema);
    created.push(path.relative(root, file));
  };
  const ensureCopy = (template, dest) => {
    if (fs.existsSync(dest)) return;
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(path.join(PLUGIN_ROOT, 'templates', template), dest);
    created.push(path.relative(root, dest));
  };

  for (const d of DIRS) fs.mkdirSync(path.join(base, d), { recursive: true });

  ensureJson(
    files.config(root),
    {
      schemaVersion: SCHEMA_VERSION,
      projectName: name || path.basename(root),
      language: 'en',
      coverageThreshold: 80,
      hasUi: null,
      usesCloud: null,
      branches: DEFAULT_BRANCHES,
      promotion: 'pull-request',
      useClaudeMd: null,
    },
    'config',
  );
  ensureJson(
    files.state(root),
    {
      schemaVersion: SCHEMA_VERSION,
      phase: 'sprint0',
      sprint0: Object.fromEntries(SPRINT0_STEPS.map((s) => [s, 'pending'])),
      sprint: null,
      sprintStep: null,
      story: null,
      storyStep: null,
      updatedAt: now(),
    },
    'state',
  );
  ensureJson(files.backlog(root), { schemaVersion: SCHEMA_VERSION, items: [] }, 'backlog');
  ensureJson(files.storyMap(root), { schemaVersion: SCHEMA_VERSION, personas: [], activities: [] }, 'story-map');
  ensureJson(files.environments(root), { schemaVersion: SCHEMA_VERSION, iac: null, environments: [] }, 'environments');
  ensureJson(files.constitution(root), { schemaVersion: SCHEMA_VERSION, rules: [] }, 'constitution');
  ensureCopy('governance/definition-of-ready.md', path.join(base, 'governance', 'definition-of-ready.md'));
  ensureCopy('governance/definition-of-done.md', path.join(base, 'governance', 'definition-of-done.md'));
  ensureCopy('gitignore', path.join(base, '.gitignore'));

  if (created.length) appendEvent(root, { type: 'init', message: 'Initialized the scrum/ directory' });
  return { root, created };
}
