import { describe, expect, it } from 'vitest';
import { domId } from '../src/web/lib/ids';

const VALID = /^[A-Za-z][A-Za-z0-9_-]*$/;

describe('domId', () => {
  it('joins the parts with a hyphen', () => {
    expect(domId('backlog', 'item', 'US-001')).toBe('backlog-item-US-001');
    expect(domId('sprint', 'column', 'in_progress')).toBe('sprint-column-in_progress');
    expect(domId('reports', 'sprint', 2, 'coverage')).toBe('reports-sprint-2-coverage');
  });

  it('drops empty parts but keeps zero', () => {
    expect(domId('nav', null, undefined, '', 'link')).toBe('nav-link');
    expect(domId('overview', 'activity', 'event', 0)).toBe('overview-activity-event-0');
  });

  it('replaces every character that is not allowed in an id', () => {
    expect(domId('tech-adr', 'ADR-0001-frontend framework.md')).toBe('tech-adr-ADR-0001-frontend-framework-md');
    expect(domId('design-mockup', 'US-003/exam.html')).toBe('design-mockup-US-003-exam-html');
    expect(domId('openapi', 'op', 'get', '/users/{id}')).toBe('openapi-op-get--users--id-');
    expect(domId('story', '\u6545\u4e8b #1')).toBe('story-----1');
  });

  it('always returns a valid id', () => {
    for (const parts of [['a b', 'c:d'], ['1', '2'], ['-x'], [':r1:'], [], ['', null], ['<script>']] as (string | null)[][]) {
      expect(domId(...parts)).toMatch(VALID);
    }
    expect(domId(42)).toBe('id-42');
  });
});
