---
name: ui-design
description: Generate the UI/UX design system and candidate UI themes (including animations), and let the user choose using HTML previews. Use for the UI theme design in Sprint 0; also use later when adjusting the design system.
---

# UI theme design

First read `${CLAUDE_PLUGIN_ROOT}/docs/conventions.md`, as well as `scrum/product/goal.md` (platform goals, multi-language support), `scrum/product/personas.md`, and the frontend-related ADRs in `scrum/tech/adr/`.

If the `ui-ux-pro-max:ui-ux-pro-max` skill is available, invoke it first to obtain a basis for the design (style, color palette, font pairing, UX guidelines), then follow the process below.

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

## 3A. Design from scratch

Design **3** clearly different candidate themes, and let the user choose on the dashboard.

- Each theme has its own direction and suits this product's users and usage scenarios (examples: an exam system used by examinees should be calm and non-distracting; a back office used by administrators should have high information density). There must be real differences between the three candidates; they cannot be the same thing in different colors.
- Write each theme as a **single-file HTML** (`scrum/design/themes/<id>.html`, with a short English name as the id):
  - It can be opened directly in a browser, with no dependency on other local files or on a build. Styles and scripts are all inlined; fonts may use a CDN.
  - Present it using pages that would really appear in this product (examples: the exam page, the results list), with near-real data as the content; do not use Lorem ipsum.
  - Show in one file: the color palette (including the semantic colors: success, warning, error, info), the hierarchy of fonts and font sizes, spacing, corner radius and shadows; the main components (buttons in their various states, forms, tables, cards, dialogs, navigation, notifications); and the **animations** (page transitions, hover, loading, expand and collapse, feedback on operations), which must be actually operable so the effect can be seen.
  - When responsive design is needed, the page itself must be responsive; when dark mode is needed, provide a toggle.
  - At the top of the file, explain in a few sentences the design thinking behind this theme and why it is suitable.
- Animations must be restrained: durations of 150 to 300 milliseconds, used to explain changes of state rather than for decoration, and respecting `prefers-reduced-motion`.

Request approval and let the user choose:

```bash
scrum approval request --type theme --title "Choose the UI theme" \
  --summary "Three directions: …. You can choose one, or reject and describe the direction you want." \
  --option calm="Calm blue"=scrum/design/themes/calm.html \
  --option fresh="Fresh green"=scrum/design/themes/fresh.html \
  --option contrast="High contrast"=scrum/design/themes/contrast.html
```

After the user has chosen (the `choice` in the result), if they also gave change requests at the same time ("choose A, but make the primary color a little darker"), make the changes and have them approve once more. When rejected, redesign according to the reason.

## 3B. Import an existing design

1. Read the design the user provides (files, screenshots, URLs, brand guidelines) and extract: the color palette, fonts, spacing, corner radius, shadows, component styles, and animations.
2. The parts the existing design does not define (commonly: error and empty states, loading, animations, responsive rules) you fill in, marking them as additions.
3. Turn the result into an HTML preview (`scrum/design/themes/imported.html`, with the same requirements as 3A), and have the user confirm whether the extraction is correct and whether the added parts are appropriate.
4. Request approval (type `theme`, the artifact is this HTML).

## 4. Write the design system

After the theme is decided, write `scrum/design/design-system.md`. It is the basis for the mockups, the development, and the UI review that follow, so write it to the level where it **can be followed and can be checked against**:

- **Design principles**: three to five items, stating what feeling this product's UI should give and what it prioritizes
- **Design tokens**: colors (the purpose and value of each color, light and dark), typography (font family, the hierarchy of font sizes, line height, font weight), the spacing scale, corner radius, shadows, layers (z-index). Write the names and values in tables, and explain how they map to the component library's theme settings (examples: CSS variables, the Tailwind theme).
- **Layout**: grid, breakpoints, the page structure on each device, the maximum width of the content
- **Component usage**: which component of the component library and which variant to use for each situation (examples: which button for the primary action, which for destructive actions, the maximum number of primary buttons on one page); form rules (labels, required fields, the position and wording of error messages)
- **Animation**: durations, easing functions, which animation to use on which occasion
- **States**: how each of loading, empty, error, and no permission is displayed
- **Text**: tone, the wording of buttons and messages, date and number formats (the rules for each language when multilingual)
- **Accessibility**: contrast, keyboard operation, focus indication, the minimum size of clickable areas

Also record the chosen theme: `scrum event --type design --message "UI theme decided: <name>"`. Keep the candidate themes that were not chosen in `themes/` as a record.

## 5. Apply it to the code (during dev environment setup)

Set the design tokens into the component library's theme, so that the code uses tokens rather than hard-coded values. This step is done during the dev environment setup in Sprint 0.

## Adjusting the design system later

Modify `design-system.md` and request approval. If pages that are already implemented are affected, add the places to be changed to the Backlog as items; do not change them in passing within another Story.
