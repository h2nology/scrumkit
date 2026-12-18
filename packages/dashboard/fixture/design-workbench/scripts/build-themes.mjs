// Builds one self-contained HTML file per theme into dist/themes/<id>.html.
// Usage: node scripts/build-themes.mjs [output directory]
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.resolve(process.argv[2] ?? path.join(root, 'dist', 'themes'));
const themes = fs.readdirSync(path.join(root, 'src', 'themes')).filter((f) => f.endsWith('.css') && f !== 'tokens.css').map((f) => f.slice(0, -4));

fs.mkdirSync(out, { recursive: true });
for (const theme of themes) {
  const tmp = path.join(root, 'dist', `.build-${theme}`);
  execFileSync('pnpm', ['exec', 'vite', 'build', '--outDir', tmp, '--emptyOutDir', '--logLevel', 'warn'], { cwd: root, stdio: 'inherit', env: { ...process.env, THEME: theme } });
  fs.copyFileSync(path.join(tmp, 'index.html'), path.join(out, `${theme}.html`));
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(`${theme}: ${path.join(out, `${theme}.html`)} (${Math.round(fs.statSync(path.join(out, `${theme}.html`)).size / 1024)} KB)`);
}
