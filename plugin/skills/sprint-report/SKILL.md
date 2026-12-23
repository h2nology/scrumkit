---
name: sprint-report
description: Collect the numbers and generate the Sprint report - whether the Sprint Goal was achieved, completed Stories and points (Velocity), code size, number of tests, unit test density, unit test coverage, review results. Invoked by acceptance during acceptance.
user-invocable: false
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
Count the code **by module**, one entry of `code.modules` each. A module is a part of the product that is built or deployed on its own, as the architecture names it: the frontend, the backend, the mobile app, the infrastructure code (IaC), shared libraries. Take the modules and their directories from `scrum/tech/architecture/architecture.md` and the repository layout.

For each module:

- `name`: the name the user knows it by (`Frontend`, `Backend`, `IaC`); `kind`: `frontend`, `backend`, `mobile`, `iac`, `shared` or `other`; `paths`: the directories counted.
- `linesOfCode`: the lines of product code in those directories at the end of the Sprint (excluding test code, generated code, dependencies and build output). Use `cloc`, `tokei` or `scc` on the paths if one is available; if not, `git ls-files <paths>` plus `wc -l`, with the same exclusions.
- `linesAdded` / `linesDeleted` / `filesChanged`: the change in this Sprint. Each Story was merged into the development branch on its own, so compare the development branch before the Sprint's first Story merge with it after the last one: `git diff --shortstat <first merge commit>^1 <last merge commit> -- <paths>` (the merge commits are those of the Sprint's Stories, `merge: <Story ID> — …`, found with `git log --first-parent --merges <development branch>`), likewise excluding generated files and lock files. When a hotfix was merged back in between, say so in the report.

Test code is not a module: it is counted by the test numbers below. Code that belongs to no module (scripts, configuration) is left out rather than put in a catch-all module.

The modules and the counting method (paths, commands, exclusions) must stay the same for every Sprint, so that the numbers can be compared from Sprint to Sprint. The first time you count, record them in `scrum/sprints/README.md`, and follow them afterwards. When the architecture gains a module, add it to the README and count it from that Sprint on; never rename a module, because the dashboard draws each name as one line across the Sprints.

### Tests
- `unit`: the number of unit tests (the number of test cases, read from the test tool's output)
- `e2e`: the number of E2E scenarios (read from the E2E results; scenario outlines are counted by the number after expansion)
- `unitDensity`: unit test density = number of unit tests ÷ lines of business code (the sum of `linesOfCode` over the modules) × 1000 (how many unit tests there are per 1000 lines of business code). Keep one decimal place.
- `coverage`: the coverage of the unit tests (%) by kind. **Actually run the coverage measurement and read the overall figures from the tool's output** (its summary or its JSON report). Keep one decimal place. Record every kind the tool measures, and `null` for a kind it does not measure; never estimate one from another. Each kind is compared with the same `coverageThreshold`.
  - `line`: lines executed ÷ executable lines.
  - `branch`: branches taken ÷ all branches (both sides of each `if`, every `case`). It shows untested conditions that line coverage hides, so turn branch measurement on when the tool needs it (`coverage run --branch`, for example).
  - `function`: functions or methods called at least once ÷ all of them.
  - `statement`: statements executed ÷ all statements.

  Where each tool reports them:

  | Tool | line | branch | function | statement |
  |---|---|---|---|---|
  | Istanbul / nyc / c8 / Vitest / Jest (`coverage-summary.json`, `total`) | `lines.pct` | `branches.pct` | `functions.pct` | `statements.pct` |
  | JaCoCo (`jacoco.xml`, report-level `counter`) | `LINE` | `BRANCH` | `METHOD` | `INSTRUCTION` |
  | coverage.py (`coverage json`, `totals`) | `covered_lines / num_statements` | `covered_branches / num_branches` (with `--branch`) | `null` | `null` |
  | Go (`go test -cover`) | `null` | `null` | `null` | the `coverage:` figure |
  | coverlet (.NET, Cobertura `coverage` element) | `line-rate` | `branch-rate` | method rate from the summary | `null` |

  When the tool cannot report some kinds (Go reports only statement coverage), say so in `scrum/sprints/README.md` and tell the user that the threshold is checked against the kinds it does report.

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
  "code": {
    "modules": [
      { "name": "Frontend", "kind": "frontend", "paths": ["web/src"], "linesOfCode": 1820, "linesAdded": 1900, "linesDeleted": 80, "filesChanged": 41 },
      { "name": "Backend", "kind": "backend", "paths": ["api/src"], "linesOfCode": 1950, "linesAdded": 2010, "linesDeleted": 60, "filesChanged": 38 },
      { "name": "IaC", "kind": "iac", "paths": ["infra"], "linesOfCode": 440, "linesAdded": 470, "linesDeleted": 30, "filesChanged": 17 }
    ]
  },
  "tests": { "unit": 142, "e2e": 11, "unitDensity": 33.7, "coverage": { "line": 87.2, "branch": 78.5, "function": 91.0, "statement": 86.9 } },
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
- Points worth noting: any kind of coverage close to or below the threshold (most often branch coverage: conditions that are not tested), unresolved problems, Stories that failed acceptance, numbers that could not be obtained
- Do not report only the good news. Put what was not completed and what has problems first.

The dashboard's "Reports" page shows this report and the changes across the Sprints so far.
