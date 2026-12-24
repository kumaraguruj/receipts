import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const stub = fileURLToPath(new URL('./src/stubs/empty.ts', import.meta.url));

// Everything is inlined into one index.html: GitHub Pages then swaps versions atomically, and a
// cached page can never ask for a script file that the next release has removed.
export default defineConfig({
  base: './',
  plugins: [react(), viteSingleFile()],
  resolve: {
    // Optional jsPDF dependencies for HTML/SVG input, which this app never uses.
    alias: { html2canvas: stub, dompurify: stub, canvg: stub },
  },
  build: { target: 'es2020', chunkSizeWarningLimit: 2000 },
});
