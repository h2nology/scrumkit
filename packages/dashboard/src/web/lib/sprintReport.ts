import { COVERAGE_KINDS, type AcceptanceStory, type CodeModule, type CoverageKind, type Report } from './types';

/** The coverage of a report by kind (only the kinds it measured). Older reports only have `lineCoverage`. */
export function coverageOf(report: Report | null | undefined): Partial<Record<CoverageKind, number>> {
  const tests = report?.tests;
  const raw = { line: tests?.lineCoverage ?? undefined, ...tests?.coverage };
  return Object.fromEntries(COVERAGE_KINDS.filter((k) => raw[k] != null).map((k) => [k, raw[k] as number]));
}

/** The modules of a report. Older reports counted the whole product as one: it is shown under `allName`. */
export function modulesOf(report: Report | null | undefined, allName: string): CodeModule[] {
  const code = report?.code;
  if (code?.modules?.length) return code.modules;
  if (code && (code.linesOfCode != null || code.linesAdded != null)) return [{ name: allName, linesOfCode: code.linesOfCode, linesAdded: code.linesAdded, linesDeleted: code.linesDeleted, filesChanged: code.filesChanged }];
  return [];
}

/** Every item that did not pass: failed (`false`) or not confirmable (`null`), with the Story it belongs to. */
export function openItems(stories: AcceptanceStory[]) {
  return stories.flatMap((s) => [...(s.criteria ?? []), ...(s.dod ?? [])].filter((i) => i.passed !== true).map((i) => ({ story: s.id, item: i.item, note: i.note, failed: i.passed === false })));
}

/** How many of a list passed. */
export const passedCount = (list: { passed: boolean | null }[] | undefined) => ({ passed: (list ?? []).filter((x) => x.passed === true).length, total: list?.length ?? 0 });
