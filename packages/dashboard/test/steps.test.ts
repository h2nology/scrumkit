import { describe, expect, test } from 'vitest';
import { storySteps } from '../src/web/lib/steps';
import type { BacklogItem } from '../src/web/lib/types';

const story = (over: Partial<BacklogItem>): BacklogItem => ({ id: 'US-001', title: 't', status: 'in_progress', ...over });
const view = (item: BacklogItem, column: string, active = false) => storySteps(item, column, active).map((s) => `${s.step}:${s.status}`);

describe('storySteps', () => {
  test('a Story that states what it changes has only the steps of its plan', () => {
    expect(view(story({ changes: ['code', 'ui'], steps: ['work', 'code-review', 'ui-review', 'acceptance'], step: 'work' }), 'in_progress', true)).toEqual(['work:in_progress', 'code-review:pending', 'ui-review:pending', 'acceptance:pending']);
    expect(view(story({ changes: [], steps: ['work'], status: 'planned' }), 'planned')).toEqual(['work:pending', 'acceptance:pending']);
  });

  test('shows only the steps the Story planned', () => {
    const item = story({ steps: ['design', 'tdd', 'code-review'], step: 'tdd' });
    expect(view(item, 'in_progress', true)).toEqual(['design:done', 'tdd:in_progress', 'code-review:pending', 'acceptance:pending']);
  });

  test('a planned Story that has not started shows its steps as pending', () => {
    expect(view(story({ status: 'planned', steps: ['tdd', 'code-review', 'acceptance'] }), 'planned')).toEqual(['tdd:pending', 'code-review:pending', 'acceptance:pending']);
  });

  test('a Story without a plan falls back to every step, skipping the UI steps without a UI', () => {
    expect(view(story({ hasUi: false, step: 'iac' }), 'in_progress', true)).toEqual([
      'mockup:skipped', 'design:done', 'iac:in_progress', 'tdd:pending', 'code-review:pending', 'ui-review:skipped', 'acceptance:pending',
    ]);
  });

  test('every step is done once the Story is done', () => {
    expect(view(story({ steps: ['tdd', 'code-review', 'acceptance'] }), 'done')).toEqual(['tdd:done', 'code-review:done', 'acceptance:done']);
  });

  test('a plan made before acceptance was a step still ends with it', () => {
    const item = story({ steps: ['design', 'tdd', 'code-review'], step: 'code-review' });
    expect(view(item, 'in_progress', true)).toEqual(['design:done', 'tdd:done', 'code-review:in_progress', 'acceptance:pending']);
  });

  test('a Story implemented before acceptance was a step waits only for its acceptance', () => {
    expect(view(story({ steps: ['tdd', 'code-review'] }), 'in_progress', false)).toEqual(['tdd:done', 'code-review:done', 'acceptance:pending']);
  });

  test('acceptance in progress is the last step', () => {
    expect(view(story({ steps: ['tdd', 'code-review', 'acceptance'], step: 'acceptance' }), 'in_progress', true)).toEqual(['tdd:done', 'code-review:done', 'acceptance:in_progress']);
  });
});
