import { describe, expect, it } from 'vitest';
import { coverageOf, modulesOf, openItems, passedCount } from '../src/web/lib/sprintReport';

describe('report values', () => {
  it('reads coverage and code of current and older reports', () => {
    expect(coverageOf({ sprint: 1, tests: { coverage: { line: 90, branch: null, function: 0 } } })).toEqual({ line: 90, function: 0 });
    expect(coverageOf({ sprint: 1, tests: { lineCoverage: 85 } })).toEqual({ line: 85 });
    expect(coverageOf(null)).toEqual({});
    expect(modulesOf({ sprint: 1, code: { linesOfCode: 10 } }, 'All').map((m) => [m.name, m.linesOfCode])).toEqual([['All', 10]]);
    expect(modulesOf({ sprint: 1 }, 'All')).toEqual([]);
  });

  it('collects what failed or could not be confirmed', () => {
    const story = { id: 'US-001', passed: true, criteria: [{ item: 'a', passed: true }, { item: 'b', passed: false }], dod: [{ item: 'c', passed: null, note: 'no CI yet' }, { item: 'd', passed: true }] };
    expect(openItems([story])).toEqual([
      { story: 'US-001', item: 'b', note: undefined, failed: true },
      { story: 'US-001', item: 'c', note: 'no CI yet', failed: false },
    ]);
    expect(passedCount(story.dod)).toEqual({ passed: 1, total: 2 });
    expect(passedCount(undefined)).toEqual({ passed: 0, total: 0 });
  });
});
