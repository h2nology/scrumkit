// UserPromptSubmit: a fallback for decisions made on the dashboard that the agent has not read yet
// (the background `scrum approval wait` was not running, for example because the session was restarted),
// and a reminder of the project language on every turn, so long English context does not pull replies into English.
import { unacknowledgedDecisions } from '../lib/approvals.mjs';
import { finish, isMain, readHookInput } from '../lib/hookio.mjs';
import { languageDirective } from '../lib/language.mjs';
import { findProjectRoot, isInitialized } from '../lib/store.mjs';

export function decisionsNotice(root) {
  const decided = unacknowledgedDecisions(root);
  if (!decided.length) return null;
  const lines = decided.map((a) => `- ${a.id} (${a.type}) ${a.title}: ${a.status}${a.choice ? `, choice ${a.choice}` : ''}${a.comment ? `, comment: ${a.comment}` : ''}`);
  return `The user decided these approvals on the dashboard and you have not handled them yet:\n${lines.join('\n')}\nRun \`scrum approval wait <id>\` for each (it returns at once and marks the decision as read), then handle it as conventions section 3 describes, before or together with the user's message.`;
}

export function evaluate(input) {
  const root = findProjectRoot(input.cwd || process.cwd());
  if (!isInitialized(root)) return null;
  const parts = [decisionsNotice(root), languageDirective(root)].filter(Boolean);
  if (!parts.length) return null;
  return { hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: parts.join('\n\n') } };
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
