---
name: e2e
description: Implement the Gherkin as executable E2E tests and run them. Use when setting up the E2E environment (the setup Story `skeleton`), when wiring scenarios into tests at the start of a Story's implementation, and when running the scenarios during acceptance.
argument-hint: "[setup|implement|run] [Story ID]"
user-invocable: false
---

# E2E tests

First read `${CLAUDE_PLUGIN_ROOT}/docs/conventions.md`. The E2E tooling is the one decided in the technology selection ADR.

The feature files in `scrum/backlog/features/` are the **single copy** of the acceptance criteria: they are what the user approves, what the dashboard displays, and what the tests execute. Do not copy them anywhere else; the test tool reads this directory directly.

If the `cucumber-bdd` skill is available, refer to it when setting up and when writing step definitions.

When the product has a mobile app that is installed on a device, also read [references/mobile.md](references/mobile.md) before setting up, wiring scenarios or running: which tools fit which app framework, test builds, devices, and the situations only a mobile app has.

## Setup (in the setup Story `skeleton`)

1. Install the tools according to the ADR. They must be able to execute Gherkin directly (e.g. Cucumber + Playwright, playwright-bdd, pytest-bdd, Behave, Reqnroll; for a mobile app the tool follows from the app framework, see [references/mobile.md](references/mobile.md)).
2. Configure:
   - Location of the feature files: `scrum/backlog/features/**/*.feature`
   - Step definitions and support code go in the project's E2E directory (e.g. `e2e/steps/`, `e2e/support/`)
   - It must be possible to **run by tag** (`@US-001`), so that only one Story's scenarios can be run
   - Output **machine-readable results** (JSON or JUnit format); acceptance uses them to generate `acceptance.json`
   - Save screenshots and traces on failure
3. Test environment:
   - Two ways to run, chosen by an environment variable or option, never by guessing:
     - **Self-started stack** (the default): the tests start what they need themselves: the application, its database and other dependencies in containers or local emulators (`docker compose`, Testcontainers, LocalStack, Azurite, the cloud emulators), with test doubles for external services. This is what runs locally and in CI on every push of a Story branch (`pnpm e2e:ci` or equivalent), and it needs no cloud credentials. Choose the images as described in "Container images" in `${CLAUDE_PLUGIN_ROOT}/docs/conventions.md`.
     - **Against an environment** (`--env dev`): through the environment's public entry point, with test data that is set up and cleaned up. This is for the job after a release of an environment branch and for acceptance (each Story's, and the Sprint's final one) on the development branch's environment; never against production.
   - Make the self-started stack as close to the cloud as the emulators allow (the same database engine and version, the same queues and storage APIs), and list in the README what differs from the cloud and is therefore only covered by the acceptance on the dev environment.
   - **Every scenario starts from clean, known data**, and scenarios do not affect each other. Prepare data through the API or by writing to the database directly, not by clicking through the UI.
   - Use test doubles for external services (email, payment). Time-related scenarios ("the exam time ends") need a way to control time; you cannot really wait 60 minutes.
4. Write one minimal scenario (e.g. the health check page opens) to prove the whole chain works; it must run successfully on the self-started stack both locally and in CI, and, once the dev environment exists, against it.
5. Write how to run the tests into the README (run everything, run by Story).

## Wiring scenarios into tests (at the start of a Story's implementation)

1. Read this Story's feature file and run only it (`@<Story ID>`). Steps that have no step definition yet are reported as undefined.
2. Write the step definitions:
   - **First look for steps that can be reused.** The same meaning uses the same step definition across the whole project; do not write a separate set for each Story.
   - Keep step definitions thin: delegate the operations to "page objects" or to helper functions named after the business (`examPage.submit()`); do not write selectors and waiting logic in the steps.
   - `Given` prepares state: put the system into the required state directly through the API or the database; do not click your way there step by step through the UI.
   - `When` is the action the scenario verifies: do it through the real UI (or the real API).
   - `Then` verifies the result the user can observe: what the page shows, what the API returns, and when needed what is in the database. **Every Then must have a real assertion.**
   - Locate elements by what the user can see (role, label, text) or by dedicated test attributes, not by fragile CSS selectors.
   - Wait by "waiting until a condition holds", not with a fixed sleep.
3. Run it and confirm the scenarios **fail**, and that they fail because the functionality is not implemented yet (not because of undefined steps, not because of an error in the test itself). Then hand over to `scrumkit:tdd` for the implementation.
4. Run again when the implementation is finished, until all of this Story's scenarios pass; then run all scenarios and confirm earlier Stories are not broken.

**Do not modify feature files to accommodate the implementation.** The feature files are acceptance criteria the user has approved. When you find a problem in how a scenario is written (ambiguous, contradictory, impossible to verify), tell the user and modify it only after getting approval. Adjustments that only change the wording so a step can be reused, without changing the meaning, are allowed, but must be stated in the report.

## Run (during acceptance)

1. Confirm the thing under test is the version being accepted: the Story's merge commit on the development branch when accepting one Story; the latest commit of the development branch in the final acceptance; in both cases as released to its environment (check the version it reports). For a mobile app, also confirm that the installed test build was built from that commit and points at that environment.
2. Run the scenarios of every Story in this Sprint, plus all earlier scenarios (regression).
3. Read the result file and sort out passed, failed, and skipped by Story and scenario.
   - **Neither skipped nor undefined counts as passed.**
   - Failed scenarios: record the failed step and the error message, look at the screenshots and traces, and decide whether it is a defect in the functionality, a problem in the test, or a problem in the environment.
   - For flaky scenarios, find the cause; do not rely on re-running until they pass.
4. Hand the results over to acceptance (`scrumkit:acceptance`) as they are.

## What you must not do

- Do not mark failed scenarios as skipped, add an ignore tag to them, or exclude them from the run.
- Do not write empty step definitions, or a Then without an assertion.
- Do not let the tests bypass the real functionality (for example, changing the database directly to get the result the Then expects).
