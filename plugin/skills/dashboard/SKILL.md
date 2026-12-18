---
name: dashboard
description: Open or close the scrum dashboard (view progress, architecture diagrams, UI design, mockups, and API definitions live in the browser, and give approvals there).
argument-hint: "[open|close|status]"
disable-model-invocation: true
---

# dashboard

The dashboard is a local service provided by the npm package `@scrum/dashboard`. It reads and writes only the current project's `scrum/` directory and listens only on the loopback address (127.0.0.1).

Act according to `$ARGUMENTS` (treat no argument as open):

- **open**
  ```bash
  npx --yes @scrum/dashboard start
  ```
  The command starts the service in the background and prints the URL. If it is already running, it prints the existing URL. Tell the user the URL.
- **close**
  ```bash
  npx --yes @scrum/dashboard stop
  ```
- **status** (check whether it is running)
  ```bash
  npx --yes @scrum/dashboard status
  ```

## Notes

- The command fails when the project has not been initialized yet; tell the user to run `/scrum:init` first.
- When startup fails (for example, the npm package cannot be downloaded yet), tell the user the error as it is. Without the dashboard, all approvals can be given directly in the conversation, so development is not affected.
- Close only the dashboard you started yourself; do not terminate other processes.
