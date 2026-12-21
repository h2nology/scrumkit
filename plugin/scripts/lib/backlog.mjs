// Product Backlog. Metadata lives in backlog.json; the Story text lives in stories/US-xxx.md.
import fs from 'node:fs';
import { SCHEMA_VERSION, ScrumError, appendEvent, files, now, readJson, writeFileAtomic, writeJson } from './store.mjs';

export const STORY_STATUSES = ['draft', 'ready', 'planned', 'in_progress', 'done'];
/** Every step a Story can go through during implementation, in order. */
export const STORY_STEPS = ['mockup', 'design', 'iac', 'tdd', 'code-review', 'ui-review', 'acceptance'];
/** Steps every Story goes through, whatever it is. */
const REQUIRED_STEPS = ['tdd', 'code-review', 'acceptance'];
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

const LIST_FIELDS = new Set(['pages', 'dependsOn', 'nfr']);
const NUMBER_FIELDS = new Set(['points', 'sprint']);
const BOOL_FIELDS = new Set(['hasUi']);
const EDITABLE = new Set([
  'title', 'summary', 'status', 'points', 'sprint', 'persona', 'activity', 'release', 'hasUi', 'pages', 'dependsOn', 'nfr', 'steps', 'step',
]);

/** Convert a command-line string to the type of the field. */
export function coerceField(key, raw) {
  if (!EDITABLE.has(key)) throw new ScrumError(`Field cannot be changed: ${key}`);
  if (raw === 'null' || raw === '') return LIST_FIELDS.has(key) ? [] : null;
  if (key === 'steps') return normalizeSteps(raw.split(',').map((s) => s.trim()).filter(Boolean));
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

/**
 * The steps a Story goes through, in the canonical order. tdd, code-review and acceptance are always
 * included; the others (mockup, design, iac, ui-review) are chosen per Story.
 */
export function normalizeSteps(steps) {
  const unknown = steps.filter((s) => !STORY_STEPS.includes(s));
  if (unknown.length) throw new ScrumError(`Unknown step: ${unknown.join(', ')} (steps must be among: ${STORY_STEPS.join(' / ')})`);
  const chosen = new Set([...steps, ...REQUIRED_STEPS]);
  return STORY_STEPS.filter((s) => chosen.has(s));
}

/** The steps a Story goes through: its own plan, or every step that can apply when it has none yet. */
export function plannedSteps(item) {
  // A plan made before acceptance became a step of each Story still ends with it.
  if (item.steps?.length) return normalizeSteps(item.steps);
  return STORY_STEPS.filter((s) => !(item.hasUi === false && UI_STEPS.includes(s)));
}

export function updateStory(root, id, changes) {
  const backlog = readBacklog(root);
  const item = backlog.items.find((i) => i.id === id);
  if (!item) throw new ScrumError(`Story not found: ${id}`);
  const before = item.status;
  {
    const merged = { ...item, ...changes };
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
    const feature = files.feature(root, id);
    if (!fs.existsSync(feature)) missing.push(`no Gherkin yet (scrum/backlog/features/${id}.feature)`);
    else for (const p of gherkinKeywordProblems(fs.readFileSync(feature, 'utf8'))) missing.push(`Gherkin: ${p}`);
    if (merged.hasUi === null || merged.hasUi === undefined) missing.push('not stated whether it involves pages (hasUi)');
    if (merged.hasUi === true && !merged.pages?.length) missing.push('involves pages but none are listed (pages)');
    if (!merged.steps?.length) missing.push('the implementation steps are not decided yet (steps)');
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
