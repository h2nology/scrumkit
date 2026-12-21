import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const theme = process.env.THEME ?? 'calm';
// ENTRY=mockup builds the mockup app (mockup.html) instead of a theme preview (index.html).
const entry = process.env.ENTRY === 'mockup' ? 'mockup.html' : 'index.html';

// One build makes one self-contained HTML file: the theme preview for the theme named in THEME
// (see scripts/build-themes.mjs), or the mockup app in the chosen theme (see scripts/build-mockup.mjs).
export default defineConfig({
  plugins: [react(), tailwindcss(), viteSingleFile()],
  build: { rollupOptions: { input: path.resolve(import.meta.dirname, entry) } },
  resolve: {
    alias: [
      { find: '@theme', replacement: path.resolve(import.meta.dirname, 'src/themes', `${theme}.css`) },
      { find: '@', replacement: path.resolve(import.meta.dirname, 'src') },
    ],
  },
  define: { __THEME__: JSON.stringify(theme) },
});
