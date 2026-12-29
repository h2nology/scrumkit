---
name: config
description: Show or change the project's settings - the working language, the unit-test coverage threshold, the environment branches, how changes are promoted, and whether CLAUDE.md is used. Use when the user asks to see or change one of these settings.
argument-hint: "[key=value ...]"
---

# Project settings

First read `${CLAUDE_PLUGIN_ROOT}/docs/conventions.md`. If the project is not initialized (`scrum/config.json` does not exist), tell the user to run `/scrumkit:init` first and stop.

The settings are in `scrum/config.json`. Read and change them only with the `scrum config` command; do not edit the file.

## Show

When `$ARGUMENTS` is empty and the user has not said what to change, run `scrum config get` and `scrum config branches`, and tell the user each setting in the table below, its current value, and how to change it (`/scrumkit:config <key>=<value>`). Do not change anything.

## Change

The user can write `key=value` or describe the change in their own words ("raise the coverage threshold to 85%"); map it to a key:

| Key | Value | Meaning |
| --- | --- | --- |
| `language` | `en`, `ja`, `zh-CN`, ... | The language you talk with the user in and write the documents under `scrum/` in |
| `coverageThreshold` | 80 to 100 | The threshold for every kind of unit-test coverage; it cannot go below 80 |
| `branches` | `<branch>:<environment>,...` | The environment branches, development first, production last |
| `promotion` | `pull-request` or `merge` | How a change moves to the next environment branch |
| `useClaudeMd` | `true` or `false` | Whether you may write to CLAUDE.md |
| `projectName` | text | The project's name |

`hasUi`, `usesCloud` and `uiLibrary` record decisions made in Sprint 0. When the user wants to change one of them, go through what the setup Story that decided it says (`tech-selection` or `ui-theme` in `scrumkit:setup-story`) instead of only changing the value.

1. Before changing `branches`, or lowering `coverageThreshold`, tell the user the current value, the new value and what it affects (step 3), and change it only after they confirm. The other changes need no extra confirmation when the user asked for them.
2. Run `scrum config set <key>=<value>`. When the command rejects the value, tell the user the reason as it is; do not work around it.
3. Bring what depends on the setting in line:
   - `coverageThreshold`: the threshold in the test tool's configuration and in the CI gate, when they hold the number themselves.
   - `branches`: the CI/CD design and pipelines, the branch protection and `scrum/tech/environments.json` have to match (`scrumkit:cicd`). The command does not create, rename or delete any git branch; do that only with the user's agreement, following the git skill.
   - `language`: use the new language from this reply on. Do not translate the existing documents unless the user asks.
4. Commit the change with the git skill (`chore(config): <what changed>`).
5. Tell the user the old value, the new value, and what else was changed.
