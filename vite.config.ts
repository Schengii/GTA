/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite';

/**
 * Content-Security-Policy nur im Produktions-Build (der Dev-Server braucht Inline-Skripte für HMR).
 * style-src 'unsafe-inline': index.html hat einen <style>-Block, Menüs setzen style-Attribute über innerHTML.
 */
const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'";
const csp = (): Plugin => ({
  name: 'csp',
  apply: 'build',
  transformIndexHtml: (html) => html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />
<meta http-equiv="Content-Security-Policy" content="${CSP}" />`),
});

export default defineConfig({
  plugins: [csp()],
  // Die Stadterzeugung in einigen Tests braucht auf einem ausgelasteten Rechner länger als die üblichen 5 s.
  test: { testTimeout: 30_000 },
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
