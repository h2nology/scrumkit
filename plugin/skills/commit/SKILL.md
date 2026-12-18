---
name: commit
description: Generate a commit message and commit the current changes.
argument-hint: "[additional notes]"
disable-model-invocation: true
---

# commit

Commit according to the rules of the git skill. First read the "commit" section of `${CLAUDE_PLUGIN_ROOT}/skills/git/SKILL.md`, then:

1. Look at the changes with `git status --short` and `git diff` (both staged and unstaged). If there are no changes, tell the user and stop.
2. Check for anything that should not be committed (secrets, `.env`, build output, `scrum/.local/`). If there is any, tell the user first and do not commit it.
3. If the changes mix several unrelated things, split them into several commits by topic.
4. Write the commit message in the git skill's format and commit. If the user gave additional notes (`$ARGUMENTS`), reflect them in the message.
5. Tell the user the result of the commit (hash and subject). Do not push unless the user asks.

When the commit is rejected by the secret-scanning hook, move the secret out as instructed and commit again; do not bypass it.
