# @scrumkit/dashboard

The dashboard for the Scrumkit plugin. It shows the progress and artifacts in a project's `scrum/` directory live, and lets the user answer approval requests (approve a mockup, choose a theme, allow a cloud resource change). It listens only on the loopback address (127.0.0.1).

## Usage

```bash
npm install --save-dev @scrumkit/dashboard
node_modules/.bin/scrum-dashboard start [--project <dir>] [--port <port>] [--no-open]
node_modules/.bin/scrum-dashboard status
node_modules/.bin/scrum-dashboard stop
```

## Languages

The page is available in Simplified Chinese, Japanese and English. Switch with the language menu next to the theme toggle. Without a saved choice, the language comes from `language` in the project's `scrum/config.json` (`zh*` → Simplified Chinese, `ja*` → Japanese, anything else → English), then from the browser, then English. The CLI is English only.

Text derived from `scrum/` state (phases, steps, statuses, known activity-feed events) is localized in the page. Content written by the agent or the user (Stories, ADRs, mockups, approval titles, free-text events) and error messages from the plugin library are shown as written.

## Element ids

Elements of the page carry stable `id` attributes, so that one element can be named exactly: when giving feedback, in an E2E selector (`#sprint-card-US-004`), or in a link.

An id is lowercase kebab-case: `<area>-<element>[-<entity id>][-<part>]`.

- **area** is the page or region: `layout`, `nav`, `overview`, `approvals` (the list page), `approval` (one approval request), `backlog`, `story-map`, `sprint` (the board of a Sprint, shown on the Overview), `story`, `tech`, `design`, `governance`, `reports`, `activity`.
- **element** says what it is: `page`, `header` (with `-title`, `-description`, `-actions`), `card`, `list`, `item`, `link`, `tab`, `panel`, `empty`, …
- **entity id** is the natural key of a repeated item, written as it is in the data (so it can contain uppercase letters or `_`): `backlog-item-US-001`, `sprint-column-in_progress`, `sprint-card-US-004`, `sprint-card-step-US-004-tdd`, `approvals-item-APR-0003`, `approval-card-APR-0003`, `approval-option-APR-0003-calm`, `approval-approve-APR-0003`, `approval-reject-APR-0003`, `nav-link-backlog`, `governance-rule-R-001`, `reports-sprint-2-coverage`, `tech-adr-ADR-0001-frontend-framework-md`, `design-mockup-US-003-exam-html`. Files are named by their path below the directory that is listed, extension included.
- **part** names something inside that item: `approval-cloud-APR-0008-command`, `reports-sprint-1-coverage-value`.

Some patterns repeat everywhere:

| Element | Ids |
|---|---|
| Tabs | `<prefix>-tabs`, `<prefix>-tablist`, `<prefix>-tab-<value>`, `<prefix>-panel-<value>` (for example `tech-tab-adr`, `tech-panel-adr`) |
| A file from `scrum/` | `<id>-markdown`, `<id>-gherkin` (lines: `<id>-gherkin-line-<n>`), `<id>-openapi`, `<id>-db` (a DB schema under `scrum/tech/db/`), `<id>-cicd` (`scrum/tech/cicd.yaml`), `<id>-code`, `<id>-html` (with `-frame`, `-enlarge`, `-open`, `-dialog`), or `<id>-empty` |
| Diagram canvas (every diagram below) | `<id>`, with `-toolbar`, `-title`, `-hint`, `-zoom-out`, `-zoom` (actual size), `-zoom-in`, `-fit`, `-enlarge`, `-canvas`, `-svg` (not for Mermaid), `-dialog`; the enlarged copy uses `<id>-dialog` as its prefix |
| Mermaid diagram | `<markdown id>-mermaid-<line of the source it starts on>`, with `-source` when it cannot be drawn |
| Cloud diagram (```` ```cloud ```` block) | `<markdown id>-cloud-<line>`, with `-unknown`, `-error`, `-source`; inside the drawing `<svg id>-node-<node id>` and `<svg id>-group-<group id>` |
| OpenAPI document | `<id>-openapi`, rendered by Redoc; its operation, tag and schema pages are URLs under the page's path (for example `/tech/api/exams/paths/~1exams/get`) |
| DB schema | `<id>-db`, with `-header`, `-stats`, `-error`, `-source`; ER diagram `-er` (cards `-er-card-<table or item type>`); tables `-table-list`, `-table-<name>`, `-detail-<name>` (inside: `-columns`, `-entities`, `-indexes`, `-relations`, `-access`); Redis keys `-keys`; access patterns `-access`. On the Tech page the database, view and table are kept in the URL (`/tech/db?db=<name>&view=tables&table=<table>`) |
| CI/CD design | `<id>-cicd` (`tech-cicd` on the Tech page), with `-header`, `-stats`, `-error`, `-source`; sections `-pipelines`, `-releases`, `-branches`, `-secrets`, `-notes`; a pipeline `-pipeline-<name>` with `-diagram` (jobs `<diagram id>-job-<job>`) and `-jobs` (rows `-job-<job>`); a release `-release-<environment>` with `-approval`; secrets `-secret-<name>` |
| Story Map | `story-map`, with `-personas` (buttons `story-map-persona-all`, `story-map-persona-<persona>`), `-hint`. The board is `story-map-board`, drawn with xyflow, with `-enlarge` (fills the window, and back). On it: the frame of a happy path `story-map-board-path-<happy path>` of the activities that are part of none `story-map-board-other`, and of the Stories that are on no step `story-map-board-stories` (each with `-title`, `-description`; a happy path without activities has `-empty`), `story-map-board-activity-<activity>` (`-position`, `-persona`), `-step-<activity>-<step>` (`-description`), `-card-<story>` (`-release` when it is in the MVP, `-status`, `-happy`; a Story listed twice gets `-2`). The lines (the happy path, and the dashed one from a card to the card above it) are drawn by xyflow and have no ids of their own |
| Stat tile | `<id>`, `<id>-label`, `<id>-value`, `<id>-sub` |
| Empty state | `<id>`, `<id>-title`, `<id>-hint` |
| Activity feed | `activity-feed-event-<n>`, where n is the position of the event in the log (0 is the oldest) |
| High-risk confirmation | `approval-confirm-dialog-<id>`, `-title-`, `-ack-` (checkbox), `-env-` (input), `-cancel-`, `-approve-`, `-close-` |

Rules for new code:

- Build every id that contains data with `domId(...parts)` from `src/web/lib/ids.ts`. It joins the parts with `-` and replaces every character outside `[A-Za-z0-9_-]` with `-`, so the result is always a valid id.
- An id must be unique on the page. A component that can be rendered more than once on a page takes its id (or id prefix) from its parent; shared components such as `PageHeader`, `Empty`, `Stat`, `FileView` and `StoryLink` require it.
- Decorative wrappers and icons do not need an id.

## Diagrams

The dashboard draws four kinds of diagram: Mermaid blocks, `cloud` blocks, ER diagrams and CI/CD pipelines. All of them are shown read-only on `DiagramCanvas` (`src/web/components/diagram/`), which looks and works like draw.io: a grid, dragging to move, zooming with the buttons, the keyboard (`+`, `-`, `0`, arrow keys) or Ctrl/⌘ + wheel, and an enlarged view where the plain wheel zooms. Shapes use the `--diagram-*` colours of `index.css`, edges are orthogonal and jump over the edges they cross (`edges.tsx`). Positions are always computed (ELK, or Mermaid itself); nothing stores coordinates.

`cloud` diagrams use ELK only for the columns (`src/web/components/cloud/`): `place.ts` arranges parallel zones as one and puts items without edges in a strip, `tidy.ts` aligns the items within their columns, and `route.ts` draws the edges. `layout.ts` does this for several ELK settings and keeps the simplest result.

## Development

```bash
pnpm install          # run in the repository root
pnpm fixture          # generate a sample project in .fixture/ (builds its theme previews and mockup app from shadcn/ui in fixture/design-workbench first)
pnpm dev              # Vite (5173) + server (4310)
pnpm test             # server and i18n tests
pnpm typecheck
pnpm build            # produce dist/ (server bundle, schemas, pages)
```

State is read and written with the code in `plugin/scripts/lib/`, which is bundled into `dist/cli.js` at build time, so the published package does not depend on the plugin directory.

### Adding a UI string

1. Add the key to `src/web/i18n/locales/en.ts`. This file is the source of truth and defines the `Messages` type.
2. Add the same key to `locales/zh-CN.ts` and `locales/ja.ts`. `pnpm typecheck` fails until all three have it.
3. Use it in a component: `const { t } = useI18n()` and `t('group.key', { name })`. Use `p(other, one)` for messages that depend on `{count}`, `tx(group, key)` for labels looked up by a value from data, and `rich(key, { name: <b>…</b> })` when a placeholder is an element.

Dates and numbers go through `time`, `ago` and `num` from `useI18n()`, which use `Intl` with the active language.
