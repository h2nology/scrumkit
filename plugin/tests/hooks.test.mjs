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

/** A git project on dev with one script rule and one LLM rule, everything committed and passed. */
function constitutionRepo() {
  const dir = tmpProject();
  const g = (...args) => {
    const r = git(dir, ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...args]);
    assert.equal(r.status, 0, r.stderr);
    return r.stdout.trim();
  };
  const write = (file, text) => {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), text);
  };
  const commit = (message) => {
    g('add', '-A');
    g('commit', '-q', '-m', message);
  };
  write('src/old.ts', 'console.log("before the rules")\n');
  write('scrum/governance/checks/no-console.sh', 'if grep -n "console\\.log" "$1"; then exit 1; fi\n');
  scrum(dir, ['constitution', 'add', '--title', 'No console', '--rule', 'r', '--check', 'script', '--script', 'checks/no-console.sh', '--applies-to', 'src/**']);
  scrum(dir, ['constitution', 'add', '--title', 'Layers', '--rule', 'r', '--check', 'llm', '--applies-to', 'src/**']);
  g('init', '-q', '-b', 'dev');
  commit('init');
  const stop = () => constitutionStop({ cwd: dir });
  const pending = () => scrum(dir, ['constitution', 'pending']).json().flatMap((x) => x.files);
  const checked = (...range) => assert.equal(scrum(dir, ['constitution', 'checked', ...range]).code, 0);
  return { dir, g, write, commit, stop, pending, checked };
}

test('constitution check: files not written with Write or Edit are found with git', () => {
  const { g, write, commit, stop, pending, checked } = constitutionRepo();
  assert.equal(stop(), null, 'code already on the development branch is not checked');

  g('switch', '-q', '-c', 'story/US-001');
  write('src/a.ts', 'console.log(1)\n');
  write('src/日本 語.ts', 'export {}\n');
  write('docs/a.md', 'console.log\n');
  assert.deepEqual(pending(), ['src/a.ts', 'src/日本 語.ts']);
  const out = stop();
  assert.equal(out.decision, 'block');
  assert.match(out.reason, /src\/a\.ts: R-001 No console/);
  assert.match(out.reason, /files: src\/a\.ts, src\/日本 語\.ts/);

  // committing does not hide a file
  write('src/a.ts', 'export const a = 1\n');
  commit('a');
  assert.doesNotMatch(stop().reason, /R-001/);
  assert.deepEqual(pending(), ['src/a.ts', 'src/日本 語.ts']);
  checked();
  assert.deepEqual(pending(), []);
  assert.equal(stop(), null);

  // a change after the check, and a rename, need a new check; a deleted file does not
  write('src/a.ts', 'export const a = 2\n');
  assert.deepEqual(pending(), ['src/a.ts']);
  g('mv', 'src/日本 語.ts', 'src/b.ts');
  g('rm', '-q', '-f', 'src/a.ts');
  assert.deepEqual(pending(), ['src/b.ts']);
});

test('constitution check: a file committed and merged within one turn is still checked', () => {
  const { g, write, commit, stop, pending, checked } = constitutionRepo();
  assert.equal(stop(), null);
  g('switch', '-q', '-c', 'story/US-001');
  write('src/a.ts', 'console.log(1)\n');
  commit('a');
  g('switch', '-q', 'dev');
  g('merge', '-q', '--no-ff', '-m', 'merge', 'story/US-001');
  assert.deepEqual(pending(), ['src/a.ts']);
  checked();
  assert.match(stop().reason, /R-001/, 'the script violation remains after the LLM check');
  write('src/a.ts', 'export {}\n');
  checked();
  assert.equal(stop(), null);
  // switching to an older branch does not bring files back
  g('stash', '-q');
  g('switch', '-q', '-c', 'story/US-002', 'dev~1');
  assert.deepEqual(pending(), []);
});

test('constitution check: Stop lets go after 3 blocks, and blocks again once the content changes', () => {
  const { write, stop } = constitutionRepo();
  write('src/a.ts', 'console.log(1)\n');
  for (let i = 0; i < 3; i++) assert.equal(stop().decision, 'block');
  assert.match(stop().systemMessage, /1 file\(s\) violate script-check rules; 1 file\(s\) have not passed the LLM check/);
  write('src/a.ts', 'console.log(2)\n');
  assert.equal(stop().decision, 'block');
});

test('constitution scan: the files of a merged Story, whatever is pending', () => {
  const { dir, g, write, commit, checked } = constitutionRepo();
  g('switch', '-q', '-c', 'story/US-001');
  write('src/a.ts', 'console.log(1)\n');
  commit('a');
  g('switch', '-q', 'dev');
  g('merge', '-q', '--no-ff', '-m', 'merge', 'story/US-001');
  const range = [`${g('rev-parse', 'HEAD')}~1`, 'HEAD'];
  const scan = () => scrum(dir, ['constitution', 'scan', ...range]).json();
  assert.deepEqual(scrum(dir, ['constitution', 'pending']).json(), []);
  assert.deepEqual([scan().files, scan().violations.map((v) => v.id), scan().unchecked.map((x) => x.files)], [['src/a.ts'], ['R-001'], [['src/a.ts']]]);
  write('src/a.ts', 'export {}\n');
  checked(...range);
  assert.deepEqual(scan(), { files: ['src/a.ts'], violations: [], unchecked: [] });
  assert.match(scrum(dir, ['constitution', 'scan', 'nope']).stderr, /Commit not found/);
});

test('SessionStart records where the constitution check starts', () => {
  const { dir, g, write, commit, pending } = constitutionRepo();
  sessionStart({ cwd: dir });
  write('src/a.ts', 'export {}\n');
  commit('a');
  assert.deepEqual(pending(), ['src/a.ts'], 'committed directly on dev in the first turn');
  sessionStart({ cwd: dir });
  assert.deepEqual(pending(), ['src/a.ts'], 'a new session does not move the start');
  assert.equal(g('status', '--porcelain'), '');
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
