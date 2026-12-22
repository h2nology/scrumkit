# E2E tests for a mobile app

Read this when the product has a mobile app that is installed on a device (React Native, Flutter, native iOS or Android, or a web app in a native shell). It adds mobile rules to [SKILL.md](../SKILL.md); everything there still applies. A website opened in a phone's browser is not a mobile app: test it with the web tool and a mobile viewport.

## The tool follows the technology stack

There is no fixed tool. It follows from the app framework the user chose, and is decided with the user in the technology selection ADR. When the ADR already names one, use it. When it does not, propose the candidates for the chosen stack, let the user decide, and record it in the ADR before installing anything.

| App framework | Candidates | Notes |
| --- | --- | --- |
| React Native | Cucumber.js + WebdriverIO + Appium; [Quiesco](https://quiesco.dev/) with `@quiesco/cucumber` | Appium drives the installed app from outside, on simulators, emulators and real devices. Quiesco waits until the app is idle, which reduces flakiness, and comes with its Cucumber.js integration; it needs React Native 0.83 or later with the New Architecture (Expo SDK 55 or later) and an agent in the app that is left out of builds without its flag. It is still a 0.x version, and its documentation names only the simulator for iOS: when real iOS devices are required, confirm that first. Do not propose Detox: its releases lag behind current React Native and Expo versions |
| Flutter | Appium with a Flutter driver, run from a Cucumber implementation; `bdd_widget_test`, which generates Dart tests from feature files | With generated tests, the native parts (permission dialogs, notifications) need an additional tool: prove one such scenario before deciding |
| Native Android | cucumber-android + Espresso or Compose testing; Appium + Cucumber | The first runs inside the app's test process, and its steps are for Android only |
| Native iOS | A Gherkin library for XCTest (e.g. CucumberSwift) + XCUITest; Appium + Cucumber | The first keeps the tests in Swift, and its steps are for iOS only |
| Web app in a native shell (Capacitor and similar) | Appium + Cucumber, switching between the web view and native contexts | The web tool alone does not cover the native shell |

These are candidates, not a ranking. Check in the official information that the one chosen is still maintained and supports the framework and OS versions of the project. Then check:

- **It executes the feature files in `scrum/backlog/features/`.** A tool with its own scenario format (e.g. Maestro's YAML flows) would create a second copy of the acceptance criteria, so it cannot be the acceptance tool. A tool that generates tests from the feature files is fine when the generated files are never edited by hand and are regenerated on every run.
- It runs by tag, writes machine-readable results, and saves screenshots on failure.
- It covers every platform in the Product Goal. With one tool per platform, both run the same feature files, each with its own step definitions.
- It runs on the real devices or the device cloud the project plans to use.

## Setup

1. **The app under test is a test build**: as close to the release build as the tool allows, installed on the device, never a development client that loads its code from a local server. The backend address, the test doubles and the test hooks are build settings of the test build; the release build does not contain the hooks.
2. **The two ways to run** apply to the backend; the app is a build that points at it:
   - Self-started stack: the backend runs in containers, the app on a simulator or emulator. From the Android Emulator the host machine is `10.0.2.2`, not `localhost`; the iOS Simulator uses the host's `localhost`.
   - Against an environment (`--env dev`): a build that points at that environment.
3. **Devices**: list in the README the device and OS version of every run. At least the minimum and the latest OS version of the Product Goal on each platform, and a small and a large screen, spread over the runs instead of every combination on every run. Pin the simulator and emulator images so a run is reproducible.
4. iOS builds and simulators need macOS. When a platform cannot run on the current machine or in CI, say so and agree with the user on where it runs; do not drop it silently.
5. **Real devices**: agree with the user whether a small set (`@smoke`) also runs on real devices, their own or a device cloud. Uploading the app to a device cloud sends it to an external service: get the user's agreement first, and use only test data.
6. The minimal scenario of the setup is "the app starts and shows data from the backend's health check", on each platform.

## Wiring scenarios into tests

- **Start clean**: every scenario starts with the app's data cleared (on iOS also the Keychain, which survives a reinstall) and the permissions in a known state.
- `Given` prepares data through the API. Reach a signed-in state or a deep page with a launch argument or a deep link of the test build, except in the scenarios that verify sign-in or navigation themselves.
- Locate elements by accessibility identifier (`testID`, `accessibilityIdentifier`, `resource-id`) or by the label the user hears or sees. No XPath by position, no screen coordinates.
- One step definition per meaning, for both platforms; put platform differences (the back button, date pickers, system dialogs) into the screen objects.
- A scenario that exists on one platform only is tagged `@ios` or `@android`. A new tag on an approved feature file is stated in the report. Without a tag, the scenario must pass on **every** platform.

### Situations only a mobile app has

When a Story involves one of these, check that its Gherkin covers it. When it does not, tell the user and propose the scenario; do not add it without approval.

- A permission is granted, denied, or revoked later in the settings
- The network is lost, slow, or comes back
- The app goes to the background and returns, or the OS ends it in the middle of an operation
- The app is opened from a push notification or a deep link, when it is running and when it is not
- The app is updated from the previous version and its local data is kept
- An older app version talks to the newer backend

Biometrics, the camera, push delivery and in-app purchases are only partly available on simulators: use the simulator's functions or a test double, and list in the README what remains to be checked by hand on a real device.

## Run

- Results are kept per platform. **A scenario passes only when it passed on every platform it applies to**; a platform that did not run is "not run", not passed.
- Record with the results: the app's version, build number and commit, and each device with its OS version.
- An app that crashes fails the scenario, even when a retry passes: collect the crash log and the device log.
