# Design workbench

A small project that builds the theme previews and the mockup app of the dashboard fixture from real [shadcn/ui](https://ui.shadcn.com) components. It is also a working example of the "design workbench" that the `ui-design` and `mockup` skills ask a project to set up.

- `src/components/ui/`: shadcn/ui components, added with its CLI (`pnpm dlx shadcn@latest add <name>`). Do not edit them by hand.
- `src/themes/<id>.css`: one theme, in shadcn/ui's own CSS variables (`--background`, `--primary`, `--radius`…), plus the fonts and the motion tokens.
- `src/themes/tokens.css`: the tokens shadcn/ui does not define (success, warning, info, motion), shared by every theme.
- `src/themes/index.ts`: the name and the design thinking shown in each preview.
- `src/App.tsx`: the preview page. The same page is rendered with every theme.
- `src/mockup/`: the mockup app, every page of the product behind one hash router (`mockup.html` is its entry):
  - `pages.ts`: the route table. Each page's id, title, route, Stories, states and links. Plain data, so the build can import it with Node.
  - `App.tsx`: which component draws each page, the layouts, and the shell that shows the app at a device width.
  - `Panel.tsx`: the floating mockup panel (pages, states, where the page leads, width).
  - `runtime.ts`: the page's state from `#<route>?state=<id>`, and the messages between the app and the device-width frame.
  - `teacher.tsx`, `student.tsx`: the pages.

```bash
pnpm build                 # both of the below
pnpm build:themes          # one self-contained HTML file per theme in dist/themes/
pnpm build:mockup          # the mockup app in dist/mockup/index.html, and its pages in dist/mockup/pages.json
THEME=warm pnpm dev        # work on one theme with hot reload
```

`pnpm fixture` in `packages/dashboard` runs the build and copies the previews and the mockup app into the fixture.

This package is private and is not part of what `@scrumkit/dashboard` publishes (that is only `dist/`).

The previews are shown by the dashboard in a sandboxed frame with no origin, so the page must not use `localStorage`, `sessionStorage` or cookies, and must not fetch anything at runtime.
