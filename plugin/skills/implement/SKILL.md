---
name: implement
description: "Sprint implementation: take the Stories one at a time through the steps each one planned (from mockup, design, IaC, TDD development, other work, code review, UI review) and accept each one as soon as it is implemented. Use when the Sprint is in the implementation step; supports resuming after an interruption."
argument-hint: "[Story ID]"
---

# Implementation

First read `${CLAUDE_PLUGIN_ROOT}/docs/conventions.md` and `scrum/governance/definition-of-done.md`.

## Choosing the Story to work on

Look at the current Sprint with `scrum status --json`.

- `sprint.story` has a value: a Story is half done; continue from its `storyStep` (if that step has already been approved or completed, move on to the next step).
- Otherwise, a Story with status `in_progress` and no `step` was implemented before acceptance became a step of each Story: accept it first (`scrum story step <id> acceptance`, then the `acceptance` step below).
- Otherwise: in the order of `sprint.stories`, choose the first one whose status is `planned`. When the argument `$ARGUMENTS` specifies an ID, work on the specified one.
- All Stories are `done`: see "All finished".

**Work on only one Story at a time.** Start the next one only when a Story is done: it has passed its acceptance.

```bash
scrum story start US-001
scrum backlog show US-001      # the Story text, Gherkin, pages, dependencies, NFR
```

Then open the Story's branch `story/<id>` from the latest development branch with the git skill (when it already exists, switch to it and merge the latest development branch into it). Every step of the Story is committed on this branch. A Story that changes nothing outside `scrum/` (`changes` is empty: a study, a document) needs no branch: its work is committed on the development branch as process records.

**A setup Story** (it has a `key`) goes through its steps as described for its key in `scrumkit:setup-story`: invoke it with the key.

Before starting, read the Story text and its acceptance criteria in full: the Gherkin scenarios, or for a Story without Gherkin the checklist in its text. They are the definition of done. Look at `changes` too: it says what the Story is allowed to change.

## Steps for each Story

Each Story has its own list of steps, decided during Refinement: the `steps` field in `scrum backlog show <id>`. Go through **only those steps**, in order. At the start of each step run `scrum story step <id> <step>`, and when it is completed commit with the git skill.

| Order | step | How |
| --- | --- | --- |
| 1 | `mockup` | Invoke `scrumkit:mockup`. **Proceed only after the user approves.** |
| 2 | `design` | Invoke `scrumkit:db-design` and `scrumkit:api-design`, update the design, and get approval |
| 3 | `iac` | The IaC first, then the diagram: when the architecture changes, follow "Changing the architecture later" in `scrumkit:architecture`; otherwise invoke `scrumkit:iac` directly. Applying is subject to the cloud safety gate |
| 4 | `tdd` | When the Story has Gherkin, invoke `scrumkit:e2e` to wire it into executable tests (failing at this point); then invoke `scrumkit:tdd` to implement |
| 5 | `work` | Do the part of the Story that is not developed with TDD (see "About the `work` step") |
| 6 | `code-review` | Invoke `scrumkit:code-review` |
| 7 | `ui-review` | Invoke `scrumkit:ui-review` |
| 8 | `acceptance` | Invoke `scrumkit:acceptance <id>`: the Story branch is merged into the development branch, the Story is accepted on the development branch and its environment, and marked done when it passes |

When the plan turns out to be wrong, change it instead of quietly doing or skipping a step, so the dashboard keeps showing what really happens:

- **A step is missing** (for example, implementation shows a table must change, so `design` is needed): tell the user why, add it with `scrum backlog update <id> steps=<the full list>`, then do it. `scrum story step` refuses a step that is not in the list.
- **A planned step turns out to be unnecessary**: tell the user why, and remove it the same way. `acceptance` cannot be removed, and neither can a step that the Story's `changes` make mandatory (the table in "What the Story changes" in `scrumkit:refinement`); the CLI puts it back.
- **The work turns out to change more than the Story stated** (a style change needs new logic; an optimization changes what the user sees; a study turns into code to keep): stop and tell the user, then update `changes` (`scrum backlog update <id> changes=<the full list>`; the CLI adds the steps that are now mandatory). When it now changes `behavior`, write the Gherkin and get it approved as in Refinement before going on. Never do the extra work under the shorter flow.
- A Story without `changes` was refined before `changes` existed and is treated as a feature: it keeps `tdd` and `code-review` and needs Gherkin. A Story without `steps` (created before steps existed) goes through every step that applies, judged as before: `mockup` and `ui-review` when `hasUi` is true, `design` when the DB or API changes, `iac` when cloud resources change. Set `steps` first so the dashboard shows the plan.

### About the `tdd` step

For a Story with Gherkin, outside-in:

1. First make this Story's Gherkin scenarios executable (`scrumkit:e2e`). At this point they should **fail**, because the functionality is not implemented yet.
2. Implement with TDD from the inside out (`scrumkit:tdd`): domain logic → data access → API → frontend. Use TDD for both the frontend and the backend.
3. The criterion for the implementation being finished: all of this Story's scenarios pass, and no existing scenarios or tests are broken.

For a Story without Gherkin, there are no scenarios to wire up; start `scrumkit:tdd` from a unit test that states the change:

- **A defect fix**: first a test that reproduces the defect and fails.
- **An optimization or refactoring**: the existing tests are the safety net. Where the code to change is not covered, add tests for its current behavior first; measure the target of the checklist before and after.

### About the `work` step

This step is for work where a failing test first makes no sense: a style, configuration, a dependency update, a document, a study.

- **No logic is written here.** As soon as the work needs logic, it belongs in the `tdd` step (add it to the plan as described above).
- A style change follows `scrum/design/design-system.md` and touches only the pages the Story lists.
- A study stays inside its time box. Its code is thrown away or left on its branch unmerged; what stays is the conclusion, written where the checklist says (an ADR, a note).
- Work that is not development puts its deliverables where the Story says, under `scrum/` when nothing else is said.
- Check your result against every item of the checklist before moving on.

During implementation:

- **Implement only what this Story asks for.** When you find other problems or think of improvements, note them and tell the user (they can be added to the Backlog as items); do not do them in passing.
- When the constitution-check hook reports a violation, correct it according to the rule right away.
- When you find the acceptance criteria have gaps or contradictions, the design does not work, or you are blocked by something else: **stop and tell the user**. Do not proceed on a guess, and do not quietly change the Gherkin. Changes to the acceptance criteria require user approval.

### About the review steps

Critical problems found in review must be fixed, and after fixing, **reviewed again**. Fix them with TDD (first write a test that exposes the problem). The review results are written in `scrum/sprints/sprint-NN/code-review.md` and `ui-review.md`.

## Before acceptance

After the Story's other steps are finished, check it yourself against `definition-of-done.md` before moving to the `acceptance` step. At this point the following should already hold, as far as each applies to what the Story changes:

- All of this Story's Gherkin scenarios pass locally, or every item of its checklist is met
- All unit tests pass, and every kind of coverage the tool measures (line, branch, function, statement) is at or above the threshold
- Static analysis, formatting, and type checks pass
- The reviews have no unresolved critical problems
- Constitution checks pass
- The documentation is consistent with the implementation (API definition, DB design, ADRs, architecture diagrams)
- Committed to the Story branch, and pushed so CI runs and passes (the Story branch is not released to an environment; the dev environment gets the Story when its branch is merged into the development branch, which is the first part of the acceptance)

Then `scrum story step <id> acceptance` and invoke `scrumkit:acceptance <id>`. It merges the Story branch into the development branch (after the user approves), waits for the release to the dev environment, runs the scenarios there, records the result, asks the user, and then marks the Story done (`scrum story done`) or sends it back to `tdd` (`scrum story reopen`).

## When a Story is done

Tell the user in a sentence or two what this Story did and that it was accepted, then start the next Story.

## All finished

After all Stories in the Sprint are done (each accepted on its own):

```bash
scrum sprint step acceptance
```

Tell the user that the implementation step is complete and the next step is the Sprint Review: the final regression on the development branch and its environment, and the Sprint report (`/scrumkit:next`).

## When not everything fits in the Sprint

Do not lower the standards to keep up with the schedule (skipping tests, skipping reviews). Tell the user honestly which Stories cannot be finished and why. Stories that are not finished are returned to the Product Backlog at the end of the Sprint and do not count toward Velocity. Their branches stay unmerged until a later Sprint picks them up again, so the development branch never carries unfinished work (unless it was merged and then failed its acceptance; see the acceptance skill).
