// Summarizes the current progress and decides what to do next.
import { SPRINT0_STEPS, deferredDeployment, isInitialized, readConfig, readEvents, readState, sprint0Tasks } from './store.mjs';
import { listApprovals } from './approvals.mjs';
import { readBacklog } from './backlog.mjs';
import { listSprints } from './sprints.mjs';

const SPRINT0_LABELS = {
  'product-goal': 'Define the Product Goal',
  nfr: 'Define the non-functional requirements',
  'tech-foundation': 'Choose the technology',
  'ui-theme': 'UI theme design',
  constitution: 'Constitution',
  definitions: 'Define the Definition of Ready / Done',
  environment: 'Build the technical foundation and the development environment',
};

const SPRINT0_TASK_LABELS = {
  personas: 'Personas',
  scenarios: 'Core scenarios',
  'story-map': 'Story Mapping',
  backlog: 'Initial Product Backlog',
  platforms: 'Platform goals',
  languages: 'Multi-language support',
  availability: 'Availability',
  performance: 'Performance and scalability',
  operations: 'Operations and maintenance',
  security: 'Security',
  regulations: 'Regulations and standards',
  'ui-requirements': 'Requirements for the UI',
  'ui-library': 'UI component library',
  workbench: 'Design workbench',
  themes: 'Design and choose the theme',
  'design-system': 'Write the design system',
  repository: 'Repository organization',
  technology: 'Technology stack',
  architecture: 'Architecture choices',
  iac: 'Write and validate the IaC',
  diagram: 'Architecture diagram',
  cicd: 'CI/CD and secrets design',
  skeleton: 'Project skeleton',
  'local-checks': 'Local checks pass',
  remote: 'Remote repository and branches',
  ci: 'CI checks run',
  cloud: 'Apply the IaC to dev',
  release: 'Release to dev',
};

const SPRINT0_SKILLS = {
  'product-goal': 'product-goal',
  nfr: 'nfr',
  'tech-foundation': 'sprint0',
  'ui-theme': 'ui-design',
  constitution: 'constitution',
  definitions: 'sprint0',
  environment: 'sprint0',
};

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
    const step = SPRINT0_STEPS.find((s) => !['done', 'skipped'].includes(state.sprint0[s]));
    if (step) {
      const tasks = sprint0Tasks(state, readConfig(root), step);
      const task = (tasks.find((x) => x.status === 'in_progress') ?? tasks.find((x) => x.status === 'pending'))?.task;
      return {
        skill: 'sprint0',
        step,
        ...(task && { task }),
        delegate: SPRINT0_SKILLS[step],
        reason: `Next step of Sprint 0: ${SPRINT0_LABELS[step]}${task ? ` / ${SPRINT0_TASK_LABELS[task]}` : ''}`,
      };
    }
    return { skill: 'refinement', reason: 'Sprint 0 is complete; start Backlog Refinement' };
  }
  if (state.phase === 'refinement') {
    const items = readBacklog(root).items;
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
  const deferred = deferredDeployment(state);
  const deferredStory = deferred && items.find((i) => i.id === deferred.story);
  const count = (status) => items.filter((i) => i.status === status).length;
  return {
    initialized: true,
    projectName: config.projectName,
    phase: state.phase,
    sprint0: SPRINT0_STEPS.map((s) => ({
      step: s,
      label: SPRINT0_LABELS[s],
      status: state.sprint0[s],
      tasks: sprint0Tasks(state, config, s).map((x) => ({ ...x, label: SPRINT0_TASK_LABELS[x.task] })),
    })),
    // The deployment to the cloud that Sprint 0 left to a Story; null when there is none or it is finished
    deployment: deferred && {
      story: deferred.story,
      title: deferredStory?.title ?? '(deleted)',
      status: deferredStory?.status ?? 'unknown',
      sprint: deferredStory?.sprint ?? null,
      tasks: deferred.tasks.map((task) => ({ task, label: SPRINT0_TASK_LABELS[task], status: state.sprint0Tasks.environment[task] })),
    },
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
    velocity: sprints.filter((s) => s.status === 'done').map((s) => ({ sprint: s.number, velocity: s.velocity })),
    pendingApprovals: listApprovals(root, { status: 'pending' }).map((a) => ({ id: a.id, type: a.type, title: a.title })),
    recentEvents: readEvents(root, 8),
    next: computeNext(root),
  };
}

const MARK = { pending: '[ ]', in_progress: '[~]', done: '[x]', skipped: '[-]', deferred: '[>]' };
const PHASE = { sprint0: 'Sprint 0', refinement: 'Backlog Refinement', sprint: 'Sprint cycle' };

export function formatStatus(s) {
  if (!s.initialized) return `Not initialized yet.\nNext: /scrumkit:${s.next.skill}`;
  const lines = [];
  lines.push(`Project: ${s.projectName}`);
  lines.push(`Phase: ${PHASE[s.phase]}`);
  if (s.phase === 'sprint0') {
    lines.push('', 'Sprint 0:');
    for (const st of s.sprint0) {
      lines.push(`  ${MARK[st.status]} ${st.label}`);
      for (const x of st.tasks) lines.push(`      ${MARK[x.status]} ${x.label}`);
    }
  }
  if (s.deployment) {
    const d = s.deployment;
    lines.push('', `Deployment to the cloud deferred to ${d.story} ${d.title} (${d.status}${d.sprint ? `, Sprint ${d.sprint}` : ''}). Still open: ${d.tasks.map((x) => x.label).join(', ')}`);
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
