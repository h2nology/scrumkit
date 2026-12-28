// Product Backlog. Metadata lives in backlog.json; the Story text lives in stories/US-xxx.md.
import fs from 'node:fs';
import { SCHEMA_VERSION, ScrumError, appendEvent, files, now, readJson, writeFileAtomic, writeJson } from './store.mjs';

export const STORY_STATUSES = ['draft', 'ready', 'planned', 'in_progress', 'done'];
/** Every step a Story can go through during implementation, in order. */
export const STORY_STEPS = ['mockup', 'design', 'iac', 'tdd', 'work', 'code-review', 'ui-review', 'acceptance'];
/** Steps that do the work of a Story; it needs at least one of them. */
const WORK_STEPS = ['mockup', 'design', 'iac', 'tdd', 'work'];
/**
 * What a Story changes. The rules a Story must follow come from this, not from its type:
 * behavior = functional behavior a user can perceive, logic = logic in the code, code = anything in the
 * repository that is built, run or deployed, ui = how pages look, db / api = the DB schema or the API
 * definition, cloud = cloud resources. A Story that changes none of them (a study, a document) lists none.
 */
export const STORY_CHANGES = ['behavior', 'logic', 'code', 'ui', 'db', 'api', 'cloud'];
/** A change that always comes with others: new behavior is new logic, and all of them but code are code. */
const IMPLIED_CHANGES = { behavior: ['logic', 'code'], logic: ['code'], ui: ['code'], db: ['code'], api: ['code'], cloud: ['code'] };
/** The steps a change makes mandatory. */
const STEPS_FOR_CHANGE = { behavior: ['tdd'], logic: ['tdd'], code: ['code-review'], ui: ['ui-review'], db: ['design'], api: ['design'], cloud: ['iac'] };
/** A Story from before `changes` existed is a feature: it follows the rules of that time. */
const LEGACY_CHANGES = ['behavior', 'logic', 'code'];

/**
 * Starting points for common kinds of work. A type only fills in `changes` and `steps`, which can then be
 * edited freely; it carries no rules of its own, and a Story may have a type that is not listed here.
 */
export const STORY_TEMPLATES = {
  feature: { description: 'New or changed functionality a user can perceive', changes: ['behavior'], steps: ['tdd'], criteria: 'Gherkin scenarios' },
  bugfix: { description: 'Behavior that differs from what was accepted', changes: ['logic'], steps: ['tdd'], criteria: 'Checklist: the defect no longer occurs, with a test that reproduces it. Add behavior and a Gherkin scenario when no scenario describes the correct behavior yet' },
  style: { description: 'How pages look, with no change in what they do', changes: ['ui'], steps: ['work'], criteria: 'Checklist of what must look how, on which pages and screen sizes' },
  improvement: { description: 'Refactoring, performance or other optimization with the same behavior', changes: ['logic'], steps: ['tdd'], criteria: 'Checklist with a measurable target; every existing test still passes' },
  spike: { description: 'A time-boxed study that answers a question; its code is thrown away', changes: [], steps: ['work'], criteria: 'Checklist: the question is answered, and the conclusion is written down (an ADR or a note)' },
  infrastructure: { description: 'Cloud resources, pipelines or environments', changes: ['cloud'], steps: ['iac'], criteria: 'Checklist of what must exist and work in which environment' },
  other: { description: 'Anything else, such as a document or a decision', changes: [], steps: ['work'], criteria: 'Checklist of the deliverables' },
};
/** Steps that only apply to a Story that involves pages. */
const UI_STEPS = ['mockup', 'ui-review'];

export function readBacklog(root) {
  return readJson(files.backlog(root), { schemaVersion: SCHEMA_VERSION, items: [] });
}

function save(root, backlog) {
  writeJson(files.backlog(root), backlog, 'backlog');
}

export function getStory(root, id) {
  const item = readBacklog(root).items.find((i) => i.id === id);
  if (!item) throw new ScrumError(`Story not found: ${id}`);
  return item;
}

function nextId(backlog) {
  const max = backlog.items.reduce((m, i) => Math.max(m, Number(i.id.slice(3))), 0);
  return `US-${String(max + 1).padStart(3, '0')}`;
}

export function addStory(root, { title, summary = '', persona = null, activity = null, release = 'mvp' }) {
  if (!title) throw new ScrumError('backlog add requires --title');
  const backlog = readBacklog(root);
  const item = {
    id: nextId(backlog),
    title,
    summary,
    status: 'draft',
    points: null,
    sprint: null,
    persona,
    activity,
    release,
    type: null,
    changes: null,
    hasUi: null,
    pages: [],
    dependsOn: [],
    nfr: [],
    steps: null,
    step: null,
    createdAt: now(),
    updatedAt: now(),
  };
  backlog.items.push(item);
  save(root, backlog);
  const storyFile = files.story(root, item.id);
  if (!fs.existsSync(storyFile)) {
    writeFileAtomic(storyFile, `# ${item.id} ${title}\n\n${summary}\n`);
  }
  appendEvent(root, { type: 'backlog.added', story: item.id, message: `Added to the Backlog: ${item.id} ${title}` });
  return item;
}

const LIST_FIELDS = new Set(['pages', 'dependsOn', 'nfr', 'steps']);
const NUMBER_FIELDS = new Set(['points', 'sprint']);
const BOOL_FIELDS = new Set(['hasUi']);
const EDITABLE = new Set([
  'title', 'summary', 'status', 'points', 'sprint', 'persona', 'activity', 'release', 'hasUi', 'pages', 'dependsOn', 'nfr', 'steps', 'step', 'type', 'changes',
]);

/** Convert a command-line string to the type of the field. */
export function coerceField(key, raw) {
  if (!EDITABLE.has(key)) throw new ScrumError(`Field cannot be changed: ${key}`);
  if (key === 'changes') {
    // Not stated yet (null) is different from "changes none of these" (none)
    if (raw === 'null' || raw === '') return null;
    return raw === 'none' ? [] : normalizeChanges(raw.split(',').map((s) => s.trim()).filter(Boolean));
  }
  if (key === 'steps' && (raw === 'null' || raw === '')) return null;
  if (raw === 'null' || raw === '') return LIST_FIELDS.has(key) ? [] : null;
  if (key === 'type' && !/^[a-z][a-z0-9-]*$/.test(raw)) throw new ScrumError(`type must be a short name in lower case, such as ${Object.keys(STORY_TEMPLATES).join(' / ')}: ${raw}`);
  if (LIST_FIELDS.has(key)) return raw.split(',').map((s) => s.trim()).filter(Boolean);
  if (NUMBER_FIELDS.has(key)) {
    const n = Number(raw);
    if (Number.isNaN(n)) throw new ScrumError(`${key} must be a number: ${raw}`);
    return n;
  }
  if (BOOL_FIELDS.has(key)) return raw === 'true';
  return raw;
}

/**
 * Gherkin files use the English keywords (Feature, Scenario, Given, When, Then...) whatever the project
 * language; the text after the keywords can be in any language. Returns what breaks that rule.
 */
export function gherkinKeywordProblems(source) {
  const problems = [];
  const lines = source.split(/\r?\n/);
  const lang = lines.map((l) => /^\s*#\s*language\s*:\s*(\S+)/.exec(l)).find(Boolean);
  if (lang && lang[1] !== 'en') problems.push(`"# language: ${lang[1]}" switches the keywords to another language; remove it and use the English keywords`);
  const first = lines.find((l) => l.trim() && !/^\s*[#@]/.test(l));
  if (first && !/^\s*Feature\s*:/.test(first)) problems.push(`the first line must start with "Feature:", not "${first.trim()}"`);
  lines.forEach((l, i) => {
    // A non-English block keyword, such as a Chinese or Japanese "Scenario:"
    if (/^\s*[^\x00-\x7F][^:\uff1a\s]{0,10}\s*[:\uff1a]/.test(l)) problems.push(`line ${i + 1} uses a non-English keyword: "${l.trim()}"`);
  });
  return problems;
}

/** What a Story changes, in the canonical order, with the changes that always come along. */
export function normalizeChanges(changes) {
  const unknown = changes.filter((c) => !STORY_CHANGES.includes(c));
  if (unknown.length) throw new ScrumError(`Unknown change: ${unknown.join(', ')} (changes must be among: ${STORY_CHANGES.join(' / ')}, or none)`);
  const all = new Set(changes.flatMap((c) => [c, ...(IMPLIED_CHANGES[c] ?? [])]));
  return STORY_CHANGES.filter((c) => all.has(c));
}

/** The acceptance criteria of a Story are Gherkin when it changes behavior a user can perceive, otherwise a checklist in its text. */
export function needsGherkin(item) {
  return (item.changes ?? LEGACY_CHANGES).includes('behavior');
}

/** A checklist item (`- [ ] ...`) in the Story text. */
export function hasChecklist(text) {
  return /^\s*[-*] \[[ xX]\] \S/m.test(text ?? '');
}

/** The steps that what the Story changes makes mandatory. Every Story ends with its acceptance. */
export function requiredSteps(changes) {
  return [...new Set([...(changes ?? LEGACY_CHANGES).flatMap((c) => STEPS_FOR_CHANGE[c]), 'acceptance'])];
}

/**
 * The steps a Story goes through, in the canonical order: the ones chosen for it, together with the
 * ones that what it changes makes mandatory.
 */
export function normalizeSteps(steps, changes) {
  const unknown = steps.filter((s) => !STORY_STEPS.includes(s));
  if (unknown.length) throw new ScrumError(`Unknown step: ${unknown.join(', ')} (steps must be among: ${STORY_STEPS.join(' / ')})`);
  const chosen = new Set([...steps, ...requiredSteps(changes)]);
  return STORY_STEPS.filter((s) => chosen.has(s));
}

/** The steps a Story goes through: its own plan, or every step that can apply when it has none yet. */
export function plannedSteps(item) {
  // A plan made before acceptance became a step of each Story still ends with it.
  if (item.steps?.length || item.changes) return normalizeSteps(item.steps ?? [], item.changes);
  return STORY_STEPS.filter((s) => s !== 'work' && !(item.hasUi === false && UI_STEPS.includes(s)));
}

export function updateStory(root, id, changes) {
  const backlog = readBacklog(root);
  const item = backlog.items.find((i) => i.id === id);
  if (!item) throw new ScrumError(`Story not found: ${id}`);
  const before = item.status;
  changes = { ...changes };
  // The planned points of a Sprint were approved and its Velocity is counted from the same numbers
  if (changes.points !== undefined && changes.points !== item.points && !['draft', 'ready'].includes(before)) {
    throw new ScrumError(`${id} has status ${before}; the points of a Story can be changed only before it is in a Sprint`);
  }
  // A type is a starting point: it fills in what the Story changes and its steps, unless they are given too
  const template = changes.type ? STORY_TEMPLATES[changes.type] : null;
  if (template) {
    if (changes.changes === undefined) changes.changes = normalizeChanges(template.changes);
    if (changes.steps === undefined) changes.steps = template.steps;
  }
  {
    const merged = { ...item, ...changes };
    // A change to how pages look means the Story involves pages
    if (merged.changes?.includes('ui')) {
      if (changes.hasUi === false) {
        throw new ScrumError(`${id} changes how pages look (changes: ui), so it cannot have hasUi=false`);
      }
      changes.hasUi = merged.hasUi = true;
    }
    // The steps follow what the Story changes: the mandatory ones are added
    if (merged.steps && (changes.steps !== undefined || changes.changes !== undefined)) changes.steps = merged.steps = normalizeSteps(merged.steps, merged.changes);
    const uiSteps = (merged.steps ?? []).filter((s) => UI_STEPS.includes(s));
    if (merged.hasUi === false && uiSteps.length) {
      throw new ScrumError(`${id} does not involve pages (hasUi=false), so it cannot have the steps: ${uiSteps.join(', ')}`);
    }
  }
  if (changes.status === 'ready') {
    // The machine-checkable part of the Definition of Ready
    const merged = { ...item, ...changes };
    const missing = [];
    if (merged.points === null || merged.points === undefined) missing.push('not estimated yet (points)');
    if (!merged.changes) missing.push(`not stated what it changes (changes: ${STORY_CHANGES.join(', ')}, or none)`);
    const feature = files.feature(root, id);
    if (fs.existsSync(feature)) for (const p of gherkinKeywordProblems(fs.readFileSync(feature, 'utf8'))) missing.push(`Gherkin: ${p}`);
    else if (needsGherkin(merged)) missing.push(`no Gherkin yet (scrum/backlog/features/${id}.feature)${merged.changes ? '; a Story that changes behavior a user can perceive needs it' : ''}`);
    if (!needsGherkin(merged) && !fs.existsSync(feature)) {
      const story = files.story(root, id);
      if (!hasChecklist(fs.existsSync(story) ? fs.readFileSync(story, 'utf8') : '')) missing.push(`no acceptance criteria yet: without Gherkin, write them as a checklist ("- [ ] ...") in scrum/backlog/stories/${id}.md`);
    }
    if (merged.hasUi === null || merged.hasUi === undefined) missing.push('not stated whether it involves pages (hasUi)');
    if (merged.hasUi === true && !merged.pages?.length) missing.push('involves pages but none are listed (pages)');
    if (!merged.steps?.length) missing.push('the implementation steps are not decided yet (steps)');
    else if (!merged.steps.some((s) => WORK_STEPS.includes(s))) missing.push(`no step does the work: add at least one of ${WORK_STEPS.join(', ')}`);
    if (missing.length) throw new ScrumError(`${id} does not meet the Definition of Ready yet:\n  - ${missing.join('\n  - ')}`);
  }
  Object.assign(item, changes, { updatedAt: now() });
  save(root, backlog);
  if (changes.status && changes.status !== before) {
    appendEvent(root, { type: 'story.status', story: id, message: `${id} ${before} → ${changes.status}` });
  }
  return item;
}

/** Change the priority order. The listed ids move to the front; the rest keep their relative order. */
export function reorderBacklog(root, ids) {
  const backlog = readBacklog(root);
  const byId = new Map(backlog.items.map((i) => [i.id, i]));
  for (const id of ids) if (!byId.has(id)) throw new ScrumError(`Story not found: ${id}`);
  const head = [...new Set(ids)].map((id) => byId.get(id));
  const tail = backlog.items.filter((i) => !ids.includes(i.id));
  backlog.items = [...head, ...tail];
  save(root, backlog);
  appendEvent(root, { type: 'backlog.reordered', message: 'Reordered the Backlog' });
  return backlog.items;
}
