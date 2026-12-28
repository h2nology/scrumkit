import { describe, expect, it } from 'vitest';
import { parseRecord } from '../src/web/lib/records';

const FILES = {
  report: ['scrum/sprints/sprint-00/report.json', '{"sprint":0}'],
  acceptance: ['scrum/sprints/sprint-12/acceptance.json', '{"sprint":12,"stories":[]}'],
  sprint: ['scrum/sprints/sprint-01/sprint.json', '{"number":1,"stories":[]}'],
  'story-map': ['scrum/product/story-map.json', '{"activities":[]}'],
  constitution: ['scrum/governance/constitution.json', '{"rules":[]}'],
} as const;

describe('parseRecord', () => {
  it.each(Object.entries(FILES))('recognizes %s', (kind, [path, text]) => {
    expect(parseRecord(path, text)).toEqual({ kind, data: JSON.parse(text) });
  });

  it.each(Object.entries(FILES))('leaves a %s file with other content to the plain JSON view', (_kind, [path]) => {
    for (const text of ['{', 'null', '[]', '{}', '1']) expect(parseRecord(path, text), text).toBeNull();
  });

  it('leaves every other file alone', () => {
    expect(parseRecord('scrum/tech/environments.json', '{"rules":[]}')).toBeNull();
    expect(parseRecord('docs/report.json', '{"sprint":0}')).toBeNull();
  });
});
