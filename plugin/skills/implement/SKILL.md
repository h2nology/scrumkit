---
name: implement
description: "Sprint implementation: take the Stories one at a time through the steps each one planned (from mockup, design, IaC, TDD development, code review, UI review). Use when the Sprint is in the implementation step; supports resuming after an interruption."
argument-hint: "[Story ID]"
---

# Implementation

First read `${CLAUDE_PLUGIN_ROOT}/docs/conventions.md` and `scrum/governance/definition-of-done.md`.

## Choosing the Story to work on

Look at the current Sprint with `scrum status --json`.

- `sprint.story` has a value: a Story is half done; continue from its `storyStep` (if that step has already been approved or completed, move on to the next step).
- Otherwise: in the order of `sprint.stories`, choose the first one whose status is `planned`. When the argument `$ARGUMENTS` specifies an ID, work on the specified one.
- All Stories are `done`: see "All finished".

**Work on only one Story at a time.** Start the next one only when a Story is finished (it has passed code review and UI review).

```bash
scrum story start US-001
scrum backlog show US-001      # the Story text, Gherkin, pages, dependencies, NFR
```

Before starting, read the Story text and the Gherkin in full. The Gherkin scenarios are the definition of done.

## Steps for each Story

Each Story has its own list of steps, decided during Refinement: the `steps` field in `scrum backlog show <id>`. Go through **only those steps**, in order. At the start of each step run `scrum story step <id> <step>`, and when it is completed commit with the git skill.

| Order | step | How |
| --- | --- | --- |
| 1 | `mockup` | Invoke `scrum:mockup`. **Proceed only after the user approves.** |
| 2 | `design` | Invoke `scrum:db-design` and `scrum:api-design`, update the design, and get approval |
| 3 | `iac` | First update the architecture with `scrum:architecture`, then invoke `scrum:iac` (subject to the cloud safety gate) |
| 4 | `tdd` | Invoke `scrum:e2e` to wire the Gherkin into executable tests (failing at this point), then invoke `scrum:tdd` to implement |
| 5 | `code-review` | Invoke `scrum:code-review` |
| 6 | `ui-review` | Invoke `scrum:ui-review` |

When the plan turns out to be wrong, change it instead of quietly doing or skipping a step, so the dashboard keeps showing what really happens:

- **A step is missing** (for example, implementation shows a table must change, so `design` is needed): tell the user why, add it with `scrum backlog update <id> steps=<the full list>`, then do it. `scrum story step` refuses a step that is not in the list.
- **A planned step turns out to be unnecessary**: tell the user why, and remove it the same way. `tdd` and `code-review` cannot be removed.
- A Story without `steps` (created before steps existed) goes through every step that applies, judged as before: `mockup` and `ui-review` when `hasUi` is true, `design` when the DB or API changes, `iac` when cloud resources change. Set `steps` first so the dashboard shows the plan.

### About step 4

Outside-in:

1. First make this Story's Gherkin scenarios executable (`scrum:e2e`). At this point they should **fail**, because the functionality is not implemented yet.
2. Implement with TDD from the inside out (`scrum:tdd`): domain logic → data access → API → frontend. Use TDD for both the frontend and the backend.
3. The criterion for the implementation being finished: all of this Story's scenarios pass, and no existing scenarios or tests are broken.

During implementation:

- **Implement only what this Story asks for.** When you find other problems or think of improvements, note them and tell the user (they can be added to the Backlog as items); do not do them in passing.
- When the constitution-check hook reports a violation, correct it according to the rule right away.
- When you find the acceptance criteria have gaps or contradictions, the design does not work, or you are blocked by something else: **stop and tell the user**. Do not proceed on a guess, and do not quietly change the Gherkin. Changes to the acceptance criteria require user approval.

### About steps 5 and 6

Critical problems found in review must be fixed, and after fixing, **reviewed again**. Fix them with TDD (first write a test that exposes the problem). The review results are written in `scrum/sprints/sprint-NN/code-review.md` and `ui-review.md`.

## When a Story is finished

After it has passed code review (and UI review), check it yourself against `definition-of-done.md`. At this point the following should already hold:

- All of this Story's Gherkin scenarios pass locally
- All unit tests pass, and every kind of coverage the tool measures (line, branch, function, statement) is at or above the threshold
- Static analysis, formatting, and type checks pass
- The reviews have no unresolved critical problems
- Constitution checks pass
- The documentation is consistent with the implementation (API definition, DB design, ADRs, architecture diagrams)
- Committed to the Sprint branch

Formal acceptance (including CI and the dev environment) is done in the Sprint's acceptance step, so **do not** set the Story to `done` here. Clear the Story's step and continue with the next one:

```bash
scrum backlog update US-001 step=null
scrum state set story=null storyStep=null
scrum event --type story --message "US-001 implemented, awaiting acceptance"
```

Tell the user in a sentence or two what this Story did, then start the next Story.

## All finished

After all Stories in the Sprint have been implemented:

```bash
scrum sprint step acceptance
```

Tell the user that the implementation step is complete and the next step is acceptance (`/scrum:next`).

## When not everything fits in the Sprint

Do not lower the standards to keep up with the schedule (skipping tests, skipping reviews). Tell the user honestly which Stories cannot be finished and why. Stories that are not finished are returned to the Product Backlog at the end of the Sprint and do not count toward Velocity.
