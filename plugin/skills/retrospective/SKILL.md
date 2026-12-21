---
name: retrospective
description: The Sprint's Retrospective - look back using this Sprint's actual data, work out what went well, what had problems, and the improvement actions, and turn the improvement actions into changes to the constitution, the Definition of Ready/Done, checks and scripts, documentation, and (when the project uses it) CLAUDE.md. Use after acceptance is complete.
---

# Retrospective

First read `${CLAUDE_PLUGIN_ROOT}/docs/conventions.md`.

The purpose of the Retrospective is to make the next Sprint go better than this one. Its output is **concrete changes that take effect**, not impressions.

## 1. Collect the facts

Collect from this Sprint's records, not from impressions:

- `scrum/sprints/sprint-NN/report.json`: whether the Goal was achieved, planned and completed points, coverage, the review numbers
- `acceptance.json`: which Stories failed acceptance, how many times they failed, and on which scenarios and DoD items
- `code-review.md`, `ui-review.md`: what problems were found; **whether the same kind of problem recurred across multiple Stories**
- `scrum approval list`: the approvals that were **rejected** in this Sprint (mockup, design, Story) and the reasons the user wrote
- `scrum/events.jsonl`: `story.reopened`, and the records of blocks by constitution checks
- Stories that were not finished, and why
- The previous Sprint's `retrospective.md`: were the last improvement actions carried out, and did they work?
- Comparison with earlier Sprints (changes in Velocity, coverage, and the number of review findings)

Also ask the user: what in this Sprint felt smooth or not smooth to them (the time spent waiting for approval, whether the explanations were clear, whether what was built matched their expectations).

## 2. Organize

### What went well
Practices that are supported by facts and worth keeping. (Example: "2 misunderstandings were found at the mockup stage, and there was no rework after implementation")

### What had problems
For every problem, state clearly: **what happened (the facts) → what impact it had → what the root cause is**. Ask "why" several times to find the cause in the process or the rules; do not stop at "not careful enough".

Example:
- Facts: the code reviews of both US-003 and US-005 found missing object-level permission checks
- Impact: two rounds of fixing and re-review
- Cause: the API design did not state "whose data can be accessed", so it was missed during implementation

### Improvement actions
Each important problem gets one action. An action must be:

- **Concrete**: which file to change, which rule to add. "Pay attention to permissions from now on" is not an action.
- **Automatically effective**: as far as possible, turn it into something that gets checked (a constitution rule, a script, a CI check, the Definition of Ready/Done) rather than something that relies on remembering. A note the agent has to remember is the weakest kind of action: it is skipped in a new session or after the context is compacted. Choose it only when nothing that checks will do.
- **Few**: pick the one to three most effective ones. Change too much at once and none of it gets carried out.

Where to put them:

| Put it in | Suitable when | How |
| --- | --- | --- |
| **Constitution** | The same kind of problem in the code keeps recurring (rule of thumb: when the same kind of problem has appeared 3 times, add a rule) | Invoke `scrum:constitution` to add the rule (use a script check where a script can check it) |
| **Definition of Ready** | The problem arose before the Story entered the Sprint (gaps in the acceptance criteria, dependencies not sorted out) | Modify `scrum/governance/definition-of-ready.md` |
| **Definition of Done** | The problem was "thought it was done but it was not" (some kind of check was missed) | Modify `scrum/governance/definition-of-done.md` |
| **Scripts and checks** | A step that is easy to get wrong by hand, or a mistake a tool can catch (a wrong directory, a missing flag, a forgotten step) | A script in the repository (e.g. `scripts/deploy-dev.sh`), a package script, a lint rule or a CI job; mention it in the README |
| **Documentation for people** | A procedure or piece of knowledge the team needs (how to deploy, how to set up a machine) | The README or a document under `scrum/tech/` |
| **CLAUDE.md** | Only if the project uses it (see below): a convention the agent must know every time and that nothing above can check | Modify `CLAUDE.md` in the project root (create it if it does not exist) |

Before choosing CLAUDE.md, read `useClaudeMd` in `scrum/config.json`:

- `false`: the project does not use CLAUDE.md. Never propose it, and never create or edit the file; use the places above.
- `null` or missing: not decided yet. The first time an action would go there, ask the user whether the project should use CLAUDE.md, with your recommendation, and record the answer with `scrum config set useClaudeMd=true|false`.
- `true`: allowed, but still the last choice.

When the problem came from the scrum plugin itself (a skill that led the agent the wrong way, a hook or command that got in the way), do not work around it in the project with a note. Tell the user, so the plugin can be fixed.

You cannot "solve" a problem by loosening the standards (for example, lowering the threshold because the coverage cannot be reached, or reviewing less because reviews find many problems). The baseline of the Definition of Ready/Done (see `scrum:sprint0`) cannot be removed.

When there is no improvement worth making, say so honestly; do not force one.

## 3. Write it down

`scrum/sprints/sprint-NN/retrospective.md`:

```markdown
# Sprint 1 Retrospective

## Data

| Item | This Sprint | Previous Sprint |
| --- | --- | --- |
| Sprint Goal | Achieved | — |
| Points (planned / done) | 13 / 13 | — |
| Coverage (line / branch / function) | 87.2% / 78.5% / 91.0% | — |
| Code review findings (critical / major / minor) | 1 / 4 / 7 | — |
| Acceptance failures | 1 | — |
| Rejected approvals | 2 (mockup 1, Story 1) | — |

## Previous improvement actions

(None for the first Sprint)

## What went well

- …

## What had problems

### 1. Object-level permission checks were missed twice
- Facts: …
- Impact: …
- Cause: …

## Improvement actions

| # | Action | Put in | Status |
| --- | --- | --- | --- |
| 1 | Every API endpoint must have a test verifying that "other people's data cannot be accessed" | Constitution R-004 (LLM check) | Approved |
```

## 4. Get approval and carry out

1. Prepare the **concrete content of the changes** for the improvement actions (the full text of the rules to add, the before and after of the file changes).
2. Request approval (type `retro-actions`, the artifact is `retrospective.md`; in the summary, write out the changes to be made one by one). The user may agree to only some of them.
3. Carry them out only after obtaining agreement:
   - Add constitution rules with `scrum:constitution` (when this approval already covers the content of the rule, there is no need to get a separate approval again)
   - Modify the DoR / DoD, add the scripts and checks, update the documentation, and modify CLAUDE.md only as allowed above
4. In `retrospective.md`, update the status of each action (approved, or not adopted and the reason).

## 5. Close this Sprint

```bash
scrum sprint close --goal-achieved true|false     # follow the judgment the user made when approving the Sprint report
```

This command: records the points of the completed Stories as the Velocity; returns the unfinished Stories to the Product Backlog (their status goes back to `ready`, and they do not count toward the Velocity); and switches the phase back to Backlog Refinement.

- Stories returned to the Backlog: confirm with the user whether their priority and acceptance criteria need adjusting.
- Commit with the git skill (`docs(retro): Sprint 1 Retrospective`). When the Sprint's branch has already been merged, commit on the development branch.
- Tell the user that this Sprint has ended: the Velocity, and which improvement actions were carried out. The next step is Backlog Refinement or Sprint Planning (`/scrum:next`).
