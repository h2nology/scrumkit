import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const theme = process.env.THEME ?? 'calm';

// One build makes one self-contained HTML file for the theme named in THEME (see scripts/build-themes.mjs).
export default defineConfig({
  plugins: [react(), tailwindcss(), viteSingleFile()],
  resolve: {
    alias: [
      { find: '@theme', replacement: path.resolve(import.meta.dirname, 'src/themes', `${theme}.css`) },
      { find: '@', replacement: path.resolve(import.meta.dirname, 'src') },
    ],
  },
  define: { __THEME__: JSON.stringify(theme) },
});
