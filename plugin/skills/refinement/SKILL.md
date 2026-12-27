---
name: refinement
description: Backlog Refinement - refine the items on the Product Backlog until they satisfy the Definition of Ready: shape them into Stories, decide what each one changes and which steps it goes through, and write its acceptance criteria (Gherkin for functional behavior, a checklist otherwise). Use after Sprint 0 is complete and before each Sprint starts.
argument-hint: "[Story ID...]"
---

# Backlog Refinement

First read `${CLAUDE_PLUGIN_ROOT}/docs/conventions.md`, as well as `scrum/governance/definition-of-ready.md`, `scrum/product/goal.md`, `scrum/product/personas.md`, and `scrum/product/nfr.md`.

Goal: refine the items to the point where they "can be pulled straight into a Sprint".

## Which items to refine

Use `scrum backlog list` to see the current order. Start from the first `draft` item, and refine enough for one to two Sprints (refer to `scrum sprint velocity`; for the first Sprint, when there is no reference value, refine three to five). There is no rush to refine the items further down; the requirements will still change.

When the argument `$ARGUMENTS` specifies Story IDs, refine only the specified ones.

Discuss one Story at a time with the user; finish discussing one before moving on to the next.

## How to refine each Story

### 1. Write it as a User Story

```
As a <persona>, I want <to do something>, so that <I get some value>.
```

- For the persona, use a persona from `personas.md`.
- After "so that", write the real purpose. When you cannot write it, this Story may not need to be built.
- A Story is one piece of work that **has a value of its own and can be accepted independently**. Most Stories are functionality the user can perceive, but a Story can also fix a defect, change a style, optimize or refactor, study a question, change the infrastructure, or be no development work at all. When the user-story form does not fit such a Story, write in one or two sentences what is to be achieved, for whom, and why.
- A piece of a feature that cannot be accepted on its own ("create the tables", "write the API") is not a Story; it is part of implementing one. The one exception is the Story that carries the deployment deferred from Sprint 0 (`scrum status` names it); see "The deferred deployment" below.

### 2. What the Story changes

The rules a Story follows come from **what it changes**, not from what kind of work it is called. Decide it with the user and record it in `changes`:

| `changes` | The Story changes | It must then have |
| --- | --- | --- |
| `behavior` | Functional behavior a user can perceive, new or changed | Acceptance criteria as Gherkin; the step `tdd` |
| `logic` | Logic in the code, with the same behavior for the user | The step `tdd` |
| `ui` | How pages look | The step `ui-review`; the pages listed |
| `db`, `api` | The DB schema, the API definition | The step `design` |
| `cloud` | Cloud resources | The step `iac`, through the cloud safety gate |
| `code` | Anything else in the repository that is built, run or deployed (configuration, dependencies, pipelines) | The step `code-review`; CI and the regression tests pass |
| `none` | None of these (a study, a document, a decision) | A step that does the work, and its acceptance |

Every change above `code` is also a change of code, and new behavior is also new logic; the CLI adds these, together with the mandatory steps. A Story that mixes kinds of work lists all of its changes ("speed up the query and restyle the list" is `logic,ui`).

**Start from a type.** `scrum backlog templates` lists the types (`feature`, `bugfix`, `style`, `improvement`, `spike`, `infrastructure`, `other`) with what each one fills in. `scrum backlog update <id> type=style` sets `changes` and `steps` from it; then adjust both to this Story. A type is only a starting point and carries no rules; when the team has a name of its own for a kind of work, use it as the type and set `changes` and `steps` directly.

- When in doubt whether the user can perceive a change, it is `behavior`.
- A defect fix restores behavior that was already accepted (`logic`). When no scenario describes the correct behavior yet, it is `behavior`, and the missing scenario is written.
- **Never leave out a change to get a shorter flow.** When the work later turns out to change more, the Story is updated during implementation and the missing steps are added.

### 3. Acceptance criteria

The form depends on what the Story changes: **Gherkin** when it changes `behavior` (next section), otherwise a **checklist** in the Story text (see "The body of the Story"). Either way, every criterion must be something that can be verified.

Together with the user, make clear "what it has to do to count as complete". Ask proactively:

- What does the normal case look like?
- **Boundaries**: maximum, minimum, empty, values exactly on the boundary
- **Errors**: invalid input, no permission, network disconnection, timeout, repeated operations, concurrent operations
- **States**: in which states it can and cannot be done
- Which existing functionality it is related to
- What this Story does **not include**

For cases the user has not thought about, give your recommended approach and have them confirm it; do not silently decide by yourself.

### 4. Write it as Gherkin

Only for a Story that changes `behavior`; skip this section otherwise. Write the acceptance criteria as `scrum/backlog/features/<Story ID>.feature`. Acceptance executes this file directly, so it is the definition of "complete".

```gherkin
@US-001
Feature: Auto-submit when time is up
  As an examinee, I want the system to submit my exam automatically when the exam time is up, so that I do not end up without a result because I forgot to click submit.

  Background:
    Given the examinee "Tanaka" is logged in

  Scenario: Auto-submit when time is up
    Given the examinee is taking a 60-minute exam
    And 7 of the 10 questions have been answered
    When the exam time ends
    Then the system automatically submits the answers to those 7 questions
    And the page shows "Submitted"

  Scenario: Answers cannot be changed after auto-submit
    Given the examinee's exam has been auto-submitted
    When the examinee tries to change the answer to question 1
    Then the answer is not changed
    And the page shows the message "The exam has ended"

  Scenario: Save locally while offline and submit after recovery
    Given the examinee is taking an exam and has answered 3 questions
    And the network is disconnected
    When the exam time ends
    And the network recovers
    Then the system submits the answers to those 3 questions
```

Rules for writing:

- **Keywords are always English** (`Feature`, `Background`, `Rule`, `Scenario`, `Scenario Outline`, `Examples`, `Given`, `When`, `Then`, `And`, `But`), whatever the project language. Write the text after the keywords in the project language set in `scrum/config.json` `language`. Never add a `# language:` line. `scrum backlog update <id> status=ready` and `scrum validate` reject feature files that break this. Put an `@<Story ID>` tag above the Feature.
- **Describe behavior, not UI operations.** Write "the examinee submits the answers", not "click the button whose id is submit". When the UI changes, the scenarios should not have to change with it.
- **One scenario verifies one thing.** `When` has only one action (preconditions can be supplemented with "And").
- **Every scenario can be executed independently**, without depending on the results of other scenarios or on the execution order.
- Use concrete values ("60 minutes", "7 of the 10 questions"), not "some" or "correct data".
- `Then` states an **observable result**, not the internal implementation.
- When the same logic needs to be verified with several sets of data, use a scenario outline (`Scenario Outline` + `Examples`).
- Use the same wording for the same meaning across the whole project (steps can be reused). First look at the existing feature files to see whether there are steps you can reuse.
- **At least one normal scenario and one error scenario** (Definition of Ready). A defect fix whose Story only adds the missing scenario may have that one scenario.
- Do not write non-functional requirements such as performance as scenarios; link them with `nfr` as described below.

### 5. The body of the Story

Write to `scrum/backlog/stories/<Story ID>.md`:

```markdown
# US-001 Auto-submit when time is up

As an examinee, I want the system to submit my exam automatically when the exam time is up, so that I do not end up without a result because I forgot to click submit.

## Acceptance criteria

- When the countdown reaches 0, everything answered so far is submitted automatically
- After auto-submit, the "Submitted" page is shown and answers can no longer be changed
- When the network is disconnected, save locally first, then submit after the connection recovers

For the detailed scenarios, see `scrum/backlog/features/US-001.feature`.

## Not included

- Extending the exam time (a separate Story)

## Notes

Things settled during the discussion, assumptions, and questions that are still open.
```

**A Story without Gherkin** has its acceptance criteria here as a checklist (`- [ ]` items; the CLI looks for them). Each item states a result that can be checked, with concrete values, and how it is checked when that is not obvious:

```markdown
## Acceptance criteria

- [ ] The primary buttons on the exam page and the result page use the `primary` color of the design system
- [ ] On a 375 px wide screen, the submit button is fully visible without scrolling sideways
- [ ] No other page looks different (compared with screenshots taken before the change)
```

- An optimization states a measurable target and how it is measured ("the exam list API answers within 300 ms at the 95th percentile with 10,000 exams; measured with the load script"), and that every existing test still passes.
- A study states the question to answer, the time it may take, and where the conclusion is written (an ADR, a note in `scrum/tech/`).
- Work that is not development lists its deliverables and who confirms them.

### 6. Estimate

Use story points to express **relative complexity** (not time). Consider: the amount of work, the degree of uncertainty, and the risk. Compare with Stories that have already been estimated or completed ("this one is twice as complex as US-003"). There is no upper limit on points.

- Explain the reason for the estimate to the user.
- If a Story is obviously much larger than the others, or contains several things that could be accepted separately, **suggest splitting it** (split by the steps of the flow, by normal versus error cases, by persona, or by kind of data). Whether to split is the user's decision. When splitting, add the new items with `scrum backlog add` and update the Story Map.

### 7. Other things to determine

- **Dependencies**: which other Stories this Story depends on. The ones it depends on must already be complete, or be able to come earlier in the same Sprint.
- **Pages**: whether pages are involved; if so, list the pages to add or modify.
- **Non-functional requirements**: the IDs of the NFRs related to this Story.
- **Implementation steps**: which steps this Story goes through during the Sprint. `acceptance` is always included, and the CLI adds the steps that the Story's `changes` make mandatory; choose the others from what the Story actually needs. There must be at least one step that does the work (`mockup`, `design`, `iac`, `tdd` or `work`):

  | step | Include it when |
  | --- | --- |
  | `mockup` | The Story adds or changes pages and the layout or interaction is not obvious from existing pages (`hasUi` must be true) |
  | `design` | The Story changes the DB schema or the API (mandatory with `db` or `api`) |
  | `iac` | The Story needs cloud resources created or changed (mandatory with `cloud`) |
  | `tdd` | The Story changes logic (mandatory with `behavior` or `logic`) |
  | `work` | Part of the work is done without TDD: a style, configuration, a document, a study |
  | `code-review` | The Story changes anything in the repository that is built, run or deployed (mandatory with `code`) |
  | `ui-review` | The Story changes how pages look (mandatory with `ui`; `hasUi` must be true) |

  Explain the choice to the user with the reason for each step that is left out ("no `iac`: it only uses the existing API and tables"). The steps are shown on the dashboard's Sprint board, so they must match what will really be done.

```bash
scrum backlog update US-001 title="Auto-submit when time is up" summary="…" points=5 \
  type=feature changes=behavior,ui,api hasUi=true pages="exam page,submitted page" dependsOn=US-003 nfr=NFR-PERF-01 \
  steps=mockup,design,tdd,code-review,ui-review

scrum backlog update US-012 title="Primary buttons follow the design system" points=1 type=style pages="exam page,result page"
```

### The deferred deployment

When the deployment was deferred from Sprint 0, ask in every Refinement whether the cloud account is ready now, and move its Story to the front once it is. Refine it like the others, with these points:

- **Ready only when the account is**: the account ID and region are known, and the user has a working profile with the permissions the IaC needs. Until then it stays `draft`, with what is missing in its notes.
- **Gherkin**: the health check on the environment, for example one scenario where the application answers with the released version, and one where it reports that a dependency is unavailable. Reuse the health check scenario from Sprint 0.
- **Steps**: `iac,tdd,code-review` (acceptance is added by itself), `hasUi=false`.
- **Estimate**: it includes running every Story done so far in the cloud for the first time.

## Approval

Request approval for each Story (or for a small batch refined together):

```bash
scrum approval request --type story --title "US-001 Auto-submit when time is up" \
  --summary "5 points. Changes behavior, pages and the API. 3 scenarios (1 normal, 2 error). Depends on US-003." \
  --artifact scrum/backlog/stories/US-001.md --artifact scrum/backlog/features/US-001.feature --story US-001
```

For a Story without Gherkin, the artifact is the Story text alone, and the summary names what it changes and how many checklist items it has.

After the user has approved:

```bash
scrum backlog update US-001 status=ready
```

This command checks the parts of the Definition of Ready that a machine can check (estimate, what it changes, Gherkin or a checklist, pages, steps); the remaining conditions (the Story text, normal and error scenarios, whether every checklist item can be verified, dependencies, NFR, user approval) you confirm one by one against `definition-of-ready.md`. **If even one condition is not satisfied, the Story cannot be set to ready.**

## Finishing

1. `scrum validate`.
2. When priorities changed during refinement, `scrum backlog reorder`.
3. Commit with the git skill (`docs(refinement): refine US-001 and US-002`).
4. Tell the user: which Stories are now ready, how many points in total, and that the next step can be Sprint Planning (`/scrumkit:next`).

## Refinement while a Sprint is in progress

You can refine items that have not yet been pulled into the Sprint. **Do not modify the acceptance criteria of the Stories in the Sprint in progress**; when a modification really is necessary, that is a change of scope, and you must explain the impact to the user and obtain their explicit agreement.
