// Stop: check every file changed since the last pass, however it was written (git finds the ones the Write|Edit hook
// did not see). Script-check rules run here; while files await the LLM check, require the constitution-checker first.
import { block, finish, isMain, readHookInput } from '../lib/hookio.mjs';
import { withLanguage } from '../lib/language.mjs';
import { changedFiles, checkChangedScripts, contentKey, markClean, pendingLlmChecks, readConstitution, readPending, writePending } from '../lib/constitution.mjs';
import { findProjectRoot, isInitialized } from '../lib/store.mjs';

const MAX_BLOCKS = 3;

export function evaluate(input) {
  const root = findProjectRoot(input.cwd || process.cwd());
  if (!isInitialized(root)) return null;
  if (!readConstitution(root).rules.length) {
    markClean(root);
    return null;
  }
  const changed = changedFiles(root);
  const { violations, unfinished } = checkChangedScripts(root, changed);
  const pending = pendingLlmChecks(root, changed);
  const open = [...new Set([...violations.map((v) => v.file), ...unfinished, ...pending.files])];
  if (!open.length) {
    markClean(root);
    return null;
  }

  // Avoid an endless loop: after several blocks with no progress, let it through and tell the user
  const p = readPending(root);
  const key = contentKey(root, open);
  const blocks = p.blockedOn === key ? p.blocks : 0;
  if (blocks >= MAX_BLOCKS) {
    const parts = [];
    if (violations.length) parts.push(`${new Set(violations.map((v) => v.file)).size} file(s) violate script-check rules`);
    if (unfinished.length) parts.push(`${unfinished.length} file(s) have not had the script checks yet`);
    if (pending.files.length) parts.push(`${pending.files.length} file(s) have not passed the LLM check yet`);
    return { systemMessage: `[Constitution check] ${parts.join('; ')} (reminded ${MAX_BLOCKS} times). Run scrum constitution pending to see the files awaiting the LLM check.` };
  }
  writePending(root, { ...p, blocks: blocks + 1, blockedOn: key });

  const parts = [];
  if (violations.length) {
    const lines = violations.map((v) => `  - ${v.file}: ${v.rule.id} ${v.rule.title}: ${v.rule.rule}${v.output ? `\n      ${v.output.split('\n').join('\n      ')}` : ''}`);
    parts.push(`These files violate the following constitution rules. Fix them before finishing:\n${lines.join('\n')}`);
  }
  if (unfinished.length) parts.push(`The script checks ran out of time with ${unfinished.length} changed file(s) left; they continue the next time you finish.`);
  if (pending.items.length) {
    const lines = pending.items.map((x) => `  - ${x.rule.id} ${x.rule.title}: ${x.rule.rule}\n      files: ${x.files.join(', ')}`);
    parts.push(
      `These files were modified and have not had the constitution LLM check yet:\n${lines.join('\n')}\n` +
        'Use the Agent tool to start the scrumkit:constitution-checker subagent and hand it the rules and files above. ' +
        'If it reports violations, fix them and check again; once everything passes, run `scrum constitution checked`.',
    );
  }
  return block(withLanguage(root, `[Constitution check] ${parts.join('\n\n')}`));
}

if (isMain(import.meta.url)) {
  let output = null;
  try {
    output = evaluate(readHookInput());
  } catch {
    output = null;
  }
  finish(output);
}
