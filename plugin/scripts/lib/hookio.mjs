// Input/output shared by the hook scripts.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

export function readHookInput() {
  try {
    return JSON.parse(fs.readFileSync(0, 'utf8') || '{}');
  } catch {
    return {};
  }
}

/** PreToolUse: deny the tool call. */
export function deny(reason) {
  return { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason } };
}

/** PreToolUse: let the user decide in Claude Code's permission prompt. */
export function ask(reason) {
  return { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'ask', permissionDecisionReason: reason } };
}

/** PostToolUse / Stop: feed the problem back to the agent so it keeps fixing. */
export function block(reason) {
  return { decision: 'block', reason };
}

/** Print the result and exit. A failing hook must not block the user, so the exit code is always 0. */
export function finish(output) {
  if (output) process.stdout.write(JSON.stringify(output));
  process.exit(0);
}

/** Run main only when executed directly as a script (tests just import the functions). */
export function isMain(metaUrl) {
  return process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(metaUrl));
}
