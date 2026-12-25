---
name: ui-design
description: Generate the UI/UX design system and candidate UI themes (including animations) from the real components of the chosen UI component library, and let the user choose using HTML previews. Use for the UI theme design in Sprint 0; also use later when adjusting the design system.
user-invocable: false
---

# UI theme design

First read `${CLAUDE_PLUGIN_ROOT}/docs/conventions.md`, as well as `scrum/product/goal.md` (platform goals, multi-language support), `scrum/product/personas.md`, and the frontend-related ADRs in `scrum/tech/adr/`.

If the `ui-ux-pro-max:ui-ux-pro-max` skill is available, invoke it first to obtain a basis for the design (style, color palette, font pairing, UX guidelines), then follow the process below.

In Sprint 0, record these tasks as you start and finish each (`scrum sprint0 ui-theme <task> in_progress|done`): `ui-requirements` (1), `ui-library` (2), `workbench` (3), `themes` (4A or 4B, done when the user has chosen or approved), `design-system` (5). Section 6 belongs to the environment step.

## 1. Ask first

- Is there an existing UI design that can be imported? (design files, Figma, an existing system, the company's brand guidelines or design system)
  - **Yes**: go to "Import an existing design".
  - **No**: go to "Design from scratch".
- Is responsive design needed? (confirm against the supported devices in the platform goals: the minimum width for each of PC, tablet, and phone)
- Is dark mode needed?
- Does the user have style preferences or reference products?
- What level of accessibility must be reached? (if the NFR has a standard, it takes precedence; if not, at least the WCAG 2.1 AA contrast requirements must be met)

## 2. UI component library

Decide which UI component library to use (examples: shadcn/ui, MUI, Ant Design, Vuetify) together with technology selection, and write it as an ADR. Selection criteria: fit with the frontend framework, whether the components are sufficient (tables, forms, dialogs, date pickers…), whether it can be customized by theme, accessibility support, and whether it is still actively maintained.

Subsequent development must use this component library as far as possible rather than writing components yourself (the UI review checks this).

After the ADR is approved, record the library so that the dashboard can show what the design is built from: `scrum config set uiLibrary="shadcn/ui"`.

## 3. Design workbench

**From the moment the component library is decided, everything shown as design is built from that library's real components**: the candidate themes, the design system's examples, and later the mockups. Do not hand-write HTML and CSS that imitates the library. An imitation drifts from what the library really renders, and the user would be choosing a look that the implementation cannot reproduce.

The dev environment does not exist yet at this point (it is step 7 of Sprint 0), so set up a small project only for design, in `design-workbench/` at the project root:

- The same frontend framework, component library, and styling tool as the ADRs, at the same versions. Install the library the way the application will (examples: for shadcn/ui, initialize it and add the components with its CLI; for MUI or Ant Design, install the package).
- Nothing else: no state management, no API client, no tests. It only renders pages from components and written-in data. The one exception is the mockup app (`src/mockup/`, see `scrumkit:mockup`), which uses the framework's usual router with hash routing so that its pages link into each other.
- **One theme is one file in the library's own theme format** (examples: a CSS file of shadcn/ui variables such as `--background`, `--primary`, `--radius`; a `createTheme` object for MUI; a `ConfigProvider` token object for Ant Design). `themes/<id>.*` in the workbench. This is what makes the chosen theme usable by the application as it is.
- A build that turns each theme preview into **one self-contained HTML file** with the scripts and styles inlined (examples: Vite with a single-file plugin), written straight into `scrum/design/themes/`. Add a script for it (`npm run build:themes`) and write how to run it in the workbench's README. The mockup app gets its own script later (`npm run build:mockup`, into `scrum/design/mockups/`).
- The page runs inside the dashboard in a sandboxed frame with no origin: it must not read `localStorage`, `sessionStorage`, or cookies (they throw there), and it must not fetch anything at runtime except fonts. Check that the built file opens correctly from the dashboard, not only from the dev server.
- Commit the workbench, without `node_modules` and build caches.

When an element of the checklist below does not exist in the library, do not draw one from nothing: build it on the library's primitives, and list it in the design system as a custom component.

When the UI is not built with web technology (examples: a native mobile app), real components cannot run in the dashboard. Tell the user, and agree with them on the closest preview (examples: the framework's web build, or screenshots of the real components placed in the HTML).

## 4A. Design from scratch

Design **3** clearly different candidate themes, and let the user choose on the dashboard.

- Each theme has its own direction and suits this product's users and usage scenarios (examples: an exam system used by examinees should be calm and non-distracting; a back office used by administrators should have high information density). There must be real differences between the three candidates; they cannot be the same thing in different colors.
- Each theme is a theme file in the workbench, and its preview is **one page component rendered with that theme**, built into a single-file HTML (`scrum/design/themes/<id>.html`, with a short English name as the id):
  - The same page component is used for all three themes; only the theme file differs. Whatever differs between the previews is then exactly what the user is choosing.
  - Every element on the page is a component of the library, used through its documented props and variants.
  - The built file can be opened directly in a browser, with no dependency on other local files. Styles and scripts are all inlined; fonts may use a CDN.
  - Present it using pages that would really appear in this product (examples: the exam page, the results list), with near-real data as the content; do not use Lorem ipsum.
  - It shows **every kind of element in the checklist below**, so that the candidates can be compared section by section. A sample with one card and one button is not enough to choose a theme from.
  - When responsive design is needed, the page itself must be responsive; when dark mode is needed, provide a toggle.
  - At the top of the file, explain in a few sentences the design thinking behind this theme and why it is suitable.

### What every theme sample shows

| Section | Elements |
| --- | --- |
| Colors | Primary, background, surface, border, text and muted text; the semantic colors (success, warning, error, info). Each with its token name |
| Typography | Every heading level, body text, small text, monospace, a link |
| Spacing, radius and shadow | The spacing scale, the corner radius, a raised surface |
| Buttons | Primary, secondary, ghost, destructive, icon-only; the disabled and loading states; hover, focus and pressed must be visible by operating them |
| Forms | Text input, an input with a validation error and its message, select, textarea, date, checkbox, radio, switch; labels |
| Data | A table with realistic rows, status badges, pagination |
| Navigation | The top or side navigation with the current item, breadcrumb, tabs, a dropdown menu, an accordion |
| Feedback | An alert in each semantic color, a notification (toast), a dialog, a tooltip, a progress bar |
| States | Loading (skeleton or spinner), empty, error |
| Motion | A table of the duration and easing tokens of this theme and what each is used for |

Leave out an element only when this product will never use it (examples: no table in a product without lists), and add the ones that are specific to it (examples: a countdown for an exam system, a chart for a reporting product).

### Animations in the sample

The sample is also where the user chooses how the product moves, so the animations must be **operable in the page**, not described:

- Hover, focus and press on buttons, links, table rows, and cards
- Opening and closing a dialog, a dropdown menu, and a tooltip
- A notification appearing and going away
- Expanding and collapsing
- Switching tabs, and going from one page (or step) to the next
- Loading: a skeleton or spinner, and a button while it is submitting
- A value changing (examples: a progress bar, a switch)

Rules for all of them:

- Each theme defines its own duration and easing tokens (fast, base, slow; one easing for entering, one for leaving) and uses only those. The themes may differ here: that is part of what the user is choosing.
- Animations must be restrained: durations of 150 to 300 milliseconds, used to explain changes of state rather than for decoration.
- Animate `opacity` and `transform`, not layout properties.
- Respect `prefers-reduced-motion`: with it set, the animations are switched off.

Request approval and let the user choose:

```bash
scrum approval request --type theme --title "Choose the UI theme" \
  --summary "Three directions: …. You can choose one, or reject and describe the direction you want." \
  --option calm="Calm blue"=scrum/design/themes/calm.html \
  --option fresh="Fresh green"=scrum/design/themes/fresh.html \
  --option contrast="High contrast"=scrum/design/themes/contrast.html
```

After the user has chosen (the `choice` in the result), if they also gave change requests at the same time ("choose A, but make the primary color a little darker"), make the changes and have them approve once more. When rejected, redesign according to the reason.

## 4B. Import an existing design

1. Read the design the user provides (files, screenshots, URLs, brand guidelines) and extract, as a theme file of the component library: the color palette, fonts, spacing, corner radius, shadows, component styles, and animations.
2. The parts the existing design does not define (commonly: error and empty states, loading, animations, responsive rules) you fill in, marking them as additions.
3. Turn the result into an HTML preview (`scrum/design/themes/imported.html`, with the same requirements as 4A), and have the user confirm whether the extraction is correct and whether the added parts are appropriate.
4. Request approval (type `theme`, the artifact is this HTML).

## 5. Write the design system

After the theme is decided, write `scrum/design/design-system.md`. It is the basis for the mockups, the development, and the UI review that follow, so write it to the level where it **can be followed and can be checked against**:

- **Design principles**: three to five items, stating what feeling this product's UI should give and what it prioritizes
- **Design tokens**: colors (the purpose and value of each color, light and dark), typography (font family, the hierarchy of font sizes, line height, font weight), the spacing scale, corner radius, shadows, layers (z-index). Write the names and values in tables, and explain how they map to the component library's theme settings (examples: CSS variables, the Tailwind theme).
- **Layout**: grid, breakpoints, the page structure on each device, the maximum width of the content
- **Component usage**: which component of the component library and which variant to use for each situation (examples: which button for the primary action, which for destructive actions, the maximum number of primary buttons on one page); form rules (labels, required fields, the position and wording of error messages)
- **Motion** (a section of its own, required even when the product has little animation):
  - The purpose: what motion is for in this product, and where it must not appear
  - Tokens: the durations (fast, base, slow) and the easing functions (entering, leaving), as a table of name, value, and use, with their names in code (examples: CSS variables)
  - A table of occasions: for each of hover and focus, press, opening and closing a dialog, menu or tooltip, a notification appearing and leaving, expand and collapse, page or step transition, loading, submitting, and the occasions specific to this product: which motion, which duration token, which easing token
  - Rules: which properties may be animated, the longest duration allowed, how many things may move at once, and what happens with `prefers-reduced-motion`
- **States**: how each of loading, empty, error, and no permission is displayed
- **Text**: tone, the wording of buttons and messages, date and number formats (the rules for each language when multilingual)
- **Accessibility**: contrast, keyboard operation, focus indication, the minimum size of clickable areas

Also record the chosen theme: `scrum event --type design --message "UI theme decided: <name>"`. Keep the candidate themes that were not chosen in `themes/` as a record.

## 6. Apply it to the code (during dev environment setup)

The application uses the chosen theme file of the workbench as it is, and installs the component library the same way the workbench did, so that the code uses tokens rather than hard-coded values. This step is done during the dev environment setup in Sprint 0.

From then on there is one theme file, in the application, and the workbench imports it from there. A change to the theme then shows in the application, in the theme preview, and in every mockup that is rebuilt.

## Adjusting the design system later

Modify `design-system.md` and request approval. If pages that are already implemented are affected, add the places to be changed to the Backlog as items; do not change them in passing within another Story.
