---
name: tech-selection
description: Decide the technology stack (languages, frameworks, libraries, cloud services, databases, authentication platform, static analysis, formatting, test tools, and so on), writing one ADR for each decision. Use when building the technical foundation in Sprint 0; also use later when introducing a new technology or replacing one.
user-invocable: false
---

# Technology selection

First read `${CLAUDE_PLUGIN_ROOT}/docs/conventions.md`, as well as `scrum/product/goal.md` and `scrum/product/nfr.md` (especially "Impact on the architecture").

## Principles

- **Start from the requirements.** For every choice, you must be able to say which part of the Product Goal or which non-functional requirement it satisfies.
- **Ask about constraints and the team first.** Whether the user or their company has mandated or prohibited technologies, and existing cloud contracts; and what the team already knows: languages, frameworks, cloud and tools, and how deeply. Where there are constraints, the constraints take precedence. The team's experience is what "team stack fit" is scored against.
- **Choose mainstream options with long-term support.** Enterprise applications have to be maintained for many years: look at whether it is still actively maintained, whether there is an LTS, the community and documentation, whether the license allows commercial use, and whether there are known critical vulnerabilities.
- **Confirm that the information is current.** Versions, support periods, and prices change. When you can look things up online, check the official information and do not rely on memory alone; mark what you cannot find as "unconfirmed".
- **The whole must fit together.** The choices must work well with each other (example: having chosen a cloud, give priority to its managed services and to the IaC it supports well).
- **Do not over-engineer.** Satisfying the non-functional requirements is enough; do not introduce complex things for "possibly in the future".

## Items to decide

Decide in order of dependency; the earlier ones constrain the later ones:

1. Cloud service (which provider, which region; or no cloud)
2. Overall shape (examples: SPA + API, server-side rendering, whether asynchronous processing or batch processing is needed)
3. Backend: language and version, framework, main libraries (validation, ORM or data access, logging)
4. Frontend (when there are pages): language, framework, state management, UI component library, internationalization library
5. Database: kind and product (RDB / NoSQL / cache / search / file storage); leave the concrete design to `scrumkit:db-design`
6. User authentication platform (implement it yourself or use a managed service)
7. Runtime environment (containers, serverless, virtual machines) and the IaC tool
8. Code quality: static analysis, formatting, type checking
9. Testing: the unit test framework and coverage tool, the E2E test tool (it must be able to execute Gherkin feature files; for a mobile app installed on a device, take the candidates for the chosen app framework and the checks from `${CLAUDE_PLUGIN_ROOT}/skills/e2e/references/mobile.md`), and a load test tool when needed
10. Package management and build tools
11. Monitoring and logging tools

Skip the parts the project does not have. Small decisions that are bound to each other can be combined into one ADR (example: static analysis and formatting).

## Selection criteria

Every candidate is scored against the same criteria, so that the decision can be traced back to the comparison. Before the first decision, write `scrum/tech/adr/selection-criteria.md` and request approval for it (type `adr`, the artifact is that file); every ADR uses it.

### Criteria

| ID | Criterion | What is scored |
| --- | --- | --- |
| C1 | Project fit | How well it satisfies the Product Goal and the non-functional requirements. Cite the NFR IDs. |
| C2 | Team stack fit | How close it is to what the team already knows (languages, frameworks, cloud, tools); the learning cost. |
| C3 | Scalability | Whether it handles the growth in users, data and load the NFRs expect, without redesign. |
| C4 | Maintainability | Maturity, long-term support (LTS, release cadence), community and documentation, the cost of upgrades. |
| C5 | Cost | The initial cost (building, licenses, training) and the running cost (usage fees, operations work). |
| C6 | Security | Its security track record and how fast vulnerabilities are fixed, what it provides for the security NFRs, the license. |
| C7 | Fit with the other choices | How well it works with the technologies already decided (example: managed services of the chosen cloud). |

### Scale

| Score | Meaning |
| --- | --- |
| 5 | Fully meets the criterion; a clear strength. |
| 4 | Meets it, with minor gaps. |
| 3 | Acceptable; the gaps can be worked around at a known cost. |
| 2 | Weak; the gaps need significant extra work or accepted risk. |
| 1 | Does not meet it; a serious problem for this project. |

### Weights

Weights are set per project, in percent, totalling 100. Derive them from the Product Goal, the NFRs and the constraints (examples: a small team new to the cloud weighs C2 higher; a system holding personal data weighs C6 higher), and write the reason for each weight. Propose them to the user with the reasoning; do not ask them to come up with numbers.

`selection-criteria.md` holds: what the team knows (from the questions above), the constraints, the criteria with this project's weights and the reason for each, and the scale. When the team or the priorities change, update it through a new approval; ADRs already accepted are not rescored.

## How to make each decision

1. Exclude candidates that break a hard constraint (mandated or prohibited technologies) before scoring, and say so in the ADR.
2. List 2 to 4 genuinely viable candidates.
3. Score every candidate on every criterion, with one sentence of reasoning per score, grounded in this project (cite NFR IDs, the team's experience, the other ADRs). Use the weights from `selection-criteria.md`. A criterion that does not matter for this decision may get weight 0 here; one that matters more may be raised. Either way, state the adjusted weights and why in the ADR, and keep the total at 100.
4. Compute the weighted total: the sum of weight × score, divided by 100 (it stays on the 1 to 5 scale; round to two decimals).
5. Recommend the candidate the scores support. If you recommend one that does not have the highest total (a hard constraint, the user's own choice, a single score of 1 that rules a candidate out), say why. Explain it to the user, and state clearly **what is given up** by choosing it.
6. Write it as an ADR and request approval.

## ADR format

File: `scrum/tech/adr/ADR-<four-digit number>-<short English name>.md`, with the number continuing from the existing ones.

```markdown
# ADR-0003: Use PostgreSQL for the database

- Status: Proposed | Accepted | Deprecated | Superseded by ADR-xxxx
- Date: 2026-01-15

## Context

What the problem to be solved is, and which related requirements and constraints there are (cite the NFR IDs).

## Decision

What was chosen, which version, and how it is used.

## Options considered

Excluded before scoring: (candidates that break a hard constraint, and which constraint; or "none")

Weights: as in selection-criteria.md. (Or: the adjusted weights for this decision and why.)

| Criterion (weight) | PostgreSQL | MySQL | DynamoDB |
| --- | --- | --- | --- |
| C1 Project fit (30) | 5: transactions and joins cover the grading queries (NFR-P-002) | 4: … | 2: … |
| C2 Team stack fit (20) | 4: … | 4: … | 2: … |
| C3 Scalability (10) | … | … | … |
| C4 Maintainability (15) | … | … | … |
| C5 Cost (10) | … | … | … |
| C6 Security (10) | … | … | … |
| C7 Fit with the other choices (5) | … | … | … |
| **Weighted total** | **4.35** | **3.90** | **2.75** |

Notes on each option that the matrix does not capture (optional):

- PostgreSQL: …

## Rationale

How the conclusion follows from the scores: which criteria decided it, and how large the differences were. Which requirements it corresponds to. If the choice is not the highest total, why.

## What is given up

What is lost by choosing it, what limitations have to be accepted, and what risks it brings and how to handle them.
```

- Write for the people who take over later: when someone asks a year from now "why didn't we use X back then", the answer should be here.
- "What is given up" cannot be left empty. A choice without a cost does not exist.
- Once an ADR is accepted, its content is no longer changed. To change a decision, write a new ADR and change the old one's status to "Superseded by ADR-xxxx".

## Approval

Request approval for every technology selection ADR (type `adr`, the artifact is that ADR). After the user approves, change the status to "Accepted".

You can show the user several related ADRs at once, but they must be able to give their decision on each one separately. For rejected ones, redo the comparison according to the reason.

ADRs written by `scrumkit:architecture` and `scrumkit:cicd` need no approval request: their choices are confirmed with the AskUserQuestion tool (see "Choices confirmed in the conversation" in the conventions) and they are "Accepted" from the start. A new technology that comes up there is still a technology selection.

After all are approved, list all the ADRs (number, title, status) in `scrum/tech/adr/README.md`.
