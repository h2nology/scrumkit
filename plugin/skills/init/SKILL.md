---
name: init
description: Initialize the scrumkit plugin environment (generate the scrum/ directory). Run it the first time the scrumkit plugin is used in a project.
argument-hint: "[project name]"
disable-model-invocation: true
---

# Initialization

First read `${CLAUDE_PLUGIN_ROOT}/docs/conventions.md`.

## Steps

1. Confirm the current directory is the project root. If it is not a git repository, tell the user and ask whether to run `git init` (the scrumkit plugin relies on git to manage the Story branches and the environment branches).
2. Ask the user which language they normally communicate in, unless they already said. Ask before the next step: the setup Stories, the Definition of Ready and the Definition of Done are written in it.
3. Run:
   ```bash
   scrum init --name "<project name>" --language <en|ja|zh-CN|...>
   ```
   The project name comes from the argument `$ARGUMENTS`; when there is no argument, ask the user or use the directory name. It can be run repeatedly; existing files are not overwritten.

   The plugin ships these texts in English, Japanese (`ja`) and Simplified Chinese (`zh-CN`). For any other language they are created in English: translate them now, before the user opens the dashboard. For each setup Story, translate the title and the summary (`scrum backlog update <id> title="…" summary="…"`) and the text in `scrum/backlog/stories/<id>.md`; then `definition-of-ready.md` and `definition-of-done.md` in `scrum/governance/`. Keep every checklist item as a `- [ ]` line, with the same number of items and the same meaning, and leave paths, keys and commands as they are. Run `scrum validate` at the end.
4. If this is a project that already has code, tell the user: the scrumkit plugin is currently designed for projects starting from scratch, and the upcoming Sprint 0 will organize things on the premise of the existing code (technology selection follows the current state, with ADRs written retroactively); let them decide whether to continue.
5. Commit once following the rules of the git skill (`chore: initialize the scrumkit plugin`).
6. Tell the user:
   - The `scrum/` directory has been generated; all progress and deliverables will be kept here
   - They can run `/scrumkit:dashboard` to open the dashboard, watch progress live, and give approvals
   - The Product Backlog already holds the setup Stories: the project's foundation, from the Product Goal to the first release. They decide which of them Sprint 0 does and which wait for later
   - Next, run `/scrumkit:next` to plan Sprint 0
