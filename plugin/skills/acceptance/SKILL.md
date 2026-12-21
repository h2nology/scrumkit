---
name: acceptance
description: "Acceptance. With a Story ID: accept that one Story as soon as it is implemented - run its Gherkin as E2E tests, check the Definition of Done item by item, and mark it done or send it back. Without an argument, at the end of the Sprint: run the full regression, generate the Sprint report, and merge the Sprint branch into the main branch after user approval."
argument-hint: "[Story ID]"
---

# Acceptance

First read `${CLAUDE_PLUGIN_ROOT}/docs/conventions.md` and `scrum/governance/definition-of-done.md`.

Acceptance decides "is this Story really done?". **Acceptance results must come from actually running things.** Do not fill them in on the basis of "it passed during implementation".

Acceptance happens **once per Story, as soon as it is implemented**: it is the last step (`acceptance`) of every Story in `scrum:implement`, which invokes this skill with the Story ID. A Story that passes is done and counts toward the Sprint right away. At the end of the Sprint (`$ARGUMENTS` empty, Sprint step `acceptance`), there is no Story-by-Story acceptance left to do: see "At the end of the Sprint".

# Accepting one Story

## 1. Prepare

1. `scrum backlog show <id>`: the Story, its Gherkin and its steps.
2. Confirm the Sprint branch has no uncommitted changes, has been pushed (when there is a remote), and CI has run on the latest commit and passed.
3. Confirm the dev environment is running that commit (when there is a cloud environment). The CI/CD design releases the Sprint branch to dev on every push; if this project's design does not, release it to dev the way the design allows, or record the item as not confirmable (see step 3).

## 2. Run the E2E tests

Invoke the "Run" part of `scrum:e2e`: run this Story's scenarios, plus every scenario of the Stories already done (regression), so a new Story never breaks an accepted one.

## 3. Check the Definition of Done item by item

Check **every item** in `definition-of-done.md` (including the ones the user added in Sprint 0) for this Story. Every item needs evidence:

| Item | How to confirm |
| --- | --- |
| E2E tests for the Gherkin scenarios pass | In the results of step 2, every scenario of this Story passed. Skipped and undefined do not count |
| Unit tests pass and every kind of coverage is at or above the threshold | Actually run the unit tests and the coverage measurement, read each kind (line, branch, function, statement) in the output, and compare every one of them with `coverageThreshold` from `scrum config get` |
| Static analysis, formatting, and type checks pass | Actually run them |
| Code review has no unresolved critical issues | This Story's record in `code-review.md` |
| UI review passed (when there are pages) | This Story's record in `ui-review.md`; a code-level-only check does not count as passed |
| Constitution checks pass | `scrum constitution pending` is empty; running the script checks on the files this Story changed finds no violations |
| CI passes | The CI result on the latest commit of the Sprint branch |
| Architecture changes are written into IaC and released to the dev environment | The IaC change plan shows no differences; it works on the dev environment, and the smoke tests passed there |
| Documentation is updated in sync | Check `openapi.yaml`, `scrum/tech/db/`, the ADRs, and the architecture diagrams against the implementation |
| Committed to the Sprint branch | `git status` is clean |

- Record items that cannot be confirmed (for example, CI is not set up yet, or there is no dev environment) as `passed: null` and state the reason in `note`. **Cannot be confirmed does not mean passed.** Tell the user about these items explicitly and let them decide whether to accept them.
- Record items that do not apply (for example, UI review for a Story with no pages) as passed, with "not applicable" and the reason in `note`.

## 4. Record the result

Add or update this Story's entry in `scrum/sprints/sprint-NN/acceptance.json` (schema: `${CLAUDE_PLUGIN_ROOT}/schemas/acceptance.schema.json`):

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

## 5. Ask the user, then mark it

Tell the user the result in a few sentences: the scenarios, the DoD items, anything not confirmable, and where they can try the Story on the dev environment. Then request approval (type `story`, title `<id> acceptance`, the artifact `acceptance.json`, `--story <id>`). The user may try it and give feedback:

- It is a defect that fails the acceptance criteria → the Story did not pass
- It is a new idea or a requirement beyond the acceptance criteria → add it to the Product Backlog as a new item; it does not block this Story

Then:

- **Passed and approved**: `scrum story done <id>`. The Story moves to Done on the dashboard, and its points count toward the Sprint.
- **Not passed, or rejected**: `scrum story reopen <id>`. The Story goes back to `tdd`. Tell the user which scenarios and items did not pass, and why. After the fix, **go through code review again** (and UI review, when pages changed), then accept it again. If there is no time left in the Sprint, the Story stays unfinished, is returned to the Product Backlog at the end of the Sprint, and does not count toward Velocity; the user decides.

**Do not modify the Gherkin, skip scenarios, or loosen the Definition of Done in order to pass acceptance.**

Commit the record with the git skill (`docs(acceptance): accept US-001`) and return to `scrum:implement` for the next Story.

# At the end of the Sprint

When every Story of the Sprint is done, or the Sprint has no time left, `scrum:implement` moves the Sprint to this step (`scrum sprint step acceptance`; the dashboard shows it as the Sprint Review).

## 1. Regression on the final commit

1. Confirm the Sprint branch is clean, pushed, and CI passed on its latest commit.
2. Run every E2E scenario of the product once more on that commit (and on the dev environment, when there is one). Every done Story must still pass; if one no longer does, reopen it (`scrum story reopen <id>`) and handle it as above before going on.
3. A Story that is still not done is unfinished: say so; do not accept it here in a hurry.

## 2. Sprint report

Invoke `scrum:sprint-report` to generate `report.json`.

Show the report to the user:

- Whether the Sprint Goal was achieved (your judgment and the reason; the user makes the final call)
- Completed Stories and their points; unfinished Stories and why
- Code size, number of tests, unit test density and coverage, review results
- The entry point to an environment they can actually use (so the user can try what was built)
- Items that could not be confirmed, and known issues

Then request approval (type `sprint-report`; the artifacts are `report.json` and `acceptance.json`).

After trying it out, the user may give feedback:

- It is a defect that fails the acceptance criteria of a done Story → reopen it and handle it as in "Accepting one Story"
- It is a new idea or a requirement beyond the acceptance criteria → add it to the Product Backlog as a new item

## 3. Merge

After the Sprint report is approved, request approval to merge the Sprint branch into the main branch (type `merge`; in the summary, state the branch to merge, the Stories it contains, and **what happens to the code of unfinished Stories**).

- If the code of unfinished Stories would affect existing functionality, deal with it before merging (turn it off with a feature flag, or revert those commits). Discuss it with the user.
- Once approved, follow "Merging at the end of a Sprint" in the git skill.

## 4. Finish

```bash
scrum sprint step retrospective
```

Commit the report with the git skill (`docs(acceptance): Sprint 1 review`, committed before the merge). Tell the user that the Sprint Review is complete and the next step is the Retrospective (`/scrum:next`).
