// PreToolUse(Bash): cloud safety gate.
// Denies every IaC apply command and delete-type command that has no approval.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ask, deny, finish, isMain, readHookInput } from '../lib/hookio.mjs';
import { checkTarget, classifyCommand, hashPlan } from '../lib/cloud.mjs';
import { consumeApproval, listApprovals } from '../lib/approvals.mjs';
import { files, findProjectRoot, isInitialized, readJson } from '../lib/store.mjs';

/** Look up the cloud account ID the current credentials actually belong to. Returns null when unknown. */
export function getAccountId(provider, { profile, env }) {
  const run = (cmd, args) => {
    const r = spawnSync(cmd, args, { encoding: 'utf8', timeout: 15000, env: { ...process.env, ...env } });
    return r.status === 0 ? r.stdout.trim() : null;
  };
  if (provider === 'aws') {
    return run('aws', ['sts', 'get-caller-identity', '--query', 'Account', '--output', 'text', ...(profile ? ['--profile', profile] : [])]);
  }
  if (provider === 'azure') return run('az', ['account', 'show', '--query', 'id', '-o', 'tsv']);
  if (provider === 'gcp') return run('gcloud', ['config', 'get-value', 'project']);
  return null;
}

const HOW_TO = 'Generate the change plan first, then request approval with `scrum cloud request --command "<the command to run>" --cwd <the directory it runs in> --env <environment> --summary "<summary of the change>"`, and run that exact command once the user has approved it.';

const real = (p) => {
  try {
    return fs.realpathSync(p);
  } catch {
    return path.resolve(p);
  }
};

/**
 * The command as approved and the directory it will run in. A leading `cd <dir> &&` only moves the command
 * into its directory, so it is split off: `cd infra && cdk deploy ...` matches an approval of `cdk deploy ...`.
 */
export function splitCd(command, cwd) {
  const m = /^cd\s+("[^"]*"|'[^']*'|[^\s;&|<>()`$]+)\s*&&\s*(\S[\s\S]*)$/.exec(command);
  if (!m) return { command, dir: cwd };
  const target = m[1].replace(/^(["'])(.*)\1$/, '$2');
  if (/^~|\$/.test(target)) return { command, dir: cwd };
  return { command: m[2].trim(), dir: path.resolve(cwd, target) };
}

export function evaluate(input, deps = { getAccountId }) {
  if (input.tool_name !== 'Bash') return null;
  const command = String(input.tool_input?.command ?? '').trim();
  const c = classifyCommand(command);
  if (!c.gated) return null;

  const root = findProjectRoot(input.cwd || process.cwd());
  if (!isInitialized(root)) return null; // not a project managed by the scrumkit plugin: do not interfere

  const why = c.reasons.join('; ');
  const run = splitCd(command, input.cwd || process.cwd());
  const approval = listApprovals(root).find(
    (a) => a.type === 'cloud-change' && a.status === 'approved' && !a.consumedAt && a.payload?.command === run.command,
  );
  if (!approval) {
    const pending = listApprovals(root, { status: 'pending' }).find((a) => a.type === 'cloud-change' && a.payload?.command === run.command);
    if (pending) return deny(`[Cloud safety gate] ${why}. ${pending.id} is still waiting for user approval; the command cannot run before it is approved.`);
    return deny(`[Cloud safety gate] ${why}, but no approval was found for this command (an approval can be used only once, and the command must match the request exactly). ${HOW_TO}`);
  }
  const p = approval.payload;

  // The approved directory: running elsewhere would fail (or act on other files), so deny before the approval is used.
  // Approvals made before the directory was recorded have no cwd and are not checked.
  if (p.cwd) {
    const want = path.resolve(root, p.cwd);
    if (real(run.dir) !== real(want)) {
      return deny(
        `[Cloud safety gate] ${approval.id} was approved to run in ${p.cwd === '.' ? 'the project root' : p.cwd}/, but this command would run in ${real(run.dir)}. ` +
          `The approval was not used. Run it as: cd ${JSON.stringify(want)} && ${run.command}`,
      );
    }
  }

  // Plan first, then apply: only the approved change plan may be applied
  if (c.requiresPlanFile && !p.planFile) return deny(`[Cloud safety gate] A saved change plan must be applied (e.g. terraform plan -out=tfplan, then terraform apply tfplan). ${HOW_TO}`);
  if (p.planFile) {
    if (!fs.existsSync(p.planFile)) return deny(`[Cloud safety gate] The approved change plan no longer exists: ${p.planFile}. Generate the plan again and request a new approval.`);
    if (hashPlan(p.planFile) !== p.planHash) return deny('[Cloud safety gate] The change plan was modified after it was approved (hash mismatch). Request a new approval.');
  }

  // Verify the environment and the account
  const envs = readJson(files.environments(root), { environments: [] }).environments;
  const env = envs.find((e) => e.name === p.env);
  if (!env) return deny(`[Cloud safety gate] Environment ${p.env} is not registered in scrum/tech/environments.json.`);
  if (env.kind === 'prod') return deny('[Cloud safety gate] The agent never changes the production environment: its application is released through CI/CD, and its infrastructure is applied by the user in their own terminal (see "Production" in the iac skill).');
  if (env.provider !== 'other') {
    if (!env.accountId) return deny(`[Cloud safety gate] Environment ${env.name} has no cloud account ID registered, so it cannot be verified. Add --account-id with scrum env add first.`);
    const actual = deps.getAccountId(env.provider, { profile: c.profile ?? c.env.AWS_PROFILE ?? env.profile, env: c.env });
    if (!actual) return deny(`[Cloud safety gate] Could not look up the cloud account ID of the current credentials (${env.provider}), so the command cannot run. Check that the local credentials are valid.`);
    if (actual !== env.accountId) return deny(`[Cloud safety gate] The current credentials belong to account ${actual}, which does not match ${env.accountId} registered for environment ${env.name}.`);
    if (envs.some((e) => e.kind === 'prod' && e.accountId === actual && e.name !== env.name)) {
      return deny(`[Cloud safety gate] Account ${actual} is also registered as a production environment; changes cannot be applied locally.`);
    }
  }

  // Environments that share an account: the account check above cannot tell them apart, so the command must name its own
  const target = checkTarget({ command: run.command, dir: path.relative(root, run.dir), env, envs });
  if (target.wrong.length) {
    return deny(
      `[Cloud safety gate] ${approval.id} was approved for environment ${env.name}, but the command names ${target.wrong.join(', ')}, ` +
        `which shares account ${env.accountId} with it. The approval was not used. Request an approval for the environment the command really changes.`,
    );
  }

  consumeApproval(root, approval.id);
  const unnamed = !target.named;
  const risk = c.risk === 'high' || p.risk === 'high' || env.kind !== 'dev' || unnamed ? 'high' : 'change';
  if (risk === 'high' && approval.decidedVia !== 'dashboard') {
    // High-risk, approved in the chat: the agent recorded the user's words, so the user confirms once
    // more in the permission prompt. A decision the user made on the dashboard is already their own click.
    const unsure = unnamed
      ? `The command does not name environment ${env.name}, and its account is shared with ${target.shared.join(', ')}, so which environment it changes could not be verified. `
      : '';
    return ask(`[Cloud safety gate] High-risk operation (${[why, unnamed && 'target environment not verified'].filter(Boolean).join('; ')}). Environment: ${env.name}. ${unsure}${p.loss ? `Will be lost: ${p.loss}. ` : ''}${approval.id} was approved in the chat; please confirm that it should run.`);
  }
  return null;
}

if (isMain(import.meta.url)) {
  let output = null;
  try {
    output = evaluate(readHookInput());
  } catch (e) {
    // When the check itself fails, deny rather than let it through
    output = deny(`[Cloud safety gate] The check failed, so the command was denied: ${e.message}`);
  }
  finish(output);
}
