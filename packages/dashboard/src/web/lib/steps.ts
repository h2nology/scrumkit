import type { BacklogItem, StepStatus } from './types';

/** Every step a Story can go through during implementation, in order. */
export const STORY_STEPS = ['mockup', 'design', 'iac', 'tdd', 'code-review', 'ui-review'];
const UI_STEPS = ['mockup', 'ui-review'];

/**
 * The steps a Story goes through: the plan made during Refinement (`item.steps`), or, for a Story
 * without one, every step with mockup and UI review marked skipped when it has no UI.
 */
function plannedSteps(item: BacklogItem | undefined): { step: string; skipped: boolean }[] {
  if (item?.steps?.length) return item.steps.map((step) => ({ step, skipped: false }));
  return STORY_STEPS.map((step) => ({ step, skipped: item?.hasUi === false && UI_STEPS.includes(step) }));
}

/**
 * The status of each step of a Story, in order. Only the current step is recorded (`item.step`), so the
 * steps before it count as done. A Story in progress without a step has either just been started (the
 * agent is on it) or has finished implementation and waits for acceptance.
 */
export function storySteps(item: BacklogItem | undefined, column: string, active: boolean): { step: string; status: StepStatus }[] {
  const plan = plannedSteps(item);
  const current = column === 'in_progress' ? plan.findIndex((p) => p.step === item?.step) : -1;
  const allDone = column === 'done' || (column === 'in_progress' && current < 0 && !active);
  return plan.map(({ step, skipped }, i) => {
    if (skipped) return { step, status: 'skipped' };
    if (allDone || (current >= 0 && i < current)) return { step, status: 'done' };
    return { step, status: i === current ? 'in_progress' : 'pending' };
  });
}
