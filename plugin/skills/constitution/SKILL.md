---
name: constitution
description: Create and change the constitution (rules the project must follow), decide whether each rule gets a script check or an LLM check, and generate the check scripts for script-checked rules. Use in the constitution step of Sprint 0, when rules are to be added after a Retrospective, and when the user says "from now on always..." or "never...".
argument-hint: "[rule to add or change]"
---

# Constitution

First read `${CLAUDE_PLUGIN_ROOT}/docs/conventions.md`.

The constitution is the set of rules in this project that **must be followed and are not negotiable**. Hooks check it automatically during development:

- **Script check** (`check: script`): for rules that can be written as a script or a lint rule. The hook runs the script immediately after every change made with Write or Edit and gives feedback to the Agent right away on a violation. Files changed any other way (a shell command, a formatter, `git mv`) are checked before the Agent finishes.
- **LLM check** (`check: llm`): for rules that cannot be written as a script and require understanding the code to judge. Before the Agent finishes, the hook collects the changed files, however they were written and whether or not they are committed (it compares the branch with git), and requires starting `scrumkit:constitution-checker` to judge them; the Agent cannot finish until it passes.

## What kind of rule belongs in the constitution

- It is a **rule**, not a wish: you can clearly decide "violated" or "not violated". "Code must be well written" does not qualify; "Business rules may only be written in `src/domain/`" does.
- It is **specific to this project and necessary**: it comes from regulations, customer requirements, architectural decisions, or lessons learned the hard way. What static analysis and formatters already handle (indentation, naming style) does not need to be written here.
- **Keep the number small.** Every rule is checked on every change. Once there are more than about ten, review with the user which ones can be merged or removed.

Common sources: non-functional requirements ("personal information must not be written to logs"), architecture ("the presentation layer must not access the database directly"), security ("SQL must use parameterized queries"), customer requirements ("libraries under such-and-such license must not be used"), the Retrospective (the same kind of problem keeps recurring).

## Adding a rule

1. Get the rule clear with the user: what the rule is, why it is needed, and which files it applies to. Ask about anything vague and write it as one unambiguous sentence.
2. Decide how it is checked. **Use a script whenever a script can do it** (faster, more deterministic):
   - Can be decided by "does the file contain a certain construct", "may one directory import another directory", "does the file name or location follow the convention" → script
   - Requires understanding the meaning to decide ("have business rules leaked into another layer", "does the error message leak internal information") → LLM
   - When one rule has both kinds, split it into two rules.
3. For a script-checked rule: write the check script and put it in `scrum/governance/checks/`.
   - How it is invoked: `sh <script> <relative path of the changed file>` (`.mjs` / `.js` scripts are run with node); the current directory is the project root
   - No violation: exit with 0. Violation: exit with non-zero and print **which line, what was violated, and how to fix it**
   - Check only the one file passed in, and finish within a few seconds; do not depend on tools that are not installed yet
   - After writing it, **actually test it**: prepare one file that violates the rule and one that does not, and confirm the script's exit code and output are both right. A script with many false positives is worse than no script; when in doubt, make it an LLM check instead.

   ```sh
   #!/bin/sh
   # R-001: console.log must not be used in business code; logs must go through the logger
   if grep -n "console\.log" "$1"; then
     echo "console.log must not be used. Use logger.info / logger.debug from src/lib/logger instead"
     exit 1
   fi
   ```
4. Register it:
   ```bash
   scrum constitution add --title "No console.log" \
     --rule "console.log must not be used in business code; logs must go through src/lib/logger" \
     --rationale "console.log output does not reach the logging system and may print personal information" \
     --check script --script checks/no-console-log.sh --applies-to "src/**/*.ts,src/**/*.tsx"

   scrum constitution add --title "Business rules live in the domain layer" \
     --rule "Business rules (calculations, decisions, state changes) may only be written in src/domain/; the interface layer and the data access layer must not contain any" \
     --rationale "The layered architecture of ADR-0005" \
     --check llm --applies-to "src/**/*.ts"
   ```
   - `--applies-to` is a comma-separated list of globs; write it as narrowly as possible so that unrelated changes do not trigger the check. Test code should usually be excluded.
   - For an LLM-checked rule, write `--rule` so that a checker who has not seen this conversation can still judge it: define every term you use, and preferably include an example of a violation.
5. If existing code violates the new rule, tell the user how many places there are, and let them decide whether to fix them right away or add an item to the Backlog.

## Changing and deleting

- Change: `scrum constitution remove <id>` and then `add` again (the ID will change). Update the script along with it and test it again.
- Delete: `scrum constitution remove <id>`, and delete the corresponding script file too.
- View: `scrum constitution list`.

## Approval

Adding, changing, and deleting constitution rules all require user approval (type `constitution`; the artifact is `scrum/governance/constitution.json`; in the summary, list each rule changed this time and how it is checked).

**Do not change or delete a rule to make a check pass, and do not loosen a check script.** When a rule really is unreasonable, explain it to the user and let them decide.

## When a check stops you

- Script check: the hook states which rule was violated and where. Change the code to follow the rule.
- LLM check: the hook requires the check before you finish. Use the Agent tool to start `scrumkit:constitution-checker`; it reports the violations. After correcting them, check once more, and when everything passes run `scrum constitution checked`. **Run this command only after the checker reports a pass**; do not run it on your own judgment that "it should be fine".
- When you believe it is a false positive: do not bypass it. Tell the user the rule and the actual situation, and let them decide whether to change the rule or change the code.
