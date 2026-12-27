import { beforeAll, describe, expect, it } from 'vitest';
import { CHUNK_SIZE } from '../world/dims';
import { type Kurs, readBahn, stelle } from './bahnNetz';
import { bonnCoarse, setBonnBase } from './region';
import { type Station, type Wege, drin, hoehe, planeStationen, stationsBoden, stationsStoss, stationsStrahl } from './stationsplan';
import { readTile } from './format';

const node = (globalThis as unknown as { process: { getBuiltinModule(n: string): never } }).process, fs = node.getBuiltinModule('node:fs') as { readFileSync(p: string): Uint8Array }, zlib = node.getBuiltinModule('node:zlib') as { gunzipSync(b: Uint8Array): Uint8Array };
const load = (n: string) => new Uint8Array(zlib.gunzipSync(fs.readFileSync(`public/bonn/${n}.bin`)));
let kurse: Kurs[], vorher: Float32Array[], alle: Station[];
beforeAll(() => { setBonnBase(load('basis')); kurse = readBahn(load('bahn')).kurse; vorher = kurse.map((k) => k.y.slice()); alle = planeStationen(kurse); }, 90_000);
const lauf = (p: readonly (readonly [number, number])[], tu: (x: number, z: number, i: number) => void) => { for (let i = 1; i < p.length; i++) { const [a, b] = [p[i - 1], p[i]], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.25)); for (let k = i > 1 ? 1 : 0; k <= n; k++) tu(a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n, i); } };

describe('Bonn: begehbare U-Bahn-Stationen', () => {
  // Nach Änderungen an Zugängen oder Linien: npx vitest run src/bonn/stationsplan.test.ts -u
  it('die abgelegten Gänge sind die, die der Plan sucht', async () => { await expect(`{\n${alle.map((s) => `${JSON.stringify(s.name)}: ${JSON.stringify(s.gesucht)}`).join(',\n')}\n}\n`).toMatchFileSnapshot('./stationswege.json'); });
  it('mit den abgelegten Gängen entsteht derselbe Plan', () => {
    const fertig = JSON.parse(new TextDecoder().decode(fs.readFileSync('src/bonn/stationswege.json'))) as Wege, neu = planeStationen(readBahn(load('bahn')).kurse, fertig); expect(neu.map((s) => [s.name, s.waende.length, s.wege])).toEqual(alle.map((s) => [s.name, s.waende.length, s.wege]));
  });
  it('elf Stationen, jeder Zugang angeschlossen', () => { expect(alle.length).toBe(11); for (const s of alle) expect(s.gesucht.every(Boolean), s.name).toBe(true); });
  it('vom Schacht bis auf jeden Bahnsteig: keine Stufe, keine Wand im Weg', () => {
    const fehler: string[] = []; for (const st of alle) {
      const steige = new Set<number>(); for (const w of st.wege) {
        const S = (x: number, z: number) => (x - st.o[0]) * st.d[0] + (z - st.o[1]) * st.d[1], Q = (x: number, z: number) => (x - st.o[0]) * st.r[0] + (z - st.o[1]) * st.r[1], W = (s: number, q: number): [number, number] => [st.o[0] + st.d[0] * s + st.r[0] * q, st.o[1] + st.d[1] * s + st.r[1] * q];
        const ende = w.p.at(-1)!, e = Math.sign(S(...ende)); st.steige.forEach((g, gi) => {
          const i = e < 0 ? 0 : g.a.length - 1, c = (g.a[i] + g.b[i]) / 2, weg = [...w.p, W(S(...ende), c), W(e * 30, c), W(0, (g.a[8] + g.b[8]) / 2), W(-e * 30, (g.a[g.a.length - 1 - i] + g.b[g.a.length - 1 - i]) / 2)]; let y = NaN, ok = true; if (st.ebene === st.steig && Math.abs(Q(...ende) - c) > 4) return; // Verteiler je Bahnsteig
          lauf(weg, (x, z) => { const b = stationsBoden(st, x, z, (Number.isNaN(y) ? 1.7 + st.ebene : y) + 0.4); if (b === null) { ok = false; fehler.push(`${st.name} ${w.zu} ${S(x, z).toFixed(1)}/${Q(x, z).toFixed(1)}: kein Boden`); return; } if (Math.abs(b - y) > 0.35) fehler.push(`${st.name} ${w.zu} ${S(x, z).toFixed(1)}/${Q(x, z).toFixed(1)}: Stufe ${(b - y).toFixed(2)}`); const p = stationsStoss(st, x, z, 0.35, b); if (p && Math.hypot(p.x, p.z) > 0.02) fehler.push(`${st.name} ${w.zu} ${S(x, z).toFixed(1)}/${Q(x, z).toFixed(1)}: versperrt`); y = b; }); if (ok) steige.add(gi);
        });
      }
      if (steige.size !== st.steige.length) fehler.push(`${st.name}: nur ${steige.size} von ${st.steige.length} Bahnsteigen erreichbar`);
    }
    expect(fehler.slice(0, 20)).toEqual([]);
  });
  it('alles liegt unter dem Gelände und schneidet keinen Straßentunnel', () => {
    const fehler: string[] = [], cuts = new Map<string, ReturnType<typeof readTile>['cuts']>(); for (const st of alle) for (const f of st.flaechen) for (const [x, z] of f.p) {
      const decke = hoehe(f.decke, f.p[0], x, z), boden = hoehe(f.boden, f.p[0], x, z); if (decke > bonnCoarse(x, z) - 0.3) fehler.push(`${st.name} ${f.art} ${x.toFixed(0)}/${z.toFixed(0)}: Decke ${(decke - bonnCoarse(x, z)).toFixed(1)} über dem Gelände`);
      const cx = Math.floor(x / CHUNK_SIZE), cz = Math.floor(z / CHUNK_SIZE), k = `${cx}_${cz}`; if (!cuts.has(k)) cuts.set(k, readTile(load(k)).cuts); const px = (x - cx * CHUNK_SIZE) * 100, pz = (z - cz * CHUNK_SIZE) * 100; for (const c of cuts.get(k)!) { if (c.art !== 2 || c.halb >= 9000) continue; let on = false; const r = c.ring; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > pz !== r[j + 1] > pz && px < ((r[j] - r[i]) * (pz - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) on = !on; const ys = c.line.filter((_, i) => i % 3 === 1).map((v) => v / 100); if (on && decke > Math.min(...ys) - 0.5 && boden < Math.max(...ys) + c.dach / 100) fehler.push(`${st.name} ${f.art} ${x.toFixed(0)}/${z.toFixed(0)}: Tunnel ${Math.min(...ys)}…${Math.max(...ys)}`); }
    } expect([...new Set(fehler)].slice(0, 20)).toEqual([]);
  });
  it('die Bahnen halten eben neben dem Bahnsteig, die Rampen davor bleiben fahrbar', () => {
    for (const st of alle) for (const g of st.gleise) for (const { k, s } of g.kurse) for (const m of [-30, 0, 30]) expect(Math.abs(stelle(k, s + m).y - st.y0), `${st.name} ${k.linie} ${m}`).toBeLessThan(0.1);
    let steil = 0; kurse.forEach((k, n) => { for (let i = 1; i < k.s.length; i++) if (k.y[i] !== vorher[n][i] && k.s[i] - k.s[i - 1] > 1) steil = Math.max(steil, Math.abs(k.y[i] - k.y[i - 1]) / (k.s[i] - k.s[i - 1])); }); expect(steil).toBeLessThan(0.11);
  });
  it('an den Stößen der Wände bleibt kein Schlitz', () => {
    const offen: string[] = []; for (const st of alle) {
      const augen = st.wege.flatMap((w) => w.p.slice(1).flatMap((p, i) => { const a = w.p[i], l = Math.hypot(p[0] - a[0], p[1] - a[1]), n = Math.max(1, Math.round(l / 3)); return Array.from({ length: n }, (_, k): [number, number] => [a[0] + ((p[0] - a[0]) * (k + 0.5)) / n, a[1] + ((p[1] - a[1]) * (k + 0.5)) / n]); }));
      for (const [x, z] of augen) { const b = stationsBoden(st, x, z, st.ebene + 1.5); if (b === null) continue; const oy = b + 1.3; for (const w of st.waende) for (const e of w.art ? [] : [w.a, w.b]) { const X = e[0] - x, Z = e[1] - z, l = Math.hypot(X, Z); if (l > 14 || l < 0.3) continue; for (const v of [-0.05, -0.02, -0.008, 0.008, 0.02, 0.05]) {
        const dx = X / l - (Z / l) * (v / l), dz = Z / l + (X / l) * (v / l), t = stationsStrahl(st, { ox: x, oy, oz: z, dx, dy: 0, dz }, 200); if (t !== null) continue;
        if (st.tore.some((g) => { const n = dx * g.u[0] + dz * g.u[1], T = ((g.p[0] - x) * g.u[0] + (g.p[1] - z) * g.u[1]) / n, q = -(x + dx * T - g.p[0]) * g.u[1] + (z + dz * T - g.p[1]) * g.u[0]; return T > 0 && q > g.innen[0] - 0.1 && q < g.innen[1] + 0.1; })) continue; // hinaus in den Schacht
        const S = (e[0] - st.o[0]) * st.d[0] + (e[1] - st.o[1]) * st.d[1], Q = (e[0] - st.o[0]) * st.r[0] + (e[1] - st.o[1]) * st.r[1]; offen.push(`${st.name} ${S.toFixed(1)}/${Q.toFixed(1)}`);
      } } }
    } expect([...new Set(offen)]).toEqual([]);
  }, 60_000);
  it('Strahlen enden an Wand, Boden und Decke', () => {
    const st = alle.find((s) => s.name === 'Juridicum')!, g = st.steige[0], q = (g.a[8] + g.b[8]) / 2, o = { ox: st.o[0] + st.r[0] * q, oy: st.steig + 1.5, oz: st.o[1] + st.r[1] * q };
    expect(stationsStrahl(st, { ...o, dx: 0, dy: -1, dz: 0 }, 20)).toBeCloseTo(1.5, 2); expect(stationsStrahl(st, { ...o, dx: 0, dy: 1, dz: 0 }, 20)).toBeCloseTo(2.2, 1); expect(stationsStrahl(st, { ...o, dx: -st.r[0], dy: 0, dz: -st.r[1] }, 20)).toBeLessThan(3); expect(drin(st.flaechen[0].p, st.o[0] + 900, st.o[1])).toBe(false);
  });
});
