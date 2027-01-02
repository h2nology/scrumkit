# Changelog

Each version lists what changed and, under "Check your existing documents", which documents in a project's `scrum/` directory were written under older rules and are worth checking after the upgrade. Accepted ADRs are not edited: write a new ADR instead (see "Changing the architecture later" in the `architecture` skill).

Versions before 0.1.7 are not listed here; see the git history.

## Unreleased

## 0.4.0 - 2027-01-02

### Changed

- The `sprint0` skill is now `setup-story`: it says how a setup Story is done, in whichever Sprint it is planned, and is no longer in the `/` menu (setup Stories are reached with `/scrumkit:next` or `/scrumkit:implement`). How Sprint 0 is planned moved to the `sprint-planning` skill, and how the preset texts are translated to the `init` skill. A project initialized earlier still names the `sprint0` skill in the text of its setup Stories; read it as `setup-story`.
- The `product-goal` skill builds the initial Product Backlog from the happy paths of the product: for each one the user walks through the product from beginning to end, across personas, when nothing goes wrong. Flows that do not depend on each other are separate happy paths. A happy path is divided into core scenarios and becomes activities and steps of the Story Map; each step gets one MVP story, and what else can happen at a step becomes the stories below it, for later unless the product cannot be released without them. Work that is no step of any flow (a change to the UI or the infrastructure, work that is not development) is a Backlog item that is left off the map. The approval is the same as before.
- The Story Map records the happy paths (`story-map.json`): `happyPaths` lists them with a name and a summary of two or three sentences; an activity names the one it is part of (`happyPath`, or null); a step says in one or two sentences what happens there (`description`) and names its happy path Story (`happyStory`); when a Story of a step deals with what another one of it brings up, the step records that it follows that one (`follows`). `scrum validate` checks that an activity names a happy path of the map, and that a happy path Story is one of its step's Stories, is in the MVP, and is in an activity that is part of a happy path; and that `follows` names Stories of the step and does not go in a circle.
- The Story Map in the dashboard is a board that can be moved, zoomed and shown on the whole window, instead of a table. Each happy path is a frame with its name and summary, as wide as it needs; inside it the activities run from left to right in the order of `story-map.json`, and a line joins the happy path Story of each step to the next, across activities and personas. The other Stories of a step are below its first one, each reached from it by a dashed arrow of its own; a Story that follows another one is below that one, set in, with its arrow from it. Activities that are part of no happy path share a frame below those, and the Stories that are on no step are the cards of a last frame. Who does an activity, whether a Story is in the MVP and its status are tags, the description of a step is below its title, and choosing a persona dims the activities of the others.
- Setup Stories have points. Each comes with a default estimate that can be adjusted in Sprint Planning, and counts toward the planned points and the Velocity of the Sprint that does it. Before, they had 0 points, so a later Sprint that did some of them looked emptier than it was and lowered the Velocity.
- Sprint 0 is never part of the Velocity history used for planning. Its planned and completed points are still shown.
- `scrum backlog update` refuses to change the points of any Story that is in a Sprint or done, so the planned points and the Velocity stay consistent. A Story that returns to the Backlog can be estimated again.

### Removed

- The migration of projects that recorded Sprint 0 as seven fixed steps (0.2.x and earlier): the CLI no longer turns those steps into setup Stories, `state.json` no longer accepts the phase `sprint0`, and `setup/` is no longer a reserved branch prefix. Such a project has to be upgraded with 0.3.x first. `scrum migrate` still gives setup Stories without points their default.

### Check your existing documents

Update `@scrumkit/dashboard` in the project to 0.4.0 as well to get the Story Map board.

A project that still records Sprint 0 as seven fixed steps (0.2.x and earlier) has to be upgraded with 0.3.x first.

A Story Map written before this version has no happy paths and stays valid: the board shows its activities in the frame for those that are part of no happy path. To get the frames and the lines, ask Claude to add `happyPaths`, the `happyPath` of each activity and the `happyStory` of each step to the Story Map (`story-map.json`).

The setup Stories still in the Backlog get their default points with the next `scrum status`, `next`, `backlog`, `sprint` or `story` command (or `scrum migrate`). The ones that are done or in a running Sprint keep 0 points, so the plans and reports you approved do not change. The Velocity of a past Sprint that did setup Stories is therefore too low; keep that in mind in the next Sprint Planning.

## 0.3.2 - 2026-12-28

### Added

- `scrum constitution scan <base> [<head>]` lists the files changed between two commits, their script-check violations, and the files that have not passed the LLM check.

### Changed

- The acceptance checks the constitution on the files of every merge of the Story (`scrum constitution scan`). An empty `scrum constitution pending` alone no longer counts as a pass.
- `scrum constitution checked` remembers the content that passed, so a file that changes afterwards needs a new check. The record is kept on the machine (`scrum/.local/`): on another machine the LLM check is asked for again.
- A script-check violation now also stops Claude from finishing, not only right after the file is written. As before, Claude is let go after three reminders without a change.
- The dashboard shows the Sprint report, the acceptance results, the Sprint plan, the Story Map and the Constitution of an approval as readable pages instead of JSON. The acceptance results start with the final regression and the items that failed or could not be confirmed. The Reports page shows them in the same way, with the coverage and the code size of the Sprint.

### Fixed

- Files written with shell commands, formatters or `git mv` were not checked against the constitution. Changed files are now found with git before Claude finishes, whether or not they are committed. This includes files you edited yourself and changes pulled from others.

### Check your existing documents

Update `@scrumkit/dashboard` in the project to 0.3.2 as well to get the readable approval pages.

Code written with shell commands under an older version may never have been checked against the constitution. On a Story branch, the files changed since the development branch are checked the next time Claude finishes. For code that is already merged, ask Claude to run `scrum constitution scan <commit before the work> HEAD` and to have the listed files checked.

## 0.3.1 - 2026-12-27

### Changed

- The setup Stories and the default Definition of Ready / Done come ready-made in English, Japanese and Simplified Chinese. `scrum init --language <language>` creates them in the project language, and `/scrumkit:init` now asks for the language first. For any other language they are created in English and Claude translates them during initialization.
- The Japanese and Chinese texts of the dashboard keep "Product Goal" in English, like the other Scrum terms, and the hint of an empty Story Map names the setup Story that creates it instead of a step that no longer exists.

### Check your existing documents

A project initialized with 0.3.0 in another language than English still has English setup Stories and an English DoR / DoD. Nothing is changed automatically; ask Claude to translate them ("Translating the preset texts" in the `sprint0` skill).

## 0.3.0 - 2026-12-27

### Added

- A Story no longer has one fixed flow. During Refinement each Story states what it changes (`changes`: behavior, logic, ui, db, api, cloud, code, or none), and its mandatory steps and the form of its acceptance criteria follow from that: Gherkin and TDD when it changes functional behavior, TDD when it changes logic, code review when it changes code, UI review when it changes how pages look; otherwise a checklist in the Story text. A style change, an optimization, a study or work that is not development is now a Story of its own, with the new step `work` for what is not developed with TDD. Only `acceptance` is part of every Story.
- Story types (`feature`, `bugfix`, `style`, `improvement`, `spike`, `infrastructure`, `other`; `scrum backlog templates`) fill in `changes` and `steps` as a starting point. A type carries no rules, and a project can use names of its own.
- Sprint 0 is no longer seven fixed steps. `scrum init` puts twelve **setup Stories** at the front of the Product Backlog (Product Goal, non-functional requirements, DoR / DoD, constitution, technology selection, UI theme, architecture, CI/CD design, project skeleton, remote repository and CI, dev environment, first release). They are planned, implemented and accepted like any Story, and the user decides which of them Sprint 0 does; the rest wait in the Backlog for a later Sprint. For example, a project whose cloud account is not ready leaves the dev environment and the first release out and builds business functionality first: until they are done, Stories are accepted locally and nothing is promoted. See the `sprint0` skill.
- The CLI keeps the order sound: a Story can be planned only when the Stories it depends on, and the part of the foundation it stands on (the DoR / DoD; the project skeleton for a Story that changes code; the UI theme for one that changes how pages look), are done or earlier in the same Sprint.
- A first Sprint that does only setup Stories is numbered 0. Setup Stories have no points, and a Sprint that planned no points is left out of the Velocity history.
- `scrum backlog remove <id> --reason <why>` removes a Story that is not in a Sprint and that nothing depends on. A setup Story can be removed only when the project can do without it (the constitution; the UI theme without pages; the dev environment and the first release without cloud services).

### Changed

- A connection to a database inside the private network is encrypted but does not verify the server's certificate by default, so the project carries no CA certificate. The application can then not recognize a server that impersonates the database. Databases reached over a public network, HTTPS and third-party APIs are still verified. See "TLS connections" in `docs/conventions.md`.

### Check your existing documents

Update `@scrumkit/dashboard` in the project to 0.3.0 as well: an older dashboard does not show the setup Stories, the step `work`, or the result of a checklist.

A project that is in the middle of Sprint 0 is migrated by the first `scrum` command (or `scrum migrate`): every step and task that is still open becomes a setup Story in the Backlog, and what was finished or skipped needs nothing. Ask Claude to check what of each created Story already exists, merge an open `setup/sprint-0` branch, and plan the Stories into a Sprint. The progress of the tasks inside the old steps is no longer shown. A project that finished Sprint 0 gets no setup Stories and works as before.

`scrum sprint0 ...` no longer exists. If the README or a script of the project calls it, remove the call.

`scrum/governance/definition-of-ready.md` and `definition-of-done.md` of an existing project still say that every Story has Gherkin, TDD and a code review. Ask Claude to reword them after the new defaults (what the Story changes is stated; each DoD item applies when the Story changes what it is about) and approve the result. Until then, a Story without Gherkin fails the old wording.

Stories refined before this version have no `changes`: they are treated as features and keep their flow. A draft Story needs `changes` before it can be set to ready.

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
