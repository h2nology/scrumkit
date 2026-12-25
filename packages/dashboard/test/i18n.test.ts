import { describe, expect, it } from 'vitest';
import { describeEvent, describeNext } from '../src/web/i18n/describe';
import { matchLocale, resolveLocale } from '../src/web/i18n/resolve';
import { MESSAGES, createTranslator, messageKeys } from '../src/web/i18n/translate';
import { LOCALES, type Locale } from '../src/web/i18n/types';
import type { Status } from '../src/web/lib/types';
import { SPRINT0_TASKS } from '../../../plugin/scripts/lib/store.mjs';

const tr = Object.fromEntries(LOCALES.map((l) => [l, createTranslator(l)])) as Record<Locale, ReturnType<typeof createTranslator>>;
const CJK = /[\u3040-\u30ff\u4e00-\u9fff]/;
const KANA = /[\u3040-\u30ff]/;

describe('locales', () => {
  it('has the three UI languages', () => {
    expect([...LOCALES].sort()).toEqual(['en', 'ja', 'zh-CN']);
    // Each language is listed under its own name: Simplified Chinese, Japanese, English.
    expect(MESSAGES['zh-CN'].meta.languageName).toBe('\u7b80\u4f53\u4e2d\u6587');
    expect(MESSAGES.ja.meta.languageName).toBe('\u65e5\u672c\u8a9e');
    expect(MESSAGES.en.meta.languageName).toBe('English');
  });

  it.each(LOCALES.filter((l) => l !== 'en'))('%s has exactly the same keys as en', (locale) => {
    const source = messageKeys(MESSAGES.en).sort();
    expect(source.length).toBeGreaterThan(300);
    expect(messageKeys(MESSAGES[locale]).sort()).toEqual(source);
  });

  it.each(LOCALES)('%s uses the same placeholders as en in every message', (locale) => {
    const placeholders = (v: unknown) => {
      const text = typeof v === 'string' ? v : (v as { other: string }).other;
      return [...new Set(text.match(/\{\w+\}/g) ?? [])].sort();
    };
    const get = (messages: unknown, key: string) => key.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown>)[k], messages);
    for (const key of messageKeys(MESSAGES.en)) {
      expect(placeholders(get(MESSAGES[locale], key)), key).toEqual(placeholders(get(MESSAGES.en, key)));
    }
  });

  it.each(LOCALES)('%s has no empty message', (locale) => {
    const get = (key: string) => key.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown>)[k], MESSAGES[locale]);
    for (const key of messageKeys(MESSAGES[locale])) {
      const v = get(key);
      expect((typeof v === 'string' ? v : (v as { other: string }).other).trim(), key).not.toBe('');
    }
  });

  it('keeps en free of CJK and gives ja its own wording', () => {
    expect(JSON.stringify(MESSAGES.en).replace(/[\u2026\u2192\u00b7\u2318]/g, '')).not.toMatch(CJK);
    expect(tr.ja.t('approvals.reject')).toMatch(CJK);
    expect(tr.ja.t('app.loading')).toMatch(KANA);
    // Chinese has no kana.
    expect(JSON.stringify(MESSAGES['zh-CN'])).not.toMatch(KANA);
  });
});

describe('translator', () => {
  it('interpolates and selects plural forms', () => {
    expect(tr.en.t('common.points', { count: 1 })).toBe('1 pt');
    expect(tr.en.t('common.points', { count: 5 })).toBe('5 pts');
    expect(tr.en.t('app.pendingBanner', { count: 1 })).toContain('1 item is');
    expect(tr.en.t('app.pendingBanner', { count: 3 })).toContain('3 items are');
    expect(tr['zh-CN'].t('common.points', { count: 1 })).toBe('1 \u70b9');
    expect(tr.ja.t('common.sprintN', { n: 2 })).toBe('Sprint 2');
  });

  it('looks up labels by a key from data and falls back for unknown keys', () => {
    expect(tr.en.tx('storyStatus', 'in_progress')).toBe('In progress');
    expect(tr.en.tx('storyStep', 'code-review')).toBe('Code review');
    expect(tr.en.tx('approvalType', 'other')).toBe('Other');
    expect(tr.en.tx('storyStatus', 'brand-new')).toBe('brand-new');
    expect(tr.en.tx('sprint0Step', 'made-up', 'Label from the server')).toBe('Label from the server');
    expect(tr.en.tx('storyStatus', undefined)).toBe('');
    // A prototype property is not a message.
    expect(tr.en.tx('storyStatus', 'constructor')).toBe('constructor');
    for (const l of LOCALES) expect(tr[l].tx('phase', 'refinement')).toBe('Backlog Refinement');
  });

  it('formats numbers, dates and relative times with Intl in the active locale', () => {
    expect(tr.en.num(1234567)).toBe('1,234,567');
    expect(tr.en.num(88.44, 1)).toBe('88.4');
    expect(tr.ja.num(null)).toBe('\u2014');
    const now = Date.parse('2026-12-18T12:00:00Z');
    const ago = (l: Locale, seconds: number) => tr[l].ago(new Date(now - seconds * 1000).toISOString(), now);
    expect(ago('en', 10)).toBe('just now');
    expect(ago('en', 300)).toMatch(/5 min/);
    expect(ago('en', 7200)).toMatch(/2 hr/);
    expect(ago('en', 3 * 86400)).toMatch(/3 days ago/);
    expect(ago('zh-CN', 300)).toBe('5\u5206\u949f\u524d');
    expect(ago('ja', 300)).toMatch(/^5 ?\u5206\u524d$/);
    expect(ago('ja', 10)).toMatch(KANA);
    expect(tr.en.ago('not a date')).toBe('');
    expect(tr.en.time(null)).toBe('');
    // Another day: month and day in the locale's own order and words.
    expect(tr.en.time('2020-03-05T10:07:00')).toMatch(/Mar 5/);
    expect(tr.ja.time('2020-03-05T10:07:00')).toMatch(/3\u67085\u65e5/);
    expect(tr['zh-CN'].time('2020-03-05T10:07:00')).toMatch(/3\u67085\u65e5/);
    expect(tr.en.time('2020-03-05T10:07:00')).toMatch(/10:07/);
  });
});

describe('language resolution', () => {
  it('maps language tags to supported locales', () => {
    expect(matchLocale('zh')).toBe('zh-CN');
    expect(matchLocale('zh-Hans-CN')).toBe('zh-CN');
    expect(matchLocale('zh_TW')).toBe('zh-CN');
    expect(matchLocale('ja-JP')).toBe('ja');
    expect(matchLocale('JA')).toBe('ja');
    expect(matchLocale('en-GB')).toBe('en');
    expect(matchLocale('fr')).toBeNull();
    expect(matchLocale('')).toBeNull();
    expect(matchLocale(undefined)).toBeNull();
  });

  it('prefers the saved choice', () => {
    expect(resolveLocale({ saved: 'ja', project: 'zh-CN', navigator: ['en-US'] })).toBe('ja');
    expect(resolveLocale({ saved: 'en', project: 'ja', navigator: ['zh-CN'] })).toBe('en');
  });

  it('ignores a saved value that is not a supported locale', () => {
    expect(resolveLocale({ saved: 'fr', project: 'ja', navigator: ['en-US'] })).toBe('ja');
    expect(resolveLocale({ saved: 'zh', project: null, navigator: ['ja'] })).toBe('ja');
  });

  it('then uses the language of the project config', () => {
    expect(resolveLocale({ saved: null, project: 'zh', navigator: ['en-US'] })).toBe('zh-CN');
    expect(resolveLocale({ project: 'ja-JP', navigator: ['en-US'] })).toBe('ja');
    expect(resolveLocale({ project: 'en', navigator: ['ja'] })).toBe('en');
    // A project language the dashboard does not have means English, not the browser's language.
    expect(resolveLocale({ project: 'fr', navigator: ['ja'] })).toBe('en');
  });

  it('then uses the browser languages in order, and English last', () => {
    expect(resolveLocale({ navigator: ['fr-FR', 'ja-JP', 'en-US'] })).toBe('ja');
    expect(resolveLocale({ project: '  ', navigator: ['zh-TW'] })).toBe('zh-CN');
    expect(resolveLocale({ navigator: ['fr', 'de'] })).toBe('en');
    expect(resolveLocale({ navigator: [] })).toBe('en');
    expect(resolveLocale({})).toBe('en');
  });
});

describe('activity feed', () => {
  const ctx = {
    approvals: [
      { id: 'APR-0001', title: 'First Product Backlog' },
      { id: 'APR-0002', title: 'ADR-0001', comment: 'Compare with Vue' },
    ],
    backlog: [{ id: 'US-001', title: 'Teacher creates an exam' }],
    sprints: [{ number: 1, goal: 'Create an exam' }],
  };
  const all = (e: Parameters<typeof describeEvent>[0]) => LOCALES.map((l) => describeEvent(e, tr[l], ctx));

  it('renders step events from their structured fields in every language', () => {
    const e = { type: 'story.step', story: 'US-001', step: 'code-review', message: 'US-001: code-review' };
    expect(describeEvent(e, tr.en, ctx)).toBe('US-001: Code review');
    expect(describeEvent(e, tr['zh-CN'], ctx)).toBe('US-001\uff1a\u4ee3\u7801\u5ba1\u67e5');
    expect(describeEvent(e, tr.ja, ctx)).toBe('US-001\uff1a\u30b3\u30fc\u30c9\u30ec\u30d3\u30e5\u30fc');

    const s0 = { type: 'sprint0.step', step: 'ui-theme', status: 'done', message: 'Sprint 0 / ui-theme: done' };
    expect(describeEvent(s0, tr.en, ctx)).toBe('Sprint 0 / Design the UI theme: Done');
    expect(describeEvent(s0, tr['zh-CN'], ctx)).toBe('Sprint 0 / UI \u4e3b\u9898\u8bbe\u8ba1\uff1a\u5b8c\u6210');
    expect(describeEvent(s0, tr.ja, ctx)).toBe('Sprint 0 / UI \u30c6\u30fc\u30de\u306e\u30c7\u30b6\u30a4\u30f3\uff1a\u5b8c\u4e86');

    const task = { type: 'sprint0.task', step: 'environment', task: 'iac', status: 'done', message: 'Sprint 0 / environment / iac: done' };
    expect(describeEvent(task, tr.en, ctx)).toBe('Sprint 0 / Build the technical foundation and the development environment / Write and validate the IaC: Done');
    expect(new Set(all(task)).size).toBe(LOCALES.length);

    const sp = { type: 'sprint.step', sprint: 2, step: 'acceptance', message: 'Sprint 2: acceptance' };
    expect(describeEvent(sp, tr.en, ctx)).toBe('Sprint 2: Sprint Review');
    expect(describeEvent(sp, tr['zh-CN'], ctx)).toBe('Sprint 2\uff1aSprint Review');
    expect(describeEvent(sp, tr.ja, ctx)).toBe('Sprint 2\uff1aSprint Review');
  });

  it('has a name for every Sprint 0 task in every language', () => {
    for (const task of Object.values(SPRINT0_TASKS).flat()) for (const l of LOCALES) expect(tr[l].tx('sprint0Task', task, ''), `${l} ${task}`).not.toBe('');
  });

  it('renders approval events with the title of the approval', () => {
    const requested = { type: 'approval.requested', approval: 'APR-0001', message: 'Waiting for approval: First Product Backlog' };
    expect(describeEvent(requested, tr.en, ctx)).toBe('Waiting for approval: First Product Backlog');
    expect(describeEvent(requested, tr['zh-CN'], ctx)).toBe('\u7b49\u5f85\u786e\u8ba4\uff1aFirst Product Backlog');
    expect(describeEvent(requested, tr.ja, ctx)).toBe('\u627f\u8a8d\u5f85\u3061\uff1aFirst Product Backlog');
    const rejected = { type: 'approval.rejected', approval: 'APR-0002', message: 'Rejected: ADR-0001 (Compare with Vue)' };
    expect(describeEvent(rejected, tr.en, ctx)).toBe('Rejected: ADR-0001 (Compare with Vue)');
    expect(describeEvent(rejected, tr.ja, ctx)).toBe('\u5374\u4e0b\uff1aADR-0001\uff08Compare with Vue\uff09');
    expect(describeEvent({ type: 'approval.approved', approval: 'APR-0001' }, tr['zh-CN'], ctx)).toBe('\u5df2\u8ba4\u53ef\uff1aFirst Product Backlog');
  });

  it('localizes the status transition of a Story', () => {
    const e = { type: 'story.status', story: 'US-001', message: 'US-001 ready \u2192 planned' };
    expect(describeEvent(e, tr.en, ctx)).toBe('US-001: Ready \u2192 Planned');
    expect(describeEvent(e, tr['zh-CN'], ctx)).toBe('US-001\uff1a\u5c31\u7eea \u2192 \u5df2\u9009\u5165 Sprint');
    expect(describeEvent(e, tr.ja, ctx)).toBe('US-001\uff1a\u6e96\u5099\u5b8c\u4e86 \u2192 \u8a08\u753b\u6e08\u307f');
  });

  it('renders Backlog, Sprint and Constitution events', () => {
    expect(describeEvent({ type: 'backlog.added', story: 'US-001', message: 'x' }, tr.en, ctx)).toBe('Added to the Backlog: US-001 Teacher creates an exam');
    expect(describeEvent({ type: 'backlog.added', story: 'US-009', message: 'x' }, tr.en, ctx)).toBe('Added US-009 to the Backlog');
    expect(describeEvent({ type: 'sprint.created', sprint: 1, message: 'x' }, tr.en, ctx)).toBe('Sprint 1 planning started. Sprint Goal: Create an exam');
    expect(describeEvent({ type: 'sprint.created', sprint: 7, message: 'x' }, tr.en, ctx)).toBe('Sprint 7 planning started');
    const closed = { type: 'sprint.closed', sprint: 1, message: 'Sprint 1 closed. Velocity: 8; returned to the Backlog: US-003' };
    expect(describeEvent(closed, tr.en, ctx)).toBe('Sprint 1 closed. Velocity: 8. Returned to the Backlog: US-003');
    expect(describeEvent(closed, tr['zh-CN'], ctx)).toBe('Sprint 1 \u5df2\u7ed3\u675f\u3002Velocity\uff1a8\u3002\u653e\u56de Backlog\uff1aUS-003');
    expect(describeEvent({ type: 'sprint.closed', sprint: 2, message: 'Sprint 2 closed. Velocity: 13' }, tr.en, ctx)).toBe('Sprint 2 closed. Velocity: 13');
    expect(describeEvent({ type: 'sprint.aborted', sprint: 3, message: 'x' }, tr.ja, ctx)).toBe('Sprint 3 \u3092\u4e2d\u6b62\u3057\u307e\u3057\u305f');
    expect(describeEvent({ type: 'sprint.story-added', sprint: 2, story: 'US-005', message: 'x' }, tr.en, ctx)).toBe('Sprint 2: added US-005');
    const rule = { type: 'constitution.added', message: 'Constitution: added rule C-001: No console.log' };
    expect(describeEvent(rule, tr.en, ctx)).toBe('Constitution: added rule C-001: No console.log');
    expect(describeEvent(rule, tr['zh-CN'], ctx)).toBe('\u5baa\u6cd5\uff1a\u6dfb\u52a0\u4e86\u89c4\u5219 C-001\uff1aNo console.log');
    expect(describeEvent({ type: 'constitution.removed', message: 'Constitution: removed rule C-001' }, tr.en, ctx)).toBe('Constitution: removed rule C-001');
    for (const type of ['init', 'backlog.reordered', 'constitution.checked']) {
      const [zh, ja, en] = all({ type, message: 'English from the library' });
      expect(en).not.toBe('English from the library');
      expect(zh).toMatch(CJK);
      expect(ja).toMatch(KANA);
    }
    expect(describeEvent({ type: 'story.reopened', story: 'US-003', message: 'x' }, tr.ja, ctx)).toMatch(/^US-003 /);
  });

  it('shows the message as written for free-text and unknown events', () => {
    // A note the agent wrote in the project language (Chinese here).
    const note = 'US-004 \u7684 mockup \u5df2\u751f\u6210';
    for (const type of ['note', 'design', 'cloud', 'story', 'something.new', 'invalid']) {
      expect(all({ type, message: note })).toEqual([note, note, note]);
    }
    expect(describeEvent({ message: 'no type' }, tr.ja)).toBe('no type');
    expect(describeEvent({ type: 'mystery' }, tr.ja)).toBe('mystery');
    // An event type named like a prototype property is still just an unknown type.
    expect(describeEvent({ type: 'constructor', message: 'm' }, tr.en)).toBe('m');
  });

  it('falls back to the message when the structured fields do not suffice', () => {
    expect(describeEvent({ type: 'approval.requested', approval: 'APR-0404', message: 'Waiting for approval: gone' }, tr.ja, ctx)).toBe('Waiting for approval: gone');
    expect(describeEvent({ type: 'story.status', story: 'US-001', message: 'something else' }, tr.ja, ctx)).toBe('something else');
    expect(describeEvent({ type: 'story.step', story: 'US-001', message: 'US-001: ?' }, tr.ja, ctx)).toBe('US-001: ?');
    expect(describeEvent({ type: 'sprint.step', step: 'planning', message: 'no sprint number' }, tr.ja)).toBe('no sprint number');
    expect(describeEvent({ type: 'constitution.added', message: 'unexpected wording' }, tr.ja)).toBe('unexpected wording');
    // A step the dashboard does not know keeps its key rather than losing the event.
    expect(describeEvent({ type: 'story.step', story: 'US-001', step: 'perf-test', message: 'x' }, tr.en)).toBe('US-001: perf-test');
  });
});

describe('next step', () => {
  const base: Status = { initialized: true, phase: 'sprint0', backlog: { total: 5, draft: 2, ready: 3, planned: 0, inProgress: 0, done: 0 } };

  it('is built from the structured fields, not from the English reason', () => {
    const waiting: Status = { ...base, next: { skill: null, waiting: ['APR-0001', 'APR-0002'], reason: '2 item(s) waiting for user approval: ...' } };
    expect(describeNext(waiting, tr.en)).toBe('2 items are waiting for your approval.');
    expect(describeNext(waiting, tr['zh-CN'])).toBe('\u6709 2 \u4e2a\u4e8b\u9879\u5728\u7b49\u5f85\u4f60\u786e\u8ba4\u3002');
    expect(describeNext(waiting, tr.ja)).toBe('2 \u4ef6\u304c\u627f\u8a8d\u5f85\u3061\u3067\u3059\u3002');

    const task: Status = { ...base, next: { skill: 'sprint0', step: 'environment', task: 'ci', reason: 'x' } };
    expect(describeNext(task, tr.en)).toBe('Next step of Sprint 0: Build the technical foundation and the development environment / CI checks run');
    const step: Status = { ...base, next: { skill: 'sprint0', step: 'nfr', delegate: 'nfr', reason: 'Next step of Sprint 0: Define the non-functional requirements' } };
    expect(describeNext(step, tr.en)).toBe('Next step of Sprint 0: Define the non-functional requirements');
    expect(describeNext(step, tr['zh-CN'])).toBe('Sprint 0 \u7684\u4e0b\u4e00\u6b65\uff1a\u786e\u5b9a\u975e\u529f\u80fd\u6027\u9700\u6c42');
    expect(describeNext(step, tr.ja)).toBe('Sprint 0 \u306e\u6b21\u306e\u30b9\u30c6\u30c3\u30d7\uff1a\u975e\u6a5f\u80fd\u8981\u4ef6\u306e\u6c7a\u5b9a');
  });

  it('covers the phases of the workflow', () => {
    expect(describeNext({ initialized: false, next: { skill: 'init', reason: 'x' } }, tr.en)).toBe('This project is not initialized yet.');
    expect(describeNext({ ...base, next: { skill: 'refinement', reason: 'x' } }, tr.en)).toBe('Sprint 0 is complete. Start Backlog Refinement.');
    const refinement: Status = { ...base, phase: 'refinement' };
    expect(describeNext({ ...refinement, next: { skill: 'refinement', reason: 'x' } }, tr.en)).toBe('No Story meets the Definition of Ready yet (2 to refine).');
    expect(describeNext({ ...refinement, next: { skill: 'sprint-planning', alternative: 'refinement', reason: 'x' } }, tr.en)).toBe(
      '3 Stories meet the Definition of Ready. Sprint Planning can start, or keep refining the remaining 2.',
    );
    expect(describeNext({ ...refinement, backlog: { ...base.backlog!, ready: 1, draft: 0 }, next: { skill: 'sprint-planning', alternative: null, reason: 'x' } }, tr.en)).toBe(
      '1 Story meets the Definition of Ready. Sprint Planning can start.',
    );
    expect(describeNext({ ...refinement, next: { skill: 'product-goal', reason: 'x' } }, tr.ja)).toMatch(/^Product Backlog /);
    const sprint: Status = { ...base, phase: 'sprint', sprint: { number: 2, step: 'implement', story: 'US-004', storyStep: 'mockup', stories: [] } };
    expect(describeNext({ ...sprint, next: { skill: 'implement', reason: 'x' } }, tr.en)).toBe('Current step of Sprint 2: Implementation (US-004 / Mockup)');
    expect(describeNext({ ...sprint, next: { skill: 'implement', reason: 'x' } }, tr['zh-CN'])).toBe('Sprint 2 \u7684\u5f53\u524d\u6b65\u9aa4\uff1a\u529f\u80fd\u5b9e\u73b0\uff08US-004 / Mockup\uff09');
    expect(describeNext({ ...sprint, sprint: { number: 2, step: 'acceptance', stories: [] }, next: { skill: 'acceptance', reason: 'x' } }, tr.ja)).toBe(
      'Sprint 2 \u306e\u73fe\u5728\u306e\u30b9\u30c6\u30c3\u30d7\uff1aSprint Review',
    );
  });

  it('falls back to the reason for shapes it does not know', () => {
    expect(describeNext({ ...base, next: { skill: 'brand-new-skill', reason: 'Do the new thing' } }, tr.ja)).toBe('Do the new thing');
    expect(describeNext({ ...base, phase: 'refinement', backlog: undefined, next: { skill: 'refinement', reason: 'Keep refining' } }, tr.ja)).toBe('Keep refining');
    expect(describeNext({ ...base, phase: 'sprint', sprint: null, next: { skill: 'sprint-planning', reason: 'Plan it' } }, tr.ja)).toBe('Plan it');
    expect(describeNext(null, tr.en)).toBe('No information');
    expect(describeNext({ ...base, next: undefined }, tr.en)).toBe('No information');
  });
});
