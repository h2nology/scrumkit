# Scrum plugin for Claude Code

A Claude Code plugin for building enterprise-grade applications the Scrum way: Sprint 0, Backlog Refinement and the Sprint cycle (Planning, implementation, review, acceptance, Retrospective). The whole process is visualized in a local dashboard, where the user also approves mockups, designs and cloud changes.

The requirements are defined in [requirements.md](requirements.md) (Chinese).

## Layout

```
.claude-plugin/marketplace.json   # this repository is itself a marketplace
plugin/                           # the plugin
├── .claude-plugin/plugin.json
├── skills/                       # process skills, functional skills and commands
├── agents/                       # constitution-checker (LLM check of the constitution)
├── hooks/hooks.json              # cloud safety gate, secret scan, constitution check, progress reminder
├── bin/scrum                     # state management CLI (available in Bash while the plugin is enabled)
├── scripts/                      # implementation of the CLI and the hooks (zero-dependency Node.js)
├── schemas/                      # schemas of the JSON files in scrum/
├── templates/                    # defaults for the Definition of Ready / Done
├── docs/conventions.md           # conventions shared by every skill
└── tests/
packages/dashboard/               # the dashboard (React + shadcn/ui, npm package @scrum/dashboard)
```

The plugin is written in English. It talks to the user, and writes project documents, in the language configured per project. The dashboard UI supports Simplified Chinese, Japanese and English.

## Try it

Requires Node.js 20 or later.

```bash
# load for this session only
claude --plugin-dir /path/to/this-repo/plugin

# or install it as a marketplace
claude plugin marketplace add /path/to/this-repo
claude plugin install scrum@scrum-plugin
```

Then, in the project you want to develop:

```
/scrum:init          initialize (creates the scrum/ directory)
/scrum:dashboard     open the dashboard
/scrum:next          continue with the next step (Sprint 0 → Backlog Refinement → Sprint cycle)
/scrum:status        show the progress
/scrum:commit        generate a commit message and commit
```

## Development

```bash
npm test                          # tests of the plugin's CLI and hooks
claude plugin validate ./plugin   # validate the plugin structure
```

See [packages/dashboard/README.md](packages/dashboard/README.md) for the dashboard.
