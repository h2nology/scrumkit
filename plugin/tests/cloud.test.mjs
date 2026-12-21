import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { classifyCommand } from '../scripts/lib/cloud.mjs';
import { evaluate } from '../scripts/hooks/cloud-gate.mjs';
import { decideApproval } from '../scripts/lib/approvals.mjs';
import { scrum, tmpProject } from './helpers.mjs';

const decision = (o) => o?.hookSpecificOutput?.permissionDecision ?? null;
const reason = (o) => o?.hookSpecificOutput?.permissionDecisionReason ?? '';
const bash = (cwd, command) => ({ tool_name: 'Bash', cwd, tool_input: { command } });
const account = (id) => ({ getAccountId: () => id });

test('read-only operations are not gated', () => {
  for (const c of [
    'terraform plan -out=tfplan', 'terraform show tfplan', 'terraform init', 'cdk diff', 'cdk synth', 'pulumi preview',
    'aws s3 ls', 'aws ec2 describe-instances', 'aws sts get-caller-identity', 'gcloud compute instances list', 'az group list',
    'git commit -m "notes about terraform apply"', 'echo "aws s3 rb s3://x"', 'grep -r "cdk destroy" docs/',
  ]) assert.equal(classifyCommand(c).gated, false, c);
});

test('risk levels of change and high-risk operations', () => {
  const cases = {
    'terraform apply tfplan': 'change',
    'cd infra && AWS_PROFILE=dev terraform apply -auto-approve tfplan': 'change',
    'tofu apply plan.out': 'change',
    'npx cdk deploy --all': 'change',
    'pulumi up --yes': 'change',
    'sam deploy --guided': 'change',
    'aws cloudformation deploy --stack-name x --template-file t.yml': 'change',
    'terraform destroy': 'high',
    'terraform apply -destroy tfplan': 'high',
    'terraform -chdir=infra state rm aws_s3_bucket.x': 'high',
    'cdk destroy': 'high',
    'pulumi stack rm dev': 'high',
    'aws s3 rb s3://bucket --force': 'high',
    'aws rds delete-db-instance --db-instance-identifier x': 'high',
    'aws ec2 terminate-instances --instance-ids i-1': 'high',
    'aws iam attach-role-policy --role-name r --policy-arn p': 'high',
    'aws ec2 authorize-security-group-ingress --group-id g --cidr 0.0.0.0/0': 'high',
    'gcloud sql instances delete x': 'high',
    'az group delete -n x': 'high',
    'bash -c "terraform destroy -auto-approve"': 'high',
    'terraform plan && terraform apply tfplan && aws s3 rm s3://x/y': 'high',
  };
  for (const [c, risk] of Object.entries(cases)) {
    const r = classifyCommand(c);
    assert.equal(r.gated, true, c);
    assert.equal(r.risk, risk, c);
  }
});

test('terraform apply: the plan file and the profile are detected', () => {
  const r = classifyCommand('AWS_PROFILE=dev terraform apply -var-file dev.tfvars -auto-approve out/tfplan');
  assert.equal(r.planFile, 'out/tfplan');
  assert.equal(r.env.AWS_PROFILE, 'dev');
  assert.equal(classifyCommand('terraform apply -auto-approve').planFile, null);
  assert.equal(classifyCommand('aws cloudformation deploy --profile stg --stack-name x').profile, 'stg');
});

function setup() {
  const dir = tmpProject();
  scrum(dir, ['env', 'add', '--name', 'dev', '--kind', 'dev', '--provider', 'aws', '--account-id', '111111111111', '--region', 'ap-northeast-1']);
  scrum(dir, ['env', 'add', '--name', 'stg', '--kind', 'staging', '--provider', 'aws', '--account-id', '222222222222']);
  scrum(dir, ['env', 'add', '--name', 'prod', '--kind', 'prod', '--provider', 'aws', '--account-id', '999999999999']);
  fs.writeFileSync(path.join(dir, 'tfplan'), 'plan-v1');
  return dir;
}
const request = (dir, args) => scrum(dir, ['cloud', 'request', ...args]);

test('does not interfere outside scrum projects', () => {
  const dir = tmpProject({ init: false });
  assert.equal(evaluate(bash(dir, 'terraform destroy')), null);
});

test('denied without an approval and while the approval is pending', () => {
  const dir = setup();
  const cmd = 'terraform apply tfplan';
  assert.equal(decision(evaluate(bash(dir, cmd), account('111111111111'))), 'deny');
  const a = request(dir, ['--command', cmd, '--env', 'dev', '--summary', 'Create 1 S3 bucket', '--cost', 'about 1 USD/month']).json();
  assert.equal(a.payload.risk, 'change');
  assert.ok(a.payload.planHash);
  const out = evaluate(bash(dir, cmd), account('111111111111'));
  assert.equal(decision(out), 'deny');
  assert.match(reason(out), /still waiting for user approval/);
});

test('an approval allows one run; a second run needs a new approval', () => {
  const dir = setup();
  const cmd = 'terraform apply tfplan';
  const a = request(dir, ['--command', cmd, '--env', 'dev', '--summary', 's']).json();
  scrum(dir, ['approval', 'decide', a.id, 'approved']);
  assert.equal(evaluate(bash(dir, cmd), account('111111111111')), null);
  assert.ok(scrum(dir, ['approval', 'show', a.id]).json().consumedAt);
  assert.equal(decision(evaluate(bash(dir, cmd), account('111111111111'))), 'deny');
});

test('denied when the command differs, the plan was modified, or the account does not match', () => {
  const dir = setup();
  const cmd = 'terraform apply tfplan';
  const a = request(dir, ['--command', cmd, '--env', 'dev', '--summary', 's']).json();
  scrum(dir, ['approval', 'decide', a.id, 'approved']);
  assert.equal(decision(evaluate(bash(dir, 'terraform apply -auto-approve tfplan'), account('111111111111'))), 'deny');
  assert.match(reason(evaluate(bash(dir, cmd), account('222222222222'))), /does not match/);
  assert.match(reason(evaluate(bash(dir, cmd), account(null))), /Could not look up/);
  fs.writeFileSync(path.join(dir, 'tfplan'), 'plan-v2');
  assert.match(reason(evaluate(bash(dir, cmd), account('111111111111'))), /hash mismatch/);
  // none of the above consumed the approval
  assert.equal(scrum(dir, ['approval', 'show', a.id]).json().consumedAt, null);
});

test('terraform apply requires a saved change plan', () => {
  const dir = setup();
  assert.match(request(dir, ['--command', 'terraform apply -auto-approve', '--env', 'dev', '--summary', 's']).stderr, /Save the change plan/);
});

test('production can neither be requested nor applied', () => {
  const dir = setup();
  assert.match(request(dir, ['--command', 'terraform apply tfplan', '--env', 'prod', '--summary', 's']).stderr, /CI\/CD/);
  assert.match(request(dir, ['--command', 'terraform apply tfplan', '--env', 'nope', '--summary', 's']).stderr, /not registered/);
  // requested for dev, but the actual credentials are the production account
  const a = request(dir, ['--command', 'terraform apply tfplan', '--env', 'dev', '--summary', 's']).json();
  scrum(dir, ['approval', 'decide', a.id, 'approved']);
  assert.equal(decision(evaluate(bash(dir, 'terraform apply tfplan'), account('999999999999'))), 'deny');
});

test('high-risk needs --loss, and asks the user again when it was approved in the chat', () => {
  const dir = setup();
  const cmd = 'aws s3 rb s3://old-bucket --force';
  assert.match(request(dir, ['--command', cmd, '--env', 'dev', '--summary', 's']).stderr, /what will be lost/);
  const a = request(dir, ['--command', cmd, '--env', 'dev', '--summary', 'Delete the old bucket', '--loss', 'every file in the bucket']).json();
  assert.equal(a.payload.risk, 'high');
  scrum(dir, ['approval', 'decide', a.id, 'approved']);
  const out = evaluate(bash(dir, cmd), account('111111111111'));
  assert.equal(decision(out), 'ask');
  assert.match(reason(out), /every file in the bucket/);
});

test('high-risk approved on the dashboard runs without asking again', () => {
  const dir = setup();
  const cmd = 'aws s3 rb s3://old-bucket --force';
  const a = request(dir, ['--command', cmd, '--env', 'dev', '--summary', 'Delete the old bucket', '--loss', 'every file in the bucket']).json();
  decideApproval(dir, a.id, 'approved', { via: 'dashboard' });
  assert.equal(evaluate(bash(dir, cmd), account('111111111111')), null);
  // the approval is still used up
  assert.equal(decision(evaluate(bash(dir, cmd), account('111111111111'))), 'deny');
});

test('the command line cannot record a decision as made on the dashboard', () => {
  const dir = setup();
  const cmd = 'aws s3 rb s3://old-bucket --force';
  const a = request(dir, ['--command', cmd, '--env', 'dev', '--summary', 's', '--loss', 'every file']).json();
  assert.equal(scrum(dir, ['approval', 'decide', a.id, 'approved', '--via', 'dashboard']).json().decidedVia, 'chat');
  assert.equal(decision(evaluate(bash(dir, cmd), account('111111111111'))), 'ask');
});

test('anything outside the dev environment is treated as high-risk', () => {
  const dir = setup();
  const cmd = 'terraform apply tfplan';
  const a = request(dir, ['--command', cmd, '--env', 'stg', '--summary', 's', '--loss', 'nothing, resources are only created']).json();
  assert.equal(a.payload.risk, 'high');
  scrum(dir, ['approval', 'decide', a.id, 'approved']);
  assert.equal(decision(evaluate(bash(dir, cmd), account('222222222222'))), 'ask');
});
