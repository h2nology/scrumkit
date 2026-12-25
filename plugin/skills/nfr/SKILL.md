---
name: nfr
description: Determine the non-functional requirements (NFR) - availability, performance and scalability, operations, security, regulations and standards. The second step of Sprint 0.
user-invocable: false
---

# Determine the non-functional requirements

First read `${CLAUDE_PLUGIN_ROOT}/docs/conventions.md`, as well as `scrum/product/goal.md` and `scrum/product/personas.md`.

The non-functional requirements determine the architecture and the cost. Set them too low and the system will not hold up; set them too high and money is wasted. So every item must have a rationale and must be verifiable.

## How to ask

- First give a set of recommended values based on the Product Goal, then let the user modify them.
- Ask about business facts, and convert them into technical metrics yourself. Example: do not just ask "What is the RTO?"; ask "If the system goes down, what is the longest it can take before it must be restored? What happens if it goes down in the middle of an exam?"
- For items the user cannot answer, write down your recommended value and its rationale, and mark it "assumption, to be confirmed".
- State the cost of every item: the higher the target, the more complex the architecture and the higher the cost. Let the user decide knowing the cost.

## Items to determine

In Sprint 0, record these tasks as you start and finish each (`scrum sprint0 nfr <task> in_progress|done`): `availability`, `performance`, `operations`, `security`, `regulations`, one per category below. A category is done when its values are settled with the user.

### Availability
- Availability rate (SLA): for example, 99.9% (at most about 43 minutes of downtime per month) or 99.99% (about 4 minutes)
- Service hours: 24 hours, or business hours only; whether planned maintenance downtime is allowed
- Redundancy: single availability zone, multiple availability zones, multiple regions
- Failure recovery targets: RTO (how long until recovery), RPO (the maximum period of data that may be lost)
- Disaster recovery: whether off-site disaster recovery is needed, and how often to run drills

### Performance and scalability
- User scale: number of registered users, number of concurrent online users, and the forecast for one year and three years from now
- Peak scenarios: when it is busiest, and how many times the normal load (example: all examinees log in at once in the minute the exam starts)
- Response time: targets for the main operations (example: 95% of page displays within 1 second, 99% of answer submissions within 2 seconds)
- Data volume: the number of records of the main data and the growth rate, and how long it must be retained
- Scaling: automatic or manual; the capacity ceiling

### Operations and maintenance
- Monitoring: what to monitor, who is notified when something goes wrong, and how fast the response must be
- Logs: what is recorded, how long it is retained, who can view it; whether audit logs are needed (who did what and when)
- Backup: frequency, retention period, restore drills
- Release method: whether zero-downtime releases are mandatory; release frequency; whether a means of rollback is needed
- Operations structure: who operates the system, and whether there is an on-call rotation

### Security
- Authentication: login method (password, SSO, multi-factor), password rules, session lifetime
- Authorization: roles and what each can do, and whether isolation by organization or by data is needed
- Data protection: whether data is encrypted in transit and at rest, and how secrets are managed
- Personal information: which personal information is collected, which jurisdiction's personal information protection law applies (examples: Japan's Act on the Protection of Personal Information, GDPR, China's Personal Information Protection Law), which country the data must be stored in, the retention period, and the deletion method
- Other: whether vulnerability assessment, WAF, or DDoS protection is needed; whether there are threats specific to this business (examples: cheating on exams, leaking of exam questions)

### Regulations and standards
- Laws that must be complied with
- Industry standards (examples: ISMS, PCI DSS, the accessibility standards WCAG / JIS X 8341-3)
- The client company's rules (security baseline, development standards, which clouds and regions may be used)

## Output

Write to `scrum/product/nfr.md`. Follow the five categories above, with a table for the items in each:

| ID | Item | Target | Rationale | How to verify | Status |
| --- | --- | --- | --- | --- | --- |
| NFR-PERF-01 | Response time for submitting answers | 99% within 2 seconds (peak of 3000 concurrent users) | Submissions are most concentrated in the last minute before the exam ends | Load test | Confirmed |

- The target must be measurable. "Must be fast" and "must be secure" do not count.
- In "How to verify", state clearly which method confirms that the target has been met (load test, failure drill, vulnerability assessment, review).
- The IDs will later be referenced by Stories (`scrum backlog update <id> nfr=NFR-PERF-01`).
- Add a final section, "Impact on the architecture": list which targets significantly affect the architecture and the cost (examples: 99.99% requires multiple availability zones; the data must stay inside Japan, so only the Tokyo and Osaka regions can be used). This is the input to the next step, technology selection.

## Approval

Request approval (type `nfr`, the artifact is `nfr.md`). In the summary, list the three or four items that affect cost and architecture the most, and which items are still "assumption, to be confirmed".
