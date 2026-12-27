---
name: cicd
description: Design and set up CI/CD and secret management. Use in Sprint 0 for the design and then the setup (both in its last step), and later whenever the pipeline needs to change.
argument-hint: "[design|setup]"
user-invocable: false
---

# CI/CD and secret management

First read `${CLAUDE_PLUGIN_ROOT}/docs/conventions.md`, as well as `scrum/tech/adr/`, `scrum/tech/architecture/architecture.md`, and `scrum/product/nfr.md` (release method, security).

There are two phases: **design** and **setup**, both in the last step of Sprint 0 (`environment`). Without a cloud account yet, part of the setup waits: see "While the deployment is deferred".

## Service-specific rules

Each CI/CD service has its own reference. Once the service is chosen, read its reference and follow it in both the design and the setup; where it is more specific than this file, it wins.

| Service | Reference |
| --- | --- |
| AWS CodePipeline, CodeBuild, CodeDeploy | [references/aws-codepipeline.md](references/aws-codepipeline.md): CodePipeline runs everything (no CodeBuild started from EventBridge); release with the CodeDeploy action, or CloudFormation on a release stack; source on GitHub (CodeConnections, status reporting) or CodeCommit |
| Azure Pipelines | [references/azure-pipelines.md](references/azure-pipelines.md): YAML only; deployment jobs to environments; slot swaps and revisions instead of overwrite scripts |
| Google Cloud Build, Cloud Deploy | [references/google-cloud-build.md](references/google-cloud-build.md): Cloud Build builds, Cloud Deploy releases; a service account per trigger; verification as smoke tests |
| GitHub Actions | [references/github-actions.md](references/github-actions.md): OIDC; environments with required reviewers; pinned actions |
| GitLab CI/CD | [references/gitlab-ci.md](references/gitlab-ci.md): merge request pipelines; protected environments; OIDC with `id_tokens` |
| CircleCI | [references/circleci.md](references/circleci.md): pinned orbs; a restricted context per environment; OIDC; approval jobs |
| Jenkins | [references/jenkins.md](references/jenkins.md): declarative Jenkinsfile in a Multibranch Pipeline; ephemeral agents; folder-scoped credentials; `input` approvals; server hardening |

For a service without a reference, follow this file alone and tell the user that there are no service-specific rules for it yet.

Where a reference says "the main branch", read **the production branch** (the last of `scrum config branches`); releases to the other environments come from their own environment branches, as in "Branching strategy" below.

## Design

### CI (runs on every push and pull request)

In order; if an earlier step fails, the later ones do not run:

Triggers: every push to a Story branch (`story/*`), the Sprint 0 branch (`setup/*`) and a hotfix branch (`hotfix/*`), every pull request into an environment branch, and every push to an environment branch (the merge result is checked again before it is released). A push to an environment branch that changes only `scrum/` (process records, see "Process records" in the git skill) needs no CI run and no release: exclude it with a path filter (`paths-ignore: [scrum/**]` or the equivalent).

1. Install dependencies (from the lock file, so it is reproducible)
2. Static analysis, format check, type check
3. Unit tests, with coverage measured (line, branch, function and statement, each kind the tool supports). **Fail when any of them is below `coverageThreshold` in `scrum/config.json`.** The measured scope is business code; it excludes test code, generated code, and configuration files.
4. Build
5. E2E tests (run the Gherkin in `scrum/backlog/features/`) **against a stack the CI job starts itself**: the application built in step 4, with its database and other dependencies in containers or local emulators (for example a `docker compose` file or service containers, LocalStack, Azurite, the Firestore or Pub/Sub emulators), and test doubles for external services. Never point this step at a cloud environment: a Story branch is not released anywhere, so the dev environment runs other code, and a push must not change an environment's data. The E2E run against an environment is a separate job after its release (see "Acceptance on the environment" below).
6. Security checks: dependency vulnerability scanning and secret scanning; where needed, also static security analysis, container image scanning, and IaC checks
7. IaC checks (when there is IaC): synthesize or validate the templates and run their unit tests (`cdk synth`, `terraform validate`, `bicep build`). This needs no access to a cloud environment. CI makes no change plan against an environment and never applies one; see "Infrastructure is not part of CI/CD".

These are steps, not necessarily separate jobs. Split them into jobs only when that gains something (parallel runs that save real time, a different machine or different permissions): every job starts a new machine, checks the code out and installs the dependencies again. Follow the service's reference where it says how (on AWS, one CodeBuild action runs them all).

Decide: which CI service to use (depending on where the code is hosted), which checks are required for merging, and how to use caching to make it fast (the dependency store by lock-file hash, the build cache, and the container images of the E2E stack).

Every image the pipeline uses or builds on (base images, job images, service containers) comes from a cloud provider's public registry before Docker Hub: follow "Container images" in `${CLAUDE_PLUGIN_ROOT}/docs/conventions.md`.

#### Acceptance on the environment

After every release to an environment, the release pipeline runs the smoke tests (see "Smoke tests"). For the development branch, also give the release pipeline an `e2e` job after the smoke tests that runs every Gherkin scenario against the dev environment through its public entry point; each Story's acceptance and the Sprint's final acceptance read its result. It uses data set up for the tests and cleans it up, and it never runs against production.

### Infrastructure is not part of CI/CD

**No pipeline creates, changes or deletes infrastructure.** It is created and changed by running the IaC outside the pipeline, as the `iac` skill describes: the agent runs it for the non-production environments through the cloud safety gate, and the user runs it for production. So a pipeline has no `cdk deploy`, `terraform apply` or equivalent job for infrastructure, and no plan or approval job for it. Releasing the application through a template that holds only the application's version and traffic is not infrastructure (on AWS, the release stacks in the CodePipeline reference).

- **What a release does**: only the application. It publishes a new version of the code to resources that already exist (a new image or function version, a traffic switch, static files), applies pending database migrations if there are any, and runs the smoke tests.
- **The boundary**: the IaC owns the resources and their configuration; the release owns the running version and the traffic split. Write the IaC so that running it again does not put back an older application version or move traffic, and say in `cicd.md` how (for example the version and the traffic in a stack of their own that only the release updates, or a fixed placeholder as the initial code). Check it during the setup.
- **The order**: infrastructure an application version needs is applied to an environment **before** that version is released there: for the development environment, before the Story branch is merged; for the next ones, before the promotion (see "Promotion" in the git skill). Because the old version is still running at that time, the change must work with both versions; remove what is no longer used after the release.
- **The pipelines themselves**, and the roles they use, are infrastructure too, and are changed in the same way.

Only when the user explicitly asks for infrastructure to be deployed by the pipeline, design it that way and record it in an ADR: a plan job, an approval, then the apply of exactly that plan, with its own identity.

### CD

- What triggers a release to each environment: **each environment is released from its own environment branch** (`scrum config branches`), automatically on every push to that branch, that is, on every merge or promotion into it. The development branch releases to the dev environment (every Story is accepted there after its branch is merged); every following branch to its own environment; the production branch to production, and **a release to the production environment must have a manual approval step**. Story, Sprint 0 and hotfix branches are never released to an environment: CI only. A push that changes only `scrum/` is not released.
- Rebuild or promote the artifact: prefer building the image or package once and promoting the same artifact (by digest or version) through the environments when the CI service supports it; otherwise each environment branch builds from its own commit, which after a `--no-ff` promotion has the same tree as the branch it came from. Say which in `cicd.md`.
- Release method: it must meet the zero-downtime requirements in the NFR (rolling update, blue-green, canary).
- Database migrations, only when the project has a database whose schema they manage. Most releases change no schema, so **a migration is not a step of its own**: the job that releases or checks the new version first applies the pending migrations, and does nothing when there are none. Decide "pending" by comparing the migration files with the ones recorded in the database (what migration tools do), not by the files changed in the push: that misses a migration whose earlier release failed. Use a separate `migrate` job only when it needs something the other job cannot have (its own permissions, network or approval), and write the reason in `cicd.md`. Decide when they run relative to the traffic switch, and how rollback is guaranteed.
- Smoke tests after every release (see below) and the rollback method.
- How CI/CD accesses the cloud for **releasing** (`use: deploy`, only for the release jobs of that environment's branch; the checks need no cloud access): a CI service outside the cloud uses short-lived credentials (e.g. OIDC); a service that runs inside the cloud (CodePipeline and CodeBuild, Cloud Build, Azure Pipelines with a managed identity) uses its service role, assuming a role in each environment's account when they differ. Do not store long-lived access keys in CI; grant the minimum permissions that are sufficient: what releasing the application needs, with no permission to change infrastructure or IAM.
- **Environments that share a cloud account** (see "Environments that share an account" in the `iac` skill): prefer a deploy role per environment, limited to that environment's resources, and have every release job assume the role of its own environment and pass the environment explicitly (`--env lt`). When the user wants one deploy role for all of them, it is allowed with the compensating controls of the IaC provider reference (for AWS, "When the environments share roles"): every release job still passes its environment explicitly, and the role session is named with the environment. Either way, `cicd.yaml` has a `cloudAccess` entry per environment; with a shared role they have the same `identity`, and `cicd.md` says why and which controls make up for it. When one of them is a load-test environment, say in `cicd.md` how its tests are kept from exhausting the quotas the other environments share (schedule, reserved concurrency).

### Smoke tests (required)

**Every CI/CD design has smoke tests, and every release to every environment runs them**, dev included. A release whose smoke tests fail is not finished: it is rolled back, or the pipeline stops before the next environment.

- **What they check**: that the release really works, quickly (a few minutes at most): the health endpoint, the version that is now running, and one or two of the most important flows end to end (sign in, load the main page, one read through the API to the database). Pick them from the Gherkin scenarios that matter most and tag them `@smoke`, or write a small separate suite; either way they live in the repository and run with one command (`pnpm smoke --env <name>`).
- **Where they run**: against the environment just released, through its real entry point (the public URL), right after the deploy, and before production traffic moves when the release method allows it (a blue/green test listener, a canary hook).
- **Safe for production**: read-only, or writing only to test data that is cleaned up and never mixed with real data.
- **In `cicd.yaml`**: a `kind: verify` job for the environment after every `kind: deploy` job, and `verify` in each release. The dashboard flags a deploy that no smoke test follows.

The local Agent makes no changes to the production environment: the application is released to it only through the CD defined here, and its infrastructure is changed only by the user (see "Production" in the `iac` skill).

### Branching strategy

Environment branches, in the order of `scrum config branches` (default `dev` → `test` → `main`; the user may name them differently, so always read the names from there), and one branch per Story (`story/<Story ID>`), cut from the development branch and merged back into it when the Story is implemented, before its acceptance on the dev environment. Sprint 0 uses one branch, `setup/sprint-0`. Process records (changes only in `scrum/`) are committed directly on the development branch. A change reaches the next environment only by **promotion**: a merge of the whole branch into the next one (see "Promotion" in the git skill). Decide:

- Whether a Story branch is merged into the development branch through a pull request (`branches.merge`), and how promotions are done (`promotion` in `scrum/config.json`: a pull request the user merges, by default, or a local merge by the agent after approval).
- The protection rules of every environment branch: no direct pushes (changes only through pull requests, or by the people and the agent allowed to merge), CI must pass, force pushes and deletion forbidden. The development branch must let the people who run the agent push process records directly (a bypass for them in the ruleset, or no pull-request requirement for them); say in `cicd.md` how this is set, and that the git skill limits these pushes to `scrum/`. The production branch accepts pull requests only from the branch before it (and from `hotfix/*`), when the CI service can enforce it.
- That each environment can only be released from its own branch (a deployment branch rule on the environment, or a branch filter on the release trigger).

### Secret management

- **Where they are stored**: the cloud's secret management service (e.g. Secrets Manager, Key Vault, Secret Manager) and the CI service's secrets. Local development uses `.env` (not committed), with a `.env.example` provided (variable names only, no values).
- **How they are read**: the application reads them from environment variables or the secret management service at startup; nothing is hard-coded.
- **Who can access them**: separated by environment; production secrets can be read only by the production application and the people who need to.
- **Rotation**: which secrets must be rotated regularly, and how.
- **What to do on a leak**: revoke and replace immediately, check whether it was used, and remove it from the git history.
- **Preventing accidental commits**: the plugin's secret-scanning hook checks before each commit; CI must also have secret scanning. A known false positive (a test vector, a demo value) is marked on its line with a comment containing `gitleaks:allow` and the reason; the plugin's hook honours it, and so does gitleaks. With another CI scanner, configure it to honour the same mark (an allowlist rule for lines containing `gitleaks:allow`), so a line needs only one mark. The plugin's older mark `scrum:allow-secret` still works in the hook, but gitleaks does not know it.

List all the secrets this project needs (name, purpose, where it is stored, who can access it). **Write names only, never values.**

### Confirming the choices

Follow "Choices confirmed in the conversation" in `${CLAUDE_PLUGIN_ROOT}/docs/conventions.md`: use the AskUserQuestion tool, with no approval request. Typical questions, where the NFR and the ADRs leave them open: the CI/CD service, the release method, who approves a production release and where, and how Story branches are merged and promotions done.

**When the design needs something from the infrastructure** (a role for the pipeline, a second target group for blue/green, a registry), the IaC already exists: change it first and then the architecture diagram, as in "Changing the architecture later" in `scrumkit:architecture`. Do not only note it in the CI/CD design.

### Deliverable

Write two files:

1. **`scrum/tech/cicd.yaml`: the design**, in the format of `${CLAUDE_PLUGIN_ROOT}/skills/cicd/pipeline-format.md` (read it before writing): every pipeline with its jobs, what each job waits for, its gate and whether it is required for merging; the release flow through the environments with approvals, release method, migrations, verification and rollback; the branching strategy and branch protection; how CI/CD accesses the cloud; and every secret, by name only. The dashboard draws the pipelines and the release flow from it, so do not draw them by hand.
2. **`scrum/tech/cicd.md`: the notes**, for what the design file cannot say: the reasons for the main choices, how caching keeps CI fast, what to do when a secret leaks, and anything the user has to set up by hand.

Write important decisions (choice of CI service, release method) as ADRs with the status "Accepted", once the user has confirmed them. After writing, open the CI/CD page of the dashboard and fix any error it reports.

Keep `cicd.yaml` in step with the pipeline definition files: when a job, a gate or a release rule changes in one, change it in the other in the same commit.

Then tell the user in a few sentences what runs when, how a release reaches production, and that the design is on the CI/CD page of the dashboard.

## Setup

1. Write the pipeline definition files according to the design.
2. For settings the user has to make in the CI service or the cloud console (registering secrets, branch protection, approvers), list them as clear steps and ask the user to do them. **Do not have the user paste secret values into the conversation**; have them enter the values directly into the CI service or the secret management service.
3. Create the roles and permissions CI/CD needs to access the cloud by applying the IaC (hand over to `scrumkit:iac`; this is a permission change and must be approved as high-risk). When the CI service itself is defined in the IaC (for example CodePipeline), it has to be applied before step 4; otherwise the checks can run first.
4. After pushing, **actually run it end to end once**: confirm every step runs and passes. Then confirm the coverage gate is effective (look at the pipeline settings and output and confirm it fails when coverage is below the threshold).
5. The release flow to the dev environment must also actually run end to end once (when there is a cloud environment, after its infrastructure has been created with `scrumkit:iac`), smoke tests included, and they must pass. Confirm they can fail too: they report a failure when pointed at a broken or missing endpoint.
6. Confirm the two boundaries of CI on a Story branch (or `setup/sprint-0`): the E2E job runs against the stack it starts itself (its log shows the local address, not a cloud URL), and the checks hold no cloud credentials. Confirm too that the deploy identity cannot change infrastructure (try one harmless change outside its permissions, such as tagging a network resource, and expect `AccessDenied` or its equivalent).
7. Tell the user the result: what ran successfully and what still needs them to set up. Do not say it is set up when something has not run successfully.

## While the deployment is deferred

When the cloud account is not ready in Sprint 0 (see "When the cloud account is not ready" in `scrumkit:sprint0`), the design is complete as usual, and the setup is split:

- **In Sprint 0**: steps 1, 2, 4 and 6 of "Setup" as far as they need no cloud account. Write the release pipeline too, but make sure a push to the development branch does not start it: put it behind one switch that is off (for example a repository variable `DEPLOY_ENABLED` the release jobs check), and write the switch into `cicd.md`. A release that fails on every merge hides real failures. When the CI service itself runs in the cloud account, nothing runs yet: put the checks into one command and run it locally before every merge.
- **In the Story that carries the deployment**, once its IaC is applied: do the remaining steps of "Setup" and turn the switch on (when `ci` was deferred, get the checks to run through and record `scrum sprint0 environment ci done`). The merge of that Story's branch then makes the first release; `scrumkit:acceptance` confirms it and records `release`.

Turning the switch off is only for the time before the first deployment. Never use it later to get past a failing release.

## When changing the pipeline

Do not remove checks or smoke tests, lower the coverage threshold, or mark failing steps as allowed to fail in order to make CI pass. When CI fails, fix the code or the tests. When the pipeline really does need adjusting, first explain the reason to the user and get their agreement in the conversation, then update `cicd.yaml` in the same commit. When the change needs other infrastructure, change the IaC first.
