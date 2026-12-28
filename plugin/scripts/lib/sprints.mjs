// Creating, updating and closing Sprints.
import fs from 'node:fs';
import path from 'node:path';
import { SCHEMA_VERSION, ScrumError, appendEvent, files, now, readJson, readState, scrumDir, writeJson, writeState } from './store.mjs';
import { readBacklog } from './backlog.mjs';
import { setupPrerequisites } from './setup.mjs';

export function listSprints(root) {
  const dir = path.join(scrumDir(root), 'sprints');
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((d) => /^sprint-\d+$/.test(d))
    .sort()
    .map((d) => path.join(dir, d, 'sprint.json'))
    .filter((f) => fs.existsSync(f))
    .map((f) => readJson(f));
}

export function getSprint(root, number) {
  const file = files.sprint(root, number);
  if (!fs.existsSync(file)) throw new ScrumError(`Sprint not found: ${number}`);
  return readJson(file);
}

/** Velocity of past completed Sprints, used as a reference in Sprint Planning. */
export function velocityHistory(root) {
  return listSprints(root)
    // Sprint 0 lays the foundation at a pace of its own, and a Sprint that planned no points says nothing
    .filter((s) => s.status === 'done' && s.number !== 0 && (s.plannedPoints ?? 0) > 0)
    .map((s) => ({ sprint: s.number, velocity: s.velocity ?? 0 }));
}

/** Today as YYYY-MM-DD in local time. */
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

function checkDeadline(deadline) {
  if (typeof deadline !== 'string' || !deadline) throw new ScrumError('sprint create requires --deadline (the date the Sprint is planned to end, YYYY-MM-DD)');
  const [y, m, d] = /^(\d{4})-(\d{2})-(\d{2})$/.exec(deadline)?.slice(1).map(Number) ?? [];
  const date = new Date(y, m - 1, d);
  if (!y || date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) throw new ScrumError(`--deadline must be a date written as YYYY-MM-DD: ${deadline}`);
  if (deadline < today()) throw new ScrumError(`--deadline ${deadline} is in the past`);
}

export function createSprint(root, { goal, stories, deadline }) {
  if (!goal) throw new ScrumError('sprint create requires --goal');
  if (!stories?.length) throw new ScrumError('sprint create requires --stories');
  checkDeadline(deadline);
  const open = listSprints(root).find((s) => !['done', 'aborted'].includes(s.status));
  if (open) throw new ScrumError(`Sprint ${open.number} has not ended yet; a new Sprint cannot start`);

  const backlog = readBacklog(root);
  const byId = new Map(backlog.items.map((i) => [i.id, i]));
  const problems = [];
  for (const id of stories) {
    const item = byId.get(id);
    if (!item) problems.push(`${id}: not found`);
    else if (item.status !== 'ready') problems.push(`${id}: status is ${item.status}; only Stories that meet the Definition of Ready (ready) can be pulled into a Sprint`);
    else {
      for (const dep of item.dependsOn ?? []) {
        const d = byId.get(dep);
        const ok = d && (d.status === 'done' || stories.indexOf(dep) > -1 && stories.indexOf(dep) < stories.indexOf(id));
        if (!ok) problems.push(`${id}: depends on ${dep}, which is neither done nor placed earlier in this Sprint`);
      }
      for (const dep of setupPrerequisites(item, backlog.items)) {
        const d = byId.get(dep);
        const ok = d.status === 'done' || stories.indexOf(dep) > -1 && stories.indexOf(dep) < stories.indexOf(id);
        if (!ok) problems.push(`${id}: needs the setup Story ${dep} (${d.title}), which is neither done nor placed earlier in this Sprint`);
      }
    }
  }
  if (problems.length) throw new ScrumError(`Cannot create the Sprint:\n  - ${problems.join('\n  - ')}`);

  // The first Sprint is Sprint 0 when it does only setup Stories; otherwise the count starts at 1
  const earlier = listSprints(root);
  const number = earlier.length ? earlier.reduce((m, s) => Math.max(m, s.number), 0) + 1 : stories.every((id) => byId.get(id).key) ? 0 : 1;
  const plannedPoints = stories.reduce((sum, id) => sum + (byId.get(id).points ?? 0), 0);
  const sprint = {
    schemaVersion: SCHEMA_VERSION,
    number,
    goal,
    status: 'planning',
    stories,
    plannedPoints,
    velocity: null,
    goalAchieved: null,
    deadline,
    startedAt: now(),
    endedAt: null,
  };
  writeJson(files.sprint(root, number), sprint, 'sprint');

  for (const id of stories) Object.assign(byId.get(id), { status: 'planned', sprint: number, step: null, updatedAt: now() });
  writeJson(files.backlog(root), backlog, 'backlog');

  const state = readState(root);
  Object.assign(state, { phase: 'sprint', sprint: number, sprintStep: 'planning', story: null, storyStep: null });
  writeState(root, state);
  appendEvent(root, { type: 'sprint.created', sprint: number, message: `Sprint ${number} planning started. Sprint Goal: ${goal}` });
  return sprint;
}

/** Add a ready Story to a running Sprint (when every Story was finished early). */
export function addStoryToSprint(root, number, id) {
  const sprint = getSprint(root, number);
  if (['done', 'aborted'].includes(sprint.status)) throw new ScrumError(`Sprint ${number} has already ended`);
  const backlog = readBacklog(root);
  const item = backlog.items.find((i) => i.id === id);
  if (!item) throw new ScrumError(`Story not found: ${id}`);
  if (item.status !== 'ready') throw new ScrumError(`${id} has status ${item.status}; only Stories that meet the Definition of Ready (ready) can be pulled into a Sprint`);
  for (const dep of item.dependsOn ?? []) {
    const d = backlog.items.find((i) => i.id === dep);
    if (!(d && (d.status === 'done' || sprint.stories.includes(dep)))) throw new ScrumError(`${id} depends on ${dep}, which is neither done nor in this Sprint`);
  }
  for (const dep of setupPrerequisites(item, backlog.items)) {
    const d = backlog.items.find((i) => i.id === dep);
    if (!(d.status === 'done' || sprint.stories.includes(dep))) throw new ScrumError(`${id} needs the setup Story ${dep} (${d.title}), which is neither done nor in this Sprint`);
  }
  Object.assign(item, { status: 'planned', sprint: number, step: null, updatedAt: now() });
  writeJson(files.backlog(root), backlog, 'backlog');
  sprint.stories.push(id);
  sprint.plannedPoints = (sprint.plannedPoints ?? 0) + (item.points ?? 0);
  writeJson(files.sprint(root, number), sprint, 'sprint');
  appendEvent(root, { type: 'sprint.story-added', sprint: number, story: id, message: `Sprint ${number}: added ${id}` });
  return sprint;
}

export function updateSprint(root, number, changes) {
  const sprint = getSprint(root, number);
  Object.assign(sprint, changes);
  writeJson(files.sprint(root, number), sprint, 'sprint');
  return sprint;
}

/**
 * Close a Sprint. Points of done Stories count toward Velocity;
 * unfinished Stories return to the Product Backlog (status back to ready) and do not count.
 */
export function closeSprint(root, number, { aborted = false, goalAchieved = null } = {}) {
  const sprint = getSprint(root, number);
  if (['done', 'aborted'].includes(sprint.status)) throw new ScrumError(`Sprint ${number} has already ended`);
  const backlog = readBacklog(root);
  let velocity = 0;
  const carriedOver = [];
  for (const item of backlog.items) {
    if (item.sprint !== number) continue;
    if (item.status === 'done') velocity += item.points ?? 0;
    else {
      carriedOver.push(item.id);
      Object.assign(item, { status: 'ready', sprint: null, step: null, updatedAt: now() });
    }
  }
  writeJson(files.backlog(root), backlog, 'backlog');
  Object.assign(sprint, {
    status: aborted ? 'aborted' : 'done',
    velocity: aborted ? null : velocity,
    goalAchieved: aborted ? false : goalAchieved,
    endedAt: now(),
  });
  writeJson(files.sprint(root, number), sprint, 'sprint');

  const state = readState(root);
  Object.assign(state, { phase: 'refinement', sprint: null, sprintStep: null, story: null, storyStep: null });
  writeState(root, state);
  appendEvent(root, {
    type: aborted ? 'sprint.aborted' : 'sprint.closed',
    sprint: number,
    message: aborted
      ? `Sprint ${number} aborted`
      : `Sprint ${number} closed. Velocity: ${velocity}${carriedOver.length ? `; returned to the Backlog: ${carriedOver.join(', ')}` : ''}`,
  });
  return { sprint, carriedOver };
}
