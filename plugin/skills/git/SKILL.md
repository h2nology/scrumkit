---
name: git
description: "The git operations in a scrum project: open one branch per Story from the development branch, fill in the commit message and commit automatically at each stage, merge the Story branch into the development branch before the Story is accepted, and promote a change through the environment branches (for example dev → test → main). Use when the scrum process needs to open a branch, commit, merge, or promote."
user-invocable: false
---

# git operations

First read `${CLAUDE_PLUGIN_ROOT}/docs/conventions.md`.

## branch

The repository has **environment branches**, one per environment, in the order a change travels: by default `dev` → `test` → `main`. `scrum config branches` lists them (`branches` in `scrum/config.json`), each with the environment CI/CD releases it to:

| Position | Default | Role |
| --- | --- | --- |
| First | `dev` (environment `dev`) | **The development branch.** Every Story branch is cut from it and merged back into it before the Story is accepted. Only this branch releases to the dev environment |
| Middle | `test` (environment `test`) | Receives a change only by promotion from the branch before it |
| Last | `main` (environment `prod`) | **The production branch.** Receives a change only by promotion; CI/CD releases it to production after a manual approval |

| Situation | branch |
| --- | --- |
| Setup Stories | Like every Story: `story/<Story ID>` when the Story changes something outside `scrum/`; otherwise no branch (process records). The environment branches are created before the first of them (see "Creating the environment branches") |
| Each Story | `story/<Story ID>`, for example `story/US-001`, cut from the latest development branch when the Story starts (`scrum story start`) and merged into it before the Story is accepted |
| Process records only | No branch: committed directly on the development branch (see "Process records" below) |

The names of the environment branches come from `scrum config branches`; never assume `dev`. A Sprint has no branch of its own.

- Before opening a branch, confirm the working tree is clean; when there are uncommitted changes, commit them first or ask the user.
- All code of a Story is written on that Story's branch; never develop directly on an environment branch.
- Work on one Story branch at a time, as the Stories are implemented one at a time. Cut it from the latest development branch: `git fetch`, then `git switch -c story/<id> origin/<development branch>` (without a remote, from the local development branch). When the branch already exists (the Story was reopened, or carried over from an earlier Sprint), switch to it and merge the latest development branch into it first.

### Process records

Changes that touch **only** files in `scrum/` and belong to no Story's code (Backlog Refinement, Sprint Planning, the acceptance record written after a Story is merged, the Sprint Review, the Sprint report, the Retrospective) are committed directly on the development branch and pushed. CI/CD does not release a push that changes only `scrum/` (see the CI/CD skill).

- While a Story branch is open and not yet merged, commit the Story's own records (its step changes, approvals, reviews) on the Story branch with its code; commit other process records on the development branch only after switching to it with a clean working tree, and merge the development branch into the Story branch afterwards so the two do not drift apart.
- Never commit anything outside `scrum/` directly on the development branch.
- A project configured before `branches` existed has only `mainBranch`; `scrum config branches` then shows a one-branch chain, and that branch is both the development and the production branch. Suggest moving to environment branches (`scrum config set branches=dev:dev,test:test,main:prod`), but only with the user's agreement and after the CI/CD design is changed to match.

### Creating the environment branches

Before the first Story that needs a branch, when the repository has only one branch (usually `main`, or a new repository with no commit yet):

1. Make sure there is at least one commit on the production branch (an initial commit with the README and `.gitignore`).
2. Create every other environment branch from it, so they all start from the same commit: `git branch test main`, `git branch dev main`.
3. Cut the Story branches from the development branch from then on.
4. Push the environment branches when the code is first published (the setup Story `remote-ci`), after the user agrees. Until then everything stays local, and a Story is merged into the local development branch. Their protection rules are set up in the CI service as part of the CI/CD setup.

When the remote already has environment branches with other names (`develop`, `staging`, `release`...), do not create new ones: ask the user which is which and record it with `scrum config set branches=...`.

## commit

**When**: commit at the end of every stage; do not save everything up until the end. At a minimum:

- When each step of a setup Story is completed
- When a batch of Stories has been refined and approved
- When Sprint Planning is completed
- When each step of a Story is completed (on the Story branch): the mockup is approved, the design is updated, an IaC change, each TDD cycle (the test and the implementation may be in the same commit), code review fixes, UI review fixes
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

## Merging a Story

Each Story branch is merged into the **development branch** (the first of `scrum config branches`) when its implementation is finished, before its acceptance, so the Story is accepted on the development branch and its environment. Never merge a Story branch directly into another environment branch. Merge only after the user has agreed to the merge (an approval of type `merge`).

1. Confirm the Story branch has no uncommitted changes, is pushed (when there is a remote), and CI is passing on its latest commit.
2. Update the Story branch with the latest development branch first (`git fetch`, then `git merge origin/<development branch>` into the Story branch) when the development branch has moved on, so conflicts are resolved on the Story branch and CI runs on the result.
3. If the project merges through pull requests (there is a remote repository and `branches.merge` in `scrum/tech/cicd.yaml` is `pull-request`): push the branch and create a pull request into the development branch, with the title `<Story ID>: <Story title>` and a summary of the Story and its review results as the body. Tell the user the link. The merge is done by the user or by the CI rules; wait for it before going on (the acceptance needs the merged commit).
4. Otherwise merge locally and push:
   ```bash
   git switch <development branch>
   git pull --ff-only origin <development branch>    # when there is a remote
   git merge --no-ff story/<id> -m "merge: <Story ID> — <Story title>"
   git push origin <development branch>              # when there is a remote; the approval covers this push
   ```
5. When there are conflicts, stop and tell the user which files conflict; do not guess your way through conflicts in business code outside `scrum/`.

When the acceptance finds a defect after the merge, fix it on the same Story branch (merge the latest development branch into it first) and merge again in the same way; each merge needs its own `merge` approval. Delete a Story branch (local and remote) only after the Story is done and the user agrees.

### Merging Sprint 0

Only in a project from an older version, where Sprint 0 was done on one branch: `setup/sprint-0` is merged into the development branch in the same way, with the title `Sprint 0: <Product Goal in a few words>`, before its first setup Story starts.

## Promotion

Promotion moves what is on one environment branch to **the next one** in `scrum config branches` (dev → test, test → main), so that CI/CD releases it to the next environment. It is not part of the Sprint cycle: do it when the user asks for it, typically after a Sprint Review, after the testers sign the test environment off, or before a release. Never skip a branch (dev → main), and never promote from a Story branch.

0. **The dev environment must exist**: when `scrum status` shows the setup Story `cloud-env` or `release` still open, nothing has run in the cloud yet, so do not promote. Tell the user which Story has to be done first.
1. **Check what would move**: `git fetch`, then `git log --oneline origin/<to>..origin/<from>` (the commits and the Stories they come from) and `git diff --stat origin/<to>...origin/<from>`. Confirm CI passed on the latest commit of `<from>`, and that its environment's release and smoke tests passed. When `<to>` has commits that `<from>` does not have (a hotfix), stop and tell the user: the hotfix has to be merged back into `<from>` first.
2. **Infrastructure first** (when the project uses the cloud): check whether the IaC changed between `<to>` and `<from>` (`git diff --stat origin/<to>...origin/<from> -- <IaC directory>`). CI/CD does not apply it, so it has to be applied to the environment of `<to>`, from the commit being promoted, **before** the promotion: by you through the `iac` skill, or by the user when it is production (see "Who runs the IaC" there). Do not promote until it is confirmed.
3. **Request approval** (type `promote`, title `Promote <from> → <to>`). In the summary: the Sprints and Stories that move, anything not yet accepted or known to be broken on `<from>`, the environment that will be released, the infrastructure changes already applied to it, and, when `<to>` is the production branch, that CI/CD will still ask for its manual approval before production changes. Each promotion needs its own approval; "approve all promotions from now on" is not accepted.
4. **Carry it out** according to `promotion` in `scrum config branches`:
   - **`pull-request`** (default): push nothing new; create a pull request from `<from>` into `<to>`, titled `Promote <from> → <to>`, with the summary of step 3 as the body. Tell the user the link. The merge is done by the user or by the CI rules, not by you.
   - **`merge`**: merge locally and push:
     ```bash
     git switch <to>
     git pull --ff-only origin <to>
     git merge --no-ff <from> -m "promote: <from> → <to>"
     git push origin <to>
     ```
     When the merge is not clean, stop and tell the user; do not resolve conflicts on an environment branch.
5. **Follow the release**: tell the user that CI/CD is now releasing `<to>` to its environment, and where to see it. When it is the production branch, remind them that the release waits for its manual approval in the CI service. Record the promotion: `scrum event --type promotion --message "<from> → <to>: <Sprints>"`.

### Hotfixes

An urgent fix for an environment that cannot wait for the next Sprint: only with the user's agreement. Cut `hotfix/<short name>` from the environment branch that needs it, fix it with TDD, and merge it there through the same approval and promotion way as above; then **merge it back into every branch before it**, down to the development branch, so the next promotion does not undo it.

## What you must not do

- Do not `git push --force`, and do not rewrite history that has already been pushed.
- Do not push, merge into an environment branch, or delete a branch without the user's agreement.
- Do not commit directly on an environment branch (except process records, which touch only `scrum/`, on the development branch), and do not merge into an environment branch other than in the ways above.
- Do not discard changes with `git reset --hard`, `git checkout -- .`, or `git clean` unless the user explicitly asks.
