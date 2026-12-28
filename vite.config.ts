import { existsSync, readdirSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

/** Recordings present at build time, such as "ar/help.mp3". */
const recordings = ['ar', 'en'].flatMap((lang) => {
  const folder = `public/audio/${lang}`;
  return existsSync(folder) ? readdirSync(folder).filter((f) => f.endsWith('.mp3')).map((f) => `${lang}/${f}`) : [];
});

export default defineConfig({
  define: { __RECORDINGS__: JSON.stringify(recordings) },
  root: 'client',
  publicDir: '../public',
  plugins: [react(), tailwindcss()],
  build: { outDir: '../dist/client', emptyOutDir: true },
  server: {
    host: true,
    port: 5173,
    strictPort: true,
    // Object form on purpose: the string shorthand rewrites Host and breaks the CSRF origin check.
    proxy: { '/api': { target: 'http://127.0.0.1:3000', changeOrigin: false } },
  },
});
