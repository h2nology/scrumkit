---
name: git
description: "The git operations in a scrum project: open one branch per Sprint, fill in the commit message and commit automatically at each stage, and merge into the main branch at the end of the Sprint. Use when the scrum process needs to open a branch, commit, or merge."
---

# git operations

First read `${CLAUDE_PLUGIN_ROOT}/docs/conventions.md`.

## branch

| Situation | branch |
| --- | --- |
| Sprint 0 | `sprint/00` (created from the main branch) |
| Each Sprint | `sprint/<two-digit number>`, for example `sprint/01`. The authoritative name is `branch` in `scrum sprint show` |
| Main branch | `mainBranch` in `scrum/config.json` (default `main`) |

- Before opening a branch, confirm the working tree is clean; when there are uncommitted changes, commit them first or ask the user.
- All work of a Sprint happens on that Sprint's branch; do not develop directly on the main branch.
- Backlog Refinement changes (which only touch files in `scrum/`) may be committed on whatever branch is currently checked out; if that is the main branch, commit them on the main branch.

## commit

**When**: commit at the end of every stage; do not save everything up until the end. At a minimum:

- When each step of Sprint 0 is completed
- When a batch of Stories has been refined and approved
- When Sprint Planning is completed
- When each step of a Story is completed: the mockup is approved, the design is updated, an IaC change, each TDD cycle (the test and the implementation may be in the same commit), code review fixes, UI review fixes
- When acceptance is completed, and when the Retrospective is completed

**Format**: Conventional Commits, with the subject in the project language.

```
<type>(<scope>): <what was done>

<why it was done this way; write a body only when explanation is needed>

Refs: US-001
```

- `type`: `feat` `fix` `test` `refactor` `docs` `chore` `ci` `build` `perf`
- `scope`: the Story ID (`US-001`), or the stage of the process (`sprint0` `refinement` `planning` `acceptance` `retro`)
- The subject states clearly what was done, in no more than 72 characters; do not write uninformative things like "update files" or "change code"
- When it relates to a Story, add `Refs: <Story ID>` at the end

Examples:

```
feat(US-001): auto-submit the exam when time runs out

The countdown is computed from the server-side end time, so changing the client clock has no effect.

Refs: US-001
```

```
docs(sprint0): record the database selection (ADR-0003)
```

**Content**:

- `git add` only the files related to this step; do not use `git add -A` and sweep in unrelated changes. Take a look at `git status` before committing.
- Commit the state files in `scrum/` (including `events.jsonl`) together with the corresponding code. Do not commit `scrum/.local/`.
- When the commit is rejected by the secret-scanning hook, move the secret out and commit again; do not bypass it, and do not use `--no-verify`.

## Merging at the end of a Sprint

Merge only after the user has approved the Sprint report and agreed to the merge (an approval of type `merge`).

1. Confirm the Sprint branch has no uncommitted changes and CI is passing.
2. If the project uses pull requests (there is a remote repository and this was decided in Sprint 0): push the branch and create a pull request, with the title `Sprint <number>: <Sprint Goal>` and a summary of the Sprint report as the body. Tell the user the link. The merge is done by the user or by the CI rules.
3. Otherwise merge locally:
   ```bash
   git switch <main branch>
   git merge --no-ff <Sprint branch> -m "merge: Sprint <number> — <Sprint Goal>"
   ```
4. When there are conflicts, stop and tell the user which files conflict; do not guess your way through conflicts in business code outside `scrum/`.

## What you must not do

- Do not `git push --force`, and do not rewrite history that has already been pushed.
- Do not push, merge into the main branch, or delete a branch without the user's agreement.
- Do not discard changes with `git reset --hard`, `git checkout -- .`, or `git clean` unless the user explicitly asks.
