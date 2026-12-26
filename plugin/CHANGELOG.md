# Changelog

Each version lists what changed and, under "Check your existing documents", which documents in a project's `scrum/` directory were written under older rules and are worth checking after the upgrade. Accepted ADRs are not edited: write a new ADR instead (see "Changing the architecture later" in the `architecture` skill).

Versions before 0.1.7 are not listed here; see the git history.

## Unreleased

### Changed

- A connection to a database inside the private network is encrypted but does not verify the server's certificate by default, so the project carries no CA certificate. The application can then not recognize a server that impersonates the database. Databases reached over a public network, HTTPS and third-party APIs are still verified. See "TLS connections" in `docs/conventions.md`.

### Check your existing documents

A project that already verifies its database connection with a CA certificate can stay as it is: that is the stricter setting. To follow the new default, first check that the database is reached through the private network only.

## 0.2.0 - 2026-12-25

### Changed

- The IaC is written before the architecture diagram, and the deployment diagram is drawn from it. In Sprint 0 the IaC is written and validated first, and applied later in the same step. Later changes follow the same order: the IaC first, then the diagram, in one commit.
- Step 3 of Sprint 0 now only chooses the technology (repository organization and technology stack). The architecture, the IaC, the diagram and the CI/CD design moved to step 7, right before they are built, with a pause for the user between design and setup. The internal step names (`tech-foundation`, `environment`) are unchanged.
- The architecture and the CI/CD design no longer need an approval request. Claude confirms the choices behind them in the conversation with the AskUserQuestion tool, and their ADRs are accepted with the answer. Technology selection ADRs and cloud changes are approved as before.
- The steps of Sprint 0, except the Constitution and the DoR / DoD, record the progress of the tasks inside them (`scrum sprint0 <step> <task> <status>`), and the dashboard and `/scrumkit:status` show them. A step whose tasks are recorded can be completed only when all of them are done or skipped.
- In Sprint 0 the dev environment is created before the first release to it is run.
- Container images come from a cloud provider's public registry (`public.ecr.aws`, `mirror.gcr.io`, `mcr.microsoft.com`) before Docker Hub, in Dockerfiles, `docker compose` files, CI and tests. Docker Hub is the last resort, with the reason written next to the image. See "Container images" in `docs/conventions.md`.
- An application that is compiled or bundled uses a multi-stage Dockerfile: the first stage installs and builds, the final stage holds only what is needed to run. `.dockerignore` is an allowlist.
- CDK code uses L2 constructs by default. An L1 construct (`Cfn*`) is only for a resource whose L2 is missing or creates IAM or a custom resource that no prop prevents, with the reason in a comment.
- Dockerfiles stay simple and do not download or verify certificates. A CA certificate that a connection needs is passed in the application's connection settings, and TLS verification stays on.

### Fixed

- A cloud change no longer needs a second approval because the tool stopped at its own confirmation prompt. The commands Claude runs now turn that prompt off (`cdk deploy --require-approval never`, `az stack ... --yes`), and `scrum cloud request` refuses a CDK, Pulumi, Terraform or Azure deployment stack command that would still ask, before the user is asked to approve it. Commands the user runs for production keep the prompt.

### Check your existing documents

Update `@scrumkit/dashboard` in the project to 0.2.0 as well: an older dashboard does not show the tasks inside the Sprint 0 steps.

An approval of type `architecture` or `cicd` that is still pending can be decided as before; no new ones are requested. Past ones stay valid.

A project that is in the middle of one of these Sprint 0 steps shows the tasks it has already finished as not started. Ask Claude to check what exists and record it. This includes a project that finished step 3 under the old order: its architecture and CI/CD design are now tasks of step 7.

Compare the deployment diagram in `architecture.md` with the IaC. Where they differ, find out which one is right, correct the IaC first if needed, and draw the diagram from it.

If `scrum/` or the README of the project records `cdk deploy` or `az stack` commands for Claude to run in non-production environments, add the flag there too.

Look for images without a registry in the Dockerfiles, `docker compose` files and CI configuration (`FROM node:22`, `image: postgres:17`): they are pulled from Docker Hub. Also check `cicd.md` and `cicd.yaml` where they name images.

Look for Dockerfiles that download a CA certificate, and move it to the application's connection settings.

Look for Dockerfiles that copy in a build output made outside the image, and turn them into multi-stage builds.

CDK code written with `Cfn*` constructs can stay. Do not rewrite deployed resources only for this rule: a changed logical ID can replace them.

## 0.1.8 - 2026-12-24

### Changed

- Sprint 0 reads where the code and the tests belong before it creates the project skeleton, and has a missing test location added to `architecture.md` first.
- The architecture skill says how to add something an accepted ADR left out: a new ADR that refers to the old one, whose status stays the same.
- Added this changelog.

### Check your existing documents

Nothing new to check.

## 0.1.7 - 2026-12-24

### Changed

- The code structure is based on the official documentation of the chosen languages and frameworks, with links to the sources.
- Tests live in their own directory tree, apart from the business code, unless the language, the framework or its tooling requires otherwise.
- CI/CD releases only the application. Infrastructure is created and changed by running the IaC outside the pipelines: by Claude through the cloud safety gate for non-production environments, and by the user for production.
- A promotion first confirms that the infrastructure changes are applied to the target environment.
- Pending database migrations are applied by the job that releases or checks the new version, not by a separate job.
- On AWS, one CodeBuild action runs all the CI checks, and CloudFormation release stacks are used where CodeDeploy is not supported.
- The pipeline diagram shows the EventBridge rule that starts a pipeline.

### Check your existing documents

| Document | What to check |
| --- | --- |
| `scrum/tech/architecture/architecture.md` | "Code structure" says where the tests live and links to the official documentation it is based on |
| The ADR on the code structure in `scrum/tech/adr/` | It covers the test location, the sources, and the reason for any deviation from the official convention. If not, add a new ADR |
| `scrum/tech/cicd.yaml` | No job plans or applies infrastructure (unless you asked for it and an ADR records it); no `migrate` job without a reason for being separate; no `use: plan` access that nothing uses; on AWS, the checks are one job and an EventBridge trigger is the first job |
| `scrum/tech/cicd.md` | It says how running the IaC again avoids putting back an older application version or moving traffic, and gives the reason for each separate `migrate` job |

If the pipelines or the code no longer match a document after you change it, plan that work as well: the documents must describe what really runs.
