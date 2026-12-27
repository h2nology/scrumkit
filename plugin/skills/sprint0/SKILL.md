---
name: sprint0
description: Guide the user through Sprint 0 in order (Product Goal, non-functional requirements, technology selection, UI theme, constitution, Definition of Ready/Done, technical foundation and dev environment). Use when the project has just been initialized and is still in Sprint 0; supports resuming after an interruption.
argument-hint: "[step]"
---

# Sprint 0

First read `${CLAUDE_PLUGIN_ROOT}/docs/conventions.md`.

The purpose of Sprint 0 is to settle "what to build, to what level, with what, and where" before the first line of business code is written.

## How to proceed

1. Run `scrum status --json` and look at the status of each step in `sprint0`. Start from the first step that is not `done` / `skipped` (when the argument `$ARGUMENTS` specifies a step, start from it).
2. The first time you enter Sprint 0, create the `setup/sprint-0` branch with the git skill.
3. For each step:
   - At the start, `scrum sprint0 <step> in_progress`
   - Invoke the corresponding skill according to the table below, or follow the instructions in this document
   - `product-goal`, `nfr`, `tech-foundation`, `ui-theme` and `environment` consist of tasks. Record each one as you go, so that the dashboard shows it: `scrum sprint0 <step> <task> in_progress` when you start it, and `done` when it is finished (or `skipped`, telling the user why; the tasks that need the cloud account can also be `deferred`, see "When the cloud account is not ready"). The step can be set to `done` only when all of its recorded tasks are `done`, `skipped` or `deferred`. When you resume a step whose earlier tasks have no record, check what really exists and record it first
   - Write the output into `scrum/`, and get user approval for the items that need approval (for the architecture and CI/CD, confirm the choices in the conversation; see the conventions)
   - On completion, `scrum sprint0 <step> done`, then commit with the git skill
4. Pause after completing each step (and in the middle of step 7, where it says so), and tell the user what was done and what the next step is. Do not do the whole of Sprint 0 in one go.
5. When everything is complete, see "Finishing".

| Order | step | What to do | How |
| --- | --- | --- | --- |
| 1 | `product-goal` | Determine the Product Goal and build the initial Product Backlog | Invoke `scrumkit:product-goal` |
| 2 | `nfr` | Determine the non-functional requirements | Invoke `scrumkit:nfr` |
| 3 | `tech-foundation` | Repository organization and technology selection | See below |
| 4 | `ui-theme` | UI theme design (when page development is involved) | Invoke `scrumkit:ui-design` |
| 5 | `constitution` | Constitution (optional) | Invoke `scrumkit:constitution` |
| 6 | `definitions` | Determine the Definition of Ready / Done | See below |
| 7 | `environment` | Architecture, IaC, CI/CD, and dev environment setup | See below |

Steps that can be skipped:

- `ui-theme`: when the project does not involve page development. First `scrum config set hasUi=false`, then `scrum sprint0 ui-theme skipped`.
- `constitution`: ask the user whether this project has rules that must be followed. If not, `scrum sprint0 constitution skipped`, and tell them that they can add rules with `/scrumkit:constitution` at any time later.

The other steps cannot be skipped.

## 3. Choose the technology (tech-foundation)

Do these in order; the conclusion of each is the premise of the next.

Record the tasks (their names are in parentheses) as in "How to proceed".

1. **Repository organization** (`repository`): a monorepo or multiple repositories; when using multiple repositories, whether to use git submodules. This is the first ADR, so first write the selection criteria as described in `scrumkit:tech-selection` (ask about the team and the constraints, then get `scrum/tech/adr/selection-criteria.md` approved), then score the options and write the ADR in its format.
2. **Technology selection** (`technology`): invoke `scrumkit:tech-selection`. Write one ADR for each decision.

When the cloud decision is made, record it: `scrum config set usesCloud=true|false`, and the chosen IaC tool with `scrum env set-iac <tool>`.

This step only chooses the technology. The architecture, the IaC and the CI/CD are designed in step 7, right before they are built, so that nothing is settled long before it is tried. The UI theme and the constitution come in between because they need only the choices made here.

## 6. Determine the Definition of Ready / Done (definitions)

`scrum/governance/definition-of-ready.md` and `definition-of-done.md` were already put in place with default values at initialization. The default files are generated in English; when the project language (`scrum/config.json` `language`) is not English, translate them into the project language before showing them to the user.

1. Show the user the content of both files, and explain item by item what each means and why it is needed.
2. Ask the user whether they want to change anything. Conditions can be added, and adjustments can be made to suit this project; but the following items are the plugin's baseline and cannot be removed:
   - DoR: what the Story changes is stated; its acceptance criteria can be verified, as Gherkin when it changes functional behavior; the user has approved
   - DoD (each for the Stories it applies to): every acceptance criterion is met, with the E2E tests of the Gherkin scenarios all passing; every kind of unit-test coverage (line, branch, function, statement) is 80% or higher; the code review has no unresolved critical problems
3. The coverage threshold can be raised (`scrum config set coverageThreshold=<80 to 100>`); it cannot be set below 80. Explain to the user how coverage is calculated: line coverage is the lines of code executed when the unit tests run ÷ all executable lines; branch coverage the branches taken ÷ all branches (both sides of each `if`); function coverage the functions called ÷ all functions; statement coverage the statements executed ÷ all statements. They are measured automatically by the test tool, counting business code only, and measured in CI. **One threshold applies to every kind the tool measures**: each of them must reach it, because a high line coverage can still leave conditions untested. Turn branch measurement on where the tool needs it (`coverage run --branch`, for example).
4. If there are changes, update the files, then request approval (type `definitions`, the artifacts are the two files).

## 7. Build the technical foundation and the development environment (environment)

Goal: a settled architecture, and an empty project that runs end to end and in which writing business code can begin.

Record the tasks (their names are in parentheses) as in "How to proceed". `iac`, `cloud` and `release` are skipped by themselves when `usesCloud` is false. This is the longest step: commit after each task, not only at the end.

### Design

When cloud services are used, first ask the user whether the cloud account for the dev environment is ready. If it is not, the design and the local setup go on as usual, and only the deployment waits: see "When the cloud account is not ready" below.

1. **Architecture, IaC first** (`architecture` for the choices, then `iac`, then `diagram`): when cloud services are used, register each environment first (see "Registering environments" in `scrumkit:iac`). Then invoke `scrumkit:architecture`: it confirms the choices with the user in the conversation, has the IaC written and validated, and draws the architecture diagram from it. When the constitution has rules about directories or layers, check that they still fit the code structure decided here.
2. **CI/CD and secrets management** (`cicd`): invoke `scrumkit:cicd` for the design. When it needs a change in the infrastructure, change the IaC first, then the diagram.
3. **Pause here**: the IaC, the architecture diagram and the CI/CD design must now agree with each other, and nothing has been applied. Tell the user in a few sentences what was designed, the approximate monthly cost, and where to see it on the dashboard, and start building when they say to go on.

### Setup

4. **Local dev environment** (`skeleton`): set up the project skeleton according to the technology selection in the ADRs, around the IaC directory that already exists.
   - When there are pages: the UI component library and the chosen theme, taken from the design workbench (see "Apply it to the code" in `scrumkit:ui-design`)
   - Before creating any directory or writing the first unit test, read "Code structure" in `scrum/tech/architecture/architecture.md` and "In the right place" in `scrumkit:tdd`, and put the code and the tests where they say. When `architecture.md` does not say where the tests live, stop and add it first (see "Filling a gap in an accepted ADR" in `scrumkit:architecture`)
   - Directory structure, package management, static analysis, formatting, type checking, the unit test tool (with line, branch, function and statement coverage measured where the tool supports them, each with the threshold matching `coverageThreshold`), the E2E test tool (reading the feature files in `scrum/backlog/features/`; see "Setup" in `scrumkit:e2e`)
   - A minimal health check (for example, a `/health` endpoint and a home page), together with one corresponding unit test and one E2E scenario, to prove that the whole chain works
   - When there is a Dockerfile or a `docker compose` file: choose the images as described in "Container images" in `${CLAUDE_PLUGIN_ROOT}/docs/conventions.md` (a cloud provider's public registry such as `public.ecr.aws` before Docker Hub)
   - Write how to start it locally into the README
   - `.gitignore` must contain `.env`, build output, and the IaC state
5. **Confirm that it works locally** (`local-checks`): actually run static analysis, the unit tests, the E2E tests, and the build, and have them all pass.
6. **Publish the code to the repository** (`remote`): ask the user for the remote repository's address. If there is none, ask them to create one. Confirm the environment branches with the user (`scrum config branches`, default `dev` → `test` → `main`, each with the environment it releases to); when the remote already has its own names, record them with `scrum config set branches=...`, and ask how promotions should be done (`scrum config set promotion=pull-request|merge`; a pull request the user merges is the default). Create the missing environment branches ("Creating the environment branches" in the git skill); after the user agrees, push them together with `setup/sprint-0`.
7. **CI checks** (`ci`): write the pipeline according to `scrum/tech/cicd.yaml`, and actually get the checks to run through once (invoke "Setup" in `scrumkit:cicd`). When the CI service itself is created by the IaC (for example CodePipeline), do item 8 first.
8. **Cloud environment** (`cloud`; when `usesCloud` is true): invoke `scrumkit:iac` to apply the IaC written in item 1 to the dev environment, including remote state with locking, budget alerts, and resource tags. All changes must go through the cloud safety gate. When something has to change on the way, change the IaC first and then the diagram.
9. **Release to dev** (`release`; when `usesCloud` is true): get the release of the health check to the dev environment to run through once, smoke tests included, as in "Setup" in `scrumkit:cicd`, and confirm that it works in the cloud.
10. Put what has been set up into a checklist and tell the user: which things were actually verified, and which have not been done yet and why.

### When the cloud account is not ready

The account, its permissions or the credentials may not be available yet for reasons outside the project. Do not hold up Sprint 0 for it, and do not mark the tasks `skipped`: when the user agrees, defer the deployment to a Story that a later Sprint pulls in.

- **What is still done now**: items 1 to 6, including writing and validating the IaC, which needs no account. Register the environment with what is known (`scrum env add` without `--account-id`); never invent an account ID. Get the CI checks (`ci`) running too when the CI service is outside the cloud account (for example GitHub Actions).
- **What is deferred**: `cloud` and `release`, and `ci` only when the CI service itself runs in that account (for example CodePipeline). Until then the checks are run locally before every merge.

1. Agree with the user that the deployment is deferred, and ask what is missing, who provides it and when it is expected.
2. Add one Story that carries the whole deployment, and put it where the user expects the account to be ready, as early as possible: problems that only show in the cloud get more expensive with every Story built before it, and it must come before the first release.
   ```bash
   scrum backlog add --title "The application runs in the dev environment" --summary "Deferred from Sprint 0: apply the IaC to dev, release to it, and pass the smoke tests. Waiting for: <what is missing, from whom, expected when>" --release mvp
   scrum backlog reorder <the IDs up to and including it, in order>
   ```
   Add its ID to `scrum/product/story-map.json` as well.
3. Record each deferred task: `scrum sprint0 environment cloud deferred --story <id>`, and the same for `release` (and `ci`). The dashboard and `scrum status` keep showing the deployment as open until it is done.
4. Keep the release pipeline from running before the environment exists (see "While the deployment is deferred" in `scrumkit:cicd`).
5. Tell the user what this means: until that Story is done, Stories are accepted on a locally started stack instead of the dev environment, and nothing can be promoted to the next environment.

When the account becomes available before Sprint 0 ends, do the tasks now after all (`scrum sprint0 environment cloud in_progress`), and tell the user that the Story is no longer needed for the deployment.

## Finishing

After all the steps are `done` or `skipped` (a deferred deployment does not hold this up):

1. `scrum validate` to confirm that there are no problems with the files in `scrum/`.
2. Request approval to merge `setup/sprint-0` into the development branch (type `merge`), and after obtaining agreement, merge according to "Merging Sprint 0" in the git skill. Confirm that CI ran on the development branch (or, when `ci` is deferred, run the checks locally on the merge commit) and, when there is a cloud environment, that it released the health check to the dev environment and the smoke tests passed. Sprint 0 is not promoted further unless the user asks (see "Promotion" in the git skill).
3. `scrum state set phase=refinement`.
4. Tell the user that Sprint 0 is complete, summarize what was settled (Product Goal, technology stack, architecture, environments), name the Story that carries the deployment when it was deferred, and that the next step is Backlog Refinement (`/scrumkit:next`).
