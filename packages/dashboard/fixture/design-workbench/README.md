# Design workbench

A small project that builds the theme previews of the dashboard fixture from real [shadcn/ui](https://ui.shadcn.com) components. It is also a working example of the "design workbench" that the `ui-design` skill asks a project to set up.

- `src/components/ui/`: shadcn/ui components, added with its CLI (`pnpm dlx shadcn@latest add <name>`). Do not edit them by hand.
- `src/themes/<id>.css`: one theme, in shadcn/ui's own CSS variables (`--background`, `--primary`, `--radius`…), plus the fonts and the motion tokens.
- `src/themes/tokens.css`: the tokens shadcn/ui does not define (success, warning, info, motion), shared by every theme.
- `src/themes/index.ts`: the name and the design thinking shown in each preview.
- `src/App.tsx`: the preview page. The same page is rendered with every theme.

```bash
pnpm build                 # one self-contained HTML file per theme in dist/themes/
THEME=warm pnpm dev        # work on one theme with hot reload
```

`pnpm fixture` in `packages/dashboard` runs the build and copies the previews into the fixture.

This package is private and is not part of what `@scrum/dashboard` publishes (that is only `dist/`).

The previews are shown by the dashboard in a sandboxed frame with no origin, so the page must not use `localStorage`, `sessionStorage` or cookies, and must not fetch anything at runtime.
