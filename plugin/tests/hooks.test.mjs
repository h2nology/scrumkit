import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { isSensitiveFile, scanDiff, scanLine } from '../scripts/lib/secrets.mjs';
import { globToRegExp } from '../scripts/lib/constitution.mjs';
import { validate } from '../scripts/lib/schema.mjs';
import { simpleCommands } from '../scripts/lib/shell.mjs';
import { evaluate as secretScan } from '../scripts/hooks/secret-scan.mjs';
import { evaluate as protect } from '../scripts/hooks/protect-approvals.mjs';
import { evaluate as constitutionCheck } from '../scripts/hooks/constitution-check.mjs';
import { evaluate as constitutionStop } from '../scripts/hooks/constitution-stop.mjs';
import { evaluate as sessionStart } from '../scripts/hooks/session-start.mjs';
import { evaluate as userPromptSubmit } from '../scripts/hooks/user-prompt-submit.mjs';
import { decideApproval } from '../scripts/lib/approvals.mjs';
import { PLUGIN, git, scrum, tmpProject } from './helpers.mjs';

// Fake secrets for tests: built by concatenation so this file itself is not flagged
const AWS_KEY = 'AKIA' + 'ABCDEFGHIJKLMNOP';
const PRIVATE_KEY = '-----BEGIN RSA ' + 'PRIVATE KEY-----';
const PASSWORD_LINE = 'const pass' + 'word = "S3cr3t-Hunter2!"';

test('shell splitting: quotes, prefixes, bash -c', () => {
  assert.deepEqual(simpleCommands('git commit -m "a && b; c"').map((c) => [c.tool, c.args.length]), [['git', 3]]);
  assert.deepEqual(simpleCommands('cd x && FOO=1 sudo /usr/bin/terraform apply p').map((c) => c.tool), ['cd', 'terraform']);
  assert.equal(simpleCommands('FOO=1 terraform plan')[0].env.FOO, '1');
  assert.deepEqual(simpleCommands("sh -c 'cdk destroy --force'").map((c) => [c.tool, c.args[0]]), [['cdk', 'destroy']]);
  assert.deepEqual(simpleCommands('aws-vault exec dev -- terraform apply p')[0].env, { AWS_PROFILE: 'dev' });
  assert.deepEqual(simpleCommands('echo $(aws s3 rb s3://x)').map((c) => c.tool), ['echo', 'aws']);
});

test('schema validation', () => {
  assert.deepEqual(validate('config', { schemaVersion: 1, projectName: 'x', coverageThreshold: 80 }), []);
  assert.equal(validate('config', { schemaVersion: 1, projectName: 'x', coverageThreshold: 50 }).length, 1);
  assert.match(validate('config', { schemaVersion: 1, coverageThreshold: 80 })[0], /missing required property projectName/);
  assert.match(validate('backlog', { schemaVersion: 1, items: [{ id: 'X-1', title: 't', status: 'draft' }] })[0], /does not match the pattern/);
});

test('report coverage: every kind, each a percentage, null when not measured', () => {
  const report = (coverage) => ({ schemaVersion: 1, sprint: 1, tests: { unit: 10, coverage } });
  assert.deepEqual(validate('report', report({ line: 87.2, branch: 78.5, function: 91, statement: null })), []);
  assert.match(validate('report', report({ line: 101 }))[0], /must not be more than 100/);
  assert.match(validate('report', report({ lines: 80 }))[0], /lines/);
});

test('secret scan: detects common secrets and ignores placeholders', () => {
  assert.equal(scanLine(`key = ${AWS_KEY}`), 'AWS Access Key');
  assert.equal(scanLine(PRIVATE_KEY), 'Private key');
  assert.equal(scanLine(PASSWORD_LINE), 'Hard-coded password or secret');
  assert.equal(scanLine('DATABASE_URL=postgres://app:' + 'Pa55w0rdXyz@db.internal:5432/app'), 'Connection string with a password');
  for (const ok of [
    'password = "${DB_PASSWORD}"', 'const password = process.env.PASSWORD', 'apiKey: "<your-api-key>"', 'token: "changeme-please"',
    'DATABASE_URL=postgres://app:${DB_PASS}@db:5432/app', 'const url = "https://example.com/a@b"',
    `${PASSWORD_LINE} // scrum:allow-secret`, `${PASSWORD_LINE} // gitleaks:allow RFC 6238 test vector`,
  ]) assert.equal(scanLine(ok), null, ok);
  assert.ok(isSensitiveFile('.env') && isSensitiveFile('apps/api/.env.production') && isSensitiveFile('infra/terraform.tfstate') && isSensitiveFile('keys/server.pem'));
  assert.ok(!isSensitiveFile('.env.example') && !isSensitiveFile('src/env.ts'));
  const diff = `diff --git a/src/a.ts b/src/a.ts\n--- a/src/a.ts\n+++ b/src/a.ts\n@@ -3,0 +4,2 @@\n+const x = 1\n+${PASSWORD_LINE}\n`;
  assert.deepEqual(scanDiff(diff), [{ file: 'src/a.ts', line: 5, kind: 'Hard-coded password or secret' }]);
});

test('secret scan hook: blocks before commit, passes when clean', () => {
  const dir = tmpProject({ init: false });
  git(dir, ['init', '-q']);
  const input = (command) => ({ tool_name: 'Bash', cwd: dir, tool_input: { command } });
  fs.writeFileSync(path.join(dir, 'ok.ts'), 'export const a = 1\n');
  git(dir, ['add', 'ok.ts']);
  assert.equal(secretScan(input('git commit -m "ok"')), null);
  assert.equal(secretScan(input('git status')), null);

  fs.writeFileSync(path.join(dir, 'config.ts'), `${PASSWORD_LINE}\n`);
  // not added yet: a plain commit would not include it
  assert.equal(secretScan(input('git commit -m "x"')), null);
  // add then commit in one command: the working tree must be checked
  const out = secretScan(input('git add -A && git commit -m "x"'));
  assert.equal(out.hookSpecificOutput.permissionDecision, 'deny');
  assert.match(out.hookSpecificOutput.permissionDecisionReason, /config\.ts:1/);
  git(dir, ['add', 'config.ts']);
  assert.equal(secretScan(input('git commit -m "x"')).hookSpecificOutput.permissionDecision, 'deny');

  git(dir, ['rm', '-q', '--cached', 'config.ts']);
  fs.rmSync(path.join(dir, 'config.ts'));
  fs.writeFileSync(path.join(dir, '.env'), 'A=1\n');
  git(dir, ['add', '-f', '.env']);
  assert.match(secretScan(input('git commit -m "x"')).hookSpecificOutput.permissionDecisionReason, /should not be committed/);
});

test('files in scrum/approvals/ cannot be edited directly', () => {
  const dir = tmpProject();
  const input = (file_path) => ({ tool_name: 'Write', cwd: dir, tool_input: { file_path } });
  assert.equal(protect(input(path.join(dir, 'scrum/approvals/APR-0001.json'))).hookSpecificOutput.permissionDecision, 'deny');
  assert.equal(protect(input('scrum/approvals/APR-0002.json')).hookSpecificOutput.permissionDecision, 'deny');
  assert.equal(protect(input(path.join(dir, 'scrum/backlog/stories/US-001.md'))), null);
  assert.equal(protect(input(path.join(dir, 'src/a.ts'))), null);
});

test('glob matching', () => {
  assert.ok(globToRegExp('src/**/*.ts').test('src/a.ts'));
  assert.ok(globToRegExp('src/**/*.ts').test('src/a/b/c.ts'));
  assert.ok(!globToRegExp('src/*.ts').test('src/a/b.ts'));
  assert.ok(globToRegExp('**/*.{ts,tsx}').test('apps/web/page.tsx'));
  assert.ok(!globToRegExp('**/*.{ts,tsx}').test('apps/web/page.css'));
});

test('constitution check: script rules give immediate feedback, LLM rules block at Stop', () => {
  const dir = tmpProject();
  const edit = (file) => ({ tool_name: 'Edit', cwd: dir, tool_input: { file_path: path.join(dir, file) } });
  fs.mkdirSync(path.join(dir, 'src/domain'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'src/a.ts'), 'console.log("debug")\n');
  // nothing happens when there are no rules
  assert.equal(constitutionCheck(edit('src/a.ts')), null);
  assert.equal(constitutionStop({ cwd: dir }), null);

  fs.writeFileSync(path.join(dir, 'scrum/governance/checks/no-console.sh'), '#!/bin/sh\nif grep -n "console\\.log" "$1"; then echo "console.log is not allowed"; exit 1; fi\n');
  assert.match(scrum(dir, ['constitution', 'add', '--title', 't', '--rule', 'r', '--check', 'script', '--script', 'checks/nope.sh']).stderr, /not found/);
  scrum(dir, ['constitution', 'add', '--title', 'No console.log', '--rule', 'Business code must not use console.log', '--check', 'script', '--script', 'checks/no-console.sh', '--applies-to', 'src/**/*.ts']);
  scrum(dir, ['constitution', 'add', '--title', 'Business logic lives in the domain layer', '--rule', 'Business rules may only be written in src/domain/', '--check', 'llm', '--applies-to', 'src/**']);

  const out = constitutionCheck(edit('src/a.ts'));
  assert.equal(out.decision, 'block');
  assert.match(out.reason, /R-001 No console\.log/);
  assert.match(out.reason, /1:console\.log/);

  // after the fix the script check passes, but the LLM check is still required
  fs.writeFileSync(path.join(dir, 'src/a.ts'), 'export const a = 1\n');
  assert.equal(constitutionCheck(edit('src/a.ts')), null);
  // files the rules do not apply to, and files in scrum/, are not checked
  fs.writeFileSync(path.join(dir, 'README.md'), 'console.log\n');
  assert.equal(constitutionCheck(edit('README.md')), null);
  assert.equal(constitutionCheck(edit('scrum/product/goal.md')), null);

  const pending = scrum(dir, ['constitution', 'pending']).json();
  assert.deepEqual(pending.map((p) => [p.id, p.files]), [['R-002', ['src/a.ts']]]);
  const stop = constitutionStop({ cwd: dir });
  assert.equal(stop.decision, 'block');
  assert.match(stop.reason, /constitution-checker/);
  assert.match(stop.reason, /src\/a\.ts/);

  scrum(dir, ['constitution', 'checked']);
  assert.equal(constitutionStop({ cwd: dir }), null);

  // after 3 blocks with no progress it lets the agent stop, to avoid an endless loop
  constitutionCheck(edit('src/a.ts'));
  for (let i = 0; i < 3; i++) assert.equal(constitutionStop({ cwd: dir }).decision, 'block');
  const last = constitutionStop({ cwd: dir });
  assert.equal(last.decision, undefined);
  assert.match(last.systemMessage, /have not passed the LLM check/);
});

test('SessionStart provides the current progress as context', () => {
  assert.equal(sessionStart({ cwd: tmpProject({ init: false }) }), null);
  const out = sessionStart({ cwd: tmpProject({ setup: true }) });
  assert.match(out.hookSpecificOutput.additionalContext, /Sprint 0/);
});

test('UserPromptSubmit and SessionStart report dashboard decisions the agent has not read', () => {
  assert.equal(userPromptSubmit({ cwd: tmpProject({ init: false }) }), null);
  const dir = tmpProject();
  const a = scrum(dir, ['approval', 'request', '--type', 'backlog', '--title', 'Backlog']).json();
  assert.equal(userPromptSubmit({ cwd: dir }), null, 'nothing while pending');
  decideApproval(dir, a.id, 'rejected', { via: 'dashboard', comment: 'split US-002' });
  const ctx = userPromptSubmit({ cwd: dir }).hookSpecificOutput;
  assert.equal(ctx.hookEventName, 'UserPromptSubmit');
  assert.match(ctx.additionalContext, /APR-0001 \(backlog\) Backlog: rejected, comment: split US-002/);
  assert.match(sessionStart({ cwd: dir }).hookSpecificOutput.additionalContext, /APR-0001/);
  assert.equal(scrum(dir, ['approval', 'wait', a.id]).code, 0);
  assert.equal(userPromptSubmit({ cwd: dir }), null, 'nothing once read');
  assert.doesNotMatch(sessionStart({ cwd: dir }).hookSpecificOutput.additionalContext, /APR-0001/);
  const b = scrum(dir, ['approval', 'request', '--type', 'nfr', '--title', 'NFR']).json();
  scrum(dir, ['approval', 'decide', b.id, 'approved']);
  assert.equal(userPromptSubmit({ cwd: dir }), null, 'a decision from the chat is already read');
});

test('UserPromptSubmit and SessionStart restate a non-English project language', () => {
  const dir = tmpProject();
  // English (the default) needs no reminder
  assert.equal(userPromptSubmit({ cwd: dir }), null);
  assert.doesNotMatch(sessionStart({ cwd: dir }).hookSpecificOutput.additionalContext, /Project language/);

  assert.equal(scrum(dir, ['config', 'set', 'language=zh-CN']).code, 0);
  const ctx = userPromptSubmit({ cwd: dir }).hookSpecificOutput.additionalContext;
  assert.match(ctx, /Project language: Chinese \(China\) \(zh-CN\)/);
  assert.match(ctx, /Always reply to the user in this language/);
  assert.match(sessionStart({ cwd: dir }).hookSpecificOutput.additionalContext, /Project language: Chinese/);

  // a decision notice and the language reminder go together
  const a = scrum(dir, ['approval', 'request', '--type', 'backlog', '--title', 'Backlog']).json();
  decideApproval(dir, a.id, 'approved', { via: 'dashboard' });
  const both = userPromptSubmit({ cwd: dir }).hookSpecificOutput.additionalContext;
  assert.match(both, /APR-0001/);
  assert.match(both, /Project language/);

  // a value that is not a language tag is passed through as written
  assert.equal(scrum(dir, ['config', 'set', 'language=中文']).code, 0);
  assert.match(userPromptSubmit({ cwd: dir }).hookSpecificOutput.additionalContext, /Project language: 中文,/);
});

test('SessionStart tells the agent not to touch CLAUDE.md only when the project opted out', () => {
  const dir = tmpProject();
  assert.equal(scrum(dir, ['config', 'get']).json().useClaudeMd, null);
  const ctx = () => sessionStart({ cwd: dir }).hookSpecificOutput.additionalContext;
  assert.doesNotMatch(ctx(), /CLAUDE\.md/);
  assert.equal(scrum(dir, ['config', 'set', 'useClaudeMd=false']).json().useClaudeMd, false);
  assert.match(ctx(), /does not use CLAUDE\.md/);
  assert.equal(scrum(dir, ['config', 'set', 'useClaudeMd=true']).json().useClaudeMd, true);
  assert.doesNotMatch(ctx(), /CLAUDE\.md/);
  assert.equal(scrum(dir, ['validate']).code, 0);
});

test('hooks run as scripts: read stdin, print JSON, exit 0', () => {
  const dir = tmpProject();
  const run = (script, input) => spawnSync(process.execPath, [path.join(PLUGIN, 'scripts/hooks', script)], { input: JSON.stringify(input), encoding: 'utf8' });
  const r = run('cloud-gate.mjs', { tool_name: 'Bash', cwd: dir, tool_input: { command: 'terraform destroy' } });
  assert.equal(r.status, 0);
  assert.equal(JSON.parse(r.stdout).hookSpecificOutput.permissionDecision, 'deny');
  const ok = run('cloud-gate.mjs', { tool_name: 'Bash', cwd: dir, tool_input: { command: 'ls' } });
  assert.deepEqual([ok.status, ok.stdout], [0, '']);
  const bad = spawnSync(process.execPath, [path.join(PLUGIN, 'scripts/hooks/secret-scan.mjs')], { input: 'not json', encoding: 'utf8' });
  assert.deepEqual([bad.status, bad.stdout], [0, '']);
});

test('every script referenced in hooks.json exists', () => {
  const hooks = JSON.parse(fs.readFileSync(path.join(PLUGIN, 'hooks/hooks.json'), 'utf8')).hooks;
  const commands = Object.values(hooks).flat().flatMap((g) => g.hooks).map((h) => h.command);
  assert.ok(commands.length >= 6);
  for (const c of commands) {
    const m = /"\$\{CLAUDE_PLUGIN_ROOT\}"\/(\S+)/.exec(c);
    assert.ok(m && fs.existsSync(path.join(PLUGIN, m[1])), c);
  }
});
