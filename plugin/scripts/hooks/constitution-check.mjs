// PostToolUse(Write|Edit): constitution check.
// Script-check rules run immediately; LLM-check rules are queued and checked together at Stop.
import path from 'node:path';
import { block, finish, isMain, readHookInput } from '../lib/hookio.mjs';
import { withLanguage } from '../lib/language.mjs';
import { addPending, readConstitution, ruleApplies, runScriptChecks } from '../lib/constitution.mjs';
import { findProjectRoot, isInitialized, relPath } from '../lib/store.mjs';

export function evaluate(input) {
  const file = input.tool_input?.file_path;
  if (!file) return null;
  const cwd = input.cwd || process.cwd();
  const root = findProjectRoot(cwd);
  if (!isInitialized(root)) return null;
  const rel = relPath(root, path.resolve(cwd, file));
  if (rel.startsWith('..') || rel.startsWith('scrum/') || rel.startsWith('.git/')) return null;

  const rules = readConstitution(root).rules;
  if (!rules.length) return null;
  if (rules.some((r) => r.check === 'llm' && ruleApplies(r, rel))) addPending(root, rel);

  const violations = runScriptChecks(root, rel);
  if (!violations.length) return null;
  const lines = violations.map((v) => `  - ${v.rule.id} ${v.rule.title}: ${v.rule.rule}${v.output ? `\n      ${v.output.split('\n').join('\n      ')}` : ''}`);
  return block(withLanguage(root, `[Constitution check] ${rel} violates the following constitution rules. Fix them before continuing:\n${lines.join('\n')}`));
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
