---
name: sprint-report
description: Collect the numbers and generate the Sprint report - whether the Sprint Goal was achieved, completed Stories and points (Velocity), code size, number of tests, unit test density, unit test coverage, review results. Invoked by acceptance during acceptance.
---

# Sprint report

First read `${CLAUDE_PLUGIN_ROOT}/docs/conventions.md`.

**Every number in the report must come from the output of a command that was actually run or from the records in `scrum/`.** No estimating, no working from memory. For a number that cannot be obtained, fill in `null` and tell the user why.

## What to collect

### Stories and points
`scrum sprint show` and `scrum backlog list --json`:

- `stories.planned`: the number of Stories pulled into the Sprint; `stories.done`: the number whose status is `done`
- `stories.carriedOver`: the IDs of the Stories that were not completed
- `points.planned`: the total points of the Stories pulled in; `points.done`: the total points of the completed Stories (this is the Sprint's Velocity)

### Whether the Sprint Goal was achieved
`goalAchieved`: judge against the wording of the Sprint Goal, not by whether all the Stories were finished. Give your judgment and the reason; **the user's judgment is final**.

### Code size
- `linesOfCode`: the current total number of lines of business code (excluding test code, generated code, dependencies, and build output). If a tool such as `cloc`, `tokei`, or `scc` is available, use it; if not, count by the business code directories using `git ls-files` plus `wc -l`.
- `linesAdded` / `linesDeleted` / `filesChanged`: the amount changed in this Sprint. `git diff --shortstat <main branch>...<the Sprint's branch>`, likewise excluding generated files and lock files.

The counting method (which commands were used, what was excluded) must stay the same for every Sprint, so that the numbers can be compared. The first time you count, record the method in `scrum/sprints/README.md`, and follow it afterwards.

### Tests
- `unit`: the number of unit tests (the number of test cases, read from the test tool's output)
- `e2e`: the number of E2E scenarios (read from the E2E results; scenario outlines are counted by the number after expansion)
- `unitDensity`: unit test density = number of unit tests ÷ lines of business code × 1000 (how many unit tests there are per 1000 lines of business code). Keep one decimal place.
- `lineCoverage`: the line coverage of the unit tests (%). **Actually run the coverage measurement and read the overall line coverage from the tool's output.** Keep one decimal place.

### Reviews
Total up from the "Result" line of each Story in `code-review.md` and `ui-review.md`:

- `codeReview`: `critical` / `major` / `minor` are the numbers of findings; `unresolved` is the number not yet resolved (all levels)
- `uiReview`: `issues` is the number of findings; `unresolved` is the number not yet resolved

### Acceptance
- `acceptanceFailures`: the number of acceptance failures. The sum of (`attempts` − 1) over the Stories in `acceptance.json`, plus the number of Stories that did not pass in the end.

## Output

Write `scrum/sprints/sprint-NN/report.json` (schema: `${CLAUDE_PLUGIN_ROOT}/schemas/report.schema.json`):

```json
{
  "schemaVersion": 1,
  "sprint": 1,
  "goal": "An examinee can take a multiple-choice exam in full",
  "goalAchieved": true,
  "stories": { "planned": 3, "done": 3, "carriedOver": [] },
  "points": { "planned": 13, "done": 13 },
  "code": { "linesOfCode": 4210, "linesAdded": 4380, "linesDeleted": 170, "filesChanged": 96 },
  "tests": { "unit": 142, "e2e": 11, "unitDensity": 33.7, "lineCoverage": 87.2 },
  "codeReview": { "critical": 1, "major": 4, "minor": 7, "unresolved": 3 },
  "uiReview": { "issues": 5, "unresolved": 0 },
  "acceptanceFailures": 1,
  "generatedAt": "2026-01-30T09:30:00Z"
}
```

After writing it, `scrum validate`.

## Explain it to the user

Explain the report in words the user can understand, and give the numbers an interpretation:

- How it compares with the previous Sprint (Velocity, coverage, the number of problems found in reviews)
- Points worth noting: coverage close to or below the threshold, unresolved problems, Stories that failed acceptance, numbers that could not be obtained
- Do not report only the good news. Put what was not completed and what has problems first.

The dashboard's "Reports" page shows this report and the changes across the Sprints so far.
