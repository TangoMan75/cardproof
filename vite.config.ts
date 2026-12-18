import { resolve } from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'chrome120',
    rollupOptions: {
      input: {
        popup: resolve(import.meta.dirname, 'popup.html'),
        designLab: resolve(import.meta.dirname, 'design-lab.html'),
        visual: resolve(import.meta.dirname, 'visual.html'),
      },
    },
  },
});
