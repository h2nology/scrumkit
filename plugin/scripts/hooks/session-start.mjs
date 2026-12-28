// SessionStart: tell the agent the current progress so work can resume in a new session.
import { startTracking } from '../lib/constitution.mjs';
import { finish, isMain, readHookInput } from '../lib/hookio.mjs';
import { languageDirective } from '../lib/language.mjs';
import { buildStatus, formatStatus } from '../lib/status.mjs';
import { findProjectRoot, isInitialized, readConfig } from '../lib/store.mjs';
import { decisionsNotice } from './user-prompt-submit.mjs';

export function evaluate(input) {
  const root = findProjectRoot(input.cwd || process.cwd());
  if (!isInitialized(root)) return null;
  try {
    startTracking(root);
  } catch {
    // the progress reminder does not depend on it
  }
  const text = formatStatus(buildStatus(root));
  const parts = [
    `This project is managed with the scrumkit plugin; its state lives in the scrum/ directory. Current progress:\n\n${text}\n\nWhen the user says "continue", run /scrumkit:next.`,
    decisionsNotice(root),
    languageDirective(root),
    readConfig(root)?.useClaudeMd === false
      ? 'This project does not use CLAUDE.md (`useClaudeMd` is false in scrum/config.json): do not create or edit it. Put conventions into the constitution, the Definition of Ready/Done, scripts and checks, or documentation for people such as the README.'
      : null,
  ];
  return { hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: parts.filter(Boolean).join('\n\n') } };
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
