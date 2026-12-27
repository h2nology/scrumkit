---
name: next
description: Continue with the next step based on the current progress. Use when the user says "continue", "next", or "keep going", or does not know what to do next.
---

# Continue with the next step

The user does not need to remember which skill to invoke; this skill decides based on the state in `scrum/`.

## Steps

1. Run `scrum next --json`.
2. Act on the result:
   - `skill` is `init`: tell the user that they need to run `/scrumkit:init` first.
   - There is `waiting` (items are waiting for user approval): tell the user what each pending item is about in one or two sentences (use `scrum approval show <id>` to see the details), and ask them to decide on the dashboard or directly in the conversation. Unless a `scrum approval wait <id>` for it is already running in the background in this session, start one with `run_in_background` (conventions section 3), then end the turn. If the user answers in the conversation, record it with `scrum approval decide` according to the rules in conventions, then run step 1 again. **Do not move on to the next step before approval.**
   - `skill` is `sprint0`: the project still has the fixed Sprint 0 steps of an older version. Run `scrum migrate`, follow "A project from an older version" in `scrumkit:sprint0`, then run step 1 again.
   - Otherwise: invoke `scrumkit:<skill>` with the Skill tool, passing `step` (if present) as the argument. When the result contains `alternative`, first ask the user which one they want to do.
3. After a skill completes, if its exit condition is satisfied, run `scrum next --json` once more and tell the user what the next step is. Unless the user has explicitly said to keep going all the way, stop at the phase transition points (the end of a Sprint, the end of Refinement, between the steps of a Sprint, after each setup Story) to let the user know the progress.

## Mapping (for reference)

| State | Skill to invoke |
| --- | --- |
| Not initialized | init |
| No Sprint yet, setup Stories in the Backlog | sprint-planning (Sprint 0) |
| Fixed Sprint 0 steps of an older version | `scrum migrate`, then as above |
| No ready Story | refinement |
| There are ready Stories | sprint-planning (or continue refinement) |
| The Sprint's planning / implement / acceptance / retrospective | sprint-planning / implement / acceptance / retrospective |
