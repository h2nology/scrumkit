---
name: sprint0
description: How the setup Stories are planned and done - the Stories that lay a project's foundation (Product Goal, non-functional requirements, Definition of Ready/Done, constitution, technology selection, UI theme, architecture and IaC, CI/CD design, project skeleton, remote repository and CI, dev environment, first release). Use when planning Sprint 0, when implementing a Story that has a `key`, and when a project from an older version still has fixed Sprint 0 steps.
argument-hint: "[key]"
---

# Sprint 0 and the setup Stories

First read `${CLAUDE_PLUGIN_ROOT}/docs/conventions.md`.

The foundation of a project settles "what to build, to what level, with what, and where" and gives it an empty project that runs. It is not a fixed sequence of steps: it is a set of **setup Stories** that `scrum init` puts at the front of the Product Backlog. They are ordinary Stories (`type` is `setup`, and `key` says which part of the foundation each one lays): they are pulled into a Sprint, implemented and accepted like any other. **The user decides which of them Sprint 0 does**; the rest wait in the Backlog and go into a later Sprint, alone or next to Stories of the product. Their dependencies keep the order sound, and the CLI enforces them.

| key | Lays | Depends on | How | The user approves |
| --- | --- | --- | --- | --- |
| `product-goal` | Product Goal, personas, Story Map, initial Product Backlog, platforms, languages | | Invoke `scrumkit:product-goal` | The initial Backlog (`backlog`) |
| `nfr` | Non-functional requirements | `product-goal` | Invoke `scrumkit:nfr` | `nfr` |
| `definitions` | Definition of Ready / Done | `product-goal` | See below | `definitions` |
| `constitution` | The rules the project must follow (optional) | | Invoke `scrumkit:constitution` | `constitution` |
| `tech-selection` | Repository organization and technology stack | `nfr` | See below | The selection criteria and every ADR (`adr`) |
| `ui-theme` | UI component library, theme, design system (only with pages) | `tech-selection` | Invoke `scrumkit:ui-design` | The theme (`theme`) |
| `architecture` | Architecture choices, the IaC written and validated, the diagrams | `tech-selection` | See below | The choices, in the conversation |
| `cicd-design` | CI/CD and secret management design | `architecture` | Invoke `scrumkit:cicd` for the design | The choices, in the conversation |
| `skeleton` | Project skeleton that passes every check locally | `architecture`, `ui-theme` | See below | |
| `remote-ci` | Remote repository, environment branches, CI checks running | `skeleton`, `cicd-design` | See below | Pushing the branches |
| `cloud-env` | The IaC applied to the dev environment (only with cloud services) | `architecture` | See below | The cloud change (`cloud-change`) |
| `release` | First release to the dev environment, with smoke tests (only with cloud services) | `cloud-env`, `remote-ci` | See below | |

Besides these, the CLI makes every other Story wait for the part of the foundation it stands on: `definitions` for every Story, `skeleton` for one that changes code, `ui-theme` for one that changes how pages look. Such a Story can be planned only when that setup Story is done or earlier in the same Sprint.

`scrum status` lists the setup Stories and where each one stands.

## Planning Sprint 0

`scrumkit:sprint-planning` comes here when no Sprint has been done yet. Sprint 0 is planned like any Sprint (a Sprint Goal, a deadline, an approval), with these points:

1. **Check the language.** The setup Stories were created in the project language when it is English, Japanese or Simplified Chinese. When they are in another language than `language` in `scrum/config.json` (any other language, or a project created by an older version), translate them before showing them to the user: see "Translating the preset texts".
2. **Show the user the setup Stories** in a few lines each: what it settles and what it needs from them. Then recommend a scope and let them change it:
   - By default, everything that is not blocked. `product-goal` is always in the first Sprint and comes first: nothing else can be decided without it.
   - Ask what is not available yet. The usual case is **the cloud account**: then leave `cloud-env` and `release` in the Backlog, and tell the user what that means (see "While part of the foundation is missing").
   - A user who wants to see business functionality early can stop Sprint 0 after `skeleton` (or even earlier) and take the rest along with the first Stories of the product.
   - The order in `--stories` is the order of work: follow the dependencies in the table.
3. Setup Stories come with default points for their relative complexity. Adjust the ones that are clearly different in this project before creating the Sprint (`scrum backlog update <id> points=8`; at least 1), and tell the user why. There is no Velocity to compare with yet, so judge the amount by the deadline instead: the design Stories need the user's time for decisions more than anything.
4. A Sprint that does only setup Stories is numbered 0 by `scrum sprint create`, when it is the first one; the count of the other Sprints starts at 1. Sprint 0 shows its planned and completed points like any Sprint, but `scrum sprint velocity` leaves it out: its pace, set mostly by decisions, says little about later Sprints. A setup Story done in a later Sprint counts toward the Velocity of that Sprint.

Sprint 0 then runs like every Sprint: `scrumkit:implement` takes the Stories one at a time, each is accepted, and the Sprint ends with its review and its Retrospective. In the review, the final regression covers what can run at that point; say plainly what does not exist yet.

**Stories of the product appear during Sprint 0**: `product-goal` fills the Backlog with draft Stories. They can be refined while Sprint 0 is still running, so that the first Sprint of the product can be planned as soon as it ends.

### Translating the preset texts

Only for a project whose setup Stories, or whose `definition-of-ready.md` and `definition-of-done.md`, are not in the project language. For each setup Story that is not done, translate the title and the summary (`scrum backlog update <id> title="…" summary="…"`) and the text in `scrum/backlog/stories/<id>.md`; then the two files in `scrum/governance/`. Keep every checklist item as a `- [ ]` line, with the same number of items and the same meaning, and leave paths, keys and commands as they are. Do not touch what the user has already changed or approved without asking. Run `scrum validate` at the end.

## Doing a setup Story

`scrumkit:implement` comes here for a Story with a `key`: `$ARGUMENTS` is the key. The Story goes through its own steps like any other (`scrum story start`, `scrum story step`), and its checklist in `scrum/backlog/stories/<id>.md` is its definition of done. What is special:

- **What each step means**: the sections below say what to do for each key. `work` covers the part not developed with TDD; `tdd`, `iac` and `code-review` are done as in `scrumkit:implement`.
- **A Story that changes nothing outside `scrum/`** (`product-goal`, `nfr`, `definitions`, `constitution`, `tech-selection`, `cicd-design`) has no branch: commit it on the development branch as process records. The design workbench of `ui-theme` is a design tool and not product code, so it is committed the same way and needs no code review.
- **Acceptance**: the checklist is verified item by item as in `scrumkit:acceptance`. When every deliverable of the Story was already approved by the user while it was made (the approvals named in the checklist), those approvals are the user's acceptance: record them in `acceptance.json` and mark the Story done without asking a second time.
- **Pause after each setup Story** and tell the user what was settled and what comes next. Do not run through several of them in one go.
- The points of a setup Story are settled in Sprint Planning and not changed once it is in a Sprint. Its acceptance criteria are not edited to fit what was done. When the project really needs less (no CI service yet, for example), tell the user and remove or leave the Story instead.

### `definitions`

`scrum/governance/definition-of-ready.md` and `definition-of-done.md` were already put in place with default values at initialization. When they are not in the project language, translate them first ("Translating the preset texts" above).

1. Show the user the content of both files, and explain item by item what each means and why it is needed.
2. Ask the user whether they want to change anything. Conditions can be added, and adjustments can be made to suit this project; but the following items are the plugin's baseline and cannot be removed:
   - DoR: what the Story changes is stated; its acceptance criteria can be verified, as Gherkin when it changes functional behavior; the user has approved
   - DoD (each for the Stories it applies to): every acceptance criterion is met, with the E2E tests of the Gherkin scenarios all passing; every kind of unit-test coverage (line, branch, function, statement) is 80% or higher; the code review has no unresolved critical problems
3. The coverage threshold can be raised (`scrum config set coverageThreshold=<80 to 100>`); it cannot be set below 80. Explain to the user how coverage is calculated: line coverage is the lines of code executed when the unit tests run ÷ all executable lines; branch coverage the branches taken ÷ all branches (both sides of each `if`); function coverage the functions called ÷ all functions; statement coverage the statements executed ÷ all statements. They are measured automatically by the test tool, counting business code only, and measured in CI. **One threshold applies to every kind the tool measures**: each of them must reach it, because a high line coverage can still leave conditions untested. Turn branch measurement on where the tool needs it (`coverage run --branch`, for example).
4. Request approval (type `definitions`, the artifacts are the two files).

### `constitution`

Ask the user whether this project has rules that must always be followed. If it has none, remove the Story (`scrum backlog remove <id> --reason "No rules of its own"`) and tell them that they can add rules with `/scrumkit:constitution` at any time later. Otherwise invoke `scrumkit:constitution`.

### `tech-selection`

Do these in order; the conclusion of each is the premise of the next.

1. **Repository organization**: a monorepo or multiple repositories; when using multiple repositories, whether to use git submodules. This is the first ADR, so first write the selection criteria as described in `scrumkit:tech-selection` (ask about the team and the constraints, then get `scrum/tech/adr/selection-criteria.md` approved), then score the options and write the ADR in its format.
2. **Technology selection**: invoke `scrumkit:tech-selection`. Write one ADR for each decision.
3. **Record what was decided**: `scrum config set usesCloud=true|false hasUi=true|false`, and the chosen IaC tool with `scrum env set-iac <tool>`.
4. **Remove the setup Stories the project does not need**, telling the user which and why: without pages, `ui-theme`; without cloud services, `cloud-env` and `release` (`scrum backlog remove <id> --reason "…"`; the CLI allows it only after the configuration says so). Without cloud services, `architecture` also writes no IaC: set `scrum backlog update <id> changes=none steps=work` for it.

This Story only chooses the technology. The architecture, the IaC and the CI/CD are designed in their own Stories, right before they are built, so that nothing is settled long before it is tried.

### `ui-theme`

Invoke `scrumkit:ui-design`. When the project turns out to have no pages, `scrum config set hasUi=false` and remove the Story.

### `architecture`

Goal: a settled architecture, with IaC that has been checked and nothing applied.

1. When cloud services are used, register each environment first (see "Registering environments" in `scrumkit:iac`). When the cloud account is not known yet, register the environment without `--account-id`; never invent one.
2. Invoke `scrumkit:architecture`: it confirms the choices with the user in the conversation, has the IaC written and validated, and draws the architecture diagram from it. When the constitution has rules about directories or layers, check that they still fit the code structure decided here.
3. The IaC is code: it is written on the Story branch and goes through the code review.
4. Tell the user in a few sentences what was designed, the approximate monthly cost, and where to see it on the dashboard.

### `cicd-design`

Invoke `scrumkit:cicd` for the design. When it needs a change in the infrastructure, change the IaC first, then the diagram (that part is code: do it on a branch and have it reviewed, and add `code` to the Story's `changes`).

### `skeleton`

Goal: an empty project that runs end to end locally and in which writing business code can begin.

1. Set up the project skeleton according to the technology selection in the ADRs, around the IaC directory when it exists already.
   - When there are pages: the UI component library and the chosen theme, taken from the design workbench (see "Apply it to the code" in `scrumkit:ui-design`)
   - Before creating any directory or writing the first unit test, read "Code structure" in `scrum/tech/architecture/architecture.md` and "In the right place" in `scrumkit:tdd`, and put the code and the tests where they say. When `architecture.md` does not say where the tests live, stop and add it first (see "Filling a gap in an accepted ADR" in `scrumkit:architecture`)
   - Directory structure, package management, static analysis, formatting, type checking, the unit test tool (with line, branch, function and statement coverage measured where the tool supports them, each with the threshold matching `coverageThreshold`), the E2E test tool (reading the feature files in `scrum/backlog/features/`; see "Setup" in `scrumkit:e2e`)
   - A minimal health check (for example, a `/health` endpoint and a home page), written with TDD, together with one E2E scenario (`scrum/backlog/features/<this Story's ID>.feature`), to prove that the whole chain works
   - When there is a Dockerfile or a `docker compose` file: choose the images as described in "Container images" in `${CLAUDE_PLUGIN_ROOT}/docs/conventions.md` (a cloud provider's public registry such as `public.ecr.aws` before Docker Hub)
   - Write how to start it locally into the README
   - `.gitignore` must contain `.env`, build output, and the IaC state
2. Actually run static analysis, the unit tests, the E2E tests, and the build, and have them all pass.

### `remote-ci`

1. **Publish the code**: ask the user for the remote repository's address. If there is none, ask them to create one. Confirm the environment branches with the user (`scrum config branches`, default `dev` → `test` → `main`, each with the environment it releases to); when the remote already has its own names, record them with `scrum config set branches=...`, and ask how promotions should be done (`scrum config set promotion=pull-request|merge`; a pull request the user merges is the default). Create the missing environment branches ("Creating the environment branches" in the git skill); after the user agrees, push them together with the Story branch.
2. **CI checks**: write the pipeline according to `scrum/tech/cicd.yaml`, and actually get the checks to run through once (invoke "Setup" in `scrumkit:cicd`, as far as it needs no cloud environment). Write the release pipeline too, switched off until `release` (see "Before the environment exists" in `scrumkit:cicd`).
3. When the CI service itself is created by the IaC (for example CodePipeline), it cannot run before `cloud-env`. Tell the user, and either plan this Story after `cloud-env` (`scrum backlog update <id> dependsOn=<the list with cloud-env>`) or leave the CI checks to be finished there; until then the checks are run locally with one command before every merge.

### `cloud-env`

1. Ask the user for the account ID, the region and the profile when they are not registered yet (`scrum env add` with the same `--name` replaces the entry), and check with a read-only command that the credentials work. **When the account is not ready, stop**: this Story cannot be done now. Tell the user, and return it to the Backlog at the end of the Sprint; do not use another account in the meantime unless the user decides so.
2. Invoke `scrumkit:iac` to apply the IaC to the dev environment, from "Generate the change plan" on, including "Additional things to do on the first setup" (remote state with locking, budget alerts, resource tags). All changes go through the cloud safety gate. The plan covers all the IaC written so far, so compare it with `architecture.md`. When something has to change on the way, change the IaC first and then the diagram.

### `release`

1. Finish "Setup" in `scrumkit:cicd`: the roles the pipeline needs, and the release switched on.
2. The merge of this Story's branch into the development branch makes the first release. Its acceptance confirms the release and the smoke tests on the dev environment, and runs every scenario of the Stories already done there, most of them for the first time in the cloud. A failure there is a defect to fix, not a reason to leave the scenario out.
3. Put what has been set up into a checklist and tell the user: which things were actually verified, and which have not been done yet and why.

## While part of the foundation is missing

Setup Stories that are still open change how the other Stories are handled. `scrum status` shows which are open.

| Open | Until it is done |
| --- | --- |
| `remote-ci` | There is no CI: run the checks locally with one command before every merge, and record the DoD item "CI passes" as `passed: null` with the note "CI not set up yet (<Story ID>); checked locally" |
| `cloud-env` | A Story with the step `iac` does "Write the IaC" only: the code is written, validated, reviewed and committed with the diagram, and nothing is planned or applied |
| `cloud-env` or `release` | There is no dev environment: Stories are accepted on a locally started stack. The DoD items about the environment (architecture changes deployed, released to its environment, E2E tests passing there) are `passed: null` with the note "No dev environment yet (<Story ID>); checked locally". The release pipeline stays switched off, and **nothing is promoted** to the next environment branch |

The user accepted these gaps when they left the setup Story out, so do not ask about them for each Story; but name them in every acceptance result and in the Sprint report. In every Refinement and Sprint Planning, ask whether what was missing is available now, and recommend pulling the setup Story in as early as possible: problems that only show in CI or in the cloud get more expensive with every Story built before it.

## A project from an older version

Older versions recorded Sprint 0 as seven fixed steps in `scrum/state.json`. The first `scrum` command in such a project (or `scrum migrate`) turns every step and task that is still open into a setup Story; what was finished or skipped needs nothing. Then:

1. Tell the user what changed: which setup Stories were created, and that they are now planned into a Sprint like any Story.
2. For each created Story, check what really exists already (a step may have been half done) and note it in the Story text, so the work is not repeated.
3. An open `setup/sprint-0` branch is merged into the development branch as before ("Merging Sprint 0" in the git skill) before the first setup Story starts.
4. Continue with `scrumkit:sprint-planning`.
