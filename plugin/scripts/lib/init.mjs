// Initializes the scrum/ directory. Safe to run again: existing files are never overwritten.
import fs from 'node:fs';
import path from 'node:path';
import { presetLanguage } from './language.mjs';
import { addSetupStories } from './setup.mjs';
import { DEFAULT_BRANCHES, PLUGIN_ROOT, SCHEMA_VERSION, appendEvent, files, now, readConfig, scrumDir, writeJson } from './store.mjs';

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

export function initProject(root, { name, language, setup = true } = {}) {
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
      language: language || 'en',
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
      phase: 'refinement',
      sprint: null,
      sprintStep: null,
      story: null,
      storyStep: null,
      updatedAt: now(),
    },
    'state',
  );
  // A new project starts with the setup Stories in its Backlog; an existing Backlog is left as it is
  const newBacklog = !fs.existsSync(files.backlog(root));
  ensureJson(files.backlog(root), { schemaVersion: SCHEMA_VERSION, items: [] }, 'backlog');
  ensureJson(files.storyMap(root), { schemaVersion: SCHEMA_VERSION, personas: [], activities: [] }, 'story-map');
  ensureJson(files.environments(root), { schemaVersion: SCHEMA_VERSION, iac: null, environments: [] }, 'environments');
  ensureJson(files.constitution(root), { schemaVersion: SCHEMA_VERSION, rules: [] }, 'constitution');
  // An existing configuration is kept, so its language counts, not the one asked for
  const preset = presetLanguage(readConfig(root)?.language);
  ensureCopy(`governance/${preset}/definition-of-ready.md`, path.join(base, 'governance', 'definition-of-ready.md'));
  ensureCopy(`governance/${preset}/definition-of-done.md`, path.join(base, 'governance', 'definition-of-done.md'));
  ensureCopy('gitignore', path.join(base, '.gitignore'));

  if (created.length) appendEvent(root, { type: 'init', message: 'Initialized the scrum/ directory' });
  if (newBacklog && setup) for (const item of addSetupStories(root)) created.push(path.relative(root, files.story(root, item.id)));
  return { root, created };
}
