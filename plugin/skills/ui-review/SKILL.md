---
name: ui-review
description: UI review - check the implemented pages for UI defects (text overflow, broken layout, misalignment, and so on), whether they conform to the UI theme design and the approved mockup, and whether the UI component library is used as far as possible. Use after the code review for Stories that have pages.
argument-hint: "[Story ID]"
user-invocable: false
---

# UI review

First read `${CLAUDE_PLUGIN_ROOT}/docs/conventions.md`, as well as `scrum/design/design-system.md`, this Story's pages in the mockup app (the pages in `scrum/design/mockups/pages.json` whose `stories` include this Story; open `scrum/design/mockups/index.html#<route>?state=<state>` to see each one in each state), and the Story's Gherkin. Projects with mockups from before the app may also have single pages in `scrum/design/mockups/<Story ID>/`.

The UI review must **look at the pages as actually rendered**; reading the code alone is not enough.

## Prepare

1. Start the application (locally or in the dev environment), and prepare data that lets every page show each of its states.
2. Open every page this Story involves with a browser tool. When no browser tool is available, take screenshots with the E2E tool. **When neither is possible, tell the user that a visual check cannot be done**, do only the code-level checks (parts of perspectives 2 and 3), state this in the record, and do not say that the review passed.
3. View and screenshot every page under these conditions:
   - The widths of each breakpoint defined in the design system (at least: the minimum supported width, tablet, desktop)
   - The various states: normal, loading, empty, error, validation error, after success
   - Light and dark (when dark mode is supported)
   - Each supported language (when multilingual); languages with longer text are the most likely to cause problems

### Mobile app

When the UI is a mobile app installed on a device, the pages are its screens, and these replace the browser and the widths above:

- Run the app on a simulator, an emulator or a real device, and take screenshots with the platform's tools (`xcrun simctl io booted screenshot`, `adb exec-out screencap -p`) or the E2E tool. The framework's web build does not count as actually rendered. When a platform cannot be run, say so in the record; the review has not passed for that platform.
- View every screen on **each platform** of the Product Goal, on the smallest and the largest supported phone, and on a tablet when tablets are supported.
- The states, light and dark, and languages stay as above. Add: the largest font size of the system settings, landscape when it is supported, and the on-screen keyboard open on screens with input.

## Review perspectives

### 1. UI defects
- **Text overflow**: very long text, long strings without spaces, very large numbers, other languages. Does anything extend beyond its container, get truncated without an ellipsis, or overlap other elements?
- **Broken layout**: at the various widths, do any elements overlap, get squeezed together, extend off the screen, or cause a horizontal scrollbar? What about when there is a lot of data or very little?
- **Alignment**: whether elements are aligned to the same line; whether spacing is consistent; whether elements of the same kind are the same size
- Images and icons: any distortion or blurriness, and what they look like when loading fails
- Whether fixed elements (the header, buttons at the bottom) cover the content; whether dialogs fit on small screens
- Whether scrollable areas scroll properly; whether the page structure still holds when the content is very long
- Interaction states: do hover, focus, pressed, disabled, and loading all have a corresponding appearance?
- Whether there are errors in the browser console
- Mobile app: does content stay inside the safe area (notch, status bar, home indicator, the Android navigation bar)? Does the keyboard cover the focused field or the submit button? Is text cut off at the largest font size? Do the back gesture and the Android back button work? Are there errors or warnings in the device log? (Hover does not apply.)

### 2. Conformance to the UI theme design
Check against `design-system.md`:
- Do colors, fonts, font sizes, spacing, corner radius, and shadows use the design tokens? Are there hard-coded color values and sizes in the code?
- Does the component usage follow the design system (primary buttons, destructive actions, the position and wording of form error displays)?
- Do the animation durations and easing follow the design system; is `prefers-reduced-motion` respected?
- Is the way loading, empty, and error are displayed consistent with the design system?
- Do the tone of the text and the date and number formats follow the design system?
- Accessibility: contrast, all functionality operable by keyboard, visible focus, forms have labels, images have alternative text, clickable areas are large enough. For a mobile app, instead of keyboard operation and `prefers-reduced-motion`: every control has a label and a sensible order for VoiceOver and TalkBack, touch targets are at least 44×44 pt on iOS and 48×48 dp on Android, and the system's reduce-motion setting is respected

### 3. Consistency with the approved mockup
Compare screenshots of the implementation side by side with the mockup, page by page and state by state (every state listed for the page in `pages.json`):
- Layout, information hierarchy, the order of elements
- The content and wording of the text
- The display of the various states
- The flow of operations, and the navigation between pages (every link in `pages.json` exists in the implementation)

List every place that differs from the mockup, one by one. A difference is not necessarily wrong in itself (the mockup may not have considered some case), but every one must have a reason and the user must be told about it.

### 4. Use of the UI component library
- Find the components and styles that were implemented by hand: does the component library have a corresponding component? If so, the component library's should be used.
- Is custom CSS overriding the component library's styles to do something that could have been done with the component's props or the theme?
- For components that really do have to be implemented by hand (the component library does not have them), are they built on the component library's primitives, and do they follow the design system?

## Severity

| Level | Meaning | Handling |
| --- | --- | --- |
| Critical | Functionality cannot be used or content cannot be seen (text is covered, a button cannot be clicked, the layout is broken to the point of being unusable); obvious differences from the mockup without a reason; serious accessibility problems | **Must be fixed** |
| Major | Obvious visual problems (misalignment, inconsistent spacing, overflow); non-conformance to the design system; hand-implemented where the component library should have been used | Should be fixed |
| Minor | Small visual improvements | May be fixed |

Every finding must have: the page, the conditions (width, or platform and device; state), the problem, a screenshot or the specific location, and the suggested fix.

## Fixing and re-review

1. Fix the critical and major problems. Where a test can prevent it from happening again (for example, the display of long text), add the test.
2. After fixing, **look again** under the same conditions, and confirm that it is fixed and that nothing else was broken.
3. Places that differ from the mockup and that you intend to keep: tell the user and obtain their agreement; update the mockup when necessary.

## Record

Append to `scrum/sprints/sprint-NN/ui-review.md` (one section per Story):

```markdown
## US-001 Auto-submit when time is up

- Check method: actually viewed in a browser (375px / 768px / 1280px, light and dark)
- Pages: exam page, submitted page
- Result: critical 0 / major 2 (resolved 2) / minor 1 (resolved 0)

| # | Level | Page / conditions | Problem | Handling |
| --- | --- | --- | --- | --- |
| 1 | Major | Exam page / 375px | When the question is very long, the countdown is pushed off the screen | Fixed (b4c5d6e) |
```

For a mobile app, the check method names the platforms, devices and OS versions (example: `actually viewed on the iOS Simulator (<device>, iOS <version>) and the Android Emulator (<device>, Android <version>), light and dark, largest font size`).

Write the "Check method" honestly. When only code-level checks were done, say so, and list the items that could not be checked.

Then commit with the git skill (`fix(US-001): fixes from the UI review`).
