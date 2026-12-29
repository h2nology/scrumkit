---
name: sprint-planning
description: Sprint Planning - decide which of the ready Stories to implement in this Sprint, set the Sprint Goal and the deadline, and create a branch for the Sprint. Use when there are Stories that satisfy the Definition of Ready and a new Sprint is to be started.
---

# Sprint Planning

First read `${CLAUDE_PLUGIN_ROOT}/docs/conventions.md`.

## Preconditions

- There is no Sprint in progress (`scrum status`). If there is one, complete or abort it first.
- There are Stories whose status is `ready` (`scrum backlog list --status ready`). If there are none, do Refinement first.

## Sprint 0

When no Sprint has been done yet (`scrum next --json` returns `setup`), the Backlog holds only the setup Stories: the project's foundation (the table in `scrumkit:setup-story` says what each one lays and what it depends on). Sprint 0 is planned like any Sprint (a Sprint Goal, a deadline, an approval); the steps below apply with these points:

1. **Show the user the setup Stories** in a few lines each: what it settles and what it needs from them. Then recommend a scope and let them change it:
   - By default, everything that is not blocked. `product-goal` is always in the first Sprint and comes first: nothing else can be decided without it.
   - Ask what is not available yet. The usual case is **the cloud account**: then leave `cloud-env` and `release` in the Backlog, and tell the user what that means (see "While part of the foundation is missing" in `scrumkit:setup-story`).
   - A user who wants to see business functionality early can stop Sprint 0 after `skeleton` (or even earlier) and take the rest along with the first Stories of the product.
   - The order in `--stories` is the order of work: follow the dependencies in the table.
2. Setup Stories come with default points for their relative complexity. Adjust the ones that are clearly different in this project before creating the Sprint (`scrum backlog update <id> points=8`; at least 1), and tell the user why. There is no Velocity to compare with yet, so judge the amount by the deadline instead: the design Stories need the user's time for decisions more than anything.
3. A Sprint that does only setup Stories is numbered 0 by `scrum sprint create`, when it is the first one; the count of the other Sprints starts at 1. Sprint 0 shows its planned and completed points like any Sprint, but `scrum sprint velocity` leaves it out: its pace, set mostly by decisions, says little about later Sprints. A setup Story done in a later Sprint counts toward the Velocity of that Sprint.

Sprint 0 then runs like every Sprint: `scrumkit:implement` takes the Stories one at a time, each is accepted, and the Sprint ends with its review and its Retrospective. In the review, the final regression covers what can run at that point; say plainly what does not exist yet.

**Stories of the product appear during Sprint 0**: `product-goal` fills the Backlog with draft Stories. They can be refined while Sprint 0 is still running, so that the first Sprint of the product can be planned as soon as it ends.

## 1. Prepare

Collect the information needed for planning:

- `scrum backlog list`: the Backlog ordered by priority
- `scrum sprint velocity`: the points actually completed in each past Sprint (without Sprint 0, which is no reference for later Sprints)
- The previous Sprint's `retrospective.md`: whether there are improvement actions to carry out this time
- Stories returned to the Backlog from the previous Sprint: has the reason they were not finished been resolved?

## 2. Set the Sprint Goal

The Sprint Goal is **the one thing to be achieved by the end of this Sprint**, stated in one sentence the user can understand.

- Good example: "An examinee can take a multiple-choice exam in full, from logging in to submitting the exam"
- Bad examples: "Complete US-001 through US-005" (this is a list, not a goal), "Improve code quality" (there is no way to judge whether it has been achieved)

Look at what the first few Stories at the top of the Backlog can achieve together, and give one or two candidates for the user to choose from or modify.

## 3. Select the Stories

- **Only `ready` Stories can be selected.**
- Select from the front of the Backlog in order, choosing those that contribute to the Sprint Goal. Stories unrelated to the goal can be left for later even if they are near the front; but if you are going to skip one near the front, explain the reason to the user.
- **Amount**: refer to the average Velocity of the last three Sprints, and do not exceed it. Setup Stories have points and count like any other. While there is no reference value (Sprint 0, and the first Sprint after it), be conservative (around three Stories of the product); it is better to finish early and then add more. When the previous Sprint had unfinished Stories, be even more conservative this time.
- **Dependencies**: the Stories that are depended on must already be complete, or be pulled in and placed earlier.
- **Setup Stories**: when `scrum status` shows setup Stories that are still open, ask the user whether what they were waiting for is available now (the cloud account, for example). When it is, recommend pulling them in now, before the Stories of the product (check first that their default points fit this project, and adjust them with `scrum backlog update <id> points=…` if not), so those are checked by CI and accepted on the real environment. When it is not, say what this Sprint's Stories will do without (see "While part of the foundation is missing" in `scrumkit:setup-story`). `scrum sprint create` refuses a Story whose part of the foundation is neither done nor earlier in the Sprint.
- **Order**: do the high-risk ones and the ones other Stories depend on first.

## 4. Set the deadline

Every Sprint has a deadline: the date by which the Sprint Goal is to be achieved and the Sprint ends. It is fixed in planning and is not moved while the Sprint is running.

- Ask the user for the date. When they have no preference, propose one: the same length as the previous Sprint (from its `startedAt` to its `deadline`), or one to two weeks for the first Sprint.
- Check that the Stories selected in step 3 fit before that date. When they do not, select fewer Stories; do not move the deadline to make room.
- The date is written as `YYYY-MM-DD` and cannot be in the past.

Tell the user the proposed plan: the Sprint Goal, the deadline, the Stories pulled in and their order, the total points compared with the Velocity, and the reasons for the ones not pulled in.

## 5. Approval

After the user has agreed to the plan, create the Sprint (the order of `--stories` is the implementation order):

```bash
scrum sprint create --goal "An examinee can take a multiple-choice exam in full" --stories US-003,US-001,US-004 --deadline 2027-01-15
```

This command checks that: the Stories are all `ready`, the dependency order is correct, the deadline is a date that is not in the past, and there is no other Sprint in progress.

Then request approval (type `sprint-plan`, the artifact is `scrum/sprints/sprint-NN/sprint.json`; in the summary, write the Sprint Goal, the deadline, the list of Stories, the total points, and the Velocity reference value).

- When the user has already explicitly agreed to the same content in the conversation, you can record their agreement directly with `scrum approval decide`.
- When rejected: cancel this Sprint with `scrum sprint abort` (the Stories go back to `ready`), adjust according to the reason, and create it again.

## 6. Start

1. Commit the plan directly on the development branch (the first of `scrum config branches`) with the git skill (`chore(planning): Sprint 1 plan`; it touches only `scrum/`, see "Process records" in the git skill). A Sprint has no branch of its own: each Story gets its own branch when its implementation starts.
2. Push the development branch (when there is a remote).
3. `scrum sprint step implement`.
4. Tell the user that the Sprint has started: the Sprint Goal, the deadline, the Stories to do, and which one comes first. The next step is implementation (`/scrumkit:next`).

## While the Sprint is in progress

- **Do not add new requirements to a Sprint in progress.** New requirements go into the Product Backlog.
- When all the Stories are finished early, you can discuss with the user pulling one more `ready` Story in from the Backlog. After the user agrees, run `scrum sprint add <id>`.
- When the Sprint Goal has lost its meaning (the requirements have changed fundamentally), the user decides whether to abort: `scrum sprint abort`. The unfinished Stories are returned to the Product Backlog.
