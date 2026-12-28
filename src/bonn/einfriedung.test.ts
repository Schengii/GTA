import { beforeAll, describe, expect, it } from 'vitest';
import { LineKind } from './format';
import { FREIZEIT, type OrteKachel, readOrte } from './freizeit';

const node = (globalThis as unknown as { process: { getBuiltinModule(n: string): never } }).process, fs = node.getBuiltinModule('node:fs') as { readFileSync(p: string): Uint8Array }, zlib = node.getBuiltinModule('node:zlib') as { gunzipSync(b: Uint8Array): Uint8Array };
type Kante = [number, number, number, number]; let orte: Map<string, OrteKachel>; const kanten: Kante[] = [];
const ART: readonly number[] = [LineKind.zaun, LineKind.mauer, LineKind.hecke];
const abstand = ([a, b, c, d]: Kante, x: number, z: number) => { const l = (c - a) ** 2 + (d - b) ** 2, t = l ? Math.max(0, Math.min(1, ((x - a) * (c - a) + (z - b) * (d - b)) / l)) : 0; return Math.hypot(a + (c - a) * t - x, b + (d - b) * t - z); };
const alle = (name: string) => [...orte].flatMap(([key, k]) => { const [cx, cz] = key.split('_').map(Number); return k.orte.filter((o) => FREIZEIT[o.n].name === name).map((o) => [cx * 248 + o.x / 100, cz * 248 + o.z / 100] as const); });

describe('Bonn: Einfriedungen um Friedhöfe und Spielplätze', () => {
  beforeAll(() => {
    orte = readOrte(new Uint8Array(zlib.gunzipSync(fs.readFileSync('public/bonn/orte.bin'))));
    for (const [key, k] of orte) { const [cx, cz] = key.split('_').map(Number); for (const l of k.lines) if (ART.includes(l.kind)) for (let i = 2; i < l.pts.length; i += 2) kanten.push([cx * 248 + l.pts[i - 2] / 100, cz * 248 + l.pts[i - 1] / 100, cx * 248 + l.pts[i] / 100, cz * 248 + l.pts[i + 1] / 100]); }
  });
  it('große Friedhöfe haben eine Einfriedung', () => {
    for (const [x, z] of [[-12249, -2483], [-11350, 1436], [-8535, 3070], [-6796, 3927], [-10705, -487], [-6792, 5243]]) {
      const m = kanten.filter((k) => abstand(k, x, z) < 500).reduce((s, k) => s + Math.hypot(k[2] - k[0], k[3] - k[1]), 0); expect(m, `${x} ${z}`).toBeGreaterThan(100);
    }
  });
  it('Friedhofstore stehen in einer Lücke', () => {
    const tore = alle('Friedhofstor'); expect(tore.length).toBeGreaterThan(60);
    expect(tore.filter(([x, z]) => kanten.some((k) => abstand(k, x, z) < 1.2)).map(([x, z]) => `${Math.round(x)},${Math.round(z)}`)).toEqual([]);
  });
  it('die meisten Spielplätze haben einen Zaun in der Nähe', () => {
    const p = alle('Spielplatzschild'), mit = p.filter(([x, z]) => kanten.some((k) => abstand(k, x, z) < 12)); expect(p.length).toBeGreaterThan(200); expect(mit.length / p.length).toBeGreaterThan(0.4);
  });
});
