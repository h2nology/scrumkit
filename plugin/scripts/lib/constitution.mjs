// Constitution: rule management and running script checks.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { SCHEMA_VERSION, ScrumError, appendEvent, files, now, readJson, scrumDir, writeJson } from './store.mjs';

export function readConstitution(root) {
  return readJson(files.constitution(root), { schemaVersion: SCHEMA_VERSION, rules: [] });
}

export function addRule(root, { title, rule, check, script, appliesTo = [], rationale = '' }) {
  if (!title || !rule) throw new ScrumError('constitution add requires --title and --rule');
  if (!['script', 'llm'].includes(check)) throw new ScrumError('--check must be script or llm');
  if (check === 'script') {
    if (!script) throw new ScrumError('A script-check rule requires --script (path relative to scrum/governance/)');
    if (!fs.existsSync(path.join(scrumDir(root), 'governance', script))) throw new ScrumError(`Check script not found: scrum/governance/${script}`);
  }
  const c = readConstitution(root);
  const max = c.rules.reduce((m, r) => Math.max(m, Number(r.id.slice(2))), 0);
  const entry = { id: `R-${String(max + 1).padStart(3, '0')}`, title, rule, rationale, check, appliesTo, addedAt: now() };
  if (check === 'script') entry.script = script;
  c.rules.push(entry);
  writeJson(files.constitution(root), c, 'constitution');
  appendEvent(root, { type: 'constitution.added', message: `Constitution: added rule ${entry.id}: ${title}` });
  return entry;
}

export function removeRule(root, id) {
  const c = readConstitution(root);
  const before = c.rules.length;
  c.rules = c.rules.filter((r) => r.id !== id);
  if (c.rules.length === before) throw new ScrumError(`Rule not found: ${id}`);
  writeJson(files.constitution(root), c, 'constitution');
  appendEvent(root, { type: 'constitution.removed', message: `Constitution: removed rule ${id}` });
}

/** Convert a glob to a RegExp. Supports ** / * / ? / {a,b}. */
export function globToRegExp(glob) {
  let re = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '*') {
      if (glob[i + 1] === '*') {
        i++;
        if (glob[i + 1] === '/') {
          i++;
          re += '(?:.*/)?';
        } else re += '.*';
      } else re += '[^/]*';
    } else if (c === '?') re += '[^/]';
    else if (c === '{') re += '(?:';
    else if (c === '}') re += ')';
    else if (c === ',') re += '|';
    else re += c.replace(/[.+^$()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${re}$`);
}

export function ruleApplies(rule, relFile) {
  if (!rule.appliesTo?.length) return true;
  return rule.appliesTo.some((g) => globToRegExp(g).test(relFile));
}

/** Run every applicable script check on one file and return the violated rules. */
export function runScriptChecks(root, relFile) {
  const violations = [];
  for (const rule of readConstitution(root).rules) {
    if (rule.check !== 'script' || !ruleApplies(rule, relFile)) continue;
    const script = path.join(scrumDir(root), 'governance', rule.script);
    if (!fs.existsSync(script)) {
      violations.push({ rule, output: `Check script not found: scrum/governance/${rule.script}` });
      continue;
    }
    const isNode = /\.(mjs|cjs|js)$/.test(script);
    const r = spawnSync(isNode ? process.execPath : 'sh', [script, relFile], { cwd: root, encoding: 'utf8', timeout: 20000 });
    if (r.status !== 0) {
      violations.push({ rule, output: `${r.stdout ?? ''}${r.stderr ?? ''}`.trim() || (r.error ? String(r.error.message) : `exit code ${r.status}`) });
    }
  }
  return violations;
}

// ---- pending list for LLM checks (kept in .local/, not committed) ----

const pendingFile = (root) => path.join(files.localDir(root), 'constitution-pending.json');

export function readPending(root) {
  return readJson(pendingFile(root), { files: [], blocks: 0 });
}

export function addPending(root, relFile) {
  const p = readPending(root);
  if (!p.files.includes(relFile)) p.files.push(relFile);
  p.blocks = 0;
  writeJson(pendingFile(root), p);
}

export function writePending(root, p) {
  writeJson(pendingFile(root), p);
}

/** Rules that need an LLM check and their files. Deleted files are ignored. */
export function pendingLlmChecks(root) {
  const p = readPending(root);
  const rules = readConstitution(root).rules.filter((r) => r.check === 'llm');
  const existing = p.files.filter((f) => fs.existsSync(path.join(root, f)));
  const items = rules
    .map((rule) => ({ rule, files: existing.filter((f) => ruleApplies(rule, f)) }))
    .filter((x) => x.files.length);
  return { items, files: [...new Set(items.flatMap((x) => x.files))], blocks: p.blocks ?? 0 };
}

export function clearPending(root) {
  writeJson(pendingFile(root), { files: [], blocks: 0 });
}
