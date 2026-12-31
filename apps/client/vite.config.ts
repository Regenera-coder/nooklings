import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  resolve: {
    alias: {
      '@nooklings/core': fileURLToPath(new URL('../../packages/core/src/index.ts', import.meta.url)),
      '@nooklings/content': fileURLToPath(new URL('../../packages/content/src/index.ts', import.meta.url)),
    },
  },
  build: {
    chunkSizeWarningLimit: 2000,
    // The game engine rarely changes: in a file of its own it is not downloaded again with every update.
    rollupOptions: { output: { manualChunks: { phaser: ['phaser'] } } },
  },
});
