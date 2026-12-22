import { expect, test } from 'vitest';
import { pageOf } from '../src/web/lib/format';

test('pageOf gives one page and keeps the page number within the list', () => {
  const list = ['a', 'b', 'c', 'd'];
  expect(pageOf(list, 0, 3)).toEqual({ items: ['a', 'b', 'c'], page: 0, pages: 2 });
  expect(pageOf(list, 1, 3)).toEqual({ items: ['d'], page: 1, pages: 2 });
  expect(pageOf(list, 5, 3)).toEqual({ items: ['d'], page: 1, pages: 2 });
  expect(pageOf(list, -1, 3)).toEqual({ items: ['a', 'b', 'c'], page: 0, pages: 2 });
  expect(pageOf([], 0, 3)).toEqual({ items: [], page: 0, pages: 1 });
});
