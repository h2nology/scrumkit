---
name: acceptance
description: "Acceptance. With a Story ID: accept that one Story as soon as it is implemented - merge its Story branch into the development branch after user approval, wait for the release to the dev environment, check its acceptance criteria there (its Gherkin run as E2E tests, or its checklist), check the Definition of Done item by item, and mark it done or send it back. Without an argument, at the end of the Sprint: run the full regression on the development branch and its environment, and generate the Sprint report."
argument-hint: "[Story ID]"
---

# Acceptance

First read `${CLAUDE_PLUGIN_ROOT}/docs/conventions.md` and `scrum/governance/definition-of-done.md`.

Acceptance decides "is this Story really done?". **Acceptance results must come from actually running things.** Do not fill them in on the basis of "it passed during implementation".

Acceptance happens in two places:

- **Once per Story, as soon as it is implemented**: it is the last step (`acceptance`) of every Story in `scrumkit:implement`, which invokes this skill with the Story ID. The Story branch is merged into the development branch (the first of `scrum config branches`) first; only the development branch is released to the dev environment, so the Story is accepted on the merged code and on that environment. A Story that passes is done and counts toward the Sprint.
- **The final acceptance, at the end of the Sprint** (`$ARGUMENTS` empty, Sprint step `acceptance`): every Story of the Sprint is already on the development branch, so this is one more full regression there, to confirm that later Stories did not break earlier ones. A Story that fails there is reopened. See "At the end of the Sprint".

Use the names from `scrum config branches` for the development branch and its environment; never assume they are `dev`.

# Accepting one Story

What is checked depends on what the Story changes (`changes` in `scrum backlog show <id>`; a Story without it is a feature with Gherkin):

| The Story changes | Its acceptance |
| --- | --- |
| `behavior` | All the steps below: its own scenarios and the regression run on the environment |
| Code, but no `behavior` | All the steps below. Step 4 runs the regression only, and the checklist is verified on the environment |
| Nothing in the repository outside `scrum/` (`changes` is empty) | Steps 1, 5, 6, 7 and 8 only: there is nothing to merge or release. Verify the checklist, and check the DoD items that apply |

## 1. Prepare

1. `scrum backlog show <id>`: the Story, its acceptance criteria (Gherkin, or the checklist in its text) and its steps.
2. Confirm the Story branch `story/<id>` has no uncommitted changes, has been pushed (when there is a remote), and CI has run on the latest commit and passed. A Story branch is not released to any environment; do not deploy it to the dev environment yourself.

## 2. Merge into the development branch

Request approval to merge the Story branch into the development branch (type `merge`, title `Merge story/<id> into <development branch>`, `--story <id>`; in the summary, state the branch and its target, what the Story changes, the review results, and the CI result on the Story branch). Once approved, follow "Merging a Story" in the git skill. With pull requests, wait until the pull request is merged.

When the user rejects the merge, the Story goes back to `tdd` (`scrum story reopen <id>`) with the reason.

## 3. Wait for the release

Confirm CI passed on the merge commit of the development branch, and that CI/CD released that commit to its environment (`scrum config branches` gives the environment) and the smoke tests passed there. Check the version the environment reports, not only that a release ran. When there is no cloud environment, run the checks locally on the merge commit and say so.

**While there is no dev environment yet** (`scrum status` shows the setup Story `cloud-env` or `release` still open), accept the Story locally in this way, as described in "While part of the foundation is missing" in `scrumkit:setup-story`.

**Mobile app**: the environment's version only covers the backend. Also get a test build of the app made from the merge commit and pointing at that environment: the one the pipeline produced, or, when it produces none, build it locally from a clean checkout of that commit and say so. Confirm the app's version, build number and commit. A release to the app stores is not part of acceptance.

When the release or the smoke tests fail, the Story did not pass: go to step 8 and send it back.

## 4. Run the E2E tests

Invoke the "Run" part of `scrumkit:e2e` against the development branch's environment (`--env <environment>`): this Story's scenarios when it has Gherkin, plus every scenario of the Stories already done (regression), so a new Story never breaks an accepted one. A Story without Gherkin still runs the regression whenever it changed code: that is what shows a style change or an optimization broke nothing. When the release pipeline has an `e2e` job against the environment and it ran on this merge commit, read its result instead of running it again, and say so. Without a cloud environment, run them locally on the merge commit.

For a mobile app, run them with the test build of step 3 on every platform of the Product Goal (see the "Run" section of `${CLAUDE_PLUGIN_ROOT}/skills/e2e/references/mobile.md`). In `acceptance.json` a scenario has one entry, which is `passed` only when it passed on every platform it applies to; name the devices, the OS versions and the build number in the `note` of the E2E item. When a platform could not be run, the E2E item is not passed: tell the user which one and why.

## 5. Verify the checklist (a Story without Gherkin)

Check **every item** of the checklist in the Story text by actually looking, measuring or running, on the environment when the Story changed code: open the pages on the sizes the item names, run the measurement, read the document. Record for each item what you did and what you saw. An item that cannot be checked is not passed. Do not tick the boxes in the Story text; the result goes into `acceptance.json`.

## 6. Check the Definition of Done item by item

Check **every item** in `definition-of-done.md` (including the ones the user added in Sprint 0) for this Story. Every item needs evidence:

| Item | How to confirm |
| --- | --- |
| Every acceptance criterion is met | In the results of step 4, every scenario of this Story passed (skipped and undefined do not count); every checklist item passed in step 5 |
| Unit tests pass and every kind of coverage is at or above the threshold | Actually run the unit tests and the coverage measurement, read each kind (line, branch, function, statement) in the output, and compare every one of them with `coverageThreshold` from `scrum config get` |
| Static analysis, formatting, and type checks pass | Actually run them |
| Code review has no unresolved critical issues | This Story's record in `code-review.md` |
| UI review passed (when there are pages) | This Story's record in `ui-review.md`; a code-level-only check does not count as passed |
| Constitution checks pass | For every merge of this Story into the development branch, `scrum constitution scan <merge commit>~1 <merge commit>` lists the files the Story changed in `files`, and both `violations` and `unchecked` are empty. An empty `scrum constitution pending` alone is not evidence. When `unchecked` has entries, hand its rules and files to `scrumkit:constitution-checker`; only after it reports a pass, run `scrum constitution checked <merge commit>~1 <merge commit>` and scan again |
| CI passes | The CI result on the latest commit of the Story branch and on the merge commit of the development branch |
| Architecture changes are written into IaC and released to the dev environment | The IaC is written and its change plan was approved and applied through the cloud safety gate, and step 3 confirmed the merge commit is released to the development branch's environment with its smoke tests passing |
| Documentation is updated in sync | Check `openapi.yaml`, `scrum/tech/db/`, the ADRs, and the architecture diagrams against the implementation |
| Merged into the development branch | `git status` is clean, and the Story branch's latest commit is contained in the development branch (`git merge-base --is-ancestor <Story branch commit> origin/<development branch>`) |

- Record other items that cannot be confirmed (for example, CI is not set up yet) as `passed: null` and state the reason in `note`. **Cannot be confirmed does not mean passed.** Tell the user about these items explicitly and let them decide whether to accept them.
- While a setup Story is still open, the items it provides are `passed: null` with the note given in "While part of the foundation is missing" in `scrumkit:setup-story` (no CI before `remote-ci`, no dev environment before `release`). The user accepted this when they left the setup Story out, so do not ask about it for each Story, but name it in every result.
- Record items that do not apply to what the Story changes (for example, UI review for a Story that changes no pages; unit tests, code review and CI for a Story that changes no code) as passed, with "not applicable" and the reason in `note`. What applies follows from `changes`, not from how small the Story looks.

## 7. Record the result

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

- A Story without Gherkin has `"scenarios": []` and its checklist in `criteria`, one entry per item with the evidence:
  ```json
  "criteria": [
    { "item": "On a 375 px wide screen, the submit button is fully visible", "passed": true, "note": "Checked on the dev environment at 375 x 667; screenshot compared" }
  ]
  ```
- `passed` is true when: every scenario is `passed`, every checklist item is true, and every DoD item is true (or a null the user has explicitly accepted).
- Add `"commit"` to the Story's entry: the merge commit on the development branch that was accepted.
- `attempts` is the number of times this Story has gone through acceptance; add 1 on each re-acceptance, so you can tell how many times it failed.
- After writing, run `scrum validate`.

## 8. Ask the user, then mark it

A setup Story (it has a `key`) whose every deliverable the user already approved while it was made needs no second approval here: those approvals are the acceptance (see "Doing a setup Story" in `scrumkit:setup-story`). Record the result, tell the user, and mark it done.

Tell the user the result in a few sentences: the scenarios or the checklist items, the DoD items, anything not confirmable, and the entry point of the dev environment, where they can try the Story (for a mobile app, how to install the accepted test build). Then request approval (type `story`, title `<id> acceptance`, the artifact `acceptance.json`, `--story <id>`). The user may try it and give feedback:

- It is a defect that fails the acceptance criteria → the Story did not pass
- It is a new idea or a requirement beyond the acceptance criteria → add it to the Product Backlog as a new item; it does not block this Story

Then:

- **Passed and approved**: `scrum story done <id>`. The Story moves to Done on the dashboard, and its points count toward the Sprint.
- **Not passed, or rejected**: `scrum story reopen <id>`. The Story goes back to `tdd`. Tell the user which scenarios and items did not pass, and why. Fix it on the same Story branch (merge the latest development branch into it first). After the fix, **go through code review again** (and UI review, when pages changed), then accept it again, which merges it again. If there is no time left in the Sprint, the Story stays unfinished, is returned to the Product Backlog at the end of the Sprint, and does not count toward Velocity; the user decides. Its code is already on the development branch, so discuss with the user whether to turn it off (feature flag) or revert the merge, so the development branch stays releasable.

**Do not modify the Gherkin or the checklist, skip scenarios or items, or loosen the Definition of Done in order to pass acceptance.**

Commit the record on the development branch with the git skill (`docs(acceptance): accept US-001`; it touches only `scrum/`, see "Process records" in the git skill) and return to `scrumkit:implement` for the next Story.

# At the end of the Sprint

When every Story of the Sprint is done, or the Sprint has no time left, `scrumkit:implement` moves the Sprint to this step (`scrum sprint step acceptance`; the dashboard shows it as the Sprint Review).

## 1. Final regression on the development branch

Every done Story is already on the development branch; unfinished Stories were never merged (or were turned off or reverted when their acceptance failed).

1. Switch to the development branch and bring it up to date (`git fetch`, `git pull --ff-only`). Confirm the working tree is clean, CI passed on its latest commit, and that commit is released to its environment with the smoke tests passing (as in step 3 of "Accepting one Story").
2. Run every E2E scenario of the product against that environment (`--env <environment>`, see `scrumkit:e2e`), or read the release pipeline's `e2e` job on that commit. Without a cloud environment, run them locally on that commit and say so. For a mobile app, use a test build made from that commit, on every platform, as in steps 3 and 4 of "Accepting one Story".
3. A Story that is still not done is unfinished: say so; do not accept it here in a hurry. If its branch was merged, confirm with the user that its code is turned off or reverted.

## 2. Record the final acceptance

Record the result in `final` of `acceptance.json`:

```json
"final": { "branch": "dev", "commit": "3f2a9c1", "environment": "dev", "passed": true, "scenarios": { "total": 14, "passed": 14, "failed": 0 }, "checkedAt": "2026-01-30T10:00:00Z" }
```

`branch` and `environment` are the real names from `scrum config branches`. Run `scrum validate` after writing.

## 3. When something fails

Reopen the Stories concerned (`scrum story reopen <id>`), fix them on their Story branches with TDD and the reviews, accept them again (each acceptance merges again, with its own `merge` approval), then repeat steps 1 and 2. When there is no time left, discuss with the user whether to turn the Story's code off (feature flag) or revert its merge on the development branch, so the development branch stays releasable; such a Story is unfinished.

The development branch is not promoted further here: promotion to the next environment branches is decided by the user separately (see "Promotion" in the git skill).

## 4. Sprint report

Invoke `scrumkit:sprint-report` to generate `report.json`.

Show the report to the user:

- Whether the Sprint Goal was achieved (your judgment and the reason; the user makes the final call)
- Completed Stories and their points; unfinished Stories and why
- Code size, number of tests, unit test density and coverage, review results
- The result of the final acceptance, and the entry point to the dev environment (so the user can try what was built)
- Items that could not be confirmed, and known issues

Then request approval (type `sprint-report`; the artifacts are `report.json` and `acceptance.json`).

After trying it out, the user may give feedback:

- It is a defect that fails the acceptance criteria of a done Story → reopen it, fix it on its Story branch, accept it again, and go through steps 1 and 2 again
- It is a new idea or a requirement beyond the acceptance criteria → add it to the Product Backlog as a new item

## 5. Finish

```bash
scrum sprint step retrospective
```

Commit the report and the final acceptance with the git skill (`docs(acceptance): Sprint 1 review`) directly on the development branch: they touch only `scrum/`. Tell the user that the Sprint Review is complete, that the development branch can now be promoted to the next environment when they decide to (`Promote dev → test`), and that the next step is the Retrospective (`/scrumkit:next`).
