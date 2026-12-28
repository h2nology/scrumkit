# Scrumkit plugin for Claude Code

English | [简体中文](README.zh-CN.md) | [日本語](README.ja.md)

A Claude Code plugin that has Claude follow the Scrum process and build an enterprise-grade application with you from scratch.

- **Process**: Sprint 0 → Backlog Refinement → the Sprint cycle (Planning → implementation → acceptance → Retrospective).
- **Your role**: Claude drives the work and does it; you make the decisions. At every key point (requirements, architecture, UI theme, mockups, cloud resource changes, merging into the development branch, promoting to the next environment branch), Claude continues only after you approve.
- **Dashboard**: all progress and artifacts are written to the project's `scrum/` directory and shown live on a local dashboard. There you can view architecture diagrams, APIs, the DB design, mockups and reports, and approve or reject requests.

## Prerequisites

- [Claude Code](https://claude.com/claude-code)
- Node.js 20 or later
- git (the plugin relies on it: every Story gets its own branch)
- When you use cloud resources: the CLI and a profile of your cloud provider, configured on your machine (for example `aws sso login --profile myapp-dev`). The plugin does not store any cloud credentials.

## Installation

Install it from the h2nology marketplace:

```bash
claude plugin marketplace add h2nology/marketplace
claude plugin install scrumkit@h2nology
```

The plugin is loaded if typing `/scrumkit:` in Claude Code lists the commands below.

## Quick start

Start Claude Code in the directory of the project you want to build, then run:

```
/scrumkit:init my-project    ← initialize: create scrum/ and choose the language you work in
/scrumkit:dashboard          ← open the dashboard (optional, but recommended)
/scrumkit:next               ← plan Sprint 0
```

From then on, just say "continue" or enter `/scrumkit:next`, and Claude takes the next step based on the current progress. After each step it stops and tells you what it did, where the artifacts are and what comes next.

You can close Claude Code at any time. The progress is saved in `scrum/`, and a new session reads it when it starts, so saying "continue" picks up where you left off.

## Commands

| Command | What it does |
|---|---|
| `/scrumkit:init [project name]` | Initializes the project and creates the `scrum/` directory. Run it only the first time; running it again does not overwrite existing files. |
| `/scrumkit:next` | Continues with the next step based on the current progress. Use it whenever you are not sure what to do. |
| `/scrumkit:status` | Shows the current progress: the phase, the status of the Sprint and its Stories, pending approvals and the next step. |
| `/scrumkit:dashboard [open\|close\|status]` | Opens or closes the dashboard, or checks whether it is running. Opens it when no argument is given. |
| `/scrumkit:config [key=value ...]` | Shows or changes the settings, such as the language, the coverage threshold and the environment branches. Shows the current settings when no argument is given. |
| `/scrumkit:commit [notes]` | Writes a commit message and commits the current changes. |

The skills of the individual phases can also be called on their own, for example:

| Command | When to use it |
|---|---|
| `/scrumkit:refinement [Story ID...]` | To refine particular Backlog items |
| `/scrumkit:product-goal` | To add new requirements to the Backlog |
| `/scrumkit:constitution [rule]` | To add or change the rules the project must follow (the "Constitution") |
| `/scrumkit:sprint0 [key]` | To redo one of the setup Stories of Sprint 0 |
| `/scrumkit:implement [Story ID]` | To choose which Story to implement first |

You rarely need to remember these: with `/scrumkit:next` or "continue", Claude picks the right skill itself.

## The process

### 1. Sprint 0: laying the foundation

The foundation of a project is a set of **setup Stories** that `/scrumkit:init` puts at the front of the Product Backlog. They are ordinary Stories: they are planned into a Sprint, implemented and accepted like any other. **You decide which of them Sprint 0 does.** The rest wait in the Backlog and go into a later Sprint, alone or next to Stories of the product. For example, when the cloud account is not ready yet, leave the last two out and build business functionality first. Claude stops after every setup Story and waits for you.

The only limit is the dependencies between Stories, which the plugin checks: a Story can be planned only when what it depends on is done or earlier in the same Sprint.

| Setup Story | What happens | Depends on | What you approve |
|---|---|---|---|
| Product Goal | Define the product goal, personas and core scenarios, build the initial Product Backlog with Story Mapping, and decide the supported platforms and languages | | The initial Backlog |
| Non-functional requirements | Availability, performance and scalability, operations, security, regulations and standards | Product Goal | The non-functional requirements |
| DoR / DoD | Definition of Ready / Done | Product Goal | The DoR and DoD |
| Constitution (optional) | The rules the project must follow, and whether each one is checked by a script or by an LLM | | The Constitution |
| Technology selection | Repository structure and the technology stack (one ADR per decision) | Non-functional requirements | The selection criteria and each ADR |
| UI theme (with pages) | Generate several candidate themes with the chosen UI component library; you preview them on the dashboard and pick one | Technology selection | Which theme to use |
| Architecture | The architecture. When the project uses the cloud, the IaC is written and validated first, and the architecture diagram is drawn from it; nothing is applied yet | Technology selection | The choices, by answering questions in the conversation |
| CI/CD design | The pipelines, the release flow, and secret management | Architecture | The choices, by answering questions in the conversation |
| Project skeleton | The project skeleton, with static checks, unit tests, E2E tests and the build passing locally | Architecture, UI theme | |
| Remote repository and CI | Push to the remote repository and get one CI run through | Project skeleton, CI/CD design | Pushing the branches |
| Dev environment (with the cloud) | Apply the IaC to the dev environment | Architecture, and a cloud account | The cloud resource change |
| First release (with the cloud) | Release a health check to the dev environment and run the smoke tests | Dev environment, Remote repository and CI | |

Stories of the product wait for the part of the foundation they stand on: the DoR / DoD for every Story, the project skeleton for one that changes code, the UI theme for one that changes how pages look. While the dev environment does not exist yet, Stories are accepted locally and nothing is promoted to the next environment.

A Sprint that does only setup Stories is Sprint 0. Setup Stories come with default points, which you can adjust in Sprint Planning, and count toward the Velocity of the Sprint that does them. Sprint 0 itself is not used as a Velocity reference for later Sprints.


Some items of the DoD are the plugin's minimum and cannot be removed: every acceptance criterion is met, with all E2E tests of the Gherkin scenarios passing; every kind of unit-test coverage (lines, branches, functions, statements) reaches the threshold; the code review has no unresolved serious problems. The coverage threshold is 80% by default. You can raise it, but not go below 80%:

```
/scrumkit:config coverageThreshold=85
```

### 2. Backlog Refinement: turning requirements into Stories

Backlog items are refined into User Stories, and each one states what it changes. Its acceptance criteria are written in Gherkin (`scrum/backlog/features/US-001.feature`) when it changes functional behavior, and as a checklist otherwise. You approve every Story, and only a Story that meets the DoR can go into a Sprint.

### 3. The Sprint cycle

| Phase | What happens | What you approve |
|---|---|---|
| Planning | Choose the Stories of this Sprint from those that are ready, and set the Sprint Goal and the deadline. The Sprint itself has no branch | The Sprint Goal and the Stories |
| Implementation | One Story at a time, each on its own branch `story/<Story ID>` (see "Story steps" below) | Mockups, changes to the DB design and the API, cloud resource changes, the merge and the acceptance of each Story |
| Sprint Review | All Stories are already on the development branch; run every E2E scenario once more on the dev environment as the final acceptance, and generate the Sprint report | The Sprint report |
| Retrospective | Review the Sprint using its actual data, derive improvement actions, and apply them to the Constitution, the DoR / DoD, scripts and checks, documents and (when the project uses it) CLAUDE.md | The improvement actions |

**Story steps.** A Story branch starts from the development branch (`dev` by default). The Story then goes through the steps chosen for it during Refinement: mockup → design (DB / API) → IaC → TDD → work without TDD → code review → UI review → acceptance. Which steps are mandatory follows from what the Story changes: TDD when it changes logic, code review when it changes code, UI review when it changes how pages look. So a style change, an optimization, a study or work that is not development has a shorter flow than a feature. Only acceptance is part of every Story.

For acceptance, the Story branch is first merged into the development branch. Once CI/CD has released it to the dev environment, the Story's Gherkin E2E tests (or its checklist) and the regression tests are checked there, and every item of the DoD is checked. When all of this passes, the Story is done and the next one starts.

After a Sprint, go back to Backlog Refinement or start the Planning of the next Sprint right away.

### Branches and environments

The repository has one branch per environment: `dev` → `test` → `main` by default, which CI/CD releases to the dev, test and prod environments. You can rename, add or remove them with `/scrumkit:config branches=develop:dev,staging:stg,main:prod`.

- Every Story has a branch `story/<Story ID>`, created from the development branch (the first one). After implementation it is merged back with your approval, and then accepted on the dev environment. A Story branch only runs CI and is not released to any environment.
- Process records that only change `scrum/` (Refinement, Planning, acceptance results, Sprint reports, Retrospectives) are committed directly to the development branch, and CI/CD does not release because of them.
- The development branch is the first branch in this setting; it is not necessarily called `dev`. `/scrumkit:config` shows the current setting.
- A change reaches the next environment branch only by **promotion** (dev → test → main), without skipping any. Promotion is not part of the Sprint: you decide when to do it, and you approve it every time.
- The `promotion` setting decides how: `pull-request` (the default; Claude opens a PR, and you or your CI rules merge it) or `merge` (Claude merges locally and pushes after you approve).
- A release to production has one more manual approval in CI/CD.

## Giving approvals

When something needs your decision, Claude first writes the content to `scrum/`, then creates an approval request (numbered like `APR-0001`) and tells you in a sentence or two what there is to decide. You can:

- **Decide on the dashboard**: open the "Approvals" page, look at the content (mockups and themes can be previewed there), and click "Approve" or "Reject". When you reject, write down the reason.
- **Answer in the conversation**: for example "approved", or "rejected, the countdown should be in the top right corner". Claude records your decision.

After you decide on the dashboard, Claude wakes up and continues by itself; you do not need to send a message. While it waits, you can still ask questions in the conversation.

After a rejection, Claude makes changes based on your reason and creates a new approval request. Claude never approves on your behalf, and never moves on without your answer.

## Dashboard

```
/scrumkit:dashboard
```

The dashboard listens only on your machine (127.0.0.1), reads and writes only the current project's `scrum/` directory, and sends no data anywhere else. The page is available in English, Simplified Chinese and Japanese, and follows the project's language by default.

| Page | Content |
|---|---|
| Overview | The current phase, the setup Stories and where each one stands, the Sprint board (you can switch to earlier Sprints) |
| Approvals | All approval requests, which you can approve or reject here |
| Product | Product Goal, personas, non-functional requirements |
| Product Backlog | The Backlog list and the Story Map, Story details and Gherkin |
| Tech | Architecture diagrams (drawn with your cloud provider's icons), ADRs, the API (OpenAPI), the DB design, CI/CD, environments |
| Design | The design system, candidate themes, and the mockups (one clickable app for the whole project: pages are listed by Story, and you can start from any page in any state) |
| Governance | Constitution, DoR, DoD |
| Reports | Trends of velocity, coverage and code size, and each Sprint's report, acceptance results, reviews and Retrospective |
| Activity | A timeline of everything that happened |

The first time you run `/scrumkit:dashboard`, it installs the npm package `@scrumkit/dashboard` in the current project as a dev dependency (in the `package.json` of the project root, which is created if it does not exist). After that, the project's own copy is used.

You can also work without the dashboard: every approval can be given in the conversation.

## Safety

The plugin comes with hooks that check automatically whenever Claude runs a command or writes a file:

- **Cloud safety gate**: every IaC apply and every delete command is blocked until there is a change plan that says what would be lost, how permissions and the network change, and roughly what it costs per month. The command runs only after you approve, and only the exact command you approved. The gate also checks that the current credentials belong to the cloud account registered for the environment. CI/CD releases only the application and never applies infrastructure; for production, Claude prepares the plan and the commands, and you run them yourself.
- **Secret scan**: the changes are scanned before every `git commit`, and the commit is blocked when a key, token, private key or similar is found.
- **Approval reminder**: whenever you send a message or reopen a session, Claude is reminded to handle decisions made on the dashboard that it has not read yet.
- **Protected approval records**: the records in `scrum/approvals/` cannot be edited directly; only decisions you actually made can be recorded, through the CLI.
- **Constitution check**: code is checked against the rules of the Constitution as it is written (script checks run immediately, LLM checks before the turn ends; files written by shell commands are found with git and get both before the turn ends), and violations have to be fixed.

## The `scrum/` directory

All state is stored in `scrum/` in the project root, which is the single source of truth. Everything except `scrum/.local/` is committed to git.

```
scrum/
├── config.json        # settings: language, coverage threshold, whether there is a UI, whether the cloud is used, environment branches, promotion, ...
├── state.json         # the current phase, Sprint, Stories and steps
├── events.jsonl       # activity log
├── product/           # Product Goal, personas, Story Map, non-functional requirements
├── backlog/           # Product Backlog, Story texts, Gherkin (.feature)
├── tech/              # ADRs, architecture diagrams, OpenAPI, DB design, CI/CD, environments
├── design/            # design system, candidate themes, mockup app
├── governance/        # Constitution, check scripts, DoR, DoD
├── sprints/           # each Sprint's plan, reviews, acceptance results, report and Retrospective
└── approvals/         # approval records
```

You do not need to edit these files yourself. Use the skills in Claude Code to view and change the state, for example:

```
/scrumkit:status                 ← current progress, pending approvals and the next step
/scrumkit:dashboard              ← view the Backlog, the design and the reports in the browser
/scrumkit:config                 ← view the current settings
/scrumkit:product-goal           ← add new requirements to the Product Backlog
/scrumkit:refinement US-001      ← refine a Backlog item
/scrumkit:constitution           ← add or change rules of the Constitution
```

## FAQ

**Can I use it in a project that already has code?**
The plugin is currently designed for projects that start from scratch. You can still run `/scrumkit:init` in a project with existing code: Sprint 0 then takes the code as given, for example by keeping the current technology choices and writing the missing ADRs.

**Which language does Claude use with me?**
`/scrumkit:init` asks you. From then on Claude talks to you in that language and writes the documents in `scrum/` in it. Identifiers in code stay in English, and so do the Gherkin keywords (Feature, Scenario, Given, When, Then and so on); only the text after the keywords is in your language. You can change it later, for example with `/scrumkit:config language=en`.

**What if I don't want Claude to write CLAUDE.md?**
Run `/scrumkit:config useClaudeMd=false`. Claude then does not create or change CLAUDE.md, and the improvement actions of a Retrospective go into the Constitution, the DoR / DoD, scripts and checks, or documents for people such as the README. While this is not set, Claude asks you before it writes to CLAUDE.md for the first time.

**What if the requirements change midway?**
Just tell Claude. New requirements are added to the Product Backlog and go into a later Sprint after Refinement.

## Repository structure

```
plugin/                           # the plugin itself (written entirely in English)
├── .claude-plugin/plugin.json
├── skills/                       # process skills, functional skills and commands
├── agents/                       # constitution-checker (the LLM check of the Constitution)
├── hooks/hooks.json              # cloud safety gate, secret scan, protected approval records, Constitution check, progress reminder
├── bin/scrum                     # state management CLI
├── scripts/                      # implementation of the CLI and the hooks (Node.js without dependencies)
├── schemas/                      # schemas of the JSON files in scrum/
├── templates/                    # default DoR / DoD and the setup Stories (en, ja, zh-CN)
├── docs/conventions.md           # conventions shared by all skills
└── tests/
packages/dashboard/               # the dashboard (React + shadcn/ui, npm package @scrumkit/dashboard)
```

## License

[MIT](LICENSE)
