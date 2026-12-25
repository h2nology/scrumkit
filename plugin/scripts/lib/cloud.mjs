// Cloud safety gate: classifies the risk level of a command and hashes the change plan.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { simpleCommands } from './shell.mjs';

const TF_VALUE_FLAGS = new Set(['-var', '-var-file', '-target', '-replace', '-state', '-state-out', '-backup', '-parallelism', '-lock-timeout']);

const positional = (args) => args.filter((a) => !a.startsWith('-'));

function classifyTerraform(tool, args) {
  const rest = args.filter((a) => !a.startsWith('-chdir'));
  const words = positional(rest).filter((w) => w !== 'run-all');
  const sub = words[0];
  if (sub === 'destroy') return { risk: 'high', reason: `${tool} destroy deletes resources` };
  if (sub === 'apply') {
    if (rest.includes('-destroy') || rest.includes('--destroy')) return { risk: 'high', reason: `${tool} apply -destroy deletes resources` };
    // The positional argument after apply is the saved change plan file
    let planFile = null;
    const idx = rest.indexOf('apply');
    for (let i = idx + 1; i < rest.length; i++) {
      const a = rest[i];
      if (a.startsWith('-')) {
        if (TF_VALUE_FLAGS.has(a)) i++;
        continue;
      }
      planFile = a;
    }
    return { risk: 'change', reason: `${tool} apply modifies resources`, planFile, requiresPlanFile: true };
  }
  if (['import', 'taint', 'untaint', 'force-unlock'].includes(sub)) return { risk: 'high', reason: `${tool} ${sub} modifies the state directly` };
  if (sub === 'state' && ['rm', 'mv', 'push'].includes(words[1])) return { risk: 'high', reason: `${tool} state ${words[1]} modifies the state directly` };
  if (sub === 'workspace' && words[1] === 'delete') return { risk: 'high', reason: `${tool} workspace delete deletes a workspace` };
  return null;
}

const AWS_SENSITIVE_OPS = new Set([
  'authorize-security-group-ingress', 'authorize-security-group-egress', 'revoke-security-group-ingress', 'revoke-security-group-egress',
  'put-bucket-policy', 'put-bucket-acl', 'put-public-access-block', 'put-object-acl', 'put-key-policy', 'schedule-key-deletion',
  'modify-db-instance', 'modify-db-cluster', 'restore-db-instance-from-db-snapshot', 'restore-table-from-backup',
]);

function classifyAws(args) {
  const words = positional(args);
  const [service, op] = words;
  if (!service || !op) return null;
  if (service === 'cloudformation') {
    if (['deploy', 'create-stack', 'update-stack', 'execute-change-set', 'create-stack-set', 'update-stack-set', 'create-stack-instances'].includes(op)) {
      return { risk: 'change', reason: `aws cloudformation ${op} modifies resources` };
    }
  }
  if (service === 's3') {
    if (op === 'rm' || op === 'rb') return { risk: 'high', reason: `aws s3 ${op} deletes data` };
    if (op === 'sync' && args.includes('--delete')) return { risk: 'high', reason: 'aws s3 sync --delete deletes data' };
    return null;
  }
  if (/^(delete|terminate|purge|deregister|destroy)(-|$)/.test(op)) return { risk: 'high', reason: `aws ${service} ${op} deletes resources` };
  if (['iam', 'organizations', 'sso-admin'].includes(service) && /^(create|put|attach|detach|update|add|remove|set|tag|untag)-/.test(op)) {
    return { risk: 'high', reason: `aws ${service} ${op} changes permissions` };
  }
  if (AWS_SENSITIVE_OPS.has(op)) return { risk: 'high', reason: `aws ${service} ${op} touches permissions, public network exposure or a data store` };
  return null;
}

/** Classify one simple command. Returns null when it is not gated. */
function classifyOne({ tool, args }) {
  const words = positional(args);
  switch (tool) {
    case 'terraform':
    case 'tofu':
    case 'terragrunt':
      return classifyTerraform(tool, args);
    case 'cdk':
    case 'cdktf':
      if (words[0] === 'destroy') return { risk: 'high', reason: `${tool} destroy deletes resources` };
      if (['deploy', 'import', 'bootstrap', 'migrate'].includes(words[0])) return { risk: 'change', reason: `${tool} ${words[0]} modifies resources` };
      return null;
    case 'pulumi':
      if (['destroy', 'down'].includes(words[0]) || (words[0] === 'stack' && words[1] === 'rm')) return { risk: 'high', reason: `pulumi ${words.slice(0, 2).join(' ')} deletes resources` };
      if (['up', 'update', 'import', 'refresh'].includes(words[0])) return { risk: 'change', reason: `pulumi ${words[0]} modifies resources` };
      return null;
    case 'sam':
      if (words[0] === 'delete') return { risk: 'high', reason: 'sam delete deletes resources' };
      if (['deploy', 'sync'].includes(words[0])) return { risk: 'change', reason: `sam ${words[0]} modifies resources` };
      return null;
    case 'serverless':
    case 'sls':
    case 'sst':
      if (words[0] === 'remove') return { risk: 'high', reason: `${tool} remove deletes resources` };
      if (words[0] === 'deploy') return { risk: 'change', reason: `${tool} deploy modifies resources` };
      return null;
    case 'aws':
      return classifyAws(args);
    case 'az':
      if (words.includes('delete') || words.includes('purge')) return { risk: 'high', reason: 'az delete command' };
      if (words[0] === 'role' || words.includes('assignment')) {
        if (words.includes('create') || words.includes('update')) return { risk: 'high', reason: 'az permission change command' };
      }
      if ((words.includes('deployment') || words[0] === 'stack') && words.includes('create')) return { risk: 'change', reason: 'az deployment create modifies resources' };
      return null;
    case 'gcloud':
      if (words.includes('delete') || words.includes('destroy')) return { risk: 'high', reason: 'gcloud delete command' };
      if (words.some((w) => /^(add|set|remove)-iam-policy(-binding)?$/.test(w))) return { risk: 'high', reason: 'gcloud permission change command' };
      if (words.includes('deployment-manager') && (words.includes('create') || words.includes('update'))) return { risk: 'change', reason: 'gcloud deployment-manager modifies resources' };
      return null;
    case 'gsutil':
      if (['rm', 'rb'].includes(words[0])) return { risk: 'high', reason: `gsutil ${words[0]} deletes data` };
      return null;
    default:
      return null;
  }
}

const hasFlag = (args, ...names) => args.some((a) => names.some((n) => a === n || a === `${n}=true`));

/** The flag a simple command lacks to run without a confirmation prompt, or null. */
function missingConfirmFlag({ tool, args }) {
  const words = positional(args);
  const yes = hasFlag(args, '--yes', '-y');
  if (tool === 'cdk') {
    if (words[0] === 'deploy') {
      const i = args.indexOf('--require-approval');
      const never = args.includes('--require-approval=never') || (i !== -1 && args[i + 1] === 'never');
      return never || yes ? null : '--require-approval never';
    }
    if (words[0] === 'destroy') return hasFlag(args, '--force', '-f') || yes ? null : '--force';
  }
  if (tool === 'pulumi' && ['up', 'update', 'destroy', 'down', 'refresh'].includes(words[0])) return yes ? null : '--yes';
  if (tool === 'terraform' || tool === 'tofu') {
    // A plain apply is not checked here: it must use a saved plan file, and applying one never asks
    const destroys = words[0] === 'destroy' || (words[0] === 'apply' && hasFlag(args, '-destroy', '--destroy'));
    if (destroys) return hasFlag(args, '-auto-approve', '--auto-approve') ? null : '-auto-approve';
  }
  if (tool === 'az' && words[0] === 'stack' && ['create', 'delete'].includes(words[2])) return yes ? null : '--yes';
  return null;
}

/**
 * The gated parts of a command that would stop at a confirmation prompt. The agent has no terminal to answer it,
 * so the command would fail after its one-time approval was used. Returns [{ command, flag }].
 */
export function confirmationPrompts(command) {
  const result = [];
  for (const sc of simpleCommands(command)) {
    if (!classifyOne(sc)) continue;
    const flag = missingConfirmFlag(sc);
    if (flag) result.push({ command: `${sc.tool} ${positional(sc.args)[0]}`, flag });
  }
  return result;
}

const PROVIDER_BY_TOOL = { aws: 'aws', sam: 'aws', cdk: 'aws', az: 'azure', gcloud: 'gcp', gsutil: 'gcp' };

/**
 * Classify a whole command. Returns { gated, risk, reasons, planFile, requiresPlanFile, env, tools }.
 * When one command contains several gated operations, the highest risk level wins.
 */
export function classifyCommand(command) {
  const result = { gated: false, risk: null, reasons: [], planFile: null, requiresPlanFile: false, env: {}, profile: null, tools: [] };
  for (const sc of simpleCommands(command)) {
    const c = classifyOne(sc);
    if (!c) continue;
    result.gated = true;
    result.reasons.push(c.reason);
    result.tools.push(sc.tool);
    if (c.risk === 'high') result.risk = 'high';
    else if (!result.risk) result.risk = 'change';
    if (c.requiresPlanFile) {
      result.requiresPlanFile = true;
      result.planFile = c.planFile ?? result.planFile;
    }
    Object.assign(result.env, sc.env);
    const p = sc.args.indexOf('--profile');
    if (p !== -1 && sc.args[p + 1]) result.profile = sc.args[p + 1];
    result.provider = result.provider ?? PROVIDER_BY_TOOL[sc.tool] ?? null;
  }
  return result;
}

// Flags and variables that say which credentials or region to use, not which environment is changed:
// a profile named after one environment may well be the one every environment in a shared account uses.
const CREDENTIAL_FLAGS = new Set(['--profile', '--region']);
const CREDENTIAL_VARS = new Set(['AWS_PROFILE', 'AWS_DEFAULT_PROFILE', 'AWS_REGION', 'AWS_DEFAULT_REGION']);

const words = (text) => String(text).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

/**
 * The word sequences that can name the target environment: the arguments and variables of the gated parts of the
 * command (stack names, `-c env=lt`, `-var-file=lt.tfvars`, `--stage lt`, the plan file) and the directory it runs in,
 * relative to the project root. Credential flags and variables are left out.
 */
export function targetWords(command, dir = '') {
  const seqs = [];
  for (const sc of simpleCommands(command)) {
    if (!classifyOne(sc)) continue;
    for (let i = 0; i < sc.args.length; i++) {
      const a = sc.args[i];
      if (CREDENTIAL_FLAGS.has(a)) {
        i++;
        continue;
      }
      if ([...CREDENTIAL_FLAGS].some((f) => a.startsWith(`${f}=`))) continue;
      seqs.push(words(a));
    }
    for (const [k, v] of Object.entries(sc.env)) if (!CREDENTIAL_VARS.has(k)) seqs.push(words(`${k}=${v}`));
  }
  if (dir) seqs.push(words(dir));
  return seqs;
}

/** Whether an environment name appears as whole words in one of the sequences: `lt` in `exam-lt-api`, not in `alt`. */
export function mentions(seqs, name) {
  const want = words(name);
  if (!want.length) return false;
  return seqs.some((s) => s.some((_, i) => want.every((w, j) => s[i + j] === w)));
}

/**
 * When the environment shares its cloud account with other registered environments, the account check cannot tell
 * them apart, so the command itself has to say which one it changes.
 * Returns { shared: names of the other environments in the account, wrong: those of them the command names,
 * named: whether the command names this environment }.
 */
export function checkTarget({ command, dir = '', env, envs }) {
  const shared = envs
    .filter((e) => e.name !== env.name && e.accountId && e.accountId === env.accountId && e.provider === env.provider)
    .map((e) => e.name);
  if (!shared.length) return { shared, wrong: [], named: true };
  const seqs = targetWords(command, dir);
  return { shared, wrong: shared.filter((n) => mentions(seqs, n)), named: mentions(seqs, env.name) };
}

export function hashFile(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

/** A change plan can be a file or a directory (e.g. cdk.out). A directory is hashed as a whole, in file-name order. */
export function hashPlan(target) {
  const stat = fs.statSync(target);
  if (stat.isFile()) return hashFile(target);
  const hash = crypto.createHash('sha256');
  const walk = (dir) => {
    for (const name of fs.readdirSync(dir).sort()) {
      const p = path.join(dir, name);
      if (fs.statSync(p).isDirectory()) walk(p);
      else {
        hash.update(path.relative(target, p));
        hash.update(fs.readFileSync(p));
      }
    }
  };
  walk(target);
  return hash.digest('hex');
}
