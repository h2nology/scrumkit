// The setup Stories: the foundation of a project (what the fixed steps of Sprint 0 used to be), as
// ordinary Stories in the Product Backlog. The user decides which of them go into Sprint 0 and which
// wait for a later Sprint; their dependencies keep the order sound.
import fs from 'node:fs';
import { SCHEMA_VERSION, ScrumError, appendEvent, files, now, readConfig, readJson, readState, writeFileAtomic, writeJson, writeState } from './store.mjs';
import { normalizeChanges, normalizeSteps } from './backlog.mjs';

/**
 * In the recommended order. `dependsOn` names other setup Stories by key. `optional` says when the
 * project can do without one: always, or when the config field of that name is false.
 */
export const SETUP_STORIES = [
  {
    key: 'product-goal',
    title: 'Product Goal and initial Product Backlog',
    summary: 'Decide what the product is for and for whom, and build the first Product Backlog with Story Mapping.',
    dependsOn: [], changes: [], steps: ['work'],
    criteria: [
      'The Product Goal, the personas and the core scenarios are written in scrum/product/',
      'The Story Map and the initial Product Backlog exist, ordered by priority, and the user approved them (approval of type backlog)',
      'The platform goals and the supported languages are decided',
    ],
  },
  {
    key: 'nfr',
    title: 'Non-functional requirements',
    summary: 'Decide how well the product has to work: availability, performance, operations, security, regulations.',
    dependsOn: ['product-goal'], changes: [], steps: ['work'],
    criteria: [
      'scrum/product/nfr.md covers availability, performance and scalability, operations, security, and regulations and standards, each with a measurable target or "not required" with the reason',
      'The user approved them (approval of type nfr)',
    ],
  },
  {
    key: 'definitions',
    title: 'Definition of Ready and Definition of Done',
    summary: 'Confirm with the user when a Story may enter a Sprint and when it counts as done.',
    dependsOn: ['product-goal'], changes: [], steps: ['work'],
    criteria: [
      'The user was shown both definitions with what each item means',
      'The coverage threshold is decided (80 or higher)',
      'The user approved both files (approval of type definitions)',
    ],
  },
  {
    key: 'constitution',
    title: 'Constitution',
    summary: 'Record the rules the project must always follow, and how each one is checked.',
    dependsOn: [], changes: [], steps: ['work'], optional: true,
    criteria: [
      'Every rule the project must follow is recorded with how it is checked (a script or the LLM)',
      'The user approved the constitution (approval of type constitution)',
    ],
  },
  {
    key: 'tech-selection',
    title: 'Repository organization and technology selection',
    summary: 'Choose how the repository is organized and which technology the product is built with, one ADR per decision.',
    dependsOn: ['nfr'], changes: [], steps: ['work'],
    criteria: [
      'The selection criteria are approved',
      'The repository organization and every technology decision have an approved ADR each',
      'Whether the project uses cloud services and has pages is recorded in the configuration, with the IaC tool when it uses the cloud',
      'The setup Stories this project does not need are removed from the Product Backlog',
    ],
  },
  {
    key: 'ui-theme',
    title: 'UI theme',
    summary: 'Choose the UI component library and the theme of the product, and write the design system.',
    dependsOn: ['tech-selection'], changes: [], steps: ['work'], optional: 'hasUi',
    criteria: [
      'The UI component library is chosen and recorded',
      'The design workbench builds the previews of the candidate themes',
      'The user chose a theme (approval of type theme)',
      'scrum/design/design-system.md describes the chosen theme',
    ],
  },
  {
    key: 'architecture',
    title: 'Architecture, IaC and architecture diagrams',
    summary: 'Decide the architecture. With cloud services, write and validate the IaC first and draw the deployment diagram from it. Nothing is applied here.',
    dependsOn: ['tech-selection'], changes: ['code'], steps: ['work'],
    criteria: [
      'The user confirmed the architecture choices, and they are recorded as accepted ADRs',
      'With cloud services: every environment is registered (without an account ID when it is not known yet), and the IaC synthesizes or validates for each of them; nothing is applied',
      'scrum/tech/architecture/architecture.md has the diagrams, with the deployment diagram drawn from the IaC, and says where the code and the tests live',
    ],
  },
  {
    key: 'cicd-design',
    title: 'CI/CD and secret management design',
    summary: 'Design the pipelines, the release flow through the environments, the branching rules and how secrets are managed.',
    dependsOn: ['architecture'], changes: [], steps: ['work'],
    criteria: [
      'scrum/tech/cicd.yaml and cicd.md are written, and the CI/CD page of the dashboard reports no error',
      'The user confirmed the choices: the CI/CD service, the release method, who approves a production release, how Stories are merged and promotions done',
      'Every secret the project needs is listed by name, with no value',
      'What the design needs from the infrastructure is in the IaC and in the architecture diagram',
    ],
  },
  {
    key: 'skeleton',
    title: 'Project skeleton and local checks',
    summary: 'Set up an empty project that runs end to end locally, in which writing business code can begin.',
    dependsOn: ['architecture', 'ui-theme'], changes: ['logic'], steps: ['tdd'],
    criteria: [
      'The skeleton follows the ADRs and "Code structure" in architecture.md',
      'Static analysis, the format check, the type check, the unit tests with every kind of coverage at the threshold, and the build each run with one command and pass',
      'A health check exists, with a unit test and one E2E scenario that passes on the stack the tests start themselves',
      'The README says how to start the project locally, and .gitignore excludes .env, build output and the IaC state',
    ],
  },
  {
    key: 'remote-ci',
    title: 'Remote repository and CI checks',
    summary: 'Publish the code with its environment branches, and get the CI checks to run.',
    dependsOn: ['skeleton', 'cicd-design'], changes: ['code'], steps: ['work'],
    criteria: [
      'The environment branches exist on the remote repository with their protection rules',
      'The CI checks ran through once on a pushed branch and passed, and fail when coverage is below the threshold',
      'The E2E job runs against the stack it starts itself, and the checks hold no cloud credentials',
      'Everything the user had to set up by hand in the CI service is listed and done',
    ],
  },
  {
    key: 'cloud-env',
    title: 'Dev environment in the cloud',
    summary: 'Apply the IaC to the dev environment. Needs the cloud account: leave this Story in the Product Backlog until the account is ready.',
    dependsOn: ['architecture'], changes: ['cloud'], steps: ['iac'], optional: 'usesCloud',
    criteria: [
      'The dev environment is registered with its account ID, and the credentials were checked with a read-only command',
      'The IaC is applied to the dev environment through the cloud safety gate, with remote state and locking, a budget alert and tags on every resource',
      'architecture.md matches what was applied',
      'The entry points of the environment are recorded',
    ],
  },
  {
    key: 'release',
    title: 'First release to the dev environment',
    summary: 'Get the release pipeline to release the application to the dev environment and prove it with smoke tests.',
    dependsOn: ['cloud-env', 'remote-ci'], changes: ['code'], steps: ['work'], optional: 'usesCloud',
    criteria: [
      'A merge into the development branch releases the application to the dev environment',
      'The smoke tests pass on the dev environment, and fail when pointed at a broken endpoint',
      'The deploy identity cannot change infrastructure',
      'Every scenario of the Stories already done passes on the dev environment',
    ],
  },
];

const BY_KEY = new Map(SETUP_STORIES.map((s) => [s.key, s]));

/** Whether this project can do without a setup Story, so that it may be removed from the Backlog. */
export function setupRemovable(key, config) {
  const optional = BY_KEY.get(key)?.optional;
  return optional === true || (typeof optional === 'string' && config[optional] === false);
}

/**
 * The setup Stories another Story needs before it can be worked on, whatever its own `dependsOn`
 * says: the definitions for every Story, the project skeleton for one that changes code, the UI theme
 * for one that changes how pages look. Only those that are in the Backlog count, so a project from
 * before setup Stories existed, or one that removed an optional one, needs nothing.
 */
export function setupPrerequisites(item, items) {
  if (item.key) return [];
  const changes = item.changes ?? ['code'];
  const keys = ['definitions', ...(changes.includes('code') ? ['skeleton'] : []), ...(changes.includes('ui') ? ['ui-theme'] : [])];
  return keys.map((k) => items.find((i) => i.key === k)).filter(Boolean).map((i) => i.id);
}

/** The setup Stories of the project with where each one stands, in Backlog order. */
export function setupStatus(items) {
  return items.filter((i) => i.key).map((i) => ({ id: i.id, key: i.key, title: i.title, status: i.status, sprint: i.sprint ?? null, step: i.step ?? null }));
}

/** The first open setup Story with one of these keys: what the project is still waiting for. */
export function openSetup(items, ...keys) {
  return items.find((i) => keys.includes(i.key) && i.status !== 'done') ?? null;
}

function storyText(id, def) {
  return [
    `# ${id} ${def.title}`, '', def.summary, '',
    '## Acceptance criteria', '', ...def.criteria.map((c) => `- [ ] ${c}`), '',
    '## Notes', '',
    `A setup Story (\`${def.key}\`): it lays part of the project's foundation and is done as described in the sprint0 skill. It has no points, so it does not count toward Velocity.`, '',
  ].join('\n');
}

/**
 * Add setup Stories to the Backlog, in front of everything else. They are ready from the start:
 * their acceptance criteria are fixed, so they need no Refinement. Keys already present are skipped.
 */
export function addSetupStories(root, keys = SETUP_STORIES.map((s) => s.key)) {
  const backlog = readJson(files.backlog(root), { schemaVersion: SCHEMA_VERSION, items: [] });
  const have = new Map(backlog.items.filter((i) => i.key).map((i) => [i.key, i.id]));
  let max = backlog.items.reduce((m, i) => Math.max(m, Number(i.id.slice(3))), 0);
  const defs = SETUP_STORIES.filter((s) => keys.includes(s.key) && !have.has(s.key));
  for (const def of defs) have.set(def.key, `US-${String(++max).padStart(3, '0')}`);
  const added = defs.map((def) => {
    const changes = normalizeChanges(def.changes);
    const item = {
      id: have.get(def.key), key: def.key, title: def.title, summary: def.summary, status: 'ready', points: 0, sprint: null,
      persona: null, activity: null, release: 'mvp', type: 'setup', changes, hasUi: false, pages: [],
      dependsOn: def.dependsOn.map((k) => have.get(k)).filter(Boolean), nfr: [], steps: normalizeSteps(def.steps, changes), step: null,
      createdAt: now(), updatedAt: now(),
    };
    if (!fs.existsSync(files.story(root, item.id))) writeFileAtomic(files.story(root, item.id), storyText(item.id, def));
    return item;
  });
  if (!added.length) return [];
  backlog.items = [...added, ...backlog.items];
  writeJson(files.backlog(root), backlog, 'backlog');
  appendEvent(root, { type: 'setup.added', message: `Added the setup Stories to the Backlog: ${added.map((i) => i.id).join(', ')}` });
  return added;
}

// A project from before setup Stories existed recorded Sprint 0 as fixed steps with tasks inside them.
const LEGACY_STEP_KEYS = { 'product-goal': 'product-goal', nfr: 'nfr', 'tech-foundation': 'tech-selection', 'ui-theme': 'ui-theme', constitution: 'constitution', definitions: 'definitions' };
const LEGACY_TASK_KEYS = { architecture: 'architecture', iac: 'architecture', diagram: 'architecture', cicd: 'cicd-design', skeleton: 'skeleton', 'local-checks': 'skeleton', remote: 'remote-ci', ci: 'remote-ci', cloud: 'cloud-env', release: 'release' };
const CLOSED = ['done', 'skipped'];

/**
 * Turn the fixed Sprint 0 steps of an older project into setup Stories: what is finished or was skipped
 * needs nothing; every step or task still open becomes a Story. Returns null when there is nothing to migrate.
 */
export function migrateSprint0(root) {
  const state = readState(root);
  if (!state.sprint0 && !state.sprint0Tasks && state.deploymentStory === undefined && state.phase !== 'sprint0') return null;
  const config = readConfig(root);
  const steps = state.sprint0 ?? {};
  const open = new Set();
  if (state.phase === 'sprint0' || Object.values(state.sprint0Tasks?.environment ?? {}).includes('deferred')) {
    for (const [step, key] of Object.entries(LEGACY_STEP_KEYS)) if (!CLOSED.includes(steps[step])) open.add(key);
    const tasks = state.sprint0Tasks?.environment ?? {};
    for (const [task, key] of Object.entries(LEGACY_TASK_KEYS)) {
      // A task without a record follows its step, as it did before
      const status = tasks[task] ?? (CLOSED.includes(steps.environment) ? 'done' : 'pending');
      if (!CLOSED.includes(status)) open.add(key);
    }
    for (const key of [...open]) if (setupRemovable(key, config) && BY_KEY.get(key).optional !== true) open.delete(key);
  }
  delete state.sprint0;
  delete state.sprint0Tasks;
  delete state.deploymentStory;
  if (state.phase === 'sprint0') state.phase = 'refinement';
  writeState(root, state);
  const added = addSetupStories(root, [...open]);
  appendEvent(root, { type: 'setup.migrated', message: `Sprint 0 is now made of setup Stories${added.length ? `: ${added.map((i) => `${i.id} ${i.title}`).join('; ')}` : '; all of its steps were finished'}` });
  return { added };
}

/**
 * Remove a Story from the Backlog. Only one that is not in a Sprint and that nothing else depends on.
 * A setup Story can be removed only when the project can do without it; the others stay in the
 * Backlog until a Sprint takes them.
 */
export function removeStory(root, id, { reason } = {}) {
  const backlog = readJson(files.backlog(root));
  const item = backlog.items.find((i) => i.id === id);
  if (!item) throw new ScrumError(`Story not found: ${id}`);
  if (!['draft', 'ready'].includes(item.status)) throw new ScrumError(`${id} has status ${item.status}; only a Story that is not in a Sprint and not done can be removed`);
  if (typeof reason !== 'string' || !reason.trim()) throw new ScrumError('backlog remove requires --reason (why the project does not need this Story)');
  const dependents = backlog.items.filter((i) => i.dependsOn?.includes(id));
  if (item.key) {
    if (!setupRemovable(item.key, readConfig(root))) {
      const needs = BY_KEY.get(item.key)?.optional;
      throw new ScrumError(`${id} (${item.key}) is part of the project's foundation and cannot be removed${typeof needs === 'string' ? ` unless ${needs} is false (scrum config set ${needs}=false)` : ''}. To do it later, leave it in the Backlog and pull it into a later Sprint`);
    }
    // What depended on an optional setup Story no longer has to wait for it
    for (const d of dependents) d.dependsOn = d.dependsOn.filter((x) => x !== id);
  } else if (dependents.length) {
    throw new ScrumError(`${id} cannot be removed: ${dependents.map((d) => d.id).join(', ')} depend on it`);
  }
  backlog.items = backlog.items.filter((i) => i.id !== id);
  writeJson(files.backlog(root), backlog, 'backlog');
  for (const f of [files.story(root, id), files.feature(root, id)]) fs.rmSync(f, { force: true });
  appendEvent(root, { type: 'backlog.removed', story: id, message: `Removed from the Backlog: ${id} ${item.title} (${reason.trim()})` });
  return item;
}
