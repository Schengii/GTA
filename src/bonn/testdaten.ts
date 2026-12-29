/** Nur für Tests (Node): Daten aus `public/bonn/` lesen, alte Stände gepackt, neue ungepackt (siehe `scripts/bonn/datei.mjs`). */
const node = (globalThis as unknown as { process: { getBuiltinModule(n: string): never } }).process;
const fs = node.getBuiltinModule('node:fs') as { readFileSync(p: string): Uint8Array }, zlib = node.getBuiltinModule('node:zlib') as { gunzipSync(b: Uint8Array): Uint8Array };
export function bonnDatei(name: string): Uint8Array { const b = fs.readFileSync(`public/bonn/${name}.bin`); return new Uint8Array(b[0] === 0x1f && b[1] === 0x8b ? zlib.gunzipSync(b) : b); }
