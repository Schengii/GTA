import { describe, expect, it } from 'vitest';
import { Gleis, readBahn } from './bahnNetz';

const node = (globalThis as unknown as { process: { getBuiltinModule(n: string): never } }).process, fs = node.getBuiltinModule('node:fs') as { readFileSync(p: string): Uint8Array }, zlib = node.getBuiltinModule('node:zlib') as { gunzipSync(b: Uint8Array): Uint8Array };
const { kurse } = readBahn(new Uint8Array(zlib.gunzipSync(fs.readFileSync('public/bonn/bahn.bin'))));

describe('Bonner Bahnen: Höhe der Gleise', () => {
  it('Hin- und Rückrichtung einer Linie liegen nebeneinander auf gleicher Höhe, auch vor Brücken und über Unterführungen', () => {
    const fehler: string[] = [];
    for (const linie of ['66', 'RE5', 'RE8', 'RB26', 'RB27']) {
      const [a, b] = kurse.filter((k) => k.linie === linie), feld = new Map<string, number[]>(), key = (x: number, z: number) => `${Math.floor(x / 10)},${Math.floor(z / 10)}`;
      for (let i = 0; i < b.x.length; i++) { const k = key(b.x[i], b.z[i]); (feld.get(k) ?? feld.set(k, []).get(k)!).push(i); }
      for (let i = 0; i < a.x.length; i++) for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) for (const j of feld.get(key(a.x[i] + u * 10, a.z[i] + v * 10)) ?? []) {
        if ((a.art[i] | b.art[j]) & Gleis.tunnel || Math.hypot(a.x[i] - b.x[j], a.z[i] - b.z[j]) > 6 || Math.abs(a.y[i] - b.y[j]) < 1.7) continue; fehler.push(`${linie} bei ${a.x[i].toFixed(0)}/${a.z[i].toFixed(0)}: ${a.y[i].toFixed(1)} und ${b.y[j].toFixed(1)}`);
      }
    }
    expect(fehler).toEqual([]);
  });
});
