// The project's mockup app: scrum/design/mockups/index.html, with its pages listed in pages.json.
import fs from 'node:fs';
import { files, readJson } from './store.mjs';
import { validate } from './schema.mjs';

/**
 * What is wrong with pages.json beyond its schema: references that point nowhere and ids that repeat.
 * `storyIds` are the ids in the backlog.
 */
export function mockupPageProblems(pages, storyIds) {
  const problems = [];
  const ids = new Set();
  const routes = new Set();
  for (const p of pages.pages) {
    if (ids.has(p.id)) problems.push(`page "${p.id}" is listed more than once`);
    ids.add(p.id);
    if (routes.has(p.route)) problems.push(`route "${p.route}" is used by more than one page`);
    routes.add(p.route);
  }
  if (!ids.has(pages.entry)) problems.push(`entry "${pages.entry}" is not a page`);
  for (const p of pages.pages) {
    if (!p.states.length) problems.push(`page "${p.id}" has no states (list at least its default state)`);
    const states = p.states.map((s) => s.id);
    for (const s of new Set(states.filter((s, i) => states.indexOf(s) !== i))) problems.push(`page "${p.id}" lists state "${s}" more than once`);
    if (!p.stories.length) problems.push(`page "${p.id}" names no Story`);
    for (const s of p.stories) if (!storyIds.has(s)) problems.push(`page "${p.id}" names ${s}, which is not in the backlog`);
    for (const l of p.links ?? []) if (!ids.has(l.to)) problems.push(`page "${p.id}" links to "${l.to}", which is not a page`);
  }
  return problems;
}

/** Problems with the mockup app, as `<file>: <problem>` lines. Nothing when the project has no mockup app. */
export function checkMockupApp(root, storyIds, rel) {
  const pagesFile = files.mockupPages(root);
  const appFile = files.mockupApp(root);
  const hasPages = fs.existsSync(pagesFile);
  const hasApp = fs.existsSync(appFile);
  if (!hasPages && !hasApp) return [];
  if (!hasPages) return [`${rel(pagesFile)}: file not found (the mockup app's build writes it next to index.html)`];
  const problems = hasApp ? [] : [`${rel(appFile)}: file not found (pages.json lists pages of a mockup app that is not built)`];
  let pages;
  try {
    pages = readJson(pagesFile);
  } catch (e) {
    return [...problems, e.message];
  }
  const errors = validate('mockup-pages', pages);
  if (errors.length) return [...problems, ...errors.map((e) => `${rel(pagesFile)}: ${e}`)];
  return [...problems, ...mockupPageProblems(pages, storyIds).map((e) => `${rel(pagesFile)}: ${e}`)];
}
