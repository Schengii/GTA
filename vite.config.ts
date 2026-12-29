/// <reference types="vitest/config" />
// @ts-expect-error Node-Typen sind im Projekt nicht installiert
import { gzipSync } from 'node:zlib';
// @ts-expect-error Node-Typen sind im Projekt nicht installiert
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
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
/**
 * Leerzeichen um Satzzeichen und Rechenzeichen, überflüssige Nullen (`0.5` → `.5`, `1.0` → `1.`) und Umbrüche nach `;{},` weglassen.
 * Zeilen mit `#` bleiben (`#define X (a)`). Vor einem weiteren Vorzeichen oder einem `${…}` (kann negativ sein) bleibt das Leerzeichen
 * hinter + und -. Zeilen mit stehen gebliebenem Kommentar werden nicht mit der nächsten verbunden.
 */
const packLine = (l: string) => l.includes('#') ? l : l.replace(/ *([=*/,;(){}<>?:]|&&|\|\||!=) */g, '$1').replace(/([^+\- ]) *([+-]) +(?![+\-$])/g, '$1$2')
  .replace(/(?<![\w.])0\.(?=\d)/g, '.').replace(/(?<![\w.])(\d+)\.0+(?![\w.])/g, '$1.');
const packLines = (s: string) => {
  const ls = s.split('\n').map(packLine);
  return ls.reduce((out, l, i) => { const p = ls[i - 1]; return i === 1 || !/[;{},]$/.test(p) || /#|\/\//.test(p) || l.includes('#') || !l ? `${out}\n${l}` : out + l; });
};
export const shrinkGlsl = (code: string) => code.replace(/(\/\* glsl \*\/\s*`|\.replace\('#include <\w+>', `)([^`]*)`/g, (_, head: string, body: string) =>
  head + packLines(body.replace(/[ \t]*\/\/[^\n'}]*(?=\r?\n|$)/g, '').replace(/\r?\n\s+/g, '\n')) + '`');
const glsl = (): Plugin => ({
  name: 'glsl-ohne-kommentare',
  apply: 'build',
  enforce: 'pre',
  transform: (code, id) => (/\/src\/.*\.ts$/.test(id) && /#include <|\/\* glsl \*\//.test(code) ? { code: shrinkGlsl(code), map: null } : null),
});

/**
 * Modelldateien gepackt ablegen (13 statt 34 MB); `src/binFile.ts` packt sie im Browser aus. Die Bonner Kacheln liegen im Repo teils ungepackt
 * (`scripts/bonn/datei.mjs`) und werden erst hier gepackt.
 */
const packedModels = (): Plugin => ({
  name: 'modelle-packen',
  apply: 'build',
  generateBundle(_, bundle) {
    for (const f of Object.values(bundle)) if (f.type === 'asset' && f.fileName.endsWith('.bin')) f.source = gzipSync(f.source, { level: 9 });
  },
  writeBundle({ dir }) {
    for (const q of readdirSync(`${dir}/bonn`, { recursive: true }) as string[]) if (q.endsWith('.bin')) { const f = `${dir}/bonn/${q}`, b = readFileSync(f); if (b[0] !== 0x1f || b[1] !== 0x8b) writeFileSync(f, gzipSync(b, { level: 9 })); }
  },
});

export default defineConfig({
  plugins: [csp(), glsl(), packedModels()],
  // Die Stadterzeugung in einigen Tests braucht auf einem ausgelasteten Rechner länger als die üblichen 5 s.
  assetsInclude: ['**/*.bin'], // Figurenmodelle aus Blender
  test: { testTimeout: 90_000, setupFiles: ['src/testSetup.ts'] },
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
