import type { BacklogItem, StepStatus } from './types';

/** Every step a Story can go through during implementation, in order. */
export const STORY_STEPS = ['mockup', 'design', 'iac', 'tdd', 'work', 'code-review', 'ui-review', 'acceptance'];
const UI_STEPS = ['mockup', 'ui-review'];
/** The steps of a Story from before it stated what it changes: it is a feature. */
const LEGACY_STEPS = ['tdd', 'code-review', 'acceptance'];

/**
 * The steps a Story goes through: the plan made during Refinement (`item.steps`), or, for a Story
 * without one, every step with mockup and UI review marked skipped when it has no UI. Every Story ends
 * with its own acceptance, also when its plan was made before acceptance became a step. A Story that
 * states what it changes (`item.changes`) has exactly the steps of its plan.
 */
function plannedSteps(item: BacklogItem | undefined): { step: string; skipped: boolean }[] {
  if (item?.steps?.length) {
    const chosen = new Set([...item.steps, ...(item.changes ? ['acceptance'] : LEGACY_STEPS)]);
    return STORY_STEPS.filter((s) => chosen.has(s)).map((step) => ({ step, skipped: false }));
  }
  return STORY_STEPS.filter((s) => s !== 'work').map((step) => ({ step, skipped: item?.hasUi === false && UI_STEPS.includes(step) }));
}

/**
 * The status of each step of a Story, in order. Only the current step is recorded (`item.step`), so the
 * steps before it count as done. A Story in progress without a step has either just been started (the
 * agent is on it) or was implemented before acceptance became a step: then everything but acceptance is done.
 */
export function storySteps(item: BacklogItem | undefined, column: string, active: boolean): { step: string; status: StepStatus }[] {
  const plan = plannedSteps(item);
  const current = column === 'in_progress' ? plan.findIndex((p) => p.step === item?.step) : -1;
  const implemented = column === 'in_progress' && current < 0 && !active;
  return plan.map(({ step, skipped }, i) => {
    if (skipped) return { step, status: 'skipped' };
    if (column === 'done') return { step, status: 'done' };
    if (implemented) return { step, status: step === 'acceptance' ? 'pending' : 'done' };
    if (current >= 0 && i < current) return { step, status: 'done' };
    return { step, status: i === current ? 'in_progress' : 'pending' };
  });
}
