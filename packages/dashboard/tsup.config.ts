import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'tsup';

// The server and the plugin's library (../../plugin/scripts/lib) are bundled into dist/cli.js, so the package
// installed from npm on its own neither needs the plugin directory nor has runtime dependencies.
export default defineConfig({
  entry: { cli: 'src/server/cli.ts' },
  format: ['esm'],
  target: 'node20',
  platform: 'node',
  outDir: 'dist',
  clean: false,
  splitting: false,
  sourcemap: false,
  noExternal: [/.*/],
  banner: {
    js: "#!/usr/bin/env node\nimport { createRequire as __createRequire } from 'node:module';\nconst require = __createRequire(import.meta.url);",
  },
  async onSuccess() {
    const src = path.resolve('../../plugin/schemas');
    const dest = path.resolve('dist/schemas');
    fs.rmSync(dest, { recursive: true, force: true });
    fs.cpSync(src, dest, { recursive: true });
    fs.chmodSync('dist/cli.js', 0o755);
  },
});
