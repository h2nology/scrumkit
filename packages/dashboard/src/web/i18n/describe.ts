// Localizes text the server derives from scrum/ state: activity-feed events and the "next step" hint.
// The plugin library writes these in English; here they are rebuilt from their structured fields.
// Anything that cannot be rebuilt falls back to the original text.
import type { ScrumEvent, Status } from '../lib/types';
import type { Translator } from './translate';

export interface EventContext {
  approvals?: { id: string; title: string; comment?: string }[];
  backlog?: { id: string; title: string }[];
  sprints?: { number: number; goal?: string }[];
}

type Describer = (e: ScrumEvent, tr: Translator, ctx: EventContext) => string | null;

const sprintNo = (e: ScrumEvent) => (typeof e.sprint === 'number' ? e.sprint : null);

const EVENTS: Record<string, Describer> = {
  init: (_e, tr) => tr.t('events.init'),

  'approval.requested': (e, tr, ctx) => {
    const a = ctx.approvals?.find((x) => x.id === e.approval);
    return a ? tr.t('events.approvalRequested', { title: a.title }) : null;
  },
  'approval.approved': (e, tr, ctx) => {
    const a = ctx.approvals?.find((x) => x.id === e.approval);
    return a ? tr.t('events.approvalApproved', { title: a.title }) : null;
  },
  'approval.rejected': (e, tr, ctx) => {
    const a = ctx.approvals?.find((x) => x.id === e.approval);
    if (!a) return null;
    return a.comment ? tr.t('events.approvalRejectedComment', { title: a.title, comment: a.comment }) : tr.t('events.approvalRejected', { title: a.title });
  },

  'backlog.added': (e, tr, ctx) => {
    if (!e.story) return null;
    const title = ctx.backlog?.find((i) => i.id === e.story)?.title;
    return title ? tr.t('events.backlogAddedTitle', { story: e.story, title }) : tr.t('events.backlogAdded', { story: e.story });
  },
  'backlog.reordered': (_e, tr) => tr.t('events.backlogReordered'),

  'story.status': (e, tr) => {
    // The event carries only the Story; the transition is in the message: "US-001 ready → planned"
    const m = /^\S+ (\w+) (?:→|->) (\w+)$/.exec(e.message ?? '');
    if (!e.story || !m) return null;
    return tr.t('events.storyStatus', { story: e.story, from: tr.tx('storyStatus', m[1]), to: tr.tx('storyStatus', m[2]) });
  },
  'story.step': (e, tr) => (e.story && e.step ? tr.t('events.storyStep', { story: e.story, step: tr.tx('storyStep', e.step) }) : null),
  'story.reopened': (e, tr) => (e.story ? tr.t('events.storyReopened', { story: e.story }) : null),

  'sprint.created': (e, tr, ctx) => {
    const n = sprintNo(e);
    if (n === null) return null;
    const goal = ctx.sprints?.find((s) => s.number === n)?.goal;
    return goal ? tr.t('events.sprintCreatedGoal', { n, goal }) : tr.t('events.sprintCreated', { n });
  },
  'sprint.step': (e, tr) => {
    const n = sprintNo(e);
    return n !== null && e.step ? tr.t('events.sprintStep', { n, step: tr.tx('sprintStep', e.step) }) : null;
  },
  'sprint.closed': (e, tr) => {
    const n = sprintNo(e);
    if (n === null) return null;
    // "Sprint 1 closed. Velocity: 8; returned to the Backlog: US-003, US-004"
    const m = /Velocity: ([\d.]+)(?:; returned to the Backlog: (.+))?$/.exec(e.message ?? '');
    if (!m) return tr.t('events.sprintClosed', { n });
    const velocity = tr.num(Number(m[1]), 1);
    return m[2] ? tr.t('events.sprintClosedCarried', { n, velocity, stories: m[2] }) : tr.t('events.sprintClosedVelocity', { n, velocity });
  },
  'sprint.aborted': (e, tr) => {
    const n = sprintNo(e);
    return n !== null ? tr.t('events.sprintAborted', { n }) : null;
  },
  'sprint.story-added': (e, tr) => {
    const n = sprintNo(e);
    return n !== null && e.story ? tr.t('events.sprintStoryAdded', { n, story: e.story }) : null;
  },

  'sprint0.step': (e, tr) =>
    e.step && e.status ? tr.t('events.sprint0Step', { step: tr.tx('sprint0Step', e.step), status: tr.tx('stepStatus', e.status) }) : null,

  'sprint0.task': (e, tr) =>
    e.step && e.task && e.status
      ? tr.t('events.sprint0Task', { step: tr.tx('sprint0Step', e.step), task: tr.tx('sprint0Task', e.task), status: tr.tx('stepStatus', e.status) })
      : null,

  'constitution.added': (e, tr) => {
    // "Constitution: added rule C-001: No console.log"
    const m = /added rule (\S+?)(?:: (.+))?$/.exec(e.message ?? '');
    if (!m) return null;
    return m[2] ? tr.t('events.constitutionAddedTitle', { rule: m[1], title: m[2] }) : tr.t('events.constitutionAdded', { rule: m[1] });
  },
  'constitution.removed': (e, tr) => {
    const m = /removed rule (\S+)$/.exec(e.message ?? '');
    return m ? tr.t('events.constitutionRemoved', { rule: m[1] }) : null;
  },
  'constitution.checked': (_e, tr) => tr.t('events.constitutionChecked'),
};

/**
 * The text of one activity-feed entry. Known event types are rendered from localized templates;
 * free-text events (note, design, cloud, story…) and unknown types show the message as written.
 */
export function describeEvent(e: ScrumEvent, tr: Translator, ctx: EventContext = {}): string {
  const describe = e.type && Object.prototype.hasOwnProperty.call(EVENTS, e.type) ? EVENTS[e.type] : null;
  return describe?.(e, tr, ctx) ?? e.message ?? e.type ?? '';
}

/** The "next step" hint, rebuilt from `status.next` instead of printing its English `reason`. */
export function describeNext(status: Status | null | undefined, tr: Translator): string {
  const next = status?.next;
  if (!next) return tr.t('overview.nextNone');
  const fallback = next.reason ?? tr.t('overview.nextNone');
  if (next.waiting?.length) return tr.t('next.waiting', { count: next.waiting.length });
  if (next.skill === 'init') return tr.t('next.notInitialized');

  const b = status?.backlog;
  if (status?.phase === 'sprint0') {
    if (next.skill === 'sprint0' && next.step && next.task) {
      return tr.t('next.sprint0Task', { step: tr.tx('sprint0Step', next.step), task: tr.tx('sprint0Task', next.task) });
    }
    if (next.skill === 'sprint0' && next.step) return tr.t('next.sprint0Step', { step: tr.tx('sprint0Step', next.step) });
    if (next.skill === 'refinement') return tr.t('next.sprint0Done');
    return fallback;
  }
  if (status?.phase === 'refinement') {
    if (next.skill === 'refinement' && b) return tr.t('next.noneReady', { count: b.draft });
    if (next.skill === 'sprint-planning' && b) {
      return next.alternative === 'refinement' ? tr.t('next.readyToPlanOrRefine', { count: b.ready, draft: b.draft }) : tr.t('next.readyToPlan', { count: b.ready });
    }
    if (next.skill === 'product-goal') return tr.t('next.backlogEmpty');
    return fallback;
  }
  if (status?.phase === 'sprint' && status.sprint?.step) {
    const s = status.sprint;
    const n = s.number;
    const step = tr.tx('sprintStep', s.step);
    if (s.step === 'implement' && s.story) {
      return s.storyStep
        ? tr.t('next.sprintStoryStep', { n, step, story: s.story, storyStep: tr.tx('storyStep', s.storyStep) })
        : tr.t('next.sprintStory', { n, step, story: s.story });
    }
    return tr.t('next.sprintStep', { n, step });
  }
  return fallback;
}
