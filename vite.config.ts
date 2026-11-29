import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    chunkSizeWarningLimit: 700, // Three.js allein ist ca. 580 kB
    // Three.js liegt in einem eigenen Chunk, so wird er vom Spielcode getrennt gecacht.
    rolldownOptions: {
      output: {
        codeSplitting: { groups: [{ name: 'three', test: /node_modules[\/]three/ }] },
      },
    },
  },
});
