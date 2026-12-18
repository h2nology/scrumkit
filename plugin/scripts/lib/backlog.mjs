// Product Backlog. Metadata lives in backlog.json; the Story text lives in stories/US-xxx.md.
import fs from 'node:fs';
import { SCHEMA_VERSION, ScrumError, appendEvent, files, now, readJson, writeFileAtomic, writeJson } from './store.mjs';

export const STORY_STATUSES = ['draft', 'ready', 'planned', 'in_progress', 'done'];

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
  'title', 'summary', 'status', 'points', 'sprint', 'persona', 'activity', 'release', 'hasUi', 'pages', 'dependsOn', 'nfr', 'step',
]);

/** Convert a command-line string to the type of the field. */
export function coerceField(key, raw) {
  if (!EDITABLE.has(key)) throw new ScrumError(`Field cannot be changed: ${key}`);
  if (raw === 'null' || raw === '') return LIST_FIELDS.has(key) ? [] : null;
  if (LIST_FIELDS.has(key)) return raw.split(',').map((s) => s.trim()).filter(Boolean);
  if (NUMBER_FIELDS.has(key)) {
    const n = Number(raw);
    if (Number.isNaN(n)) throw new ScrumError(`${key} must be a number: ${raw}`);
    return n;
  }
  if (BOOL_FIELDS.has(key)) return raw === 'true';
  return raw;
}

export function updateStory(root, id, changes) {
  const backlog = readBacklog(root);
  const item = backlog.items.find((i) => i.id === id);
  if (!item) throw new ScrumError(`Story not found: ${id}`);
  const before = item.status;
  if (changes.status === 'ready') {
    // The machine-checkable part of the Definition of Ready
    const merged = { ...item, ...changes };
    const missing = [];
    if (merged.points === null || merged.points === undefined) missing.push('not estimated yet (points)');
    if (!fs.existsSync(files.feature(root, id))) missing.push(`no Gherkin yet (scrum/backlog/features/${id}.feature)`);
    if (merged.hasUi === null || merged.hasUi === undefined) missing.push('not stated whether it involves pages (hasUi)');
    if (merged.hasUi === true && !merged.pages?.length) missing.push('involves pages but none are listed (pages)');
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
