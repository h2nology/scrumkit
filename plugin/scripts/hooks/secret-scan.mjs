// PreToolUse(Bash): scan for secrets before git commit.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { deny, finish, isMain, readHookInput } from '../lib/hookio.mjs';
import { ALLOW_MARK, isSensitiveFile, scanDiff, scanLine } from '../lib/secrets.mjs';
import { simpleCommands } from '../lib/shell.mjs';

const git = (cwd, args) => {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return r.status === 0 ? r.stdout : '';
};

export function evaluate(input) {
  if (input.tool_name !== 'Bash') return null;
  const cmds = simpleCommands(String(input.tool_input?.command ?? '')).filter((c) => c.tool === 'git');
  const sub = (c) => c.args.find((a) => !a.startsWith('-'));
  const commit = cmds.find((c) => sub(c) === 'commit');
  if (!commit) return null;
  const cwd = input.cwd || process.cwd();
  if (!git(cwd, ['rev-parse', '--show-toplevel'])) return null;

  // With add-then-commit in one command, or commit -a, the index is not final yet, so the working tree changes are checked too
  const includeWorktree = cmds.some((c) => sub(c) === 'add') || commit.args.some((a) => /^-[a-zA-Z]*a/.test(a) || a === '--all');
  let diff = git(cwd, ['diff', '--cached', '-U0', '--no-color']);
  let names = git(cwd, ['diff', '--cached', '--name-only', '--diff-filter=AM']).split('\n').filter(Boolean);
  const findings = [];
  if (includeWorktree) {
    diff += git(cwd, ['diff', '-U0', '--no-color']);
    const top = git(cwd, ['rev-parse', '--show-toplevel']).trim();
    const untracked = git(top, ['ls-files', '--others', '--exclude-standard']).split('\n').filter(Boolean);
    names = names.concat(git(cwd, ['diff', '--name-only', '--diff-filter=AM']).split('\n').filter(Boolean), untracked);
    for (const f of untracked) {
      const abs = path.join(top, f);
      try {
        if (fs.statSync(abs).size > 1024 * 1024) continue;
        fs.readFileSync(abs, 'utf8').split('\n').forEach((line, i) => {
          const kind = scanLine(line);
          if (kind) findings.push({ file: f, line: i + 1, kind });
        });
      } catch {
        // skip unreadable files
      }
    }
  }
  findings.push(...scanDiff(diff));
  for (const f of new Set(names)) if (isSensitiveFile(f)) findings.push({ file: f, line: null, kind: 'File that should not be committed (secret, credentials or state)' });
  if (!findings.length) return null;

  const lines = findings.slice(0, 20).map((f) => `  - ${f.file}${f.line ? `:${f.line}` : ''} — ${f.kind}`);
  return deny(
    `[Secret scan] The content about to be committed may contain secrets, so the commit was denied:\n${lines.join('\n')}${findings.length > 20 ? `\n  ...and ${findings.length - 20} more` : ''}\n` +
      `Move the secrets to a secret manager or environment variables and add the files to .gitignore. If this is a false positive (a test vector, a demo value), add a comment with ${ALLOW_MARK} and the reason to that line; gitleaks in CI honours the same mark.`,
  );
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
