// Builds the mockup app into one self-contained HTML file, and writes its pages (from the route table in
// src/mockup/pages.ts) next to it as pages.json, in the shape of the plugin's mockup-pages schema.
// Usage: node scripts/build-mockup.mjs [output directory]   (default: dist/mockup)
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.resolve(process.argv[2] ?? path.join(root, 'dist', 'mockup'));
const tmp = path.join(root, 'dist', '.build-mockup');

execFileSync('pnpm', ['exec', 'vite', 'build', '--outDir', tmp, '--emptyOutDir', '--logLevel', 'warn'], { cwd: root, stdio: 'inherit', env: { ...process.env, ENTRY: 'mockup' } });
fs.mkdirSync(out, { recursive: true });
fs.copyFileSync(path.join(tmp, 'mockup.html'), path.join(out, 'index.html'));
fs.rmSync(tmp, { recursive: true, force: true });

// Node runs the route table as it is: it is plain data with type annotations only.
const { ENTRY, PAGES } = await import(pathToFileURL(path.join(root, 'src', 'mockup', 'pages.ts')).href);
const pages = PAGES.map(({ id, title, route, stories, states, links }) => ({ id, title, route, stories, states, links }));
fs.writeFileSync(path.join(out, 'pages.json'), JSON.stringify({ schemaVersion: 1, entry: ENTRY, pages }, null, 2) + '\n');
console.log(`mockup: ${path.join(out, 'index.html')} (${Math.round(fs.statSync(path.join(out, 'index.html')).size / 1024)} KB), ${pages.length} pages`);
