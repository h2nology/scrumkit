// The setup Stories: the foundation of a project (what the fixed steps of Sprint 0 used to be), as
// ordinary Stories in the Product Backlog. The user decides which of them go into Sprint 0 and which
// wait for a later Sprint; their dependencies keep the order sound.
import fs from 'node:fs';
import path from 'node:path';
import { PLUGIN_ROOT, SCHEMA_VERSION, ScrumError, appendEvent, files, now, readConfig, readJson, readState, writeFileAtomic, writeJson, writeState } from './store.mjs';
import { normalizeChanges, normalizeSteps } from './backlog.mjs';
import { presetLanguage } from './language.mjs';

/**
 * In the recommended order. Their titles, summaries and acceptance criteria are in templates/setup/.
 * `points` is the default estimate, relative to the other setup Stories; it can be adjusted in Sprint Planning.
 * `dependsOn` names other setup Stories by key. `optional` says when the
 * project can do without one: always, or when the config field of that name is false.
 */
export const SETUP_STORIES = [
  { key: 'product-goal', points: 2, dependsOn: [], changes: [], steps: ['work'] },
  { key: 'nfr', points: 2, dependsOn: ['product-goal'], changes: [], steps: ['work'] },
  { key: 'definitions', points: 1, dependsOn: ['product-goal'], changes: [], steps: ['work'] },
  { key: 'constitution', points: 2, dependsOn: [], changes: [], steps: ['work'], optional: true },
  { key: 'tech-selection', points: 3, dependsOn: ['nfr'], changes: [], steps: ['work'] },
  { key: 'ui-theme', points: 3, dependsOn: ['tech-selection'], changes: [], steps: ['work'], optional: 'hasUi' },
  { key: 'architecture', points: 5, dependsOn: ['tech-selection'], changes: ['code'], steps: ['work'] },
  { key: 'cicd-design', points: 2, dependsOn: ['architecture'], changes: [], steps: ['work'] },
  { key: 'skeleton', points: 5, dependsOn: ['architecture', 'ui-theme'], changes: ['logic'], steps: ['tdd'] },
  { key: 'remote-ci', points: 3, dependsOn: ['skeleton', 'cicd-design'], changes: ['code'], steps: ['work'] },
  { key: 'cloud-env', points: 8, dependsOn: ['architecture'], changes: ['cloud'], steps: ['iac'], optional: 'usesCloud' },
  { key: 'release', points: 3, dependsOn: ['cloud-env', 'remote-ci'], changes: ['code'], steps: ['work'], optional: 'usesCloud' },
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

/** The texts of the setup Stories in the project language (templates/setup/<language>.json), or in English when there is none for it. */
function setupTexts(language) {
  return readJson(path.join(PLUGIN_ROOT, 'templates', 'setup', `${presetLanguage(language)}.json`));
}

function storyText(id, key, texts) {
  const { title, summary, criteria } = texts.stories[key];
  return [
    `# ${id} ${title}`, '', summary, '',
    `## ${texts.criteriaHeading}`, '', ...criteria.map((c) => `- [ ] ${c}`), '',
    `## ${texts.notesHeading}`, '', texts.note.replace('{key}', key), '',
  ].join('\n');
}

/**
 * Add setup Stories to the Backlog, in front of everything else. They are ready from the start:
 * their acceptance criteria are fixed, so they need no Refinement. Keys already present are skipped.
 * Their texts are in the language of the project's configuration.
 */
export function addSetupStories(root, keys = SETUP_STORIES.map((s) => s.key)) {
  const backlog = readJson(files.backlog(root), { schemaVersion: SCHEMA_VERSION, items: [] });
  const have = new Map(backlog.items.filter((i) => i.key).map((i) => [i.key, i.id]));
  let max = backlog.items.reduce((m, i) => Math.max(m, Number(i.id.slice(3))), 0);
  const texts = setupTexts(readConfig(root)?.language);
  const defs = SETUP_STORIES.filter((s) => keys.includes(s.key) && !have.has(s.key));
  for (const def of defs) have.set(def.key, `US-${String(++max).padStart(3, '0')}`);
  const added = defs.map((def) => {
    const changes = normalizeChanges(def.changes);
    const item = {
      id: have.get(def.key), key: def.key, title: texts.stories[def.key].title, summary: texts.stories[def.key].summary, status: 'ready', points: def.points, sprint: null,
      persona: null, activity: null, release: 'mvp', type: 'setup', changes, hasUi: false, pages: [],
      dependsOn: def.dependsOn.map((k) => have.get(k)).filter(Boolean), nfr: [], steps: normalizeSteps(def.steps, changes), step: null,
      createdAt: now(), updatedAt: now(),
    };
    if (!fs.existsSync(files.story(root, item.id))) writeFileAtomic(files.story(root, item.id), storyText(item.id, def.key, texts));
    return item;
  });
  if (!added.length) return [];
  backlog.items = [...added, ...backlog.items];
  writeJson(files.backlog(root), backlog, 'backlog');
  appendEvent(root, { type: 'setup.added', message: `Added the setup Stories to the Backlog: ${added.map((i) => i.id).join(', ')}` });
  return added;
}

// What the text of a setup Story said while setup Stories had no points
const NO_POINTS_NOTES = [
  ' It has no points, so it does not count toward Velocity.',
  'ポイントがないため、Velocity には含まれません。',
  '它没有点数，不计入 Velocity。',
];

/**
 * Setup Stories used to have 0 points. Give the ones waiting in the Backlog their default estimate.
 * Those that are done or in a Sprint keep what was planned and approved. Returns the changed Stories.
 */
export function estimateSetupStories(root) {
  const backlog = readJson(files.backlog(root), { schemaVersion: SCHEMA_VERSION, items: [] });
  const changed = backlog.items.filter((i) => BY_KEY.has(i.key) && i.status === 'ready' && i.sprint == null && !i.points);
  if (!changed.length) return [];
  for (const item of changed) {
    Object.assign(item, { points: BY_KEY.get(item.key).points, updatedAt: now() });
    const file = files.story(root, item.id);
    if (!fs.existsSync(file)) continue;
    const text = fs.readFileSync(file, 'utf8');
    const updated = NO_POINTS_NOTES.reduce((t, note) => t.replace(note, ''), text);
    if (updated !== text) writeFileAtomic(file, updated);
  }
  writeJson(files.backlog(root), backlog, 'backlog');
  appendEvent(root, { type: 'setup.estimated', message: `Gave the setup Stories in the Backlog their default points: ${changed.map((i) => `${i.id} ${i.points}`).join(', ')}` });
  return changed;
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
