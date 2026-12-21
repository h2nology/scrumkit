---
name: cicd
description: Design and set up CI/CD and secret management. Use in Sprint 0 for the design (building the technical foundation) and the setup (dev environment setup), and later whenever the pipeline needs to change.
argument-hint: "[design|setup]"
---

# CI/CD and secret management

First read `${CLAUDE_PLUGIN_ROOT}/docs/conventions.md`, as well as `scrum/tech/adr/`, `scrum/tech/architecture/architecture.md`, and `scrum/product/nfr.md` (release method, security).

There are two phases: **design** (tech-foundation in Sprint 0) and **setup** (environment in Sprint 0).

## Service-specific rules

Each CI/CD service has its own reference. Once the service is chosen, read its reference and follow it in both the design and the setup; where it is more specific than this file, it wins.

| Service | Reference |
| --- | --- |
| AWS CodePipeline, CodeBuild, CodeDeploy | [references/aws-codepipeline.md](references/aws-codepipeline.md): CodePipeline runs everything (no CodeBuild started from EventBridge); release with the CodeDeploy action; source on GitHub (CodeConnections, status reporting) or CodeCommit |
| Azure Pipelines | [references/azure-pipelines.md](references/azure-pipelines.md): YAML only; deployment jobs to environments; slot swaps and revisions instead of overwrite scripts |
| Google Cloud Build, Cloud Deploy | [references/google-cloud-build.md](references/google-cloud-build.md): Cloud Build builds, Cloud Deploy releases; a service account per trigger; verification as smoke tests |
| GitHub Actions | [references/github-actions.md](references/github-actions.md): OIDC; environments with required reviewers; pinned actions |
| GitLab CI/CD | [references/gitlab-ci.md](references/gitlab-ci.md): merge request pipelines; protected environments; OIDC with `id_tokens` |
| CircleCI | [references/circleci.md](references/circleci.md): pinned orbs; a restricted context per environment; OIDC; approval jobs |
| Jenkins | [references/jenkins.md](references/jenkins.md): declarative Jenkinsfile in a Multibranch Pipeline; ephemeral agents; folder-scoped credentials; `input` approvals; server hardening |

For a service without a reference, follow this file alone and tell the user that there are no service-specific rules for it yet.

## Design

### CI (runs on every push and pull request)

In order; if an earlier step fails, the later ones do not run:

1. Install dependencies (from the lock file, so it is reproducible)
2. Static analysis, format check, type check
3. Unit tests, with coverage measured (line, branch, function and statement, each kind the tool supports). **Fail when any of them is below `coverageThreshold` in `scrum/config.json`.** The measured scope is business code; it excludes test code, generated code, and configuration files.
4. Build
5. E2E tests (run the Gherkin in `scrum/backlog/features/`)
6. Security checks: dependency vulnerability scanning and secret scanning; where needed, also static security analysis, container image scanning, and IaC checks
7. IaC change plan (when there is IaC): only generate the plan and display the result; do not apply it

Decide: which CI service to use (depending on where the code is hosted), which checks are required for merging, and how to use caching to make it fast.

### CD

- What triggers a release to each environment. Recommended: release the **Sprint branch** to the dev environment automatically on every push, because each Story is accepted on dev as soon as it is implemented; release to the next environments after the Sprint branch is merged into the main branch; **a release to the production environment must have a manual approval step**.
- Release method: it must meet the zero-downtime requirements in the NFR (rolling update, blue-green, canary).
- When database migrations run, and how rollback is guaranteed.
- Smoke tests after every release (see below) and the rollback method.
- How CI/CD accesses the cloud: a CI service outside the cloud uses short-lived credentials (e.g. OIDC); a service that runs inside the cloud (CodePipeline and CodeBuild, Cloud Build, Azure Pipelines with a managed identity) uses its service role, assuming a role in each environment's account when they differ. Do not store long-lived access keys in CI; grant the minimum permissions that are sufficient.
- **Environments that share a cloud account** (see "Environments that share an account" in the `iac` skill): prefer a deploy role per environment, limited to that environment's resources, and have every release job assume the role of its own environment and pass the environment explicitly (`-c env=lt`, the stack name). When the user wants one deploy role for all of them, it is allowed with the compensating controls of the IaC provider reference (for AWS, "When the environments share roles"): every release job still passes its environment explicitly, the role session is named with the environment, and the stacks of every environment but dev are protected against replacement. Either way, `cicd.yaml` has a `cloudAccess` entry per environment; with a shared role they have the same `identity`, and `cicd.md` says why and which controls make up for it. When one of them is a load-test environment, say in `cicd.md` how its tests are kept from exhausting the quotas the other environments share (schedule, reserved concurrency).

### Smoke tests (required)

**Every CI/CD design has smoke tests, and every release to every environment runs them**, dev included. A release whose smoke tests fail is not finished: it is rolled back, or the pipeline stops before the next environment.

- **What they check**: that the release really works, quickly (a few minutes at most): the health endpoint, the version that is now running, and one or two of the most important flows end to end (sign in, load the main page, one read through the API to the database). Pick them from the Gherkin scenarios that matter most and tag them `@smoke`, or write a small separate suite; either way they live in the repository and run with one command (`pnpm smoke --env <name>`).
- **Where they run**: against the environment just released, through its real entry point (the public URL), right after the deploy, and before production traffic moves when the release method allows it (a blue/green test listener, a canary hook).
- **Safe for production**: read-only, or writing only to test data that is cleaned up and never mixed with real data.
- **In `cicd.yaml`**: a `kind: verify` job for the environment after every `kind: deploy` job, and `verify` in each release. The dashboard flags a deploy that no smoke test follows.

The local Agent makes no changes to the production environment; the production environment can only be released to through the CD defined here.

### Branching strategy

One branch per Sprint (`sprint/NN`), merged into the main branch when the Sprint ends. Decide: whether to merge through pull requests, and the protection rules for the main branch (CI must pass, force pushes forbidden).

### Secret management

- **Where they are stored**: the cloud's secret management service (e.g. Secrets Manager, Key Vault, Secret Manager) and the CI service's secrets. Local development uses `.env` (not committed), with a `.env.example` provided (variable names only, no values).
- **How they are read**: the application reads them from environment variables or the secret management service at startup; nothing is hard-coded.
- **Who can access them**: separated by environment; production secrets can be read only by the production application and the people who need to.
- **Rotation**: which secrets must be rotated regularly, and how.
- **What to do on a leak**: revoke and replace immediately, check whether it was used, and remove it from the git history.
- **Preventing accidental commits**: the plugin's secret-scanning hook checks before each commit; CI must also have secret scanning. A known false positive (a test vector, a demo value) is marked on its line with a comment containing `gitleaks:allow` and the reason; the plugin's hook honours it, and so does gitleaks. With another CI scanner, configure it to honour the same mark (an allowlist rule for lines containing `gitleaks:allow`), so a line needs only one mark. The plugin's older mark `scrum:allow-secret` still works in the hook, but gitleaks does not know it.

List all the secrets this project needs (name, purpose, where it is stored, who can access it). **Write names only, never values.**

### Deliverable and approval

Write two files:

1. **`scrum/tech/cicd.yaml`: the design**, in the format of `${CLAUDE_PLUGIN_ROOT}/skills/cicd/pipeline-format.md` (read it before writing): every pipeline with its jobs, what each job waits for, its gate and whether it is required for merging; the release flow through the environments with approvals, release method, migrations, verification and rollback; the branching strategy and branch protection; how CI/CD accesses the cloud; and every secret, by name only. The dashboard draws the pipelines and the release flow from it, so do not draw them by hand.
2. **`scrum/tech/cicd.md`: the notes**, for what the design file cannot say: the reasons for the main choices, how caching keeps CI fast, what to do when a secret leaks, and anything the user has to set up by hand.

Write important decisions (choice of CI service, release method) as ADRs. Open the CI/CD page of the dashboard after writing and fix any error it reports before requesting approval.

Keep `cicd.yaml` in step with the pipeline definition files: when a job, a gate or a release rule changes in one, change it in the other in the same commit.

Request approval (type `cicd`; the artifact is `scrum/tech/cicd.yaml`, and its notes are shown with it).

## Setup

1. Write the pipeline definition files according to the design.
2. For settings the user has to make in the CI service or the cloud console (registering secrets, branch protection, approvers), list them as clear steps and ask the user to do them. **Do not have the user paste secret values into the conversation**; have them enter the values directly into the CI service or the secret management service.
3. Create the roles and permissions CI/CD needs to access the cloud with IaC (hand over to `scrum:iac`; this is a permission change and must be approved as high-risk).
4. After pushing, **actually run it end to end once**: confirm every step runs and passes. Then confirm the coverage gate is effective (look at the pipeline settings and output and confirm it fails when coverage is below the threshold).
5. The release flow to the dev environment must also actually run end to end once (when there is a cloud environment), smoke tests included, and they must pass. Confirm they can fail too: they report a failure when pointed at a broken or missing endpoint.
6. Tell the user the result: what ran successfully and what still needs them to set up. Do not say it is set up when something has not run successfully.

## When changing the pipeline

Do not remove checks or smoke tests, lower the coverage threshold, or mark failing steps as allowed to fail in order to make CI pass. When CI fails, fix the code or the tests. When the pipeline really does need adjusting, first explain the reason to the user and get their agreement.
