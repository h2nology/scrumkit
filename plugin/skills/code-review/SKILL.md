---
name: code-review
description: "Code review within the scrum process: review one Story's changes for correctness, security, performance, complexity, extensibility, readability, and consistency of style, to find defects, security issues, and design problems. Use after the Story's TDD development is finished."
argument-hint: "[Story ID]"
user-invocable: false
---

# Code review

First read `${CLAUDE_PLUGIN_ROOT}/docs/conventions.md`.

The subject of the review is **this Story's changes**. When the same Agent writes the code and reviews it, it is easy to follow the thinking you had while writing and conclude nothing is wrong. Therefore:

- Use the Agent tool to start a **new subagent** to do the review; it has not seen the implementation process. Give it "Material for the reviewer" and "Review perspectives" below, and **do not tell it where you think there are no problems**.
- When the change is very small you may review it yourself, but treat yourself as someone seeing this code for the first time.

## Material for the reviewer

- Scope of the change: `git diff <the commit before this Story started>..HEAD` (including tests)
- The Story text, what it changes (`changes`) and its acceptance criteria (Gherkin, or the checklist in the text): `scrum backlog show <id>`
- Related design: `scrum/tech/api/openapi.yaml`, `scrum/tech/db/`, `scrum/tech/architecture/architecture.md`, related ADRs
- Related non-functional requirements: the entries in `scrum/product/nfr.md` matching the IDs in the Story's `nfr`
- Project conventions: README, `CLAUDE.md`, static analysis settings

Read the code around the change, not just the diff: what it calls, what calls it, and similar code in the same module.

## Review perspectives

### Correctness
- Does the implementation satisfy the Story and every acceptance criterion (Gherkin scenario or checklist item)? Does it change more than the Story's `changes` say (new behavior in a style change or an optimization)? Has any case that the scenarios do not cover been missed?
- Boundaries: empty, zero, negative numbers, maximum values, very long input, duplicate data
- Error handling: what happens when a call that can fail (network, database, external service) fails? Are errors swallowed? What does the user see?
- Concurrency: what happens on simultaneous operations, duplicate submissions, retries? Is the transaction scope right?
- State: what happens when an operation is performed in a state where it should not be possible?
- Time and time zones, character encoding, numeric precision (money)
- Is it consistent with the API definition and the DB design?

### Security
- **Authentication and authorization**: is every entry point checked? Especially **object-level authorization** (can someone see or modify another person's data by changing an ID?)
- **Input validation**: is all external input validated? Injection (SQL, command, path, template), XSS, SSRF, deserialization
- **Sensitive data**: are passwords, tokens, or personal information written to logs, error messages, URLs, or responses? Are secrets hard-coded?
- Do encryption and hashing use appropriate, existing implementations (do not invent your own)?
- New dependencies: are they necessary, are they trustworthy, their license, known vulnerabilities
- Is it consistent with the security requirements in the NFR?

### Performance
- N+1 queries; database or network access inside loops
- Unbounded queries and lists (no pagination); reading large amounts of data into memory at once
- Can the queries use indexes (check against the DB design)?
- Unnecessary recomputation and re-rendering; is what should be cached cached, and when is the cache invalidated?
- Are blocking operations placed where they should not be?
- Does it meet the relevant NFR (response time, concurrency)?

### Complexity
- Overly long functions, overly deep nesting, too many parameters, one function doing several things
- Is there a simpler way? Are there abstractions and settings added for "maybe someday" that are not used now?
- Duplicated code; rewriting something when an existing function or library could have been used

### Extensibility and readability
- Does it follow the architecture's layering and dependency direction? Are business rules where they belong?
- Are module responsibilities clear? Does changing one requirement require changing many places?
- Do names convey intent; are they consistent with the project's terminology and the domain's terminology?
- Comments explain "why" rather than repeat the code; are there outdated comments, commented-out code, or leftover debug output?
- Are types accurate (any unnecessary `any` or forced casts)?

### Consistency of style
- Is it consistent with how the project already does things (error handling, directory structure, naming rules, how tests are written)?
- Leave what formatters and static analysis can handle to the tools; the review does not repeat them

### Tests
- Do the tests verify behavior? Are there tests with no assertions, or tests that only verify a mock was called?
- Are boundaries and error cases tested?
- Are the tests independent? Do they depend on time, order, or the external environment?
- **Has anything been rigged to make things pass**: deleted or skipped tests, loosened assertions, special handling for tests in the implementation, business code added to the coverage exclusion list, disabled static analysis rules

## Severity

| Level | Meaning | Handling |
| --- | --- | --- |
| Critical (critical) | Causes wrong results, data loss or corruption, or a security vulnerability; fails the acceptance criteria; something rigged to make things pass | **Must be fixed** |
| Major (major) | An obvious design problem, a performance problem, code that is very likely to go wrong, an important test missing | Should be fixed; when not fixed, there must be a reason the user has agreed to |
| Minor (minor) | Readability, naming, small improvements | May be fixed |

Every finding must have: file and line, what the problem is, **what consequence it causes** (a specific input or situation → the wrong result), and the suggested fix.

- Report only problems that have evidence. When unsure, read the code first to confirm; mark what cannot be confirmed as "needs confirmation".
- Do not report things to pad the count. If there are no problems, say there are no problems.
- Personal preference is not a problem.

## Fixing and re-review

1. Organize the findings by severity and tell the user the summary.
2. Fix critical and major problems one by one. Use TDD: first write a test that exposes the problem, then fix it.
3. When you believe a finding is not valid, explain the reason (with evidence from the code); do not silently ignore it.
4. After fixing, **re-review** the changed parts (for critical problems, a new subagent confirms they are resolved and that no new problems were introduced).
5. Repeat until there are no unresolved critical problems.

## Record

Append to `scrum/sprints/sprint-NN/code-review.md` (one section per Story):

```markdown
## US-001 Auto-submit when time runs out

- Review scope: abc1234..def5678 (12 files, +420 / -35)
- Result: critical 1 (resolved 1) / major 2 (resolved 2) / minor 3 (resolved 1)

| # | Level | Location | Problem | Handling |
| --- | --- | --- | --- | --- |
| 1 | critical | src/api/submission.ts:42 | Does not check that the exam belongs to the current examinee; by changing the ID, someone can submit another person's exam | Fixed (fa3b2c1), test added |
| 2 | minor | src/domain/timer.ts:18 | The variable name `t` does not convey its meaning | Not handled: does not affect functionality; recorded as technical debt in the Backlog |
```

The numbers must match the table; honestly record the problems that were not handled and the reasons. These numbers go into the Sprint report, and recurring problems are discussed in the Retrospective.

Then commit with the git skill (`fix(US-001): code review fixes`).
