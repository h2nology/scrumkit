// Summarizes the current progress and decides what to do next.
import { isInitialized, readConfig, readEvents, readState } from './store.mjs';
import { setupStatus } from './setup.mjs';
import { listApprovals } from './approvals.mjs';
import { readBacklog } from './backlog.mjs';
import { listSprints, velocityHistory } from './sprints.mjs';

const SPRINT_STEP_SKILLS = {
  planning: 'sprint-planning',
  implement: 'implement',
  acceptance: 'acceptance',
  retrospective: 'retrospective',
};

/** Which skill to call next, and why. */
export function computeNext(root) {
  if (!isInitialized(root)) {
    return { skill: 'init', reason: 'This project is not initialized yet' };
  }
  const pending = listApprovals(root, { status: 'pending' });
  if (pending.length) {
    return {
      skill: null,
      waiting: pending.map((a) => a.id),
      reason: `${pending.length} item(s) waiting for user approval: ${pending.map((a) => `${a.id} ${a.title}`).join('; ')}`,
    };
  }
  const state = readState(root);
  if (state.phase === 'sprint0') {
    // Only read by the dashboard or a hook before any scrum command ran: the CLI migrates such a project by itself
    return { skill: 'sprint0', reason: 'This project recorded Sprint 0 as fixed steps (an older version of the plugin). Run `scrum migrate` to turn the steps that are still open into setup Stories' };
  }
  if (state.phase === 'refinement') {
    const items = readBacklog(root).items;
    const setup = items.filter((i) => i.key && i.status === 'ready');
    // Before the first Sprint, the setup Stories are what there is to plan: that Sprint is Sprint 0
    if (setup.length && !listSprints(root).length) {
      return { skill: 'sprint-planning', setup: setup.map((i) => i.id), reason: `No Sprint yet: plan Sprint 0 from the ${setup.length} setup Stories (the user decides which of them it does)` };
    }
    const ready = items.filter((i) => i.status === 'ready');
    const draft = items.filter((i) => i.status === 'draft');
    if (ready.length === 0 && draft.length > 0) {
      return { skill: 'refinement', reason: `No Story meets the Definition of Ready yet (${draft.length} to refine)` };
    }
    if (ready.length > 0) {
      return {
        skill: 'sprint-planning',
        alternative: draft.length ? 'refinement' : null,
        reason: `${ready.length} Story(ies) meet the Definition of Ready; Sprint Planning can start${draft.length ? ` (or keep refining the remaining ${draft.length})` : ''}`,
      };
    }
    return { skill: 'product-goal', reason: 'The Product Backlog is empty; new items need to be added' };
  }
  // phase === 'sprint'
  const skill = SPRINT_STEP_SKILLS[state.sprintStep] ?? 'sprint-planning';
  const detail = state.sprintStep === 'implement' && state.story ? ` (${state.story}${state.storyStep ? ` / ${state.storyStep}` : ''})` : '';
  return { skill, reason: `Current step of Sprint ${state.sprint}: ${state.sprintStep}${detail}` };
}

export function buildStatus(root) {
  if (!isInitialized(root)) return { initialized: false, next: computeNext(root) };
  const config = readConfig(root);
  const state = readState(root);
  const items = readBacklog(root).items;
  const sprints = listSprints(root);
  const current = sprints.find((s) => s.number === state.sprint) ?? null;
  const count = (status) => items.filter((i) => i.status === status).length;
  return {
    initialized: true,
    projectName: config.projectName,
    phase: state.phase,
    // The setup Stories (the project's foundation), done or not; empty for a project from before they existed
    setup: setupStatus(items),
    backlog: {
      total: items.length,
      draft: count('draft'),
      ready: count('ready'),
      planned: count('planned'),
      inProgress: count('in_progress'),
      done: count('done'),
    },
    sprint: current && {
      number: current.number,
      goal: current.goal,
      status: current.status,
      deadline: current.deadline ?? null,
      step: state.sprintStep,
      story: state.story,
      storyStep: state.storyStep,
      stories: current.stories.map((id) => {
        const i = items.find((x) => x.id === id);
        return i ? { id, title: i.title, status: i.status, points: i.points, step: i.step } : { id, title: '(deleted)', status: 'unknown' };
      }),
    },
    velocity: velocityHistory(root),
    pendingApprovals: listApprovals(root, { status: 'pending' }).map((a) => ({ id: a.id, type: a.type, title: a.title })),
    recentEvents: readEvents(root, 8),
    next: computeNext(root),
  };
}

const PHASE = { sprint0: 'Sprint 0 (fixed steps of an older version)', refinement: 'Backlog Refinement', sprint: 'Sprint cycle' };

export function formatStatus(s) {
  if (!s.initialized) return `Not initialized yet.\nNext: /scrumkit:${s.next.skill}`;
  const lines = [];
  lines.push(`Project: ${s.projectName}`);
  lines.push(`Phase: ${PHASE[s.phase]}`);
  if (s.setup.some((x) => x.status !== 'done')) {
    lines.push('', `Setup Stories (the project's foundation; the ones not done yet are in Sprint 0 or wait in the Backlog): ${s.setup.filter((x) => x.status === 'done').length} / ${s.setup.length} done`);
    for (const x of s.setup) {
      lines.push(`  ${x.status === 'done' ? '[x]' : x.status === 'in_progress' ? '[~]' : '[ ]'} ${x.id} ${x.title}${x.status === 'done' ? '' : x.sprint != null ? ` - Sprint ${x.sprint}` : ' - in the Backlog'}`);
    }
  }
  const b = s.backlog;
  lines.push('', `Product Backlog: ${b.total} total (draft ${b.draft} / ready ${b.ready} / planned ${b.planned} / in progress ${b.inProgress} / done ${b.done})`);
  if (s.sprint) {
    lines.push('', `Sprint ${s.sprint.number} (${s.sprint.status})${s.sprint.story ? `  branch: story/${s.sprint.story}` : ''}`);
    lines.push(`  Sprint Goal: ${s.sprint.goal}`);
    if (s.sprint.deadline) lines.push(`  Deadline: ${s.sprint.deadline}`);
    for (const st of s.sprint.stories) {
      lines.push(`  ${st.status === 'done' ? '[x]' : st.status === 'in_progress' ? '[~]' : '[ ]'} ${st.id} ${st.title}${st.points != null ? ` [${st.points} pt]` : ''}${st.step ? ` - ${st.step}` : ''}`);
    }
  }
  if (s.velocity.length) lines.push('', `Velocity: ${s.velocity.map((v) => `Sprint ${v.sprint}: ${v.velocity}`).join(', ')}`);
  if (s.pendingApprovals.length) {
    lines.push('', 'Waiting for user approval:');
    for (const a of s.pendingApprovals) lines.push(`  ${a.id} [${a.type}] ${a.title}`);
  }
  lines.push('', `Next: ${s.next.reason}${s.next.skill ? `  ->  /scrumkit:${s.next.skill}` : ''}`);
  return lines.join('\n');
}
