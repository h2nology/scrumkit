import { describe, expect, test } from 'vitest';
import { storySteps } from '../src/web/lib/steps';
import type { BacklogItem } from '../src/web/lib/types';

const story = (over: Partial<BacklogItem>): BacklogItem => ({ id: 'US-001', title: 't', status: 'in_progress', ...over });
const view = (item: BacklogItem, column: string, active = false) => storySteps(item, column, active).map((s) => `${s.step}:${s.status}`);

describe('storySteps', () => {
  test('shows only the steps the Story planned', () => {
    const item = story({ steps: ['design', 'tdd', 'code-review'], step: 'tdd' });
    expect(view(item, 'in_progress', true)).toEqual(['design:done', 'tdd:in_progress', 'code-review:pending']);
  });

  test('a planned Story that has not started shows its steps as pending', () => {
    expect(view(story({ status: 'planned', steps: ['tdd', 'code-review'] }), 'planned')).toEqual(['tdd:pending', 'code-review:pending']);
  });

  test('a Story without a plan falls back to every step, skipping the UI steps without a UI', () => {
    expect(view(story({ hasUi: false, step: 'iac' }), 'in_progress', true)).toEqual([
      'mockup:skipped', 'design:done', 'iac:in_progress', 'tdd:pending', 'code-review:pending', 'ui-review:skipped',
    ]);
  });

  test('every step is done once the Story is done or waits for acceptance', () => {
    const item = story({ steps: ['tdd', 'code-review'] });
    expect(view(item, 'done')).toEqual(['tdd:done', 'code-review:done']);
    expect(view(item, 'in_progress', false)).toEqual(['tdd:done', 'code-review:done']);
  });
});
