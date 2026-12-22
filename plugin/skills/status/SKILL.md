---
name: status
description: Show the current progress of the scrum project - the current phase, the status of the Sprint and its Stories, the items waiting for approval, and the next step.
disable-model-invocation: true
---

# Show progress

Current progress:

```!
scrum status 2>&1 || echo "(the scrum command failed)"
```

Organize the content above and tell the user:

- Which phase and which step the project is in now
- If there are items waiting for approval, explain one by one what is to be approved
- What the next step is, and that running `/scrumkit:next` continues

Do not modify any state. When the output shows that the project is not yet initialized, tell the user to run `/scrumkit:init` first.
