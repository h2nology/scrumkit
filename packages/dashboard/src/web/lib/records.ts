import type { Acceptance, Report, Rule, Sprint, StoryMap } from './types';

/** The JSON files in scrum/ that have a view of their own, by what they hold. */
export type ScrumRecord =
  | { kind: 'report'; data: Report }
  | { kind: 'acceptance'; data: Acceptance }
  | { kind: 'sprint'; data: Omit<Sprint, 'dir' | 'report' | 'acceptance'> }
  | { kind: 'story-map'; data: StoryMap }
  | { kind: 'constitution'; data: { rules: Rule[] } };

const KINDS: { kind: ScrumRecord['kind']; path: RegExp; valid: (data: Record<string, unknown>) => boolean }[] = [
  { kind: 'report', path: /^scrum\/sprints\/sprint-\d+\/report\.json$/, valid: (d) => typeof d.sprint === 'number' },
  { kind: 'acceptance', path: /^scrum\/sprints\/sprint-\d+\/acceptance\.json$/, valid: (d) => typeof d.sprint === 'number' && Array.isArray(d.stories) },
  { kind: 'sprint', path: /^scrum\/sprints\/sprint-\d+\/sprint\.json$/, valid: (d) => typeof d.number === 'number' && Array.isArray(d.stories) },
  { kind: 'story-map', path: /^scrum\/product\/story-map\.json$/, valid: (d) => Array.isArray(d.activities) },
  { kind: 'constitution', path: /^scrum\/governance\/constitution\.json$/, valid: (d) => Array.isArray(d.rules) },
];

/** What a file holds; null when it is another file or its content cannot be read as that (it is then shown as plain JSON). */
export function parseRecord(path: string, text: string): ScrumRecord | null {
  const known = KINDS.find((k) => k.path.test(path));
  if (!known) return null;
  try {
    const data = JSON.parse(text);
    return data && typeof data === 'object' && known.valid(data) ? ({ kind: known.kind, data } as ScrumRecord) : null;
  } catch {
    return null;
  }
}
