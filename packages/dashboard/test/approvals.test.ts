import { describe, expect, test } from 'vitest';
import { NO_FILTER, approvalHistory, filterHistory, filterSearch, isFiltered, pageOf, readFilter } from '../src/web/lib/approvals';
import type { Approval } from '../src/web/lib/types';

const approval = (id: string, over: Partial<Approval> = {}): Approval => ({ id, type: 'adr', title: id, status: 'approved', ...over });
const ids = (list: Approval[]) => list.map((a) => a.id);

const history = [
  approval('APR-0004', { type: 'mockup', title: 'Exam page', status: 'rejected', comment: 'The button is too small', context: { sprint: 2, story: 'US-004' } }),
  approval('APR-0003', { type: 'merge', title: 'Merge story/US-001', context: { sprint: 1, story: 'US-001' } }),
  approval('APR-0002', { title: 'Use PostgreSQL', summary: 'Relational data', context: { sprint: null, story: null } }),
  approval('APR-0001', { type: 'nfr', title: 'NFR' }),
];
const find = (over: Partial<typeof NO_FILTER>) => ids(filterHistory(history, { ...NO_FILTER, ...over }, (t) => (t === 'nfr' ? '非功能性需求' : t)));

describe('approval history', () => {
  test('holds the decided approvals, the latest decision first', () => {
    const list = [
      approval('APR-0001', { decidedAt: '2026-01-01T00:00:00Z' }),
      approval('APR-0002', { status: 'pending' }),
      approval('APR-0003', { decidedAt: '2026-01-03T00:00:00Z', status: 'rejected' }),
    ];
    expect(ids(approvalHistory(list))).toEqual(['APR-0003', 'APR-0001']);
  });

  test('is searched by id, title, Story, summary, comment and the displayed type', () => {
    expect(find({ q: '0003' })).toEqual(['APR-0003']);
    expect(find({ q: 'postgresql' })).toEqual(['APR-0002']);
    expect(find({ q: 'us-004' })).toEqual(['APR-0004']);
    expect(find({ q: 'relational' })).toEqual(['APR-0002']);
    expect(find({ q: 'too small' })).toEqual(['APR-0004']);
    expect(find({ q: '非功能性' })).toEqual(['APR-0001']);
    expect(find({ q: 'exam postgresql' })).toEqual([]);
  });

  test('is filtered by type, result and Sprint together', () => {
    expect(find({})).toHaveLength(4);
    expect(find({ status: 'rejected' })).toEqual(['APR-0004']);
    expect(find({ sprint: 'none' })).toEqual(['APR-0002', 'APR-0001']);
    expect(find({ sprint: 'none', type: 'nfr' })).toEqual(['APR-0001']);
    expect(find({ sprint: '1', status: 'rejected' })).toEqual([]);
  });

  test('is shown page by page', () => {
    const page = (n: number) => { const p = pageOf(history, n, 3); return [ids(p.items), p.page, p.pages]; };
    expect(page(0)).toEqual([['APR-0004', 'APR-0003', 'APR-0002'], 0, 2]);
    expect(page(1)).toEqual([['APR-0001'], 1, 2]);
    expect(page(5)).toEqual([['APR-0001'], 1, 2]);
    expect(page(-1)).toEqual([['APR-0004', 'APR-0003', 'APR-0002'], 0, 2]);
    expect(pageOf([], 0, 3)).toEqual({ items: [], page: 0, pages: 1 });
  });

  test('round-trips the filter through the URL', () => {
    const f = { q: '架构 & cost', type: 'adr', status: '', sprint: '2' };
    expect(readFilter(new URLSearchParams(filterSearch(f)))).toEqual(f);
    expect(filterSearch(NO_FILTER)).toBe('');
    expect(isFiltered({ ...NO_FILTER, q: '  ' })).toBe(false);
  });
});
