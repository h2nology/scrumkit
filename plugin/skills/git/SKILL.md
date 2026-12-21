---
name: git
description: "The git operations in a scrum project: open one branch per Sprint from the development branch, fill in the commit message and commit automatically at each stage, merge the Sprint branch back into the development branch at the end of the Sprint, and promote a change through the environment branches (for example dev → test → main). Use when the scrum process needs to open a branch, commit, merge, or promote."
---

# git operations

First read `${CLAUDE_PLUGIN_ROOT}/docs/conventions.md`.

## branch

The repository has **environment branches**, one per environment, in the order a change travels: by default `dev` → `test` → `main`. `scrum config branches` lists them (`branches` in `scrum/config.json`), each with the environment CI/CD releases it to:

| Position | Default | Role |
| --- | --- | --- |
| First | `dev` (environment `dev`) | **The development branch.** Every Sprint branch is cut from it and merged back into it. Only this branch releases to the dev environment |
| Middle | `test` (environment `test`) | Receives a change only by promotion from the branch before it |
| Last | `main` (environment `prod`) | **The production branch.** Receives a change only by promotion; CI/CD releases it to production after a manual approval |

| Situation | branch |
| --- | --- |
| Sprint 0 | `sprint/00`, cut from the development branch (see "Creating the environment branches" when they do not exist yet) |
| Each Sprint | `sprint/<two-digit number>`, for example `sprint/01`, cut from the development branch. The authoritative name is `branch` in `scrum sprint show` |

- Before opening a branch, confirm the working tree is clean; when there are uncommitted changes, commit them first or ask the user.
- All work of a Sprint happens on that Sprint's branch; never develop directly on an environment branch.
- Backlog Refinement changes (which only touch files in `scrum/`) may be committed on whatever branch is currently checked out, as long as it is a Sprint branch or the development branch; if another environment branch is checked out, switch to the development branch first.
- A project configured before `branches` existed has only `mainBranch`; `scrum config branches` then shows a one-branch chain, and that branch is both the development and the production branch. Suggest moving to environment branches (`scrum config set branches=dev:dev,test:test,main:prod`), but only with the user's agreement and after the CI/CD design is changed to match.

### Creating the environment branches

In Sprint 0, when the repository has only one branch (usually `main`, or a new repository with no commit yet):

1. Make sure there is at least one commit on the production branch (an initial commit with the README and `.gitignore`).
2. Create every other environment branch from it, so they all start from the same commit: `git branch test main`, `git branch dev main`.
3. Cut `sprint/00` from the development branch.
4. Push the environment branches together with `sprint/00` when the code is first published (step "Publish the code" in Sprint 0), after the user agrees. Their protection rules are set up in the CI service as part of the CI/CD setup.

When the remote already has environment branches with other names (`develop`, `staging`, `release`...), do not create new ones: ask the user which is which and record it with `scrum config set branches=...`.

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

The Sprint branch is merged into the **development branch** (the first of `scrum config branches`), never directly into another environment branch. Merge only after the user has agreed to the merge (an approval of type `merge`).

1. Confirm the Sprint branch has no uncommitted changes and CI is passing.
2. Update the Sprint branch with the latest development branch first (`git fetch`, then `git merge origin/<development branch>` into the Sprint branch) when the development branch has moved on, so conflicts are resolved on the Sprint branch and CI runs on the result.
3. If the project merges through pull requests (there is a remote repository and `branches.merge` in `scrum/tech/cicd.yaml` is `pull-request`): push the branch and create a pull request into the development branch, with the title `Sprint <number>: <Sprint Goal>` and a summary of the Sprint's Stories as the body. Tell the user the link. The merge is done by the user or by the CI rules; wait for it before going on (the final acceptance needs the merged commit).
4. Otherwise merge locally and push:
   ```bash
   git switch <development branch>
   git merge --no-ff <Sprint branch> -m "merge: Sprint <number> — <Sprint Goal>"
   git push origin <development branch>    # when there is a remote; the approval covers this push
   ```
5. When there are conflicts, stop and tell the user which files conflict; do not guess your way through conflicts in business code outside `scrum/`.

When the final acceptance finds a defect after the merge, fix it on the Sprint branch (it still exists) and merge again in the same way; each merge needs its own `merge` approval.

## Promotion

Promotion moves what is on one environment branch to **the next one** in `scrum config branches` (dev → test, test → main), so that CI/CD releases it to the next environment. It is not part of the Sprint cycle: do it when the user asks for it, typically after a Sprint Review, after the testers sign the test environment off, or before a release. Never skip a branch (dev → main), and never promote from a Sprint branch.

1. **Check what would move**: `git fetch`, then `git log --oneline origin/<to>..origin/<from>` (the commits and the Sprints they come from) and `git diff --stat origin/<to>...origin/<from>`. Confirm CI passed on the latest commit of `<from>`, and that its environment's release and smoke tests passed. When `<to>` has commits that `<from>` does not have (a hotfix), stop and tell the user: the hotfix has to be merged back into `<from>` first.
2. **Request approval** (type `promote`, title `Promote <from> → <to>`). In the summary: the Sprints and Stories that move, anything not yet accepted or known to be broken on `<from>`, the environment that will be released, and, when `<to>` is the production branch, that CI/CD will still ask for its manual approval before production changes. Each promotion needs its own approval; "approve all promotions from now on" is not accepted.
3. **Carry it out** according to `promotion` in `scrum config branches`:
   - **`pull-request`** (default): push nothing new; create a pull request from `<from>` into `<to>`, titled `Promote <from> → <to>`, with the summary of step 2 as the body. Tell the user the link. The merge is done by the user or by the CI rules, not by you.
   - **`merge`**: merge locally and push:
     ```bash
     git switch <to>
     git pull --ff-only origin <to>
     git merge --no-ff <from> -m "promote: <from> → <to>"
     git push origin <to>
     ```
     When the merge is not clean, stop and tell the user; do not resolve conflicts on an environment branch.
4. **Follow the release**: tell the user that CI/CD is now releasing `<to>` to its environment, and where to see it. When it is the production branch, remind them that the release waits for its manual approval in the CI service. Record the promotion: `scrum event --type promotion --message "<from> → <to>: <Sprints>"`.

### Hotfixes

An urgent fix for an environment that cannot wait for the next Sprint: only with the user's agreement. Cut `hotfix/<short name>` from the environment branch that needs it, fix it with TDD, and merge it there through the same approval and promotion way as above; then **merge it back into every branch before it**, down to the development branch, so the next promotion does not undo it.

## What you must not do

- Do not `git push --force`, and do not rewrite history that has already been pushed.
- Do not push, merge into an environment branch, or delete a branch without the user's agreement.
- Do not commit directly on an environment branch (except Backlog Refinement files on the development branch), and do not merge into an environment branch other than in the ways above.
- Do not discard changes with `git reset --hard`, `git checkout -- .`, or `git clean` unless the user explicitly asks.
