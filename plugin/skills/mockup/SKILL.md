---
name: mockup
description: Generate HTML mockups for a Story that involves pages, and enter development only after the user has approved them. Use before implementing a Story that has page UI.
argument-hint: "[Story ID]"
---

# mockup

First read `${CLAUDE_PLUGIN_ROOT}/docs/conventions.md`, as well as this Story (`scrum backlog show <id>`, including the body and the Gherkin), `scrum/design/design-system.md`, and the existing mockups in `scrum/design/mockups/` (stay consistent with them).

The purpose of a mockup is to let the user see what the pages look like and how the operations flow **before any code is written**, so that misunderstandings are found when they are cheapest to fix.

## What to do

For each page listed in the Story's `pages`, make one mockup: `scrum/design/mockups/<Story ID>/<short English name of the page>.html`.

- **Built from the real components**: write the page in the design workbench (`design-workbench/`, see "Design workbench" in `scrum:ui-design`) with the components of the chosen UI component library and the project's theme file. Do not hand-write HTML and CSS that imitates them, and do not invent things the component library does not have.
- **Single-file HTML**: build the page into one self-contained file (styles and scripts inlined) that opens directly in a browser. It is displayed in the dashboard in a sandboxed frame, so it must not use `localStorage`, `sessionStorage`, or cookies.
- **Follow the design system strictly**: the colors, fonts, spacing, and animations come from the theme; the choice of component and variant for each situation follows `design-system.md`.
- **Near-real content**: use data that would really appear in this business (exam names, questions, people's names); do not use Lorem ipsum or "Test 1". Include cases that tend to break the layout, such as long text and many rows of data.
- **Cover every scenario in the Gherkin**: the screens the user sees and the operations the user performs in each scenario must all be findable in the mockup. This includes the error scenarios (validation errors, network disconnection, no permission).
- **All states**: loading, empty, error, after success. Provide a small panel on the page for switching states (placed in a corner and labeled "mockup only") so that the user can look at them one by one.
- **Operable**: the main operations can be clicked (opening a dialog, switching tabs, showing the result after submitting, and links connecting the navigation between pages). The data is written into the page; do not call real APIs.
- **Responsive** (when the design system requires it): it must display correctly at every supported width.
- **Accessibility basics**: semantic tags, forms have labels, operable by keyboard, sufficient contrast.

When modifying an existing page, modify on top of the existing mockup, and state what was changed when you request approval.

## Check it yourself first

Before requesting approval, check it yourself (when a browser tool is available, actually open it and look, including at the various widths):

- Is it consistent with the design system?
- Is every scenario in the Gherkin covered?
- Is there any text overflow, broken layout, or misalignment?
- Is there any functionality that the Story does not ask for? (If so, remove it; a mockup must not expand the scope.)

## Approval

```bash
scrum story step <id> mockup
scrum approval request --type mockup --title "Mockup for <Story title>" \
  --summary "<which pages there are; how they map to the Gherkin scenarios; design choices the user should pay particular attention to>" \
  --artifact scrum/design/mockups/US-001/exam.html \
  --artifact scrum/design/mockups/US-001/submitted.html \
  --story US-001
```

- Enter development only after the user has approved.
- When rejected, modify according to the reason and request approval again. When the reason is unclear, ask until it is clear before changing anything.
- When the user asks for something beyond this Story ("add an export button while you're at it"), tell them that this is a new requirement, suggest adding it to the Backlog as a new item, and do not include it in this mockup.
- If, after approval, you find that the acceptance criteria need to change, update the Story and the Gherkin and get approval again.

## After approval

The mockup becomes the basis for the implementation, and because it is made of the same components and theme, its markup and props can be carried into the implementation: the UI review checks whether the implementation is consistent with the approved mockup. When you find during implementation that the mockup does not work (technically infeasible, not supported by the component library), modify the mockup first and get approval again; do not quietly build something different.
