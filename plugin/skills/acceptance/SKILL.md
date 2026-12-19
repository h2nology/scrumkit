---
name: acceptance
description: "Sprint acceptance: run the E2E tests from each Story's Gherkin, check the Definition of Done item by item, generate the Sprint report, and merge the Sprint branch into the main branch after user approval. Use after all implementation in the Sprint is finished."
---

# Acceptance

First read `${CLAUDE_PLUGIN_ROOT}/docs/conventions.md` and `scrum/governance/definition-of-done.md`.

Acceptance decides "is this Story really done?". **Acceptance results must come from actually running things.** Do not fill them in on the basis of "it passed during implementation".

## 1. Prepare

1. `scrum sprint show`: the Stories in this Sprint.
2. Confirm the Sprint branch has no uncommitted changes, has been pushed (when there is a remote), and CI has run on the latest commit.
3. Confirm the dev environment is running the latest version (when there is a cloud environment).

## 2. Run the E2E tests

Invoke the "Run" part of `scrum:e2e`: run the scenarios of every Story in this Sprint, plus all earlier scenarios (regression).

## 3. Check the Definition of Done item by item

For each Story, check **every item** in `definition-of-done.md` (including the ones the user added in Sprint 0). Every item needs evidence:

| Item | How to confirm |
| --- | --- |
| E2E tests for the Gherkin scenarios pass | In the results of step 2, every scenario of this Story passed. Skipped and undefined do not count |
| Unit tests pass and every kind of coverage is at or above the threshold | Actually run the unit tests and the coverage measurement, read each kind (line, branch, function, statement) in the output, and compare every one of them with `coverageThreshold` from `scrum config get` |
| Static analysis, formatting, and type checks pass | Actually run them |
| Code review has no unresolved critical issues | This Story's record in `code-review.md` |
| UI review passed (when there are pages) | This Story's record in `ui-review.md`; a code-level-only check does not count as passed |
| Constitution checks pass | `scrum constitution pending` is empty; running the script checks on the files this Story changed finds no violations |
| CI passes | The CI result on the latest commit of the Sprint branch |
| Architecture changes are written into IaC and released to the dev environment | The IaC change plan shows no differences; it works on the dev environment |
| Documentation is updated in sync | Check `openapi.yaml`, `scrum/tech/db/`, the ADRs, and the architecture diagrams against the implementation |
| Committed to the Sprint branch | `git status` is clean |

- Record items that cannot be confirmed (for example, CI is not set up yet, or there is no dev environment) as `passed: null` and state the reason in `note`. **Cannot be confirmed does not mean passed.** Tell the user about these items explicitly and let them decide whether to accept them.
- Record items that do not apply (for example, UI review for a Story with no pages) as passed, with "not applicable" and the reason in `note`.

## 4. Record the results

Write `scrum/sprints/sprint-NN/acceptance.json` (schema: `${CLAUDE_PLUGIN_ROOT}/schemas/acceptance.schema.json`):

```json
{
  "schemaVersion": 1,
  "sprint": 1,
  "stories": [
    {
      "id": "US-001",
      "passed": true,
      "attempts": 1,
      "scenarios": [
        { "name": "Auto-submit when time runs out", "status": "passed" },
        { "name": "Save locally while offline and submit after reconnecting", "status": "passed" }
      ],
      "dod": [
        { "item": "E2E tests for the Gherkin scenarios pass", "passed": true, "note": "All 3 scenarios passed" },
        { "item": "Unit-test coverage is 80% or higher for every kind", "passed": true, "note": "line 86.4% / branch 82.1% / function 90.3% / statement 85.9%" }
      ]
    }
  ],
  "updatedAt": "2026-01-30T09:00:00Z"
}
```

- `passed` is true when: every scenario is `passed`, and every DoD item is true (or a null the user has explicitly accepted).
- `attempts` is the number of times this Story has gone through acceptance; add 1 on each re-acceptance, so you can tell how many times it failed.
- After writing, run `scrum validate`.

## 5. Handle each Story

- **Passed**: `scrum story done <id>`
- **Not passed**: `scrum story reopen <id>`. The Story goes back to implementation. Tell the user which scenarios and items did not pass, and why.
  - After the fix, **go through code review again** (and UI review, when pages changed), then run acceptance again.
  - If there is still time in the Sprint, go back to `scrum:implement` to fix it; if not, the Story stays unfinished, is returned to the Product Backlog at the end of the Sprint, and does not count toward Velocity. The user decides how to handle it.

**Do not modify the Gherkin, skip scenarios, or loosen the Definition of Done in order to pass acceptance.**

## 6. Sprint report

Invoke `scrum:sprint-report` to generate `report.json`.

Show the report to the user:

- Whether the Sprint Goal was achieved (your judgment and the reason; the user makes the final call)
- Completed Stories and their points; unfinished Stories and why
- Code size, number of tests, unit test density and coverage, review results
- The entry point to an environment they can actually use (so the user can try what was built)
- Items that could not be confirmed, and known issues

Then request approval (type `sprint-report`; the artifacts are `report.json` and `acceptance.json`).

After trying it out, the user may give feedback:

- It is a defect that fails the acceptance criteria → this Story did not pass; handle it as in step 5
- It is a new idea or a requirement beyond the acceptance criteria → add it to the Product Backlog as a new item

## 7. Merge

After the Sprint report is approved, request approval to merge the Sprint branch into the main branch (type `merge`; in the summary, state the branch to merge, the Stories it contains, and **what happens to the code of unfinished Stories**).

- If the code of unfinished Stories would affect existing functionality, deal with it before merging (turn it off with a feature flag, or revert those commits). Discuss it with the user.
- Once approved, follow "Merging at the end of a Sprint" in the git skill.

## 8. Finish

```bash
scrum sprint step retrospective
```

Commit the acceptance records with the git skill (`docs(acceptance): Sprint 1 acceptance results`, committed before the merge). Tell the user that acceptance is complete and the next step is the Retrospective (`/scrum:next`).
