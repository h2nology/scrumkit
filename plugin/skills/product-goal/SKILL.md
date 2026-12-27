---
name: product-goal
description: Determine the Product Goal - build the initial Product Backlog through personas, core scenarios, and Story Mapping, and determine the platform goals and multi-language support. The first step of Sprint 0; can also be used later when adding new items to the Backlog.
---

# Determine the Product Goal

First read `${CLAUDE_PLUGIN_ROOT}/docs/conventions.md`.

## Before you start

Ask the user to describe in their own words what system they want to build, who it is for, and what problem it solves. If the user has existing material (requirements documents, screenshots of the existing system, competing products), ask them to provide it. Then proceed in the order below. At every step, present your draft first and then let the user modify it; do not make them think it up from scratch.

In Sprint 0, record these tasks as you start and finish each (`scrum sprint0 product-goal <task> in_progress|done`): `personas` (1-1), `scenarios` (1-2), `story-map` (1-3), `backlog` (1-4), `platforms` (2), `languages` (3). Outside Sprint 0, record none.

## 1. Business goals → initial Product Backlog

### 1-1. Personas

Identify everyone who uses the system. For each persona, state clearly: who they are, what they want to achieve with the system, and what characterizes them (frequency of use, proficiency, devices used).

Example (online exam system): examinee, exam author, administrator.

Do not miss personas who do not operate the UI directly but still influence the requirements (for example, auditors, or external systems that integrate with it).

Write to `scrum/product/personas.md`.

### 1-2. Core scenarios

For each persona, list the main things they need to get done with the system. Each scenario is one thing with a beginning and an end, named as "verb + object".

Example: examinee - "Take an exam", "View results"; exam author - "Create an exam paper", "Grade subjective questions"; administrator - "Manage the examinee list".

### 1-3. Story Mapping

Organize the core scenarios into a Story Map:

- Horizontal (activities → steps): arranged in the order the user actually uses the system. An activity is a core scenario; a step is one step within the scenario.
  Example: "Take an exam" → Log in → Confirm the exam information → Answer questions → Submit the exam
- Vertical (stories): break each step down into concrete items, with the more important ones higher up.
  Example: under "Submit the exam": submit manually, auto-submit when time is up, submit automatically on recovery after a network disconnection
- MVP line: from each column, pick the items "without which the whole flow cannot be completed". These are the MVP (`release=mvp`); the rest are for later (`release=later`). The MVP must be able to run the most important flow from beginning to end once. It is better to make every step simple than to make one step very complete while another step is missing.

Go through it together with the user: walk the flow horizontally to see whether any step is missing, then check whether the MVP line is drawn in the right place.

### 1-4. Initial Product Backlog

1. Add every item on the Story Map to the Backlog. At this point only a title and a one-sentence description are needed; there is no need to refine:
   ```bash
   scrum backlog add --title "Auto-submit when time is up" --summary "When the exam time ends, the system automatically submits the answers given so far" \
     --persona examinee --activity "Take an exam" --release mvp
   ```
2. Order by priority: MVP first; within the MVP, in the order of "get the main flow working end to end first"; items that other items depend on come earlier.
   ```bash
   scrum backlog reorder US-003 US-001 US-007 ...
   ```
3. Write the Story Map to `scrum/product/story-map.json` (schema: `${CLAUDE_PLUGIN_ROOT}/schemas/story-map.schema.json`), filling `stories` with the Story IDs obtained in step 1. After writing it, run `scrum validate`.

Do not write non-functional requirements (performance, security, and so on) as Backlog items; leave them to nfr. Technical preparation work (setting up environments and so on) belongs to Sprint 0 and does not go into the Backlog either (only a deployment that Sprint 0 has to defer gets a Story, added there).

## 2. Platform goals

- Supported devices: PC, tablet, phone - whether each is required or not needed
- Supported browsers: which versions of Chrome, Edge, Safari, and Firefox (recommended: the latest two major versions of each browser; when there is a company-internal rule, it takes precedence)
- Whether it is a web app, a mobile app installed on a device, or both. Skip the browsers when there is no web app.

When there is a mobile app, also decide the following (they determine the technology selection, the E2E devices and the UI review):

- Platforms: iOS, Android, or both; when both, whether they are released at the same time
- The minimum OS version of each platform (recommended: propose one from the current usage share and the support policy of the OS, and check both online instead of relying on memory; a company-internal rule takes precedence)
- Target devices: phones only or tablets too, the smallest screen to support, whether landscape is supported, and any company-issued models
- Distribution: the public app stores, internal distribution (MDM, enterprise distribution), or both
- Device functions the core scenarios need: push notifications, camera, location, biometrics, and so on
- Whether the app must work offline, and which operations

Do not choose the framework (React Native, Flutter, native) here; that is decided in the technology selection.

## 3. Multi-language support

Whether the UI needs to be multilingual; if so, which languages, which one is the default, and whether the formats of dates, numbers, and currency should change with the language. Even if only one language is being built now, ask whether more might be added in the future (it affects technology selection).

## Output and approval

1. Write the Product Goal to `scrum/product/goal.md`, including:
   - Product Goal: one or two sentences that make clear what this product is to achieve (for whom, solving what problem, and what counts as success)
   - Platform goals (for a mobile app: platforms, minimum OS versions, target devices, distribution, device functions, offline use)
   - Multi-language support
   - What is not being built (things explicitly excluded from the scope)
2. Request approval (type `backlog`, the artifacts are `goal.md`, `personas.md`, `story-map.json`). In the summary, state clearly: how many personas, how many items, and how many of them are MVP.
3. If rejected, modify according to the reason and request approval again.
4. After approval, if page development is involved, `scrum config set hasUi=true`; otherwise `hasUi=false`.

## Adding items later

When the user raises a new requirement after a Sprint has started: add it to the Backlog with `scrum backlog add`, put it in the appropriate place on the Story Map, and confirm the priority with the user. **Do not modify the Stories in the Sprint in progress.** If the new requirement makes the current Sprint Goal meaningless, tell the user that this Sprint can be aborted (`scrum sprint abort`), and let them decide.
