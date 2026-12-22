---
name: dashboard
description: Open or close the scrum dashboard (view progress, architecture diagrams, UI design, mockups, and API definitions live in the browser, and give approvals there).
argument-hint: "[open|close|status]"
disable-model-invocation: true
---

# dashboard

The dashboard is a local service provided by the npm package `@scrumkit/dashboard`. It is installed in the project as a dev dependency, so the project's `package.json` and lockfile fix its version. It reads and writes only the current project's `scrum/` directory and listens only on the loopback address (127.0.0.1).

Run every command below in the project root (the directory that contains `scrum/`). If `scrum/config.json` does not exist, stop and tell the user to run `/scrumkit:init` first; do not install anything.

Act according to `$ARGUMENTS` (treat no argument as open):

- **open**
  1. If the root `package.json` does not list `@scrumkit/dashboard`, install it as described in "Install". If it is listed but `node_modules/.bin/scrum-dashboard` is missing, run the package manager's plain install (for example `npm install`).
  2. Start it:
     ```bash
     node_modules/.bin/scrum-dashboard start
     ```
  The command starts the service in the background and prints the URL. If it is already running, it prints the existing URL. Tell the user the URL.
- **close**
  ```bash
  node_modules/.bin/scrum-dashboard stop
  ```
- **status** (check whether it is running)
  ```bash
  node_modules/.bin/scrum-dashboard status
  ```

Call the binary by this path, not through `npx`: npx falls back to a globally installed copy when the project has none. For close and status, do not install the package when it is missing: report that the dashboard is not installed. In a Yarn Plug'n'Play project there is no `node_modules`; use `yarn scrum-dashboard <command>` instead.

## Install

1. If the root has no `package.json`, create one containing only `{ "private": true }`.
2. Make sure the root `.gitignore` contains `node_modules/`.
3. Install with the package manager the project already uses (the `packageManager` field, otherwise the lockfile, otherwise npm):

   | Package manager | Command |
   |---|---|
   | npm | `npm install --save-dev @scrumkit/dashboard` |
   | pnpm | `pnpm add -D @scrumkit/dashboard` (add `-w` when the root has `pnpm-workspace.yaml`) |
   | Yarn | `yarn add -D @scrumkit/dashboard` (Yarn 1 needs `-W` in a workspace root) |
   | Bun | `bun add -d @scrumkit/dashboard` |

4. Tell the user which files changed. `package.json`, the lockfile and `.gitignore` are committed with the project's normal commit flow; do not commit them here.

## Notes

- When installation or startup fails (for example, the npm package cannot be downloaded yet), tell the user the error as it is. Without the dashboard, all approvals can be given directly in the conversation, so development is not affected.
- Close only the dashboard you started yourself; do not terminate other processes.
