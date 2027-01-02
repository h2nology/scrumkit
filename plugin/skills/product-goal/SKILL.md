---
name: product-goal
description: Determine the Product Goal - build the initial Product Backlog from the personas and the happy paths, through core scenarios and Story Mapping, and determine the platform goals and multi-language support. The setup Story `product-goal`, normally the first Story of Sprint 0; can also be used later when adding new items to the Backlog.
---

# Determine the Product Goal

First read `${CLAUDE_PLUGIN_ROOT}/docs/conventions.md`.

## Before you start

Ask the user to describe in their own words what system they want to build, who it is for, what problem it solves, and how it is used from beginning to end when everything goes well (the happy paths). If the user has existing material (requirements documents, screenshots of the existing system, competing products), ask them to provide it. Then proceed in the order below. At every step, present your draft first and then let the user modify it; do not make them think it up from scratch.

## 1. Business goals → initial Product Backlog

### 1-1. Personas

Identify everyone who uses the system. For each persona, state clearly: who they are, what they want to achieve with the system, and what characterizes them (frequency of use, proficiency, devices used).

Example (online exam system): examinee, exam author, administrator.

Do not miss personas who do not operate the UI directly but still influence the requirements (for example, auditors, or external systems that integrate with it).

Keep this short for now: it is enough to know who the personas are. The happy path often shows one that was missed; add it then.

Write to `scrum/product/personas.md`.

### 1-2. Happy paths

A happy path is the product used from beginning to end as intended, when nothing goes wrong, in the order things happen. A product usually has more than one: flows that do not depend on each other are separate happy paths.

Example (online exam system): "Hold an exam" (from writing the exam paper to viewing the results) and "Maintain the question bank" (collecting questions to reuse in later exams). The second one can be used, or left out, without the first one changing.

First ask the user which happy paths the product has, and put the most important one first. Then ask the user to walk through them one by one. Leave errors, exceptions and other ways of doing the same thing aside for now; they come in 1-3.

- Go end to end and across personas. Start at the first thing anyone has to do before the flow is of use, and end where the user has got what they came for. Do not stop where one persona hands over to the next: a handover is part of one happy path, not the start of another.
  Example: the exam author creates an exam paper → publishes the exam → the examinee logs in → confirms the exam information → answers the questions → submits the exam → the exam author grades the subjective questions → the examinee views the results
- Write each step as one or two sentences in the words of the user: who does what, and what they get. A reader who knows nothing about the product should understand the flow from these sentences alone.
  Example: "The examinee looks through the answers and submits the exam. The system confirms that the answers were received."
- Give each happy path a name ("verb + object") and sum it up in two or three sentences: who uses the product, in what order, and what each of them gets from it.
  Example: "Hold an exam" - "An exam author writes an exam paper and publishes it. Examinees take the exam online within the time limit. The author grades the subjective questions, and every examinee sees their result."
- When the user has not thought it through this far, draft the happy paths from their description and let them correct them.
- Two flows are one happy path when the second cannot begin without the first; they are two when each is of use without the other.

Then divide each happy path into core scenarios. A core scenario is one stretch of a happy path that one persona does, with a beginning and an end, named as "verb + object".

Example: exam author - "Create an exam paper"; examinee - "Take an exam"; exam author - "Grade subjective questions"; examinee - "View results".

Finally, check every persona from 1-1 against the happy paths. A persona that appears nowhere either does something a happy path depends on (administrator - "Manage the examinee list": without it no examinee can log in), or is not a persona of this product. Add the core scenarios a happy path depends on to that happy path, and ask the user about a persona that still has none.

### 1-3. Story Mapping

Turn the happy paths into a Story Map. Each happy path is a row of its own:

- Horizontal (activities → steps): the happy path itself. An activity is a core scenario; a step is one step of the happy path within it, with the sentences from 1-2 as its description. Keep the order of the happy path, with the scenarios it depends on before the ones that need them.
  Example: "Take an exam" → Log in → Confirm the exam information → Answer questions → Submit the exam
- Vertical (stories), in two passes:
  1. For each step, one story for the happy path: the simplest form of the step that lets the flow go on. This story is at the top of its column, and is recorded as the step's `happyStory` in the Story Map.
     Example: under "Submit the exam": submit manually
  2. Go through the steps one by one and ask what else happens there: what can go wrong (the time runs out, the network disconnects, the user has no permission), other ways of doing the same thing, and what would make the step more convenient. Each answer that is work of its own becomes a story below the first one, the more important ones higher up.
     Example: under "Submit the exam": auto-submit when time is up, submit automatically on recovery after a network disconnection
  3. These stories are side by side: none of them comes after another. When one of them brings up something that needs a story of its own, that story follows it, and is recorded in the step's `follows`. Use this for one or two stories. What is small is part of the story it belongs to, as an acceptance criterion; what is a flow of several steps is a happy path of its own.
     Example: under "Send the invitations": "An invitation cannot be delivered" is what else can happen; "Send the failed invitations again" follows it.
- MVP line: the happy path stories are the MVP (`release=mvp`). Every other story is for later (`release=later`), unless the product cannot be released without it; then it is MVP too. Propose which ones are, and let the user decide.
  Example: "Auto-submit when time is up" is not on the happy path, but an exam whose time limit is not enforced cannot be used, so it is MVP.

The MVP must be able to run the most important happy path from beginning to end once. A happy path the product can be released without is for later as a whole: all of its stories are `release=later`, and its steps name no `happyStory`. It is better to make every step simple than to make one step very complete while another step is missing.

Do not make a story out of every failure. Small things that belong to one story (a message for invalid input, an empty list) become its acceptance criteria in refinement; a story is something the user would recognize as a feature of its own.

Go through it together with the user: walk each flow horizontally to see whether any step is missing, then go down each column to see whether the MVP line is drawn in the right place.

### 1-4. Initial Product Backlog

1. Add every story of the Story Map to the Backlog. At this point only a title and a one-sentence description are needed; there is no need to refine:
   ```bash
   scrum backlog add --title "Auto-submit when time is up" --summary "When the exam time ends, the system automatically submits the answers given so far" \
     --persona examinee --activity "Take an exam" --release mvp
   ```
2. Order by priority: MVP first; within the MVP, the happy path stories first, so that the main flow works end to end as early as possible, then the other MVP stories; items that other items depend on come earlier.
   ```bash
   scrum backlog reorder US-003 US-001 US-007 ...
   ```
3. Write the Story Map to `scrum/product/story-map.json` (schema: `${CLAUDE_PLUGIN_ROOT}/schemas/story-map.schema.json`):
   - `happyPaths`: each happy path with an `id`, its name as `title`, and its summary from 1-2 as `description`, the most important one first.
   - `activities`: each with the `happyPath` it is part of. Write the activities of a happy path in the order they happen, whichever persona does them: the dashboard shows the flow in that order.
   - Each step: `description` with its sentences from 1-2, `stories` with the Story IDs obtained in step 1, and `happyStory` with the ID of its happy path story (the first one of 1-3). When a story follows another story of the step (pass 3 of 1-3), `follows` maps its ID to the ID of the story it follows, for example `{ "US-041": "US-024" }`; leave `follows` out otherwise.

   After writing it, run `scrum validate`.

Not every Backlog item is on the Story Map. The map holds what the personas do with the product. Work that is no step of any flow is added to the Backlog without `--persona` and `--activity` and is left off the map: a change to how existing pages look, a change to the infrastructure or its IaC definitions, a technical improvement, or work that is not development at all (preparing data, writing a manual, a legal review). Do not invent an activity or a step to give such an item a place, and do not make it a `happyStory`. An activity that belongs to no happy path (for example "Change the account settings") is written with `happyPath: null`.

Do not write non-functional requirements (performance, security, and so on) as Backlog items; leave them to nfr. Technical preparation work (setting up environments and so on) is covered by the setup Stories that are already in the Backlog; do not add items for it.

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

When the user raises a new requirement after a Sprint has started: add it to the Backlog with `scrum backlog add` and confirm the priority with the user. When it is something a persona does with the product, put it in the appropriate place on the Story Map: under an existing step (with an entry in the step's `follows` when it deals with what another story of the step brings up); as a new step (write the step's `description`, and the item is that step's `happyStory`); or, when it is a flow of its own, as a new happy path. When it is no step of any flow (see 1-4), leave it off the map. **Do not modify the Stories in the Sprint in progress.** If the new requirement makes the current Sprint Goal meaningless, tell the user that this Sprint can be aborted (`scrum sprint abort`), and let them decide.
