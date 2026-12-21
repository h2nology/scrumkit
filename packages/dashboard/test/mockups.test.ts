import { describe, expect, it } from 'vitest';
import { groupByStory, mockupUrl, parseMockupPages } from '../src/web/lib/mockups';

const page = (id: string, stories: string[], extra: Record<string, unknown> = {}) => ({ id, title: id, route: `/${id}`, stories, states: [{ id: 'default', label: 'Default' }], ...extra });

describe('parseMockupPages', () => {
  it('reads the pages and fills what is optional', () => {
    const r = parseMockupPages(JSON.stringify({ schemaVersion: 1, entry: 'exam', pages: [page('exam', ['US-003'], { links: [{ to: 'result', trigger: 'Click Submit' }] }), { id: 'result', route: '/result', stories: ['US-003'], states: [{ id: 'empty' }] }] }));
    expect(r.entry).toBe('exam');
    expect(r.pages[0].links).toEqual([{ to: 'result', trigger: 'Click Submit' }]);
    expect(r.pages[1]).toEqual({ id: 'result', title: 'result', route: '/result', stories: ['US-003'], states: [{ id: 'empty', label: 'empty' }], links: [] });
  });

  it('drops entries it cannot use instead of failing the whole list', () => {
    const r = parseMockupPages(JSON.stringify({ pages: [page('exam', ['US-003']), { id: 'no-route' }, 'junk', { route: '/no-id' }] }));
    expect(r.pages.map((p) => p.id)).toEqual(['exam']);
    expect(r.entry).toBe('exam');
  });

  it('fails on a file that is not a page list', () => {
    expect(() => parseMockupPages('{')).toThrow(SyntaxError);
    expect(() => parseMockupPages('[]')).toThrow(/no "pages" list/);
  });
});

describe('mockupUrl', () => {
  it('opens the app, at a page, in a state', () => {
    const base = '/api/file?path=scrum%2Fdesign%2Fmockups%2Findex.html';
    expect(mockupUrl()).toBe(base);
    expect(mockupUrl('/exams/101')).toBe(`${base}#/exams/101`);
    expect(mockupUrl('/exams/101', 'network error')).toBe(`${base}#/exams/101?state=network%20error`);
  });
});

describe('groupByStory', () => {
  it('groups in backlog order, puts a page under each of its Stories, and pages without one last', () => {
    const pages = parseMockupPages(JSON.stringify({ pages: [page('exam', ['US-004', 'US-003']), page('result', ['US-009']), page('lost', []), page('list', ['US-003'])] })).pages;
    const groups = groupByStory(pages, ['US-003', 'US-004']);
    expect(groups.map((g) => [g.story, g.pages.map((p) => p.id)])).toEqual([
      ['US-003', ['exam', 'list']],
      ['US-004', ['exam']],
      ['US-009', ['result']],
      [null, ['lost']],
    ]);
  });
});
