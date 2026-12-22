---
name: refinement
description: Backlog Refinement - refine the items on the Product Backlog until they satisfy the Definition of Ready, shape them into User Stories, and write the acceptance criteria as Gherkin. Use after Sprint 0 is complete and before each Sprint starts.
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
- A Story is one piece of functionality that **the user can perceive and that can be accepted independently**. Purely technical tasks ("create the tables", "write the API") are not Stories; they are part of implementing some Story.

### 2. Acceptance criteria

Together with the user, make clear "what it has to do to count as complete". Ask proactively:

- What does the normal case look like?
- **Boundaries**: maximum, minimum, empty, values exactly on the boundary
- **Errors**: invalid input, no permission, network disconnection, timeout, repeated operations, concurrent operations
- **States**: in which states it can and cannot be done
- Which existing functionality it is related to
- What this Story does **not include**

For cases the user has not thought about, give your recommended approach and have them confirm it; do not silently decide by yourself.

### 3. Write it as Gherkin

Write the acceptance criteria as `scrum/backlog/features/<Story ID>.feature`. Acceptance executes this file directly, so it is the definition of "complete".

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
- **At least one normal scenario and one error scenario** (Definition of Ready).
- Do not write non-functional requirements such as performance as scenarios; link them with `nfr` as described below.

### 4. The body of the Story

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

### 5. Estimate

Use story points to express **relative complexity** (not time). Consider: the amount of work, the degree of uncertainty, and the risk. Compare with Stories that have already been estimated or completed ("this one is twice as complex as US-003"). There is no upper limit on points.

- Explain the reason for the estimate to the user.
- If a Story is obviously much larger than the others, or contains several things that could be accepted separately, **suggest splitting it** (split by the steps of the flow, by normal versus error cases, by persona, or by kind of data). Whether to split is the user's decision. When splitting, add the new items with `scrum backlog add` and update the Story Map.

### 6. Other things to determine

- **Dependencies**: which other Stories this Story depends on. The ones it depends on must already be complete, or be able to come earlier in the same Sprint.
- **Pages**: whether pages are involved; if so, list the pages to add or modify.
- **Non-functional requirements**: the IDs of the NFRs related to this Story.
- **Implementation steps**: which steps this Story goes through during the Sprint. `tdd`, `code-review` and `acceptance` are always included; choose the others from what the Story actually needs:

  | step | Include it when |
  | --- | --- |
  | `mockup` | The Story adds or changes pages and the layout or interaction is not obvious from existing pages (`hasUi` must be true) |
  | `design` | The Story changes the DB schema or the API |
  | `iac` | The Story needs cloud resources created or changed |
  | `ui-review` | The Story adds or changes pages (`hasUi` must be true) |

  Explain the choice to the user with the reason for each step that is left out ("no `iac`: it only uses the existing API and tables"). The steps are shown on the dashboard's Sprint board, so they must match what will really be done.

```bash
scrum backlog update US-001 title="Auto-submit when time is up" summary="…" points=5 \
  hasUi=true pages="exam page,submitted page" dependsOn=US-003 nfr=NFR-PERF-01 \
  steps=mockup,design,tdd,code-review,ui-review
```

## Approval

Request approval for each Story (or for a small batch refined together):

```bash
scrum approval request --type story --title "US-001 Auto-submit when time is up" \
  --summary "5 points. 3 scenarios (1 normal, 2 error). Depends on US-003." \
  --artifact scrum/backlog/stories/US-001.md --artifact scrum/backlog/features/US-001.feature --story US-001
```

After the user has approved:

```bash
scrum backlog update US-001 status=ready
```

This command checks the parts of the Definition of Ready that a machine can check (estimate, Gherkin, pages, steps); the remaining conditions (the story format, normal and error scenarios, dependencies, NFR, user approval) you confirm one by one against `definition-of-ready.md`. **If even one condition is not satisfied, the Story cannot be set to ready.**

## Finishing

1. `scrum validate`.
2. When priorities changed during refinement, `scrum backlog reorder`.
3. Commit with the git skill (`docs(refinement): refine US-001 and US-002`).
4. Tell the user: which Stories are now ready, how many points in total, and that the next step can be Sprint Planning (`/scrumkit:next`).

## Refinement while a Sprint is in progress

You can refine items that have not yet been pulled into the Sprint. **Do not modify the acceptance criteria of the Stories in the Sprint in progress**; when a modification really is necessary, that is a change of scope, and you must explain the impact to the user and obtain their explicit agreement.
