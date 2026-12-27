---
name: tdd
description: Develop in the TDD way (write a failing test first, then the implementation, then refactor). All business code, frontend and backend, is written this way; also use it when fixing defects and problems pointed out in reviews.
user-invocable: false
---

# TDD

First read `${CLAUDE_PLUGIN_ROOT}/docs/conventions.md`. For the test framework and the way tests are written, follow the technology selection ADRs and the tests that already exist in the project.

## The cycle

Repeat the cycle below once for each small behavior. One cycle is a matter of minutes, not hours.

### 1. Red: write a failing test first

- From the behavior to be implemented, pick the **smallest next step** and write **one** test for it.
- **Run it and see it fail with your own eyes**, and for the reason "the functionality is not implemented yet" (not a syntax error, a failed import, or a mistake in the test itself).
- When a test passes as soon as it is written: either the behavior is already implemented (the test is not needed, or confirm that it really verifies what you think it does), or the test is not testing anything. Find out which before continuing.

### 2. Green: write just enough implementation to make the test pass

- Write only the code needed to make this test pass, and no more.
- Run **all** the unit tests, and confirm that the new one passes and the old ones are not broken.

### 3. Refactor: tidy up while the tests are green

- Remove duplication, fix names, split up overly long functions, straighten out the structure. Tidy both the implementation code and the test code.
- Run the tests after every bit of tidying. Refactoring does not change behavior, so the tests should not need to change; when a test needs to change, that shows it is not refactoring.
- Skip this when there is nothing to tidy.

Then go back to 1 and do the next behavior. You can commit each time a meaningful small step is complete (the tests are green).

## Where to start and in what order

Let the Gherkin scenarios drive (a Story without Gherkin starts from its checklist; see "About the `tdd` step" in `scrumkit:implement`). The scenarios state the behavior seen from the outside; the unit tests state what each piece inside has to do to implement that behavior.

1. Read the scenarios and make a list of the behaviors to implement (normal, boundary, error).
2. Do the most central business rules first (domain logic, which does not depend on the framework or the database and is the easiest to test).
3. Then move outward: data access → API → frontend.
4. At every layer, write the test first. Cross the items off the list one by one; when a new case comes to mind along the way, add it to the list.

## Good unit tests

- **Test behavior, not implementation.** Verify results through the public interface; do not verify private methods or the internal order of calls. That way the tests do not break when you refactor.
- **The name states the behavior and the condition**: `auto_submits_when_time_is_up_and_there_are_unsubmitted_answers`. When a test fails, the name alone should tell you what is broken.
- **In the right place**: put test files where "Code structure" in `scrum/tech/architecture/architecture.md` says. When it does not say, keep them out of the business code directories (example: `tests/` mirroring `src/`), unless the language or the framework requires them next to the code.
- **Clear structure**: Arrange → Act → Assert. One test verifies one behavior.
- **Fast, independent, repeatable**: no dependence on the execution order, no dependence on state left behind by other tests, no dependence on real time or random numbers (inject the clock and the random number source as dependencies), no network access.
- **Assertions must be specific**: verify concrete values; do not merely verify "not null" or "no exception was thrown".
- **Test both boundaries and errors**: empty, zero, maximum, exactly on the boundary, wrong format, no permission, failure of a service that is depended on.
- **Use test doubles with restraint**: replace only what is truly external (the network, time, external services). Test database access against a real database as far as possible (in-memory or in a container, with its image chosen as described in "Container images" in `${CLAUDE_PLUGIN_ROOT}/docs/conventions.md`); do not mock away the SQL as well. The more you mock, the less the tests prove.

## Frontend

The frontend is likewise written test-first:

- Write component tests from the user's point of view: find elements by role, label, and text, simulate the user's operations, and verify the results the user can see. Do not verify the component's internal state or CSS class names.
- Extract logic (validation, calculation, state transitions) into functions or hooks that are independent of the UI, and test them separately.
- Test all the states: loading, empty, error, success.
- Simulate API calls at the network level (returning responses according to the OpenAPI definition); do not mock your own functions.
- Things that are purely style and layout are not guaranteed by unit tests; leave them to the UI review.

## Coverage

The Definition of Done requires **every kind of unit-test coverage the tool measures** to be at or above `coverageThreshold` in `scrum/config.json` (minimum 80%):

- Line coverage = the lines of code executed when the unit tests run ÷ all executable lines
- Branch coverage = the branches taken ÷ all branches (both sides of each `if`, every `case`)
- Function coverage = the functions or methods called ÷ all of them
- Statement coverage = the statements executed ÷ all statements
- Measured automatically by the test tool; the scope is business code (excluding test code, generated code, and configuration files); only unit tests count, E2E does not

Do TDD seriously and the coverage will be high naturally; there is no need to add tests for the sake of the number. When the coverage is insufficient, it shows that some code was not written driven by tests: look at which lines and branches were not executed and add meaningful tests for the **behavior** they correspond to; if that code is not used at all, delete it.

Coverage only shows that the code has been run, not that it has been verified correctly. So:

- You **must not** write tests without assertions to pad the number
- You **must not** add business code to the coverage exclusion list
- You **must not** lower the threshold

## When fixing a defect

First write a test that **reproduces** the defect (it fails now), then fix it and see the test pass. That way the same defect does not come back.

## When a test fails

- First find out whether the implementation is wrong or the test is wrong. You **must not** delete tests, skip tests, loosen assertions, or special-case the tests in the implementation in order to make the tests pass.
- Flaky tests: find the cause (time, order, concurrency, shared state) and fix it; do not cover it up with retries.
- When you really cannot solve it, tell the user the current state honestly.
