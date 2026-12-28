// Constitution: rule management and running script checks.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { SCHEMA_VERSION, ScrumError, appendEvent, branchChain, files, now, readJson, scrumDir, writeJson } from './store.mjs';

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

// ---- changed files, found with git ----
// The Write|Edit hook sees only the files written with those tools. Files written any other way (a shell command,
// a formatter, git mv) are found by comparing the working tree with git, whether they are committed or not.

function git(root, args) {
  const r = spawnSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env: { ...process.env, GIT_OPTIONAL_LOCKS: '0' } });
  return r.status === 0 ? r.stdout : null;
}

const commitOf = (root, ref) => git(root, ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`])?.trim() || null;
const paths = (out) => (out ?? '').split('\0').filter(Boolean);
const isChecked = (rel) => !rel.startsWith('scrum/') && !rel.startsWith('.git/');

/** Hash of a file's current content; null when it is not a readable regular file. */
function hashFile(root, rel) {
  try {
    const abs = path.join(root, rel);
    return fs.statSync(abs).isFile() ? createHash('sha256').update(fs.readFileSync(abs)).digest('hex') : null;
  } catch {
    return null;
  }
}

/**
 * Files changed on this branch since it left the environment branches, or since the last Stop at which everything
 * had passed (this covers work already merged into an environment branch), plus uncommitted and untracked files.
 * Empty outside a git repository.
 */
export function changedFiles(root) {
  const found = new Set(paths(git(root, ['ls-files', '--others', '--exclude-standard', '-z'])));
  if (!commitOf(root, 'HEAD')) {
    for (const f of paths(git(root, ['ls-files', '-z']))) found.add(f);
  } else {
    const refs = branchChain(readJson(files.config(root), {})).flatMap((b) => [`refs/heads/${b.name}`, `refs/remotes/origin/${b.name}`]).filter((r) => commitOf(root, r));
    const { commit } = readPending(root);
    const bases = new Set([
      refs.length ? git(root, ['merge-base', 'HEAD', ...refs])?.trim() : null,
      commit ? git(root, ['merge-base', 'HEAD', commit])?.trim() : null,
    ].filter(Boolean));
    if (!bases.size) bases.add('HEAD');
    for (const base of bases) {
      for (const f of paths(git(root, ['diff', '--name-only', '--no-renames', '--relative', '--diff-filter=d', '-z', base, '--']))) found.add(f);
    }
  }
  return [...found].filter(isChecked).sort();
}

// ---- state of the checks (kept in .local/, not committed) ----
// files:   written with Write|Edit and waiting for the LLM check
// llm:     path -> hash of the content that passed the LLM check
// scripts: path -> hash of the content that passed the script checks at Stop
// commit:  HEAD at the last Stop at which everything had passed

const pendingFile = (root) => path.join(files.localDir(root), 'constitution-pending.json');

export function readPending(root) {
  return { files: [], blocks: 0, llm: {}, scripts: {}, commit: null, ...readJson(pendingFile(root), {}) };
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

function llmItems(root, list) {
  const items = readConstitution(root).rules
    .filter((r) => r.check === 'llm')
    .map((rule) => ({ rule, files: list.filter((f) => ruleApplies(rule, f)) }))
    .filter((x) => x.files.length);
  return { items, files: [...new Set(items.flatMap((x) => x.files))] };
}

/** Rules that need an LLM check and their files. Deleted files are ignored. */
export function pendingLlmChecks(root, changed = changedFiles(root)) {
  const p = readPending(root);
  const waiting = new Set(p.files.filter((f) => fs.existsSync(path.join(root, f))));
  for (const f of changed) {
    const hash = hashFile(root, f);
    if (hash && p.llm[f] !== hash) waiting.add(f);
  }
  return { ...llmItems(root, [...waiting]), blocks: p.blocks };
}

/**
 * Run the script checks on the changed files whose current content has not passed them yet.
 * Stops at the time budget; the files it did not get to are returned as `unfinished`.
 */
export function checkChangedScripts(root, changed, budgetMs = 60000) {
  const rules = readConstitution(root).rules.filter((r) => r.check === 'script');
  const p = readPending(root);
  const deadline = Date.now() + budgetMs;
  const violations = [];
  const unfinished = [];
  let passed = false;
  for (const file of changed) {
    if (!rules.some((r) => ruleApplies(r, file))) continue;
    const hash = hashFile(root, file);
    if (!hash || p.scripts[file] === hash) continue;
    if (Date.now() >= deadline) {
      unfinished.push(file);
      continue;
    }
    const found = runScriptChecks(root, file);
    violations.push(...found.map((v) => ({ ...v, file })));
    if (!found.length) {
      p.scripts[file] = hash;
      passed = true;
    }
  }
  if (passed) writePending(root, p);
  return { violations, unfinished };
}

/** Everything has passed: later changes are looked for from this commit on. */
export function markClean(root) {
  const p = readPending(root);
  const commit = commitOf(root, 'HEAD');
  if (commit !== p.commit || p.blocks) writePending(root, { ...p, commit, blocks: 0 });
}

/** The first session of a project: remember where the work starts. */
export function startTracking(root) {
  if (!readPending(root).commit) {
    const commit = commitOf(root, 'HEAD');
    if (commit) writePending(root, { ...readPending(root), commit });
  }
}

/** Identifies the content of a set of files, to tell whether anything changed between two blocks. */
export function contentKey(root, list) {
  return createHash('sha256').update([...new Set(list)].sort().map((f) => `${f}\0${hashFile(root, f)}`).join('\n')).digest('hex');
}

/** Files changed between two commits that still exist. */
function filesBetween(root, base, head) {
  const [from, to] = [base, head].map((ref) => {
    const commit = typeof ref === 'string' && !ref.startsWith('-') ? commitOf(root, ref) : null;
    if (!commit) throw new ScrumError(`Commit not found: ${ref}`);
    return commit;
  });
  const out = git(root, ['diff', '--name-only', '--no-renames', '--relative', '--diff-filter=d', '-z', from, to, '--']);
  if (out === null) throw new ScrumError(`git diff failed: ${base} ${head}`);
  return paths(out).filter((f) => isChecked(f) && hashFile(root, f));
}

/** Check the files changed between two commits, as they are now: script violations, and the LLM rules whose files have not passed. */
export function scanRange(root, base, head = 'HEAD') {
  const list = filesBetween(root, base, head);
  const p = readPending(root);
  return {
    files: list,
    violations: list.flatMap((file) => runScriptChecks(root, file).map((v) => ({ id: v.rule.id, title: v.rule.title, file, output: v.output }))),
    unchecked: llmItems(root, list.filter((f) => p.files.includes(f) || p.llm[f] !== hashFile(root, f))).items,
  };
}

/** The LLM check passed: remember the content of the pending files, and of the files in the range when one is given. */
export function markLlmChecked(root, base, head = 'HEAD') {
  const list = [...pendingLlmChecks(root).files, ...(base ? llmItems(root, filesBetween(root, base, head)).files : [])];
  const p = readPending(root);
  for (const f of list) p.llm[f] = hashFile(root, f);
  writePending(root, { ...p, files: [], blocks: 0 });
}
