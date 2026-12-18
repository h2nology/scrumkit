// PreToolUse(Write|Edit): approval results may only be written through the scrum approval command or the dashboard;
// editing files in scrum/approvals/ directly is not allowed.
import path from 'node:path';
import { deny, finish, isMain, readHookInput } from '../lib/hookio.mjs';
import { files, findProjectRoot, isInitialized } from '../lib/store.mjs';

export function evaluate(input) {
  const file = input.tool_input?.file_path;
  if (!file) return null;
  const root = findProjectRoot(input.cwd || process.cwd());
  if (!isInitialized(root)) return null;
  const rel = path.relative(files.approvalsDir(root), path.resolve(input.cwd || process.cwd(), file));
  if (rel.startsWith('..') || path.isAbsolute(rel)) return null;
  return deny('Files in scrum/approvals/ cannot be edited directly. Use `scrum approval request` to request approval and `scrum approval decide` to record the user\'s decision.');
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
