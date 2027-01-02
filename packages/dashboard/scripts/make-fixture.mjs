#!/usr/bin/env node
// Generates a realistic sample project with the plugin's scrum CLI, for the tests and for checking the dashboard by hand.
// Usage: node scripts/make-fixture.mjs [target directory]   (a temporary directory is created when omitted)
//
// The project language is "en", and most of the data is English. The Stories the product team wrote and the Story
// Map are Chinese, as the team of such a project would write them whatever the language of the tooling: this is
// what the Backlog and the Story Map board are looked at with. A few more strings are Chinese or Japanese (written
// as \u escapes) to keep non-ASCII rendering, Gherkin keywords in other languages and free-text passthrough exercised.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Sprints of the fixture end two weeks after the fixture is made.
const DEADLINE = new Date(Date.now() + 14 * 86400000).toLocaleDateString('sv');
const here = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.resolve(here, '..', '..', '..', 'plugin', 'scripts', 'cli.mjs');

// ---- Architecture ----
// A ```cloud block: the deployment diagram drawn with the AWS icons, VPC, AZs and subnets.
const AWS_DEPLOYMENT = `provider: aws
title: Production (ap-northeast-1)
nodes:
  - { id: examinee, type: users, label: Examinees }
  - { id: teacher, type: client, label: Teachers (browser) }
  - { id: mail, type: external, label: Mail delivery service, note: SaaS }
  - type: cloud
    children:
      - { id: waf, type: waf }
      - { id: cf, type: cloudfront }
      - { id: cognito, type: cognito, label: User pool }
      - type: region
        label: Tokyo (ap-northeast-1)
        children:
          - { id: site, type: s3-bucket, label: Static site }
          - { id: apigw, type: api-gateway, label: REST API }
          - { id: ddb, type: dynamodb, label: Exams table, note: on-demand, PITR }
          - { id: secrets, type: secrets-manager }
          - type: vpc
            label: VPC 10.0.0.0/16
            children:
              - { id: igw, type: internet-gateway }
              - { id: vpce-ddb, type: vpc-endpoint, label: DynamoDB endpoint, note: Gateway }
              - { id: vpce-sm, type: vpc-endpoint, label: Secrets Manager endpoint, note: Interface }
              - type: az
                label: ap-northeast-1a
                children:
                  - type: public-subnet
                    label: Public subnet 10.0.0.0/24
                    children:
                      - { id: nat-a, type: nat-gateway }
                  - type: private-subnet
                    label: Private subnet 10.0.10.0/24
                    children:
                      - { id: fn-a, type: lambda, label: API function }
                      - { id: cache-a, type: elasticache, label: Redis primary }
              - type: az
                label: ap-northeast-1c
                children:
                  - type: public-subnet
                    label: Public subnet 10.0.1.0/24
                    children:
                      - { id: nat-c, type: nat-gateway }
                  - type: private-subnet
                    label: Private subnet 10.0.11.0/24
                    children:
                      - { id: fn-c, type: lambda, label: API function }
                      - { id: cache-c, type: elasticache, label: Redis replica }
edges:
  - { from: [examinee, teacher], to: waf, label: HTTPS }
  - { from: waf, to: cf }
  - { from: cf, to: site, label: OAC }
  - { from: cf, to: apigw, label: /api/* }
  - { from: apigw, to: cognito, label: JWT, style: dashed }
  - { from: apigw, to: [fn-a, fn-c] }
  - { from: fn-a, to: cache-a }
  - { from: fn-c, to: cache-c }
  - { from: [fn-a, fn-c], to: vpce-ddb }
  - { from: vpce-ddb, to: ddb }
  - { from: [fn-a, fn-c], to: vpce-sm }
  - { from: vpce-sm, to: secrets }
  - { from: fn-a, to: nat-a }
  - { from: fn-c, to: nat-c }
  - { from: [nat-a, nat-c], to: igw }
  - { from: igw, to: mail, label: SMTP over TLS }
`;
// A second one, with what is hard to lay out: AZs that differ in their edges, and services without any edge.
const AWS_ALTERNATIVE = `provider: aws
title: Alternative with a relational database
direction: right
nodes:
  - { id: users, type: users, label: Shoppers }
  - type: cloud
    children:
      - { id: cdn, type: cloudfront, label: CloudFront, note: WAF rate limit }
      - { id: auth, type: cognito, label: Cognito, note: groups for staff }
      - type: region
        label: Tokyo (ap-northeast-1)
        children:
          - { id: site, type: s3-bucket, label: Static site }
          - { id: hook, type: lambda, label: Sign-in hook, note: before token }
          - { id: sync, type: lambda, label: Key refresh, note: hourly }
          - { id: keys, type: s3-bucket, label: Public keys }
          - type: vpc
            label: VPC 10.0.0.0/16
            children:
              - { id: s3ep, type: vpc-endpoint, label: S3 endpoint }
              - type: az
                label: ap-northeast-1a
                children:
                  - type: private-subnet
                    label: Private 10.0.0.0/24
                    children:
                      - { id: api-a, type: lambda, label: API, note: Web Functions (via connector) }
                  - type: private-subnet
                    label: Isolated 10.0.10.0/24
                    children:
                      - { id: proxy-a, type: rds-proxy, label: RDS Proxy }
                      - { id: db-a, type: rds-instance, label: PostgreSQL, note: primary }
              - type: az
                label: ap-northeast-1c
                children:
                  - type: private-subnet
                    label: Private 10.0.1.0/24
                    children:
                      - { id: api-c, type: lambda, label: API, note: Web Functions (via connector) }
                  - type: private-subnet
                    label: Isolated 10.0.11.0/24
                    children:
                      - { id: proxy-c, type: rds-proxy, label: RDS Proxy }
                      - { id: db-c, type: rds-instance, label: PostgreSQL, note: standby }
          - { id: logs, type: cloudwatch, label: Logs and alarms }
          - { id: secret, type: secrets-manager, label: DB password }
edges:
  - { from: users, to: cdn, label: HTTPS }
  - { from: users, to: auth, label: Sign in }
  - { from: cdn, to: site, label: Pages }
  - { from: cdn, to: [api-a, api-c], label: /api }
  - { from: api-a, to: proxy-a, label: "5432" }
  - { from: api-c, to: proxy-c, label: "5432" }
  - { from: [proxy-a, proxy-c], to: db-a }
  - { from: api-a, to: s3ep }
  - { from: s3ep, to: keys }
  - { from: sync, to: keys, style: dashed }
  - { from: auth, to: hook }
`;
const ARCHITECTURE_MD = [
  '# Architecture',
  '',
  '## Component diagram',
  '',
  '```mermaid',
  'flowchart LR',
  '  U[Browser] --> CF[CloudFront]',
  '  CF --> S3[(S3 static site)]',
  '  CF --> APIGW[API Gateway]',
  '  APIGW --> L[Lambda]',
  '  L --> DDB[(DynamoDB)]',
  '```',
  '',
  '## Deployment diagram',
  '',
  '```cloud',
  AWS_DEPLOYMENT.trimEnd(),
  '```',
  '',
  '- The frontend is a static site in S3, served through CloudFront behind AWS WAF.',
  '- The API functions run in private subnets of two Availability Zones; DynamoDB and Secrets Manager are reached through VPC endpoints, and only mail goes out through the NAT gateways.',
  '',
  '### Alternative considered',
  '',
  '```cloud',
  AWS_ALTERNATIVE.trimEnd(),
  '```',
  '',
].join('\n');

// ---- CI/CD design ----
// scrum/tech/cicd.yaml and its notes, as written by the cicd skill (format: plugin/skills/cicd/pipeline-format.md).
const CICD = `name: Online exam system
service: github-actions
description: GitHub Actions builds and checks every push; each environment branch releases to its own environment (dev → dev, staging → staging, main → prod), and a change moves on only by promotion.
pipelines:
  - name: CI
    file: .github/workflows/ci.yml
    on: [pull request, push to story/*, push to dev, push to staging, push to main]
    jobs:
      - { name: install, kind: install, run: pnpm install --frozen-lockfile, description: pnpm store cached by lock file hash }
      - { name: lint, kind: lint, run: pnpm lint && pnpm typecheck, needs: [install], required: true }
      - name: unit-test
        kind: test
        run: pnpm test --coverage
        needs: [install]
        gate: "any coverage < 80% (scrum/config.json)"
        required: true
      - { name: audit, kind: security, run: pnpm audit --audit-level high && gitleaks detect, needs: [install], gate: a high or critical vulnerability, required: true }
      - { name: build, kind: build, run: pnpm build, needs: [lint, unit-test] , required: true }
      - { name: e2e, kind: e2e, run: pnpm e2e, needs: [build], required: true, description: Runs the Gherkin in scrum/backlog/features/ against a stack the job starts itself (docker compose) }
  - name: Release dev
    file: .github/workflows/release.yml
    on: push to dev
    jobs:
      - { name: migrate-dev, kind: migrate, environment: dev, run: pnpm db:migrate }
      - { name: deploy-dev, kind: deploy, environment: dev, needs: [migrate-dev], run: pnpm release:api --env dev }
      - { name: smoke-dev, kind: verify, environment: dev, needs: [deploy-dev], run: pnpm smoke --env dev }
  - name: Release staging
    file: .github/workflows/release.yml
    on: push to staging (promotion from dev)
    jobs:
      - { name: deploy-staging, kind: deploy, environment: staging, run: pnpm release:api --env staging }
      - { name: smoke-staging, kind: verify, environment: staging, needs: [deploy-staging], run: pnpm smoke --env staging }
  - name: Release prod
    file: .github/workflows/release.yml
    on: push to main (promotion from staging)
    jobs:
      - { name: approve-prod, kind: approval, environment: prod, description: "GitHub environment protection: the Product Owner approves" }
      - { name: deploy-prod, kind: deploy, environment: prod, needs: [approve-prod], run: pnpm release:api --env prod }
      - { name: verify-prod, kind: verify, environment: prod, needs: [deploy-prod], gate: 5xx rate above 1% in 15 minutes rolls back }
releases:
  - environment: dev
    trigger: Every push to dev (a Sprint merged into it)
    method: rolling
    migrations: Before the new version starts; additive changes only
    verify: Smoke tests against /health and one sample exam
    rollback: Redeploy the previous image tag
  - environment: staging
    trigger: Every push to staging (a promotion from dev)
    method: rolling
    verify: Smoke tests and the E2E suite against staging
    rollback: Redeploy the previous tag
  - environment: prod
    trigger: Every push to main (a promotion from staging)
    approval: Product Owner, in the GitHub environment "prod"
    method: blue-green
    migrations: Expand before the switch, contract in the next release
    verify: Health checks before the traffic switch; 5xx rate watched for 15 minutes
    rollback: Switch the traffic back to the previous colour
branches:
  environments: [dev, staging, main]
  work: story/<Story ID>
  merge: pull-request
  promotion: pull-request
  protection: [No direct pushes, CI jobs marked required must pass, 1 approving review, main accepts pull requests only from staging, No force pushes, No deletion]
cloudAccess:
  - { environment: dev, method: oidc, identity: "arn:aws:iam::111111111111:role/exam-ci-deploy", permissions: Release the application only; no infrastructure or IAM changes }
  - { environment: staging, method: oidc, identity: "arn:aws:iam::222222222222:role/exam-ci-deploy", permissions: Same as dev }
  - { environment: prod, method: oidc, identity: "arn:aws:iam::333333333333:role/exam-ci-deploy", permissions: Same as dev; usable only from the prod environment }
secrets:
  - { name: SMTP_PASSWORD, purpose: Sends score notifications by mail, store: "AWS Secrets Manager (exam/<env>/smtp)", environments: [dev, staging, prod], access: "The API's Lambda role of the same environment", rotation: Every 90 days }
  - { name: SESSION_SIGNING_KEY, purpose: Signs examinee sessions, store: "AWS Secrets Manager (exam/<env>/session)", environments: [dev, staging, prod], access: "The API's Lambda role of the same environment", rotation: "Every 30 days, automatic" }
  - { name: SLACK_WEBHOOK_URL, purpose: Release notifications, store: GitHub Actions secret, environments: [prod], access: The Deploy workflow }
`;
const CICD_NOTES = `# CI/CD notes

## Why GitHub Actions

The code is on GitHub, and environment protection rules give the production approval step without another tool (ADR-0003).

## Keeping CI fast

- The pnpm store and the Playwright browsers are cached by the hash of the lock file.
- lint, unit-test and audit run in parallel after install.

## When a secret leaks

Revoke it in Secrets Manager, deploy so that every function reads the new value, check CloudTrail for its use, and remove it from the git history.
`;

// ---- Database designs ----
// scrum/tech/db/<name>.yaml: a DynamoDB single-table design and a Redis cache, as written by the db-design skill.
const DB_EXAM = `name: Exam data
engine: dynamodb
description: Exams, questions and submissions in one table (ADR-0002), on-demand capacity, point-in-time recovery on.
tables:
  - name: exam
    description: Single-table design. Everything about one exam shares the partition key EXAM#<examId>.
    key: { pk: PK, sk: SK }
    ttl: expiresAt
    columns:
      - { name: PK, type: S, description: "EXAM#<examId>" }
      - { name: SK, type: S, description: "META, Q#<order> or SUB#<examineeId>" }
      - { name: GSI1PK, type: S, description: Set on submissions only }
      - { name: GSI1SK, type: S }
      - { name: title, type: S }
      - { name: minutes, type: N, check: 1 to 600 }
      - { name: teacherId, type: S }
      - { name: text, type: S, description: Question text (Markdown) }
      - { name: choices, type: L, description: "List of { id, text }" }
      - { name: answer, type: S, description: Id of the correct choice; never sent to examinees }
      - { name: email, type: S, pii: "Examinee's address; deleted with the exam" }
      - { name: answers, type: M, description: Question id to choice id }
      - { name: score, type: N }
      - { name: submittedAt, type: S, description: "ISO 8601, UTC" }
      - { name: expiresAt, type: N, description: "Epoch seconds; one year after the exam closes" }
    indexes:
      - { name: GSI1, pk: GSI1PK, sk: GSI1SK, projection: ALL, for: "An examinee's submissions, newest first" }
    entities:
      - { name: Exam, pk: "EXAM#<examId>", sk: META, attributes: [title, minutes, teacherId] }
      - { name: Question, pk: "EXAM#<examId>", sk: "Q#<order>", attributes: [text, choices, answer] }
      - { name: Submission, pk: "EXAM#<examId>", sk: "SUB#<examineeId>", gsi1pk: "EXAMINEE#<examineeId>", gsi1sk: "<submittedAt>", attributes: [email, answers, score, submittedAt, expiresAt] }
relations:
  - { from: Exam, to: Question, type: one-to-many, label: contains }
  - { from: Exam, to: Submission, type: one-to-many, label: receives }
accessPatterns:
  - { name: Open an exam with its questions, table: exam, condition: "PK = EXAM#<examId>", frequency: ~300/s at exam start }
  - { name: Submit answers, table: exam, condition: "PutItem PK = EXAM#<examId>, SK = SUB#<examineeId>, if not exists", frequency: ~300/s at exam end }
  - { name: Scores of an exam, table: exam, condition: "PK = EXAM#<examId> and begins_with(SK, SUB#)", frequency: a few per minute }
  - { name: An examinee's history, table: exam, index: GSI1, condition: "GSI1PK = EXAMINEE#<examineeId>, newest first", frequency: ~10/min }
`;
const DB_EXAM_NOTES = `# Exam data: design notes

## Why a single table

An exam, its questions and its submissions are read together when an exam starts and when it is graded, so they share one partition: one Query returns everything.

## This change (US-014)

- Added the Question item type and its access pattern.
- No existing data is affected; no migration is needed.
`;
const DB_CACHE = `name: Session cache
engine: redis
description: ElastiCache for Redis. Losing it only costs examinees their unsaved answers, which the client keeps too.
keys:
  - pattern: "exam:session:<sessionId>"
    type: hash
    ttl: 3h
    purpose: Answers in progress, so that a reload does not lose them
    fields: [examId, examineeId, answers, updatedAt]
    pii: true
  - pattern: "exam:<examId>:questions"
    type: json
    ttl: "10m (+ up to 60s random)"
    purpose: Questions of an exam, so that 300 examinees starting together do not hit DynamoDB 300 times
  - pattern: "ratelimit:<examineeId>"
    type: string
    ttl: 1m
    purpose: Submission rate limit
accessPatterns:
  - { name: Save answers in progress, table: "exam:session:<sessionId>", condition: HSET answers, frequency: every 10 s per examinee }
  - { name: Load the questions, table: "exam:<examId>:questions", condition: "GET, else read DynamoDB and SET", frequency: ~300/s at exam start }
`;

// ---- Non-ASCII samples ----
// Chinese note written by the agent: "The mockup for US-016 is ready and waiting for approval"
const ZH_NOTE = 'US-016 \u7684 mockup \u5df2\u751f\u6210\uff0c\u7b49\u5f85\u786e\u8ba4';
// Chinese theme name ("Calm Blue") shown next to the English one.
const ZH_THEME = '\u9759\u8c27\u84dd';
// A Gherkin feature with Simplified Chinese text after the English keywords.
const ZH_FEATURE = `@US-014
Feature: \u8bb2\u5e08\u6dfb\u52a0\u5355\u9009\u9898

  Background:
    Given \u8bb2\u5e08 "\u738b\u8001\u5e08" \u5df2\u7ecf\u767b\u5f55

  Scenario: \u6b63\u5e38\u6d41\u7a0b
    When \u4ed6\u6dfb\u52a0\u4e00\u9053\u5355\u9009\u9898
    Then \u9875\u9762\u663e\u793a "\u4fdd\u5b58\u6210\u529f"
    And \u6570\u636e\u88ab\u4fdd\u5b58

  @validation
  Scenario Outline: \u8f93\u5165\u4e0d\u5408\u6cd5
    When \u4ed6\u8f93\u5165 <count> \u4e2a\u9009\u9879
    Then \u9875\u9762\u663e\u793a "<message>"

    Examples:
      | count | message            |
      | 1     | \u81f3\u5c11\u9700\u8981 2 \u4e2a\u9009\u9879  |
      | 11    | \u6700\u591a\u53ea\u80fd\u6709 10 \u4e2a\u9009\u9879 |
`;
// A Gherkin feature with Japanese text after the English keywords.
const JA_FEATURE = `@US-015
Feature: \u53d7\u9a13\u8005\u304c\u8a66\u9a13\u3092\u53d7\u3051\u308b

  Background:
    Given \u53d7\u9a13\u8005 "\u7530\u4e2d" \u304c\u30ed\u30b0\u30a4\u30f3\u3057\u3066\u3044\u308b

  Scenario: \u6b63\u5e38\u7cfb
    When \u5236\u9650\u6642\u9593\u5185\u306b\u89e3\u7b54\u3057\u3066\u63d0\u51fa\u3059\u308b
    Then \u753b\u9762\u306b "\u63d0\u51fa\u3057\u307e\u3057\u305f" \u3068\u8868\u793a\u3055\u308c\u308b
    And \u89e3\u7b54\u304c\u4fdd\u5b58\u3055\u308c\u308b

  Scenario: \u6642\u9593\u5207\u308c
    When \u5236\u9650\u6642\u9593\u3092\u904e\u304e\u308b
    Then \u89e3\u7b54\u304c\u81ea\u52d5\u3067\u63d0\u51fa\u3055\u308c\u308b
`;

// The theme previews are built from real shadcn/ui components by fixture/design-workbench (`pnpm fixture` builds
// them first). Without that build, for example in the tests, a note stands in for each preview.
const THEME_BUILD = path.resolve(here, '..', 'fixture', 'design-workbench', 'dist', 'themes');
const themeHtml = (id, name) => {
  const built = path.join(THEME_BUILD, `${id}.html`);
  if (fs.existsSync(built)) return fs.readFileSync(built, 'utf8');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>${name}</title></head>
<body style="font-family:system-ui,sans-serif;padding:32px"><h1>${name}</h1>
<p>This preview has not been built. Run <code>pnpm fixture</code> in packages/dashboard: it builds the previews from shadcn/ui components in fixture/design-workbench.</p></body></html>
`;
};

// The mockup app is built by the same workbench (`pnpm fixture` builds it first). Its pages come from the workbench's
// route table, which is plain data that Node can import; without the build, a note stands in for the app.
const WORKBENCH = path.resolve(here, '..', 'fixture', 'design-workbench');
const MOCKUP_BUILD = path.join(WORKBENCH, 'dist', 'mockup', 'index.html');
const { ENTRY: MOCKUP_ENTRY, PAGES: MOCKUP_PAGES } = await import(pathToFileURL(path.join(WORKBENCH, 'src', 'mockup', 'pages.ts')).href);
const mockupPagesJson = () => JSON.stringify({
  schemaVersion: 1,
  entry: MOCKUP_ENTRY,
  pages: MOCKUP_PAGES.map(({ id, title, route, stories, states, links }) => ({ id, title, route, stories, states, links })),
}, null, 2) + '\n';
const mockupAppHtml = () => fs.existsSync(MOCKUP_BUILD) ? fs.readFileSync(MOCKUP_BUILD, 'utf8') : `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Mockup</title></head>
<body style="font-family:system-ui,sans-serif;padding:32px"><h1>Mockup app</h1>
<p>The mockup app has not been built. Run <code>pnpm fixture</code> in packages/dashboard: it builds the app from shadcn/ui components in fixture/design-workbench.</p></body></html>
`;

const DESIGN_SYSTEM = `# Design system

## Colors

| Token | Light | Dark | Used for |
| --- | --- | --- | --- |
| primary | \`#2563eb\` | \`#60a5fa\` | The primary action, links, the selected item |
| surface | \`#ffffff\` | \`#131c2e\` | Cards, dialogs, inputs |
| success | \`#15803d\` | \`#4ade80\` | Saved, passed |
| error | \`#b91c1c\` | \`#f87171\` | Validation errors, failed, destructive actions |

## Typography

Body text is 16px with a line height of 1.6.

## Motion

Motion explains a change of state. Nothing moves for decoration, and nothing moves while a student is reading a question.

### Tokens

| Token | Value | Used for |
| --- | --- | --- |
| duration-fast | 150ms | Hover, press, focus, tooltips, menus |
| duration-base | 200ms | Switches, tabs, accordions, notifications |
| duration-slow | 280ms | Dialogs, page transitions, progress |
| ease-enter | \`cubic-bezier(.2,0,0,1)\` | Elements that enter or change |
| ease-exit | \`cubic-bezier(.4,0,1,1)\` | Elements that leave |

In code these are the CSS variables \`--duration-fast\`, \`--duration-base\`, \`--duration-slow\`, \`--ease-enter\` and \`--ease-exit\`. Do not write a duration or an easing as a literal value.

### Which motion on which occasion

| Occasion | Motion | Duration | Easing |
| --- | --- | --- | --- |
| Hover and focus | Background and border color | fast | enter |
| Press a button | Scale to 0.97 and back | fast | enter |
| Open a menu or tooltip | Fade in, move 4px | fast | enter |
| Open a dialog | Fade in and scale from 0.96; the backdrop fades | slow | enter |
| Close a dialog or dismiss a notification | Fade out, no scale | base | exit |
| Notification appears | Slide in 24px from the right | base | enter |
| Expand and collapse | Height, content fades | base | enter |
| Go to the next question | New content fades in and moves up 8px | slow | enter |
| Loading longer than 300ms | Skeleton shimmer in place of the content | 1.4s loop | linear |
| Submitting | Spinner inside the button; the button is disabled | 0.7s loop | linear |
| The countdown reaches 5 minutes | The timer changes color once. It does not blink | base | enter |

### Rules

- Animate only \`opacity\` and \`transform\` (and colors). Do not animate \`width\`, \`height\`, \`top\` or \`left\`; for expand and collapse use the grid-rows technique.
- An element leaves faster than it enters, and never longer than 300ms.
- At most one thing moves at a time in the exam page.
- With \`prefers-reduced-motion: reduce\`, every transition and animation is switched off; loading still shows the skeleton, without the shimmer.
`;

const mockupHtml = (title, body) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>${title}</title>
<style>body{margin:0;font-family:system-ui,sans-serif;background:#f8fafc;color:#0f172a}
header{background:#0f172a;color:#fff;padding:14px 24px;display:flex;justify-content:space-between}
main{padding:24px;max-width:720px;margin:auto} .q{background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:20px;margin-bottom:16px}
label{display:block;padding:8px 0} footer{position:fixed;bottom:0;left:0;right:0;background:#fff;border-top:1px solid #e2e8f0;padding:12px 24px;text-align:right}
button{background:#2563eb;color:#fff;border:0;border-radius:8px;padding:10px 20px}</style></head>
<body><header><b>${title}</b><span>29:59 left</span></header><main>${body}</main>
<footer><button>Submit</button></footer></body></html>
`;

export function makeFixture(target) {
  const root = target ? path.resolve(target) : fs.mkdtempSync(path.join(os.tmpdir(), 'scrum-fixture-'));
  fs.rmSync(path.join(root, 'scrum'), { recursive: true, force: true });
  fs.mkdirSync(root, { recursive: true });
  const env = { ...process.env, SCRUM_PROJECT_DIR: root };
  delete env.CLAUDE_PROJECT_DIR;
  const scrum = (...args) => execFileSync(process.execPath, [CLI, ...args], { env, cwd: root, encoding: 'utf8' });
  const json = (...args) => JSON.parse(scrum(...args));
  const write = (rel, content) => {
    const f = path.join(root, 'scrum', rel);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, content);
  };

  // The Backlog starts with the setup Stories (US-001 to US-012), which Sprint 0 below finishes
  scrum('init', '--name', 'Online Exam System');
  scrum('config', 'set', 'hasUi=true', 'usesCloud=true', 'coverageThreshold=85', 'uiLibrary=shadcn/ui');

  // ---- Product ----
  write('product/goal.md', `# Product Goal\n\nLet instructors at training companies publish an online exam **within 10 minutes**, and let examinees answer smoothly on both phones and computers.\n\n## Target platforms\n\n| Platform | Goal |\n| --- | --- |\n| Web (desktop) | Full functionality |\n| Web (mobile) | Full functionality for examinees |\n\n## Languages\n\n- English (launch)\n- Japanese (later)\n`);
  write('product/personas.md', `# Personas\n\n## Teacher\n\nWrites questions, publishes exams and reviews scores. Not very comfortable with computers and wants as few steps as possible.\n\n## Student\n\nTakes exams and checks scores. Mostly on a phone.\n`);
  write('product/nfr.md', `# Non-functional requirements\n\n| ID | Category | Requirement |\n| --- | --- | --- |\n| NFR-1 | Performance | The exam page shows its first screen within 2 seconds (on 4G) |\n| NFR-2 | Availability | Answers are not lost when the connection drops and comes back during an exam |\n| NFR-3 | Security | Examinees can only see their own answer sheets |\n`);

  // ---- Backlog ----
  const setupIds = JSON.parse(fs.readFileSync(path.join(root, 'scrum', 'backlog', 'backlog.json'), 'utf8')).items.filter((i) => i.key).map((i) => i.id);
  const SETUP = setupIds.length;
  // [title, summary, persona, activity, release]. The first six are the ones the Sprints below work on.
  const stories = [
    ['教师创建考试', '作为教师，我想创建一场考试并设定时长，以便发布给学生。', 'teacher', 'prepare', 'mvp'],
    ['教师添加单选题', '作为教师，我想给考试添加单选题。', 'teacher', 'prepare', 'mvp'],
    ['学生参加考试', '作为学生，我想在限定时间内作答并提交。', 'student', 'take', 'mvp'],
    ['考试倒计时与自动交卷', '作为学生，我想看到剩余时间，并在时间到时自动提交我的答案。', 'student', 'take', 'mvp'],
    ['学生查看成绩', '作为学生，我想在交卷后看到自己的成绩。', 'student', 'review', 'mvp'],
    ['教师查看成绩汇总', '作为教师，我想看到所有学生的成绩。', 'teacher', 'review', 'mvp'],
    ['断线后继续作答', '作为学生，我想在网络恢复后继续作答。', 'student', 'take', 'mvp'],
    ['把成绩导出为 Excel', '作为教师，我想把成绩导出为 Excel。', 'teacher', 'review', 'later'],
    // No step of any happy path: it is in the Backlog, but not on the Story Map.
    ['把数据库备份迁移到另一个区域', '把考试数据的每日备份保存到第二个区域，并在 IaC 中定义。', null, null, 'later'],
    // The rest of the long happy path: US-022 to US-038, all not refined yet.
    ['导入学生名单', '作为教师，我想导入学生名单。', 'teacher', 'invite', 'mvp'],
    ['发送邀请', '作为教师，我想向学生发送考试邀请。', 'teacher', 'invite', 'mvp'],
    ['邀请邮件无法送达', '学生的邮箱地址无效或邮件被退回时，教师能看到哪些邀请没有送达。', 'teacher', 'invite', 'mvp'],
    ['重新发送失败的邀请', '作为教师，我想对发送失败的邀请重新发送。', 'teacher', 'invite', 'mvp'],
    ['改用短信通知学生', '作为教师，我想在邮件一直发不出去时改用短信通知学生。', 'teacher', 'invite', 'later'],
    ['邀请链接过期后重新生成', '作为教师，我想给邀请链接已过期的学生重新生成邀请。', 'teacher', 'invite', 'later'],
    ['自定义邀请邮件的内容', '作为教师，我想修改邀请邮件的标题和正文。', 'teacher', 'invite', 'later'],
    ['打开邀请', '作为学生，我想打开收到的考试邀请。', 'student', 'signin', 'mvp'],
    ['确认身份', '作为学生，我想在考试前确认自己的身份。', 'student', 'signin', 'mvp'],
    ['身份确认失败', '学生的身份信息对不上时，看到原因并可以联系教师。', 'student', 'signin', 'mvp'],
    ['阅读考试规则', '作为学生，我想在开始前阅读考试规则。', 'student', 'signin', 'mvp'],
    ['批改主观题', '作为教师，我想批改主观题的答案。', 'teacher', 'grade', 'mvp'],
    ['暂存未批改完的答卷', '作为教师，我想中途保存批改进度，之后接着批改。', 'teacher', 'grade', 'later'],
    ['多位教师分工批改', '作为教师，我想把答卷分给几位教师分别批改。', 'teacher', 'grade', 'later'],
    ['公布成绩', '作为教师，我想公布考试成绩。', 'teacher', 'grade', 'mvp'],
    ['提出申诉', '作为学生，我想对成绩提出申诉。', 'student', 'appeal', 'mvp'],
    ['查看申诉结果', '作为学生，我想看到申诉的处理结果。', 'student', 'appeal', 'mvp'],
  ];
  for (const [title, summary, persona, activity, release] of stories) {
    const item = json('backlog', 'add', '--title', title, '--summary', summary, ...(persona ? ['--persona', persona, '--activity', activity] : []), '--release', release);
    write(`backlog/stories/${item.id}.md`, `# ${item.id} ${title}\n\n${summary}\n\n## 验收标准\n\n- 正常流程可以从头到尾走通\n- 输入无效时给出明确的提示\n- 满足 NFR-1\n\n## 备注\n\n> 由演示数据生成。\n`);
  }
  const feature = (id, title) => write(`backlog/features/${id}.feature`, `@${id}\nFeature: ${title}\n\n  Background:\n    Given the teacher "Ms. Wang" is signed in\n\n  Scenario: Normal flow\n    When she completes "${title}"\n    Then the page shows "Saved"\n    And the data is stored\n\n  @validation\n  Scenario Outline: Invalid input\n    When she enters a duration of <minutes> minutes\n    Then the page shows "<message>"\n\n    Examples:\n      | minutes | message                            |\n      | 0       | Duration must be greater than 0    |\n      | 1000    | Duration cannot be longer than 600 |\n`);
  // Each Story plans only the steps it needs (tdd and code-review are always added).
  const ready = (id, points, pages, steps, gherkin) => {
    if (gherkin) write(`backlog/features/${id}.feature`, gherkin);
    else feature(id, stories[Number(id.slice(3)) - 1 - SETUP][0]);
    scrum('backlog', 'update', id, `points=${points}`, 'type=feature', 'changes=behavior,ui', 'hasUi=true', `pages=${pages}`, `steps=${steps}`, 'status=ready');
  };
  ready('US-013', 3, 'exam-new', 'design,ui-review');
  ready('US-014', 5, 'question-edit', 'mockup,design,iac,ui-review', ZH_FEATURE);
  ready('US-015', 8, 'exam', 'mockup,ui-review', JA_FEATURE);
  ready('US-016', 3, 'exam', 'mockup,design,ui-review');
  ready('US-017', 2, 'result', 'ui-review');
  ready('US-018', 5, 'scores', 'mockup,design,ui-review');

  // One long happy path (six activities, a step with several other Stories, Stories that follow another one) and a
  // short one, so that the board shows how each of these looks.
  write('product/story-map.json', JSON.stringify({
    schemaVersion: 1,
    personas: [
      { id: 'teacher', name: '教师', description: '出题、发布考试、查看成绩' },
      { id: 'student', name: '学生', description: '参加考试、查看成绩' },
    ],
    happyPaths: [
      { id: 'exam', title: '举行一场考试', description: '教师创建考试、添加题目并发布。学生在限定时间内在线作答，答案会随时保存。' },
      { id: 'scores', title: '查看成绩', description: '考试结束后，每个学生看到自己的成绩，教师看到所有学生的成绩。' },
    ],
    activities: [
      { id: 'invite', title: '邀请学生', persona: 'teacher', happyPath: 'exam', steps: [
        { id: 'import', title: '导入学生名单', description: '教师上传学生名单，确认导入的人数和姓名无误。', stories: ['US-022'], happyStory: 'US-022' },
        // US-025 deals with what US-024 brings up, and US-026 with what US-025 brings up; US-027 and US-028 are side by side with US-024.
        { id: 'send', title: '发送邀请', description: '教师向名单上的学生发送考试邀请，并看到每封邀请的发送结果。', stories: ['US-023', 'US-024', 'US-025', 'US-026', 'US-027', 'US-028'], happyStory: 'US-023', follows: { 'US-025': 'US-024', 'US-026': 'US-025' } },
      ] },
      { id: 'prepare', title: '准备考试', persona: 'teacher', happyPath: 'exam', steps: [
        { id: 'create', title: '创建考试', description: '教师创建一场考试，设定名称、时长和日期。考试先保存为草稿。', stories: ['US-013'], happyStory: 'US-013' },
        { id: 'questions', title: '编辑题目', description: '教师添加单选题及其答案，然后发布考试。', stories: ['US-014'], happyStory: 'US-014' },
      ] },
      { id: 'signin', title: '进入考场', persona: 'student', happyPath: 'exam', steps: [
        { id: 'open', title: '打开邀请', description: '学生打开收到的邀请，看到考试的名称和时间。', stories: ['US-029'], happyStory: 'US-029' },
        { id: 'identity', title: '确认身份', description: '学生确认自己的身份，之后才能进入考试。', stories: ['US-030', 'US-031'], happyStory: 'US-030' },
        { id: 'rules', title: '阅读规则', description: '学生阅读考试规则，确认后开始考试。', stories: ['US-032'], happyStory: 'US-032' },
      ] },
      { id: 'take', title: '参加考试', persona: 'student', happyPath: 'exam', steps: [
        { id: 'answer', title: '作答', description: '学生打开考试，逐题作答。每个答案在作答时就会保存。', stories: ['US-015', 'US-019'], happyStory: 'US-015' },
        { id: 'submit', title: '交卷', description: '学生在时间结束前交卷，并看到答案已被收到。', stories: ['US-016'], happyStory: 'US-016' },
      ] },
      { id: 'grade', title: '批改答卷', persona: 'teacher', happyPath: 'exam', steps: [
        { id: 'open-questions', title: '批改主观题', description: '教师逐份批改主观题的答案并给出分数。', stories: ['US-033', 'US-034', 'US-035'], happyStory: 'US-033' },
        { id: 'publish', title: '公布成绩', description: '教师确认全部批改完成后，向学生公布成绩。', stories: ['US-036'], happyStory: 'US-036' },
      ] },
      { id: 'appeal', title: '处理申诉', persona: 'student', happyPath: 'exam', steps: [
        { id: 'file', title: '提出申诉', description: '学生对某道题的得分提出申诉，并说明理由。', stories: ['US-037'], happyStory: 'US-037' },
        { id: 'decision', title: '查看处理结果', description: '学生看到申诉的处理结果和调整后的成绩。', stories: ['US-038'], happyStory: 'US-038' },
      ] },
      { id: 'review', title: '查看成绩', persona: null, happyPath: 'scores', steps: [
        { id: 'own', title: '自己的成绩', description: '学生打开结果，看到得分以及哪些题答对了。', stories: ['US-017'], happyStory: 'US-017' },
        { id: 'all', title: '成绩汇总', description: '教师在一张表里看到这场考试所有学生的成绩。', stories: ['US-018', 'US-020'], happyStory: 'US-018' },
      ] },
    ],
  }, null, 2) + '\n');

  // ---- Tech ----
  write('tech/adr/ADR-0001-frontend-framework.md', `# ADR-0001 Use React + Vite for the frontend\n\n- Status: accepted\n- Date: 2026-12-01\n\n## Context\n\nBoth desktop and mobile browsers must be supported.\n\n## Decision\n\nUse React + Vite + TypeScript.\n\n## Consequences\n\n- Mature ecosystem with many component libraries to choose from\n- Routing and data fetching have to be handled by us\n`);
  write('tech/adr/ADR-0002-database.md', `# ADR-0002: Use DynamoDB as the database

- Status: Proposed
- Date: 2026-01-15

## Context

Writes are concentrated during exams (NFR-P-001), and the read and write patterns are simple.

## Decision

Use DynamoDB with a single-table design.

## Options considered

Excluded before scoring: none

Weights: as in selection-criteria.md.

| Criterion (weight) | DynamoDB | Aurora Serverless |
| --- | --- | --- |
| C1 Project fit (30) | 5: absorbs the write peak during exams without tuning (NFR-P-001) | 4: handles the peak, but scaling up lags behind sudden load |
| C2 Team stack fit (20) | 3: the team has used it once; single-table design is new to them | 5: the team works with PostgreSQL every day |
| C3 Scalability (10) | 5: scales with no capacity planning | 4: scales within the configured ACU range |
| C4 Maintainability (15) | 5: fully managed, no version upgrades | 4: managed, but major version upgrades must be planned |
| C5 Cost (10) | 5: pay per request, close to zero outside exams | 3: a minimum capacity is billed all the time |
| C6 Security (10) | 4: IAM per table, encryption by default | 4: encryption by default, needs a VPC and secrets for the connection |
| C7 Fit with the other choices (5) | 5: native to Lambda, no connection pooling | 3: needs RDS Proxy for Lambda |
| **Weighted total** | **4.50** | **4.05** |

## Rationale

DynamoDB wins on project fit, cost and maintainability; Aurora is ahead only on team stack fit. The access patterns are known and few, so the team's learning cost is limited.

## What is given up

Ad hoc queries and joins; reports that need them will have to export the data.
`);
write('tech/adr/selection-criteria.md', `# Selection criteria

## The team

Three developers: TypeScript and React daily, PostgreSQL daily, AWS Lambda in one past project.

## Constraints

AWS (an existing company contract).

## Weights

| Criterion | Weight | Why |
| --- | --- | --- |
| C1 Project fit | 30 | The exam peak (NFR-P-001) is the hardest requirement. |
| C2 Team stack fit | 20 | A small team with a fixed release date. |
| C3 Scalability | 10 | Growth is gradual after the first release. |
| C4 Maintainability | 15 | The system is run for years by the same small team. |
| C5 Cost | 10 | Load is idle outside exams. |
| C6 Security | 10 | Exam answers are personal data (NFR-S-001). |
| C7 Fit with the other choices | 5 | Mostly covered by the cloud constraint. |
`);
  write('tech/architecture/architecture.md', ARCHITECTURE_MD);
  write('tech/api/openapi.yaml', `openapi: 3.1.0
info:
  title: Online Exam System API
  version: 0.2.0
tags:
  - name: exams
    description: Exams
  - name: submissions
    description: Answer sheets
paths:
  /exams:
    get:
      tags: [exams]
      summary: List exams
      responses:
        '200':
          description: OK
          content:
            application/json:
              schema:
                type: array
                items:
                  $ref: '#/components/schemas/Exam'
    post:
      tags: [exams]
      summary: Create an exam
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/ExamInput'
      responses:
        '201':
          description: Created
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/Exam'
        '400':
          description: Invalid input
  /exams/{examId}/submissions:
    post:
      tags: [submissions]
      summary: Submit answers
      parameters:
        - name: examId
          in: path
          required: true
          schema:
            type: string
      requestBody:
        content:
          application/json:
            schema:
              type: object
              required: [answers]
              properties:
                answers:
                  type: array
                  items:
                    type: integer
      responses:
        '201':
          description: Submitted
components:
  schemas:
    ExamInput:
      type: object
      required: [title, minutes]
      properties:
        title:
          type: string
        minutes:
          type: integer
          minimum: 1
          maximum: 600
    Exam:
      type: object
      properties:
        id:
          type: string
        title:
          type: string
        minutes:
          type: integer
`);
  write('tech/db/exam.yaml', DB_EXAM);
  write('tech/db/exam.md', DB_EXAM_NOTES);
  write('tech/db/cache.yaml', DB_CACHE);
  write('tech/cicd.yaml', CICD);
  write('tech/cicd.md', CICD_NOTES);
  scrum('env', 'add', '--name', 'dev', '--kind', 'dev', '--provider', 'aws', '--account-id', '111111111111', '--region', 'ap-northeast-1', '--profile', 'exam-dev');
  scrum('env', 'add', '--name', 'staging', '--kind', 'staging', '--provider', 'aws', '--account-id', '222222222222', '--region', 'ap-northeast-1', '--profile', 'exam-stg');
  scrum('env', 'set-iac', 'terraform');

  // ---- Design ----
  const calm = `Calm Blue (${ZH_THEME})`;
  write('design/themes/calm.html', themeHtml('calm', calm));
  write('design/themes/warm.html', themeHtml('warm', 'Warm Orange'));
  write('design/themes/dark.html', themeHtml('dark', 'Dark Professional'));
  write('design/design-system.md', DESIGN_SYSTEM);
  // A single-page mockup from before the mockup app, which the dashboard still shows.
  write('design/mockups/US-013/exam-new.html', mockupHtml('Create an exam', '<div class="q"><label>Exam name <input></label><label>Duration (minutes) <input type="number" value="30"></label></div>'));
  write('design/mockups/index.html', mockupAppHtml());
  write('design/mockups/pages.json', mockupPagesJson());

  // ---- Governance ----
  write('governance/checks/no-console.mjs', `#!/usr/bin/env node\nimport fs from 'node:fs';\nconst bad = process.argv.slice(2).filter((f) => /console\\.log/.test(fs.readFileSync(f, 'utf8')));\nif (bad.length) { console.error('console.log must not be committed: ' + bad.join(', ')); process.exit(1); }\n`);
  scrum('constitution', 'add', '--title', 'No console.log left behind', '--rule', 'Product code must not contain console.log. Use the logger for logging.', '--check', 'script', '--script', 'checks/no-console.mjs', '--applies-to', 'src/**/*.ts,src/**/*.tsx', '--rationale', 'Keeps debug output out of production');
  scrum('constitution', 'add', '--title', 'Error messages are friendly to the user', '--rule', 'An error message shown to the user must say what went wrong and what to do next. Never show a raw stack trace.', '--check', 'llm', '--applies-to', 'src/**/*.tsx');


  // Approvals that already have a decision
  const a1 = json('approval', 'request', '--type', 'backlog', '--title', 'First Product Backlog', '--summary', '8 Stories, 7 of them in the MVP', '--artifact', 'scrum/product/story-map.json');
  scrum('approval', 'decide', a1.id, 'approved');
  const a2 = json('approval', 'request', '--type', 'adr', '--title', 'ADR-0001 Frontend framework', '--artifact', 'scrum/tech/adr/ADR-0001-frontend-framework.md');
  scrum('approval', 'decide', a2.id, 'rejected', '--comment', 'Please add a comparison with Vue');

  // ---- Sprint 0 (closed): the user chose to lay the whole foundation before the first Story of the product ----
  scrum('sprint', 'create', '--goal', 'The foundation is laid: an empty project is released to the dev environment', '--stories', setupIds.join(','), '--deadline', DEADLINE);
  scrum('sprint', 'step', 'implement');
  for (const id of setupIds) {
    scrum('story', 'start', id);
    scrum('story', 'done', id);
  }
  scrum('sprint', 'step', 'acceptance');
  write('sprints/sprint-00/acceptance.json', JSON.stringify({
    schemaVersion: 1,
    sprint: 0,
    stories: [
      { id: setupIds[0], passed: true, attempts: 1, scenarios: [], criteria: [
        { item: 'The Product Goal, the personas and the core scenarios are written down', passed: true },
        { item: 'The Story Map and the initial Product Backlog are approved by the user', passed: true, note: 'Approved as the first Product Backlog' } ], dod: [] },
      { id: setupIds[setupIds.length - 1], passed: true, attempts: 2, scenarios: [{ name: 'Health check', status: 'passed' }], criteria: [
        { item: 'A merge into the development branch releases to the dev environment', passed: true },
        { item: 'The smoke tests pass on the dev environment', passed: true, note: 'Passed after the health check path was fixed' } ], dod: [] },
    ],
    updatedAt: new Date().toISOString(),
  }, null, 2) + '\n');
  write('sprints/sprint-00/retrospective.md', `# Retrospective (Sprint 0)\n\n## What went well\n\n- Every decision has an ADR\n\n## What to improve\n\n- The cloud account arrived late, so the dev environment was created on the last day\n\n## Improvement actions\n\n1. Ask for accounts and access before planning the Sprint that needs them\n`);
  scrum('sprint', 'step', 'retrospective');
  scrum('sprint', 'close', '--goal-achieved', 'true');

  // ---- Sprint 1 (closed) ----
  scrum('sprint', 'create', '--goal', 'A teacher can create an exam with single-choice questions', '--stories', 'US-013,US-014,US-015', '--deadline', DEADLINE);
  scrum('sprint', 'step', 'implement');
  for (const id of ['US-013', 'US-014']) {
    scrum('story', 'start', id);
    scrum('story', 'step', id, 'tdd');
    scrum('story', 'done', id);
  }
  scrum('story', 'start', 'US-015');
  scrum('story', 'step', 'US-015', 'mockup');
  scrum('sprint', 'step', 'acceptance');
  write('sprints/sprint-01/code-review.md', `# Code review (Sprint 1)\n\n| Severity | Location | Finding | Status |\n| --- | --- | --- | --- |\n| major | \`src/exam/create.ts:42\` | The duration has no upper bound check | Fixed |\n| minor | \`src/exam/form.tsx:10\` | The component is too long | Fixed |\n`);
  write('sprints/sprint-01/ui-review.md', `# UI review (Sprint 1)\n\n- [x] The create-exam page matches the mockup\n- [x] The mobile layout has no horizontal scrolling\n- [ ] The color contrast of form error messages is too low (recorded, to be handled in the next Sprint)\n`);
  write('sprints/sprint-01/acceptance.json', JSON.stringify({
    schemaVersion: 1,
    sprint: 1,
    stories: [
      { id: 'US-013', passed: true, attempts: 1, scenarios: [{ name: 'Normal flow', status: 'passed' }, { name: 'Invalid input', status: 'passed' }], dod: [
        { item: 'E2E tests pass for every Gherkin scenario', passed: true }, { item: 'Unit-test coverage is at or above the threshold for every kind', passed: true, note: 'line 88.4% / branch 85.6% / function 92.5% / statement 87.9%' }, { item: 'UI review passed', passed: true }, { item: 'CI passed', passed: true } ] },
      { id: 'US-014', passed: true, attempts: 2, scenarios: [{ name: 'Normal flow', status: 'passed' }, { name: 'Invalid input', status: 'passed' }], dod: [
        { item: 'E2E tests pass for every Gherkin scenario', passed: true, note: 'Fixed after the first failure' }, { item: 'Unit-test coverage is at or above the threshold for every kind', passed: true }, { item: 'UI review passed', passed: null, note: 'Not applicable' } ] },
      { id: 'US-015', passed: false, attempts: 3, scenarios: [{ name: 'Normal flow', status: 'passed' }, { name: 'Invalid input', status: 'failed', error: 'expected "Duration must be greater than 0" but page showed "Bad Request"' }, { name: 'Offline', status: 'skipped' }], dod: [
        { item: 'E2E tests pass for every Gherkin scenario', passed: false }, { item: 'Unit-test coverage is at or above the threshold for every kind', passed: false, note: 'branch 71.2%' } ] },
    ],
    updatedAt: new Date().toISOString(),
  }, null, 2) + '\n');
  write('sprints/sprint-01/report.json', JSON.stringify({
    schemaVersion: 1, sprint: 1, goal: 'A teacher can create an exam with single-choice questions', goalAchieved: true,
    stories: { planned: 3, done: 2, carriedOver: ['US-015'] }, points: { planned: 16, done: 8 },
    code: {
      modules: [
        { name: 'Frontend', kind: 'frontend', paths: ['web/src'], linesOfCode: 1020, linesAdded: 1100, linesDeleted: 80, filesChanged: 22 },
        { name: 'Backend', kind: 'backend', paths: ['api/src'], linesOfCode: 880, linesAdded: 960, linesDeleted: 60, filesChanged: 18 },
        { name: 'IaC', kind: 'iac', paths: ['infra'], linesOfCode: 240, linesAdded: 250, linesDeleted: 30, filesChanged: 8 },
      ],
    },
    tests: { unit: 96, e2e: 6, unitDensity: 44.9, coverage: { line: 88.4, branch: 85.6, function: 92.5, statement: 87.9 } },
    codeReview: { critical: 0, major: 1, minor: 4, unresolved: 0 }, uiReview: { issues: 3, unresolved: 1 },
    acceptanceFailures: 1, generatedAt: new Date().toISOString(),
  }, null, 2) + '\n');
  write('sprints/sprint-01/retrospective.md', `# Retrospective (Sprint 1)\n\n## What went well\n\n- The TDD rhythm was steady\n\n## What to improve\n\n- US-015 was underestimated and should have been split\n\n## Improvement actions\n\n1. Split any Story larger than 5 points during Refinement\n`);
  scrum('sprint', 'step', 'retrospective');
  scrum('sprint', 'close', '--goal-achieved', 'true');

  // ---- Sprint 2 (in progress) ----
  scrum('sprint', 'create', '--goal', 'A student can finish an exam within the time limit and see the score', '--stories', 'US-015,US-016,US-017', '--deadline', DEADLINE);
  scrum('sprint', 'step', 'implement');
  scrum('story', 'start', 'US-015');
  scrum('story', 'step', 'US-015', 'tdd');
  scrum('story', 'done', 'US-015');
  scrum('story', 'start', 'US-016');
  scrum('story', 'step', 'US-016', 'mockup');
  scrum('event', '--type', 'note', '--message', ZH_NOTE);

  // ---- Approvals waiting for a decision ----
  const pending = {};
  pending.theme = json('approval', 'request', '--type', 'theme', '--title', 'Choose the UI theme', '--summary', 'Three candidate themes were prepared from the Product Goal. "Calm Blue" is recommended.',
    '--option', `calm=${calm}=scrum/design/themes/calm.html`, '--option', 'warm=Warm Orange=scrum/design/themes/warm.html', '--option', 'dark=Dark Professional=scrum/design/themes/dark.html');
  pending.mockup = json('approval', 'request', '--type', 'mockup', '--title', 'Mockup of the exam page (countdown)', '--summary', 'The countdown sits in the top right corner and turns red for the last minute. The submit button is fixed to the bottom.',
    '--artifact', 'scrum/design/mockups/index.html', '--artifact', 'scrum/design/mockups/pages.json', '--story', 'US-016');
  pending.adr = json('approval', 'request', '--type', 'adr', '--title', 'ADR-0002 Use DynamoDB as the database', '--summary', 'Writes are concentrated during exams and the access patterns are simple, so a single-table DynamoDB design is recommended.',
    '--artifact', 'scrum/tech/adr/ADR-0002-database.md');
  pending.db = json('approval', 'request', '--type', 'db-design', '--title', 'Exam data: add the Question item type', '--summary', 'Adds the Question item type to the exam table. Existing items are not changed and no migration is needed.',
    '--artifact', 'scrum/tech/db/exam.yaml', '--story', 'US-014');
  pending.story = json('approval', 'request', '--type', 'story', '--title', 'US-018 refined Story and Gherkin', '--artifact', 'scrum/backlog/stories/US-018.md', '--artifact', 'scrum/backlog/features/US-018.feature', '--artifact', 'scrum/tech/api/openapi.yaml', '--story', 'US-018');
  const plan = path.join(root, 'infra', 'tfplan');
  fs.mkdirSync(path.dirname(plan), { recursive: true });
  fs.writeFileSync(plan, 'fake terraform plan: + aws_dynamodb_table.exam\n');
  pending.cloud = json('cloud', 'request', '--command', 'terraform apply infra/tfplan', '--env', 'dev',
    '--summary', 'Creates 1 DynamoDB table (exam) and 1 Lambda function (submit-exam), and changes 1 API Gateway route. Nothing is deleted.', '--plan-file', 'infra/tfplan', '--cost', 'About $3 per month');
  pending.cloudHigh = json('cloud', 'request', '--command', 'terraform destroy -auto-approve -target=aws_dynamodb_table.exam_old', '--env', 'staging',
    '--summary', 'Deletes the old DynamoDB table exam_old.', '--loss', 'All data in the exam_old table (about 1,200 test answer sheets). There is no backup.', '--cost', 'About $1 less per month');

  return { root, pending: Object.fromEntries(Object.entries(pending).map(([k, v]) => [k, v.id])) };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const r = makeFixture(process.argv[2]);
  console.log(JSON.stringify(r, null, 2));
}
