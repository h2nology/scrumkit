---
name: sprint0
description: Guide the user through Sprint 0 in order (Product Goal, non-functional requirements, technical foundation, UI theme, constitution, Definition of Ready/Done, dev environment setup). Use when the project has just been initialized and is still in Sprint 0; supports resuming after an interruption.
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
   - Write the output into `scrum/`, and get user approval for the items that need approval (for the architecture and CI/CD, confirm the choices in the conversation; see the conventions)
   - On completion, `scrum sprint0 <step> done`, then commit with the git skill
4. Pause after completing each step, and tell the user what was done and what the next step is. Do not do the whole of Sprint 0 in one go.
5. When everything is complete, see "Finishing".

| Order | step | What to do | How |
| --- | --- | --- | --- |
| 1 | `product-goal` | Determine the Product Goal and build the initial Product Backlog | Invoke `scrumkit:product-goal` |
| 2 | `nfr` | Determine the non-functional requirements | Invoke `scrumkit:nfr` |
| 3 | `tech-foundation` | Build the technical foundation | See below |
| 4 | `ui-theme` | UI theme design (when page development is involved) | Invoke `scrumkit:ui-design` |
| 5 | `constitution` | Constitution (optional) | Invoke `scrumkit:constitution` |
| 6 | `definitions` | Determine the Definition of Ready / Done | See below |
| 7 | `environment` | Dev environment setup | See below |

Steps that can be skipped:

- `ui-theme`: when the project does not involve page development. First `scrum config set hasUi=false`, then `scrum sprint0 ui-theme skipped`.
- `constitution`: ask the user whether this project has rules that must be followed. If not, `scrum sprint0 constitution skipped`, and tell them that they can add rules with `/scrumkit:constitution` at any time later.

The other steps cannot be skipped.

## 3. Build the technical foundation (tech-foundation)

Do these in order; the conclusion of each is the premise of the next:

1. **Repository organization**: a monorepo or multiple repositories; when using multiple repositories, whether to use git submodules. This is the first ADR, so first write the selection criteria as described in `scrumkit:tech-selection` (ask about the team and the constraints, then get `scrum/tech/adr/selection-criteria.md` approved), then score the options and write the ADR in its format.
2. **Technology selection**: invoke `scrumkit:tech-selection`. Write one ADR for each decision.
3. **Architecture, IaC first**: determine whether cloud services are used (`scrum config set usesCloud=true|false`); when they are, set the IaC tool the ADRs chose and register each environment (see "Registering environments" in `scrumkit:iac`). Then invoke `scrumkit:architecture`: it confirms the choices with the user in the conversation, has the IaC written and validated, and draws the architecture diagram from it.
4. **CI/CD and secrets management**: invoke `scrumkit:cicd` for the design. When it needs a change in the infrastructure, change the IaC first, then the diagram.

This step makes the decisions and the designs, and the IaC code is one of them. It **applies nothing** and sets up no environment (that is step 7). At its end, the IaC, the architecture diagram and the CI/CD design must agree with each other.

## 6. Determine the Definition of Ready / Done (definitions)

`scrum/governance/definition-of-ready.md` and `definition-of-done.md` were already put in place with default values at initialization. The default files are generated in English; when the project language (`scrum/config.json` `language`) is not English, translate them into the project language before showing them to the user.

1. Show the user the content of both files, and explain item by item what each means and why it is needed.
2. Ask the user whether they want to change anything. Conditions can be added, and adjustments can be made to suit this project; but the following items are the plugin's baseline and cannot be removed:
   - DoR: the acceptance criteria are written as Gherkin; the user has approved
   - DoD: the E2E tests of the Gherkin scenarios all pass; every kind of unit-test coverage (line, branch, function, statement) is 80% or higher; the code review has no unresolved critical problems
3. The coverage threshold can be raised (`scrum config set coverageThreshold=<80 to 100>`); it cannot be set below 80. Explain to the user how coverage is calculated: line coverage is the lines of code executed when the unit tests run ÷ all executable lines; branch coverage the branches taken ÷ all branches (both sides of each `if`); function coverage the functions called ÷ all functions; statement coverage the statements executed ÷ all statements. They are measured automatically by the test tool, counting business code only, and measured in CI. **One threshold applies to every kind the tool measures**: each of them must reach it, because a high line coverage can still leave conditions untested. Turn branch measurement on where the tool needs it (`coverage run --branch`, for example).
4. If there are changes, update the files, then request approval (type `definitions`, the artifacts are the two files).

## 7. Dev environment setup (environment)

Goal: an empty project that runs end to end and in which writing business code can begin.

1. **Local dev environment**: set up the project skeleton according to the technology selection in the ADRs, around the IaC directory that already exists.
   - When there are pages: the UI component library and the chosen theme, taken from the design workbench (see "Apply it to the code" in `scrumkit:ui-design`)
   - Before creating any directory or writing the first unit test, read "Code structure" in `scrum/tech/architecture/architecture.md` and "In the right place" in `scrumkit:tdd`, and put the code and the tests where they say. When `architecture.md` does not say where the tests live, stop and add it first (see "Filling a gap in an accepted ADR" in `scrumkit:architecture`)
   - Directory structure, package management, static analysis, formatting, type checking, the unit test tool (with line, branch, function and statement coverage measured where the tool supports them, each with the threshold matching `coverageThreshold`), the E2E test tool (reading the feature files in `scrum/backlog/features/`; see "Setup" in `scrumkit:e2e`)
   - A minimal health check (for example, a `/health` endpoint and a home page), together with one corresponding unit test and one E2E scenario, to prove that the whole chain works
   - When there is a Dockerfile or a `docker compose` file: choose the images as described in "Container images" in `${CLAUDE_PLUGIN_ROOT}/docs/conventions.md` (a cloud provider's public registry such as `public.ecr.aws` before Docker Hub)
   - Write how to start it locally into the README
   - `.gitignore` must contain `.env`, build output, and the IaC state
2. **Confirm that it works locally**: actually run static analysis, the unit tests, the E2E tests, and the build, and have them all pass.
3. **Publish the code to the repository**: ask the user for the remote repository's address. If there is none, ask them to create one. Confirm the environment branches with the user (`scrum config branches`, default `dev` → `test` → `main`, each with the environment it releases to); when the remote already has its own names, record them with `scrum config set branches=...`, and ask how promotions should be done (`scrum config set promotion=pull-request|merge`; a pull request the user merges is the default). Create the missing environment branches ("Creating the environment branches" in the git skill); after the user agrees, push them together with `setup/sprint-0`.
4. **CI checks**: write the pipeline according to `scrum/tech/cicd.yaml`, and actually get the checks to run through once (invoke "Setup" in `scrumkit:cicd`). When the CI service itself is created by the IaC (for example CodePipeline), do item 5 first.
5. **Cloud environment** (when `usesCloud` is true): invoke `scrumkit:iac` to apply the IaC written in step 3 to the dev environment, including remote state with locking, budget alerts, and resource tags. All changes must go through the cloud safety gate. When something has to change on the way, change the IaC first and then the diagram.
6. **Release to dev** (when `usesCloud` is true): get the release of the health check to the dev environment to run through once, smoke tests included, as in "Setup" in `scrumkit:cicd`, and confirm that it works in the cloud.
7. Put what has been set up into a checklist and tell the user: which things were actually verified, and which have not been done yet and why.

## Finishing

After all the steps are `done` or `skipped`:

1. `scrum validate` to confirm that there are no problems with the files in `scrum/`.
2. Request approval to merge `setup/sprint-0` into the development branch (type `merge`), and after obtaining agreement, merge according to "Merging Sprint 0" in the git skill. Confirm that CI ran on the development branch and, when there is a cloud environment, that it released the health check to the dev environment and the smoke tests passed. Sprint 0 is not promoted further unless the user asks (see "Promotion" in the git skill).
3. `scrum state set phase=refinement`.
4. Tell the user that Sprint 0 is complete, summarize what was settled (Product Goal, technology stack, architecture, environments), and that the next step is Backlog Refinement (`/scrumkit:next`).
