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

/**
 * Shader-Texte (Vorlagen mit der Marke `glsl` davor oder hinter `.replace('#include <…>'`) ohne Kommentare und Einrückung ausliefern: Der Minifier lässt
 * Zeichenketten unangetastet. Zeilenumbrüche bleiben, weil `#define` und `#include` eigene Zeilen brauchen.
 */
/** Leerzeichen um Satzzeichen weglassen. Zeilen mit `#` bleiben (`#define X (a)`), ebenso + und - (`a - -b`). */
const packLines = (s: string) => s.split('\n').map((l) => (l.includes('#') ? l : l.replace(/ *([=*/,;(){}<>?:]) */g, '$1'))).join('\n');
export const shrinkGlsl = (code: string) => code.replace(/(\/\* glsl \*\/\s*`|\.replace\('#include <\w+>', `)([^`]*)`/g, (_, head: string, body: string) =>
  head + packLines(body.replace(/[ \t]*\/\/[^\n'}]*(?=\r?\n|$)/g, '').replace(/\r?\n\s+/g, '\n')) + '`');
const glsl = (): Plugin => ({
  name: 'glsl-ohne-kommentare',
  apply: 'build',
  enforce: 'pre',
  transform: (code, id) => (/\/src\/.*\.ts$/.test(id) && code.includes('#include <') ? { code: shrinkGlsl(code), map: null } : null),
});

export default defineConfig({
  plugins: [csp(), glsl()],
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
