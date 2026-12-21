# Shared conventions of the Scrum plugin

Every skill reads this document before it starts working.

## 1. Where the state lives

All project state lives in `scrum/` at the project root. It is the single source of truth. The dashboard watches this directory and renders it, so **an artifact only counts as done once it is written into `scrum/`**. Saying it in the chat is not enough.

```
scrum/
├── config.json                 # plugin configuration (coverage threshold, etc.)        ← change via CLI
├── state.json                  # current phase, Sprint, Story, step                     ← change via CLI
├── events.jsonl                # activity log                                           ← append via CLI
├── product/
│   ├── goal.md                 # Product Goal, platform goals, languages
│   ├── personas.md             # personas
│   ├── story-map.json          # Story Map (schema: story-map)
│   └── nfr.md                  # non-functional requirements
├── backlog/
│   ├── backlog.json            # order and metadata of the Product Backlog              ← change via CLI
│   ├── stories/US-001.md       # Story text (story, acceptance criteria, notes)
│   └── features/US-001.feature # Gherkin; the E2E tests read these files directly
├── tech/
│   ├── adr/ADR-0001-<slug>.md  # technical decisions
│   ├── architecture/           # architecture.md (Mermaid and ```cloud diagrams)
│   ├── api/openapi.yaml        # API definition (OpenAPI 3.1)
│   ├── db/                     # DB design: <name>.yaml (schema, skills/db-design/schema-format.md) + <name>.md (notes)
│   ├── cicd.yaml               # CI/CD design (skills/cicd/pipeline-format.md): pipelines, releases, secrets by name
│   ├── cicd.md                 # CI/CD notes: reasons, caching, leak response
│   └── environments.json       # cloud account ID, region, profile per environment (no secrets) ← change via CLI
├── design/
│   ├── themes/<id>.html        # HTML preview of a candidate theme, built from the real UI components (single file, opens standalone)
│   ├── design-system.md        # the agreed UI/UX design system
│   └── mockups/US-001/<page>.html  # mockups, built from the real UI components (single file, opens standalone)
├── governance/
│   ├── constitution.json       # constitution                                           ← change via CLI
│   ├── checks/                 # scripts for the constitution's script-check rules
│   ├── definition-of-ready.md
│   └── definition-of-done.md
├── sprints/sprint-01/
│   ├── sprint.json             # Sprint Goal, deadline, Stories pulled in, status                 ← change via CLI
│   ├── code-review.md
│   ├── ui-review.md
│   ├── acceptance.json         # acceptance results (schema: acceptance)
│   ├── report.json             # Sprint report (schema: report)
│   └── retrospective.md
├── approvals/APR-0001.json     # user approvals                                         ← CLI only; direct edits are denied by a hook
└── .local/                     # local runtime information, not committed to git
```

- Do not change the files marked "change via CLI" with Write/Edit. Use the `scrum` commands below. The CLI validates against the schema and records the activity.
- Write the other files (Markdown, HTML, YAML, feature) directly with Write/Edit.
- The only JSON files you write directly are `story-map.json`, `acceptance.json` and `report.json`. Their schemas are in `${CLAUDE_PLUGIN_ROOT}/schemas/`. Run `scrum validate` after writing them.
- Everything in `scrum/` except `.local/` is committed to git.
- The sources of the theme previews and mockups are in `design-workbench/` at the project root: a small project with the real UI component library that builds them into `scrum/design/` (see `scrum:ui-design`).

## 2. The scrum CLI

While the plugin is enabled, the `scrum` command is available in Bash. Run `scrum help` for the full usage. The most common commands:

```bash
scrum status                    # current progress (for humans); add --json for structured data
scrum next --json               # what to do next
scrum sprint0 <step> in_progress|done|skipped
scrum backlog list|add|show|update|reorder
scrum story start|step|done|reopen <id>
scrum sprint create|show|step|add|close|abort|velocity
scrum approval request|wait|decide|list|show
scrum event --type note --message "..."   # record progress worth showing the user on the dashboard
scrum validate                  # validate every file in scrum/
```

Update the state at the start and at the end of every step (`scrum sprint0 …`, `scrum story step …`, `scrum sprint step …`). That is what lets the dashboard show live progress and lets work resume after an interruption.

## 3. User approval

Each of the following needs the user's approval before you move on:

| When | type | What is approved |
| --- | --- | --- |
| Sprint 0 | `backlog` `nfr` `adr` `architecture` `cicd` `theme` `constitution` `definitions` | initial Product Backlog, non-functional requirements, every ADR, architecture diagram, CI/CD, choice of UI theme, constitution, DoR/DoD |
| Backlog Refinement | `story` | the refined Story and its Gherkin |
| Sprint Planning | `sprint-plan` | Sprint Goal and the Stories pulled in |
| Implementation | `mockup` `db-design` `api-design` | mockups, changes to the DB design and the API definition |
| Cloud changes | `cloud-change` | see the `iac` skill; request with `scrum cloud request` |
| Acceptance | `merge` `sprint-report` | merging the Sprint branch into the development branch, Sprint report |
| Promotion (whenever the user asks) | `promote` | moving an environment branch to the next one (for example dev → test); one approval per promotion |
| Retrospective | `retro-actions` | improvement actions |

The flow:

1. Write what needs approval into files under `scrum/` first.
2. Request approval:
   ```bash
   scrum approval request --type mockup --title "Mockup of the exam page" \
     --summary "Countdown in the top-right corner; the submit button is fixed at the bottom" \
     --artifact scrum/design/mockups/US-001/exam.html --story US-001
   ```
   When the user must pick one of several (for example a theme), use `--option <id>=<label>=<file>`, repeated per option.
3. Start waiting in the background: run `scrum approval wait <id>` with Bash's `run_in_background`. Without `--timeout` it waits until the approval is decided, however long that takes, and Claude Code wakes you when it exits. Never wait in the foreground: it occupies the turn, and the user cannot talk to you meanwhile.
4. Tell the user in one or two sentences what needs approval, and that they can decide on the dashboard or answer directly in the chat. Then end the turn; do not continue with work that depends on the decision.
   - When woken by the background wait, read its output: `status` is `approved` or `rejected`, `comment` holds the reason for a rejection, `choice` holds the chosen option. Then continue (or revise, step 6).
   - If you already handled that approval (the user answered in the chat), ignore the wake-up.
   - When the session was restarted, the background wait is gone. A hook then tells you about decisions made on the dashboard that you have not read; run `scrum approval wait <id>` for each (it returns at once) and handle them. To pick up a still-pending approval in a new session, start the background wait again.
5. When the user answers in the chat, record their decision:
   ```bash
   scrum approval decide <id> approved [--choice <optionId>]
   scrum approval decide <id> rejected --comment "<the reason the user gave>"
   ```
   **Record only a decision the user actually stated.** Never approve on the user's behalf when they have not answered, and ask again when the answer is ambiguous.
6. When rejected: revise according to the reason, then request approval again (a new APR). Never carry rejected content into the next step.

You may combine a few closely related small decisions into one approval, but do not bundle unrelated items.

## 4. Talking with the user

- The plugin itself is written in English. Talk with the user in the language set in `language` in `scrum/config.json`, and write the documents under `scrum/` in that language too. Identifiers in code stay in English. Keep to that language on every reply, including right after reading an English skill, hook message or command output; the hooks restate it each turn.
- The user is a participant in the development. For anything they must decide, offer a recommended option with the reasoning and let them confirm or change it. Do not hand them a pile of open-ended questions. Ask at most 3 or 4 questions at a time.
- At the end of each step, tell the user in one or two sentences what was done, where the artifacts are, and what comes next.

## 5. What you must not do

- Do not skip user approval. Do not skip the Definition of Ready or the Definition of Done.
- Do not lower the bar to make a test or check pass (deleting tests, loosening assertions, lowering the coverage threshold, disabling lint rules, bypassing hooks). When something cannot be achieved, tell the user honestly.
- Cloud resource changes must go through the flow in the `iac` skill. The production environment can only be changed through CI/CD.
- Secrets must never be written into the repository.
- Do not make up results. If a test was not run, say it was not run. If it failed, say it failed.
