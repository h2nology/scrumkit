import { describe, expect, it } from 'vitest';
import { CARD_GAP, CARD_H, CARD_W, clampLines, FOLLOW_IN, layoutStoryMap, LOOSE_COLUMNS, stepTree, storiesOnMap } from '../src/web/lib/storyMap';

const map = {
  personas: [{ id: 'author', name: 'Exam author' }, { id: 'examinee', name: 'Examinee' }],
  activities: [
    { id: 'create', title: 'Create an exam paper', persona: 'author', steps: [{ id: 'write', title: 'Write questions', stories: ['US-001'], happyStory: 'US-001' }] },
    {
      id: 'take', title: 'Take an exam', persona: 'examinee', steps: [
        { id: 'answer', title: 'Answer questions', stories: ['US-005', 'US-002'], happyStory: 'US-002' },
        { id: 'help', title: 'Ask for help', stories: ['US-006'] },
        { id: 'submit', title: 'Submit the exam', stories: ['US-003', 'US-004'], happyStory: 'US-003' },
      ],
    },
    { id: 'grade', title: 'Grade subjective questions', persona: 'nobody', steps: [] },
  ],
};

describe('layoutStoryMap', () => {
  const board = layoutStoryMap(map);
  const [create, take, grade] = board.activities;
  const cards = board.activities.flatMap((a) => a.steps.flatMap((s) => s.cards));
  const card = (story: string) => cards.find((c) => c.story === story)!;

  it('puts the activities from left to right in the order of the file', () => {
    expect(board.activities.map((a) => [a.id, a.position])).toEqual([['create', 1], ['take', 2], ['grade', 3]]);
    expect(create.x + create.w).toBeLessThan(take.x);
    expect(take.x + take.w).toBeLessThan(grade.x);
    expect(new Set(board.activities.map((a) => `${a.y}/${a.h}`)).size).toBe(1);
    expect(board.width).toBeGreaterThan(grade.x + grade.w);
    expect(board.height).toBeGreaterThan(take.y + take.h);
  });

  it('names the persona of an activity only when the map lists it', () => {
    expect(board.activities.map((a) => a.persona)).toEqual(['author', 'examinee', null]);
  });

  it('puts the happy path Story of a step first, and keeps the top row free in a step without one', () => {
    const top = card('US-001').y;
    expect(take.steps[0].cards.map((c) => [c.story, c.happy])).toEqual([['US-002', true], ['US-005', false]]);
    expect([card('US-002').y, card('US-003').y]).toEqual([top, top]);
    expect(card('US-005').y).toBe(top + CARD_H + CARD_GAP);
    expect(card('US-006').y).toBe(card('US-005').y);
    expect(card('US-004').x).toBe(card('US-003').x);
  });

  it('joins the happy path Stories in order, across activities and past a step without one', () => {
    expect(board.path.map((p) => [p.from, p.to])).toEqual([['US-001', 'US-002'], ['US-002', 'US-003']]);
    // The line from US-002 to US-003 is straight and passes the step "help" above its card.
    expect(card('US-002').x + CARD_W).toBeLessThan(card('US-006').x);
    expect(card('US-002').y + CARD_H).toBeLessThan(card('US-006').y);
  });

  it('ties every other card of a step to the first card of the step, not to the one above it', () => {
    // "answer" has the happy path Story and one more; "submit" too; "help" has one card below the row kept free.
    expect(board.branches.map((b) => [b.from, b.to])).toEqual([['US-002', 'US-005'], ['US-003', 'US-004']]);
    const three = layoutStoryMap({ activities: [{ id: 'a', title: 'A', steps: [{ id: 's', title: 'S', stories: ['US-001', 'US-002', 'US-003'] }] }] });
    expect(three.branches.map((b) => [b.from, b.to])).toEqual([['US-001', 'US-002'], ['US-001', 'US-003']]);
    // Each line leaves the first card at the bottom, goes down on the left of the cards and comes into its card from the left.
    const [first, second, third] = three.activities[0].steps[0].cards;
    const [toSecond, toThird] = three.branches.map((b) => b.points);
    for (const [points, to] of [[toSecond, second], [toThird, third]] as const) {
      expect(points[0].y).toBe(first.y + CARD_H);
      expect(points[0].x).toBeGreaterThan(first.x);
      expect(points[points.length - 1]).toEqual({ x: to.x, y: to.y + CARD_H / 2 });
      expect(points[points.length - 2].x).toBeLessThan(to.x);
      for (let i = 1; i < points.length; i++) expect(points[i].x === points[i - 1].x || points[i].y === points[i - 1].y).toBe(true);
    }
    // They share the way down and stay inside the activity.
    expect(toSecond[3].x).toBe(toThird[3].x);
    expect(toSecond[3].x).toBeGreaterThan(three.activities[0].x);
    expect(layoutStoryMap({ activities: [{ id: 'a', title: 'A', steps: [{ id: 's', title: 'S', stories: ['US-001'] }] }] }, ['US-002', 'US-003']).branches).toEqual([]);
  });

  it('lists the Stories on the board', () => {
    expect([...storiesOnMap(map)].sort()).toEqual(['US-001', 'US-002', 'US-003', 'US-004', 'US-005', 'US-006']);
  });

  it('draws no line and uses the top row when no step names a happy path Story', () => {
    const plain = layoutStoryMap({ activities: [{ id: 'a', title: 'A', steps: [{ id: 's', title: 'S', stories: ['US-001'] }, { id: 't', title: 'T', stories: ['US-002'], happyStory: 'US-009' }] }] });
    expect(plain.path).toEqual([]);
    const all = plain.activities[0].steps.flatMap((s) => s.cards);
    expect(all.map((c) => c.happy)).toEqual([false, false]);
    expect(all[0].y).toBe(all[1].y);
  });

  it('gives a Story that is listed twice two keys', () => {
    const twice = layoutStoryMap({ activities: [{ id: 'a', title: 'A', steps: [{ id: 's', title: 'S', stories: ['US-001'] }, { id: 't', title: 'T', stories: ['US-001'] }] }] });
    expect(twice.activities[0].steps.flatMap((s) => s.cards.map((c) => c.key))).toEqual(['US-001', 'US-001-2']);
  });

  it('is empty without activities', () => {
    expect(layoutStoryMap(null).activities).toEqual([]);
    expect(layoutStoryMap({ activities: [] }).height).toBe(0);
  });
});

describe('happy paths', () => {
  const step = (id: string, story: string, happy = true) => ({ id, title: id, stories: [story], ...(happy ? { happyStory: story } : {}) });
  const board = layoutStoryMap({
    personas: [{ id: 'author', name: 'Exam author' }],
    happyPaths: [
      { id: 'exam', title: 'Hold an exam', description: '  An author publishes an exam and examinees take it.  ' },
      { id: 'bank', title: 'Maintain the question bank' },
      { id: 'empty', title: 'Nothing yet' },
    ],
    activities: [
      { id: 'create', title: 'Create an exam paper', persona: 'author', happyPath: 'exam', steps: [step('write', 'US-001'), step('publish', 'US-002')] },
      { id: 'collect', title: 'Collect questions', persona: 'author', happyPath: 'bank', steps: [step('add', 'US-005'), step('tag', 'US-006')] },
      { id: 'take', title: 'Take an exam', happyPath: 'exam', steps: [step('answer', 'US-003')] },
      { id: 'settings', title: 'Change the account settings', steps: [step('password', 'US-007')] },
      { id: 'lost', title: 'Names a happy path that is not listed', happyPath: 'nowhere', steps: [step('x', 'US-008', false)] },
    ],
  });
  const [exam, bank, empty, other] = board.regions;

  it('gives each happy path a region of its own, one below the other, and a last one to the activities of none', () => {
    expect(board.regions.map((r) => [r.kind, r.id, r.activities.map((a) => a.id)])).toEqual([
      ['path', 'exam', ['create', 'take']],
      ['path', 'bank', ['collect']],
      ['path', 'empty', []],
      ['other', null, ['settings', 'lost']],
    ]);
    expect(exam.description).toBe('An author publishes an exam and examinees take it.');
    expect(new Set(board.regions.map((r) => r.key)).size).toBe(4);
    // Each is as wide as it needs, from the same left edge; the longest one decides the width of the board.
    expect(new Set(board.regions.map((r) => r.x)).size).toBe(1);
    expect(exam.w).toBeGreaterThan(bank.w);
    expect(board.width).toBeGreaterThan(Math.max(...board.regions.map((r) => r.x + r.w)));
    for (const [above, below] of [[exam, bank], [bank, empty], [empty, other]]) expect(above.y + above.h).toBeLessThan(below.y);
    expect(board.height).toBeGreaterThan(other.y + other.h);
  });

  it('keeps the activities of a region inside it, and numbers them from 1 in each', () => {
    for (const r of board.regions) {
      for (const a of r.activities) {
        expect(a.x).toBeGreaterThan(r.x);
        expect(a.y).toBeGreaterThan(r.y);
        expect(a.x + a.w).toBeLessThan(r.x + r.w);
        expect(a.y + a.h).toBeLessThan(r.y + r.h);
      }
    }
    expect(board.activities.map((a) => [a.id, a.position])).toEqual([['create', 1], ['take', 2], ['collect', 1], ['settings', 1], ['lost', 2]]);
    // The summary of a happy path takes room above its activities.
    expect(exam.activities[0].y - exam.y).toBeGreaterThan(bank.activities[0].y - bank.y);
  });

  it('draws the line of a happy path inside its region only', () => {
    expect(board.path.map((p) => [p.from, p.to])).toEqual([['US-001', 'US-002'], ['US-002', 'US-003'], ['US-005', 'US-006']]);
  });

  it('marks no happy path Story in an activity that is part of no happy path', () => {
    const cards = other.activities.flatMap((a) => a.steps.flatMap((s) => s.cards));
    expect(cards.map((c) => [c.story, c.happy])).toEqual([['US-007', false], ['US-008', false]]);
    // No row is kept free for a line there.
    expect(cards[0].y).toBe(cards[1].y);
  });

  it('draws a map that names no happy paths as one flow without a frame', () => {
    const plain = layoutStoryMap({ activities: [{ id: 'a', title: 'A', steps: [step('s', 'US-001'), step('t', 'US-002')] }] });
    expect(plain.regions.map((r) => r.kind)).toEqual(['plain']);
    expect(plain.path.map((p) => [p.from, p.to])).toEqual([['US-001', 'US-002']]);
  });
});

describe('a happy path with many activities', () => {
  const activity = (n: number) => ({ id: `a${n}`, title: `Activity ${n}`, happyPath: 'long', steps: [1, 2].map((s) => ({ id: `s${s}`, title: `Step ${s}`, stories: [`US-${n}0${s}`], happyStory: `US-${n}0${s}` })) });
  const board = layoutStoryMap({ happyPaths: [{ id: 'long', title: 'A long flow' }, { id: 'short', title: 'A short flow' }], activities: [...[1, 2, 3, 4, 5, 6].map(activity), { id: 'b', title: 'B', happyPath: 'short', steps: [{ id: 's', title: 'S', stories: ['US-900'], happyStory: 'US-900' }] }] });
  const [long, short] = board.regions;

  it('stays one row, however long: the region grows sideways and the line stays straight', () => {
    expect(new Set(long.activities.map((a) => a.y)).size).toBe(1);
    for (let i = 1; i < long.activities.length; i++) expect(long.activities[i].x).toBeGreaterThan(long.activities[i - 1].x + long.activities[i - 1].w);
    const happy = long.activities.flatMap((a) => a.steps.map((s) => s.cards[0]));
    expect(new Set(happy.map((c) => c.y)).size).toBe(1);
    expect(board.path.filter((p) => p.from !== 'US-900' && p.to !== 'US-900')).toHaveLength(11);
    expect(board.width).toBeGreaterThan(long.x + long.w);
  });

  it('leaves a short happy path as narrow as it is', () => {
    expect(short.w).toBeLessThan(long.w / 2);
    expect(short.y).toBeGreaterThan(long.y + long.h);
  });
});

describe('a Story that follows another one of its step', () => {
  // US-001 is the happy path Story; US-002 and US-005 are what else happens; US-003 and US-004 follow US-002, US-006 follows US-003.
  const step = { id: 's', title: 'S', stories: ['US-001', 'US-002', 'US-003', 'US-004', 'US-005', 'US-006'], happyStory: 'US-001', follows: { 'US-003': 'US-002', 'US-004': 'US-002', 'US-006': 'US-003' } };
  const board = layoutStoryMap({ happyPaths: [{ id: 'p', title: 'P' }], activities: [{ id: 'a', title: 'A', happyPath: 'p', steps: [step, { id: 't', title: 'T', stories: ['US-010'], happyStory: 'US-010' }] }] });
  const [s, t] = board.activities[0].steps;
  const card = (story: string) => s.cards.find((c) => c.story === story)!;

  it('comes right below the one it follows and its other followers, set in one level more', () => {
    expect(s.cards.map((c) => c.story)).toEqual(['US-001', 'US-002', 'US-003', 'US-006', 'US-004', 'US-005']);
    expect(s.cards.map((c) => (c.x - s.x) / FOLLOW_IN)).toEqual([0, 0, 1, 2, 1, 0]);
    for (let i = 1; i < s.cards.length; i++) expect(s.cards[i].y).toBe(s.cards[i - 1].y + CARD_H + CARD_GAP);
  });

  it('gets its line from the one it follows, and the others keep theirs from the first card', () => {
    expect(board.branches.map((b) => [b.from, b.to])).toEqual([['US-001', 'US-002'], ['US-002', 'US-003'], ['US-003', 'US-006'], ['US-002', 'US-004'], ['US-001', 'US-005']]);
    for (const b of board.branches) {
      const [from, to] = [card(b.from), card(b.to)];
      expect(b.points[0].y).toBe(from.y + CARD_H);
      expect(b.points[b.points.length - 1]).toEqual({ x: to.x, y: to.y + CARD_H / 2 });
      for (let i = 1; i < b.points.length; i++) expect(b.points[i].x === b.points[i - 1].x || b.points[i].y === b.points[i - 1].y).toBe(true);
      // A line down from a card that is followed stays left of the cards set in below that card.
      if (b.from !== 'US-001') expect(b.points[1].x).toBeLessThan(to.x);
    }
  });

  it('makes its step wider, and moves the next step and the activity with it', () => {
    const flat = layoutStoryMap({ happyPaths: [{ id: 'p', title: 'P' }], activities: [{ id: 'a', title: 'A', happyPath: 'p', steps: [{ ...step, follows: undefined }, { id: 't', title: 'T', stories: ['US-010'], happyStory: 'US-010' }] }] });
    expect(t.x - flat.activities[0].steps[1].x).toBe(2 * FOLLOW_IN);
    expect(board.activities[0].w - flat.activities[0].w).toBe(2 * FOLLOW_IN);
    for (const c of s.cards) expect(c.x + CARD_W).toBeLessThanOrEqual(t.x);
    // The happy path line is not moved: both happy cards are on the top row.
    expect(card('US-001').y).toBe(t.cards[0].y);
  });

  it('does not use a follows that names no Story of the step, the happy path Story, or goes in a circle', () => {
    const tree = (follows: Record<string, string>) => stepTree({ id: 's', title: 'S', stories: ['US-001', 'US-002', 'US-003'], follows }, 'US-001').map((n) => [n.story, n.parent, n.depth]);
    const flat = [['US-001', null, 0], ['US-002', 'US-001', 0], ['US-003', 'US-001', 0]];
    expect(tree({})).toEqual(flat);
    expect(tree({ 'US-003': 'US-999' })).toEqual(flat);
    expect(tree({ 'US-001': 'US-002' })).toEqual(flat);
    expect(tree({ 'US-003': 'US-003' })).toEqual(flat);
    expect(tree({ 'US-002': 'US-003', 'US-003': 'US-002' })).toEqual(flat);
    // Following the first card is the same as following nothing.
    expect(tree({ 'US-003': 'US-001' })).toEqual(flat);
    // A follower listed before the one it follows still comes below it.
    expect(tree({ 'US-002': 'US-003' })).toEqual([['US-001', null, 0], ['US-003', 'US-001', 0], ['US-002', 'US-003', 1]]);
  });
});

describe('the Stories that are on no step', () => {
  const map = { happyPaths: [{ id: 'exam', title: 'Hold an exam' }], activities: [{ id: 'take', title: 'Take an exam', happyPath: 'exam', steps: [{ id: 's', title: 'Submit', stories: ['US-001'], happyStory: 'US-001' }] }] };
  const loose = ['US-002', 'US-003', 'US-004', 'US-005', 'US-006', 'US-007', 'US-001'];
  const board = layoutStoryMap(map, loose, 'Work that is no step of a flow.');
  const region = board.regions[board.regions.length - 1];

  it('are the cards of a last region, below the happy paths and as wide as its own cards need', () => {
    expect(board.regions.map((r) => r.kind)).toEqual(['path', 'stories']);
    expect(region.y).toBeGreaterThan(board.regions[0].y + board.regions[0].h);
    expect(region.x).toBe(board.regions[0].x);
    // Six cards in a row, whatever the width of the happy paths: here wider than the only one, and no wider below a long one.
    expect(region.w).toBeGreaterThan(board.regions[0].w);
    const steps = Array.from({ length: 12 }, (_, i) => ({ id: `s${i}`, title: `S${i}`, stories: [`US-${100 + i}`] }));
    const wide = layoutStoryMap({ activities: [{ id: 'a', title: 'A', steps }] }, loose);
    expect(wide.regions[1].w).toBe(region.w);
    expect(wide.regions[1].w).toBeLessThan(wide.regions[0].w);
    // A few Stories do not make the region narrower than a region can be.
    expect(layoutStoryMap(map, ['US-002']).regions[1].w).toBe(board.regions[0].w);
    expect(region.description).toBe('Work that is no step of a flow.');
    expect(board.height).toBeGreaterThan(region.y + region.h);
    expect(board.height).toBeGreaterThan(layoutStoryMap(map).height);
  });

  it('fill rows from left to right inside the region, and are never happy path Stories', () => {
    expect(region.cards.map((c) => [c.story, c.happy])).toEqual(loose.map((s) => [s, false]));
    const [a, b, c] = region.cards;
    const next = region.cards[LOOSE_COLUMNS];
    expect(new Set(region.cards.slice(0, LOOSE_COLUMNS).map((card) => card.y)).size).toBe(1);
    expect(a.x).toBeLessThan(b.x);
    expect(b.x + CARD_W).toBeLessThan(c.x);
    // A row is full after LOOSE_COLUMNS cards; the next one starts the next row.
    expect([next.x, next.y > a.y + CARD_H]).toEqual([a.x, true]);
    for (const card of region.cards) {
      expect(card.x).toBeGreaterThan(region.x);
      expect(card.x + CARD_W).toBeLessThan(region.x + region.w);
      expect(card.y + CARD_H).toBeLessThan(region.y + region.h);
    }
    // A Story that is also on a step has two cards with different keys.
    expect(region.cards[6].key).toBe('US-001-2');
  });

  it('frame a map that names no happy paths too, and are not drawn without any activity', () => {
    const plain = layoutStoryMap({ activities: [{ id: 'a', title: 'A', steps: [{ id: 's', title: 'S', stories: ['US-001'] }] }] }, ['US-002']);
    expect(plain.regions.map((r) => r.kind)).toEqual(['plain', 'stories']);
    expect(plain.activities[0].x).toBe(plain.regions[1].cards[0].x);
    expect(layoutStoryMap({ activities: [] }, ['US-002']).regions).toEqual([]);
  });
});

describe('the description of a step', () => {
  const steps = (description?: string) => [{ id: 's', title: 'Submit the exam', description, stories: ['US-001'] }, { id: 't', title: 'View results', stories: ['US-002'] }];
  const plain = layoutStoryMap({ activities: [{ id: 'a', title: 'A', steps: steps() }] });
  const noted = layoutStoryMap({ activities: [{ id: 'a', title: 'A', steps: steps('  The examinee looks through the answers and submits the exam. The system confirms that the answers were received.  ') }] });

  it('is kept, trimmed, and empty when the map does not say', () => {
    expect(noted.activities[0].steps.map((s) => s.description)).toEqual(['The examinee looks through the answers and submits the exam. The system confirms that the answers were received.', '']);
  });

  it('makes room above the cards of every step, so that they still line up', () => {
    const [a, b] = noted.activities[0].steps;
    expect(a.h).toBe(b.h);
    expect(a.h).toBeGreaterThan(plain.activities[0].steps[0].h);
    expect(a.cards[0].y).toBe(b.cards[0].y);
    expect(a.cards[0].y).toBeGreaterThanOrEqual(a.y + a.h);
    expect(a.cards[0].y - plain.activities[0].steps[0].cards[0].y).toBe(a.h - plain.activities[0].steps[0].h);
    expect(noted.height).toBeGreaterThan(plain.height);
  });

  it('never takes more than four lines', () => {
    const long = layoutStoryMap({ activities: [{ id: 'a', title: 'A', steps: steps('word '.repeat(200)) }] });
    expect(long.activities[0].steps[0].h).toBe(15 + 3 + 4 * 14);
  });
});

describe('clampLines', () => {
  it('keeps short text and cuts long text with an ellipsis', () => {
    expect(clampLines('Submit', 12, 160, 500)).toEqual(['Submit']);
    const lines = clampLines('Submit the answers automatically when the network comes back after a long disconnection', 12, 160, 500);
    expect(lines).toHaveLength(2);
    expect(lines[1].endsWith('…')).toBe(true);
  });
});
