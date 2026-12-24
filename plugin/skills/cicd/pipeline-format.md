# CI/CD design format (`scrum/tech/cicd.yaml`)

The CI/CD design is written as YAML so that the dashboard can draw it: each pipeline as a diagram of its jobs, the release flow through the environments with its approval gates, the branch rules and the list of secrets. The reasons behind the decisions go in `scrum/tech/cicd.md`, which the dashboard shows below the design as its notes.

Only the fields below are read; anything else is reported by the dashboard as an error, so a typo does not go unnoticed. Open the CI/CD page of the dashboard after writing the file and fix any error it shows.

In the one-line `{ key: value, ... }` form, a value that contains a comma, a colon followed by a space, `#`, `{`, `}`, `[` or `]` must be quoted: `{ name: unit-test, gate: "coverage < 80%, from scrum/config.json" }`. Without the quotes the comma ends the value and the rest is read as another field.

**Never write a secret value in this file**, not even an example or a placeholder that looks like one. Secrets are listed by name only; a `value` field is an error.

## Top level

```yaml
name: Online exam system              # required
service: github-actions               # required: the main CI/CD service, see "Services" below
description: One or two sentences on the whole setup.
pipelines: []                         # the pipelines, see below
releases: []                          # the release flow, one entry per environment, in the order a change travels
branches: {}                          # branching strategy and branch protection
cloudAccess: []                       # how CI/CD gets into each cloud environment
secrets: []                           # every secret the project needs, by name
```

## Services

`service` names the CI/CD service. Use one of these ids, which the dashboard shows with the product's name and icon:

| Id | Service |
|---|---|
| `github-actions` | GitHub Actions |
| `gitlab-ci` | GitLab CI/CD |
| `circleci` | CircleCI |
| `azure-pipelines` | Azure Pipelines |
| `bitbucket-pipelines` | Bitbucket Pipelines |
| `jenkins` | Jenkins |
| `aws-codepipeline` | AWS CodePipeline |
| `aws-codebuild` | AWS CodeBuild |
| `aws-codedeploy` | AWS CodeDeploy |
| `aws-codecatalyst` | Amazon CodeCatalyst |
| `google-cloud-build` | Google Cloud Build |
| `google-cloud-deploy` | Google Cloud Deploy |
| `argo-cd` | Argo CD |
| `flux` | Flux |
| `spinnaker` | Spinnaker |
| `harness` | Harness |
| `octopus-deploy` | Octopus Deploy |
| `buildkite` | Buildkite |
| `teamcity` | TeamCity |
| `bamboo` | Bamboo |
| `travis-ci` | Travis CI |
| `drone` | Drone |
| `concourse` | Concourse |
| `semaphore` | Semaphore |

For any other service, write its product name as it is (`service: Woodpecker CI`); the dashboard shows the name with a generic icon.

`service` can also be set on a pipeline or a job when it differs from the one above it: a project that runs CI on GitHub Actions and releases with CodePipeline sets `service: aws-codepipeline` on the release pipeline; inside a CodePipeline, the jobs run by CodeBuild or CodeDeploy say so.

## Pipelines

One entry per pipeline definition file. List the jobs in the order they run; `needs` names the jobs of the same pipeline that must finish first (jobs without `needs` start at once, jobs with the same `needs` run in parallel). The dashboard draws them from left to right.

```yaml
pipelines:
  - name: CI
    file: .github/workflows/ci.yml
    on: [pull request, push to story/*, push to setup/*, push to hotfix/*, push to dev, push to test, push to main]
    jobs:
      - { name: install, kind: install, run: pnpm install --frozen-lockfile }
      - { name: lint, kind: lint, run: pnpm lint && pnpm typecheck, needs: [install], required: true }
      - name: unit-test
        kind: test
        run: pnpm test --coverage
        needs: [install]
        gate: "any coverage < 80% (coverageThreshold in scrum/config.json)"
        required: true
      - { name: build, kind: build, run: pnpm build, needs: [lint, unit-test], required: true }
      - { name: e2e, kind: e2e, run: pnpm e2e:ci, needs: [build], required: true, description: "Runs the Gherkin in scrum/backlog/features/ against a stack the job starts itself (docker compose); never against a cloud environment" }
      - { name: audit, kind: security, run: pnpm audit --audit-level high && gitleaks detect, needs: [install], required: true }
```

| Field | Meaning |
|---|---|
| `name` | Required, unique in the pipeline. Use the job's name in the definition file. |
| `service` | The service that runs the job, when it is not the pipeline's: CodeBuild or CodeDeploy inside CodePipeline. |
| `kind` | `install`, `lint` (static analysis, format and type checks), `test`, `build`, `e2e`, `security`, `plan` (an IaC change plan; not used by default), `approval` (a manual approval step), `migrate` (a database migration that needs a job of its own; usually it does not, see "CD" in [SKILL.md](SKILL.md)), `deploy`, `verify` (smoke tests, health checks), `release` (tags, release notes), `other`. Decides the icon. |
| `run` | The command, as it is in the definition file. |
| `needs` | The jobs this one waits for. A job that waits for itself through others is an error. |
| `gate` | When the job fails on purpose: a coverage threshold, a vulnerability level, an error budget. |
| `required` | `true` when a pull request cannot be merged until the job passes (a required status check). |
| `environment` | For `deploy`, `migrate`, `verify`, `approval`, an `e2e` job that runs against an environment, and `plan`: the environment it acts on. Leave it out for an `e2e` job that starts its own stack. |
| `description` | Anything the command does not say. |

A pipeline that releases looks like this. Each environment branch releases to its own environment (`scrum config branches`); write one pipeline per environment branch, or one pipeline whose jobs say which branch runs them:

```yaml
pipelines:
  - name: Release dev
    file: .github/workflows/release.yml
    on: push to dev
    jobs:
      - { name: deploy-dev, kind: deploy, environment: dev, run: pnpm db:migrate --env dev && pnpm release:api --env dev, description: Applies the pending migrations first; nothing to do when there are none }
      - { name: smoke-dev, kind: verify, environment: dev, needs: [deploy-dev], run: pnpm smoke --env dev }
      - { name: e2e-dev, kind: e2e, environment: dev, needs: [smoke-dev], run: pnpm e2e --env dev, description: Every Gherkin scenario against the dev environment; each Story's acceptance and the Sprint's final acceptance read it }
  - name: Release test
    file: .github/workflows/release.yml
    on: push to test (promotion from dev)
    jobs:
      - { name: deploy-test, kind: deploy, environment: test, run: pnpm db:migrate --env test && pnpm release:api --env test }
      - { name: smoke-test, kind: verify, environment: test, needs: [deploy-test], run: pnpm smoke --env test }
  - name: Release prod
    file: .github/workflows/release.yml
    on: push to main (promotion from test)
    jobs:
      - { name: approve-prod, kind: approval, environment: prod, description: GitHub environment protection; the Product Owner approves }
      - { name: deploy-prod, kind: deploy, environment: prod, needs: [approve-prod], run: pnpm db:migrate --env prod && pnpm release:api --env prod }
      - { name: smoke-prod, kind: verify, environment: prod, needs: [deploy-prod], run: pnpm smoke --env prod }
```

A `deploy` job releases the application only. Infrastructure is created and changed by running the IaC outside the pipelines, so no job here applies it (see "Infrastructure is not part of CI/CD" in [SKILL.md](SKILL.md)).

**Every `deploy` job must be followed by a `verify` job for the same environment** that runs the smoke tests (it `needs` the deploy job, directly or through other jobs). The dashboard flags a pipeline with a deploy job that no smoke test follows.

## Releases

One entry per environment, in the order a change goes through them. The dashboard joins them to `scrum/tech/environments.json` by name to show the account and region, and warns when a production environment is released to without `approval`.

```yaml
releases:
  - environment: dev
    trigger: Every push to dev (a Sprint merged into it)
    method: rolling
    migrations: Only when there are pending ones, before the new version starts; only additive changes (expand), removals in a later release (contract)
    verify: Smoke tests against /health and one sample exam
    rollback: Redeploy the previous image tag; migrations are additive, so the old version still runs
  - environment: test
    trigger: Every push to test (a promotion from dev)
    method: rolling
    verify: Smoke tests; then the testers' sign-off
  - environment: prod
    trigger: Every push to main (a promotion from test)
    approval: Product Owner, in the GitHub environment "prod"
    method: blue-green
    verify: Health checks before the traffic switch; error rate watched for 15 minutes
    rollback: Switch the traffic back to the previous colour
```

| Field | Meaning |
|---|---|
| `environment` | Required, unique. The name in `environments.json` when the environment is registered there. |
| `trigger` | Required. What starts the release. |
| `approval` | Who approves the release and where. Leave it out only when the release is automatic. Production must have one. |
| `method` | `rolling`, `blue-green`, `canary`, `recreate` (stops the old version first: downtime), `other`. |
| `migrations`, `verify`, `rollback` | When migrations run and how they stay reversible (leave `migrations` out when the project has none); how the release is checked; how it is undone. |

## Branches

```yaml
branches:
  environments: [dev, test, main]     # the environment branches, development first, production last: the same as `scrum config branches`
  work: story/<Story ID>              # one branch per Story, cut from the first environment branch, merged back into it before the Story is accepted
  merge: pull-request                 # how a Story branch is merged into the development branch: pull-request | direct
  promotion: pull-request             # how a change moves to the next environment branch: pull-request | merge (`promotion` in scrum/config.json)
  protection: [No direct pushes (on dev, the people who run the agent may push commits that touch only scrum/), CI jobs marked required must pass, 1 approving review, main accepts pull requests only from test and hotfix/*, No force pushes, No deletion]
```

| Field | Meaning |
|---|---|
| `environments` | The environment branches in the order a change travels. Keep it the same as `scrum config branches`. |
| `main` | Only for a project with a single branch instead of environment branches; not together with `environments`. |
| `work` | The Story branch pattern. |
| `merge`, `promotion` | See the comments above. |
| `protection` | The rules every environment branch has; name the branch when a rule is for one of them only. |

## Cloud access

How CI/CD signs in to each cloud environment. The dashboard shows a warning for `access-key`.

`use` says what the access is for. Normally each environment has one entry, for `deploy`:

| Use | For |
|---|---|
| `deploy` (default) | The release jobs of the environment's branch: may release the application to the environment, within `permissions`. |
| `plan` | Only when the user asked for an IaC change plan in CI: **read-only** (the IaC state and describe/list on the resources; no write, no secret value). Trusted only by the plan job. |

| Method | When |
|---|---|
| `oidc` | A CI service outside the cloud (GitHub Actions, GitLab, CircleCI...) gets short-lived credentials by OIDC. Prefer it for those services. |
| `service-role` | The pipeline runs inside the cloud and uses a role of the cloud itself: CodePipeline's and CodeBuild's service roles (and a cross-account role they assume), a Cloud Build service account, an Azure managed identity. No key is stored. |
| `access-key` | A long-lived key stored in the CI service. Avoid it; when it cannot be avoided, say why in the notes and how the key is rotated. |
| `other` | Anything else; describe it in `permissions`. |

```yaml
cloudAccess:
  - environment: dev
    use: deploy                       # deploy (default) | plan
    method: oidc                      # oidc | service-role | access-key | other
    identity: arn:aws:iam::111111111111:role/exam-ci-deploy
    permissions: Release the application only; no infrastructure or IAM changes; trusted only for pushes to dev
```

## Secrets

Every secret the project needs, **by name only**.

```yaml
secrets:
  - name: DATABASE_URL
    purpose: Connection string of the application database
    store: AWS Secrets Manager (exam/<env>/database)
    environments: [dev, staging, prod]
    access: The application's task role of the same environment
    rotation: Every 90 days, automatic
  - name: SLACK_WEBHOOK_URL
    purpose: Release notifications
    store: GitHub Actions secret
    environments: [prod]
    access: The Deploy workflow
```

| Field | Meaning |
|---|---|
| `name` | Required, unique. The variable or secret name. |
| `store` | Required. Where the value is kept: the secret manager and path, or the CI service's secrets. |
| `purpose`, `environments`, `access`, `rotation` | What it is for, where it exists, who can read it, how it is rotated (leave `rotation` out when it is not rotated). |

## Examples by service

### AWS CodeFamily

CodePipeline in a tools account, with the code on GitHub through a CodeConnections connection; one CodeBuild action runs all the checks and the build, CodeDeploy releases to the accounts of each environment through cross-account roles. A pull-request pipeline runs the checks, and a status reporter posts its result to GitHub so branch protection can require it.

```yaml
name: Online exam system
service: aws-codepipeline
pipelines:
  - name: Checks
    file: infra/lib/pipeline-stack.ts
    on: pull request to dev or main (CodeConnections to GitHub)
    description: The result is posted to the pull request as the commit status "aws/checks" by the status reporter (EventBridge on the execution state, a Lambda function, a GitHub App)
    jobs:
      - name: check
        kind: build
        service: aws-codebuild
        run: pnpm lint && pnpm typecheck && pnpm audit --audit-level high && gitleaks detect && pnpm test --coverage && pnpm build && pnpm e2e:ci
        gate: "a high or critical vulnerability, a secret found, any coverage < 80% (scrum/config.json)"
        required: true
        description: One CodeBuild project runs every check in this order and stops at the first failure
  - name: Release dev
    file: infra/lib/pipeline-stack.ts
    on: push to dev (CodeConnections to GitHub)
    jobs:
      - { name: check, kind: build, service: aws-codebuild, run: buildspec-check.yml, description: The same checks as in the Checks pipeline }
      - { name: deploy-dev, kind: deploy, service: aws-codedeploy, environment: dev, needs: [check] }
      - { name: smoke-dev, kind: verify, service: aws-codebuild, environment: dev, needs: [deploy-dev], run: buildspec-smoke.yml }
  - name: Release prod
    file: infra/lib/pipeline-stack.ts
    on: push to main, a promotion from dev (CodeConnections to GitHub)
    jobs:
      - { name: check, kind: build, service: aws-codebuild, run: buildspec-check.yml, description: The same checks as in the Checks pipeline }
      - { name: approve-prod, kind: approval, environment: prod, needs: [check], description: CodePipeline manual approval action; the Product Owner approves in the console }
      - { name: deploy-prod, kind: deploy, service: aws-codedeploy, environment: prod, needs: [approve-prod], description: "Canary; the AfterAllowTraffic hook runs the smoke tests before the rest of the traffic moves" }
      - { name: smoke-prod, kind: verify, service: aws-codebuild, environment: prod, needs: [deploy-prod], run: buildspec-smoke.yml }
releases:
  - { environment: dev, trigger: Every push to dev, method: rolling }
  - environment: prod
    trigger: Every push to main (a promotion), on approval
    approval: Product Owner, CodePipeline manual approval action
    method: canary
    verify: "CodeDeployDefault.LambdaCanary10Percent5Minutes, rolled back by the CloudWatch alarm on 5xx"
    rollback: CodeDeploy automatic rollback on the alarm
cloudAccess:
  - { environment: dev, method: service-role, identity: "arn:aws:iam::111111111111:role/exam-pipeline-deploy", permissions: Assumed by the pipeline's role in the tools account }
  - { environment: prod, method: service-role, identity: "arn:aws:iam::333333333333:role/exam-pipeline-deploy", permissions: Same as dev }
branches:
  environments: [dev, main]
  work: story/<Story ID>
  merge: pull-request
  promotion: pull-request
  protection: [GitHub ruleset on dev and main, 'Status "aws/checks" required', 1 approving review, No force pushes]
secrets:
  - { name: GITHUB_APP_PRIVATE_KEY, purpose: The status reporter's GitHub App, store: AWS Secrets Manager (exam/tools/github-app), access: The status reporter's Lambda role }
```

With the code on **CodeCommit**, an EventBridge rule starts each pipeline; draw it as the first job:

```yaml
pipelines:
  - name: Release dev
    file: infra/lib/pipeline-stack.ts
    on: push to dev
    jobs:
      - { name: eventbridge, kind: other, service: Amazon EventBridge, description: "Receives the CodeCommit push event and starts the pipeline" }
      - { name: check, kind: build, service: aws-codebuild, needs: [eventbridge], run: buildspec-check.yml }
```

### CI on one service, CD on another

```yaml
name: Online exam system
service: github-actions
pipelines:
  - name: CI
    file: .github/workflows/ci.yml
    on: pull request
    jobs:
      - { name: test, kind: test, run: pnpm test --coverage, required: true }
      - { name: push-image, kind: build, run: docker push, needs: [test], description: Pushes the image that Argo CD deploys }
  - name: CD
    service: argo-cd
    file: deploy/argocd/application.yaml
    on: a new image tag in the deploy repository
    jobs:
      - { name: sync-dev, kind: deploy, environment: dev }
      - { name: smoke-dev, kind: verify, environment: dev, needs: [sync-dev], description: Argo CD PostSync hook Job running the smoke tests }
      - { name: sync-prod, kind: deploy, environment: prod, needs: [smoke-dev], description: Manual sync by the Product Owner }
      - { name: smoke-prod, kind: verify, environment: prod, needs: [sync-prod], description: Argo CD PostSync hook Job running the smoke tests }
cloudAccess:
  - { environment: dev, method: service-role, identity: argocd-application-controller, permissions: Its own namespace only }
```

