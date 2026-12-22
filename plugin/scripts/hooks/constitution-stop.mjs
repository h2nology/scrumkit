// Stop: while files still await the constitution LLM check, do not let the agent stop; require the constitution-checker first.
import { block, finish, isMain, readHookInput } from '../lib/hookio.mjs';
import { withLanguage } from '../lib/language.mjs';
import { pendingLlmChecks, readPending, writePending } from '../lib/constitution.mjs';
import { findProjectRoot, isInitialized } from '../lib/store.mjs';

const MAX_BLOCKS = 3;

export function evaluate(input) {
  const root = findProjectRoot(input.cwd || process.cwd());
  if (!isInitialized(root)) return null;
  const pending = pendingLlmChecks(root);
  if (!pending.items.length) return null;

  // Avoid an endless loop: after several blocks with no progress, let it through and tell the user
  const p = readPending(root);
  if ((p.blocks ?? 0) >= MAX_BLOCKS) {
    return { systemMessage: `[Constitution check] ${pending.files.length} file(s) have not passed the LLM check yet (reminded ${MAX_BLOCKS} times). Run scrum constitution pending to see them.` };
  }
  writePending(root, { ...p, blocks: (p.blocks ?? 0) + 1 });

  const lines = pending.items.map((x) => `  - ${x.rule.id} ${x.rule.title}: ${x.rule.rule}\n      files: ${x.files.join(', ')}`);
  return block(withLanguage(
    root,
    `[Constitution check] These files were modified and have not had the constitution LLM check yet:\n${lines.join('\n')}\n` +
      'Use the Agent tool to start the scrumkit:constitution-checker subagent and hand it the rules and files above. ' +
      'If it reports violations, fix them and check again; once everything passes, run `scrum constitution checked`.',
  ));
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
