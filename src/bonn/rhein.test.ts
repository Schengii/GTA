import { beforeAll, describe, expect, it } from 'vitest';
import { CHUNK_SIZE } from '../world/dims';
import { terrainHeight } from '../world/terrain';
import { deckAt } from './buildParts';
import { type BonnBuilt, buildTile } from './build';
import { bonnCoarse, setBonnBase, setBonnGround } from './region';
import { RHEINUFER, RHEIN_LANG, RHEIN_Y, Rheinschiffe, rheinPunkt } from './rhein';
import { solidPush } from './solids';
import { bonnDatei } from './testdaten';

const node = (globalThis as unknown as { process: { getBuiltinModule(n: string): never } }).process, fs = node.getBuiltinModule('node:fs') as { readFileSync(p: string): Uint8Array };
const load = (n: string) => bonnDatei(n);
const built = new Map<string, BonnBuilt>(), tile = (x: number, z: number) => { const cx = Math.floor(x / CHUNK_SIZE), cz = Math.floor(z / CHUNK_SIZE), k = `${cx}_${cz}`; let b = built.get(k); if (!b) built.set(k, b = buildTile(load(k), cx, cz)); return b; };
beforeAll(() => { setBonnBase(load('basis')); });

/** Name, Punkt auf dem Weg, Richtung; vorher 31 bis 56 % Querneigung. */
const WEGE: [string, number, number, number, number][] = [['An der Gierponte', -9172.25, -922.2, 0.1, 1], ['Wilhelm-Spiritus-Ufer', -8671.75, 1087.85, 0.73, 0.68], ['Gronau', -8864.55, 894.85, 0.69, 0.72], ['Von-Sandt-Ufer', -5413.4, 3635.4, 0.29, 0.96], ['Plittersdorf', -5356.45, 4025, 0.91, -0.41], ['Zweite Fährgasse', -9299.75, 264.15, 0.38, 0.92]];
describe('Rheinufer', () => {
  it('jedes Modell steht in rhein.bin', () => {
    const b = Uint8Array.from(fs.readFileSync('src/bonn/rhein.bin')), kopf = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + new DataView(b.buffer).getUint32(0, true)))), w = new Rheinschiffe(), da = new Set(RHEINUFER.map((l) => l.model));
    for (let s = 0; s < RHEIN_LANG; s += 400) { const p = rheinPunkt(s); for (const t of w.update(0, p.x, p.z)) da.add(t.model); }
    for (const m of da) expect(kopf[m], m).toBeDefined(); expect([...da].filter((m) => m.startsWith('Rheinkilometer')).length).toBe(2); expect(da.size).toBeGreaterThan(13);
  });
  it('die Fahrspuren liegen im tiefen Wasser', () => {
    for (let s = 100; s < RHEIN_LANG - 100; s += 60) for (const q of [-46, -34, 34, 46]) { const p = rheinPunkt(s, q); expect(bonnCoarse(p.x, p.z), `${s}/${q}`).toBeLessThan(RHEIN_Y - 0.8); }
  });
  it('Wege am Ufer liegen quer fast eben, statt mit der Böschung zu kippen (ohne Bordsteine)', () => {
    for (const [n, x, z, dx, dz] of WEGE) { const l = Math.hypot(dx, dz), q = (s: number) => { const px = x - (dz / l) * s, pz = z + (dx / l) * s, b = tile(px, pz); setBonnGround(b.cx, b.cz, { h: b.h, raise: b.raise.slice().fill(0) }); const h = terrainHeight(px, pz); setBonnGround(b.cx, b.cz, null); return h; }; expect(Math.abs(q(0.8) - q(-0.8)) / 1.6, n).toBeLessThan(0.08); }
  });
  it('Schiffe fahren mit dem Bug voran, rechts und stetig; ihr Rumpf schiebt', () => {
    const w = new Rheinschiffe(), p = rheinPunkt(RHEIN_LANG / 2); w.update(0, p.x, p.z);
    const t = w.update(0, p.x, p.z).filter((q) => q.frei), vor = t.map((q) => [q.x, q.z]); expect(t.length).toBeGreaterThan(0); w.update(1, p.x, p.z);
    t.forEach((q, i) => { const dx = q.x - vor[i][0], dz = q.z - vor[i][1], l = Math.hypot(dx, dz); expect(l).toBeGreaterThan(2); expect(l).toBeLessThan(6.5); expect((dx * Math.sin(q.ry) + dz * Math.cos(q.ry)) / l).toBeGreaterThan(0.97); });
    const s = t[0], a = w.push(s.x + 0.5, s.z, 0.4, RHEIN_Y)!; expect(a).not.toBeNull(); expect(w.push(s.x + 0.5 + a.x * 1.01, s.z + a.z * 1.01, 0.4, RHEIN_Y)).toBeNull();
  });
  it('vom Uferweg kommt man über die Brücke auf jeden Ponton, das Geländer hält', () => {
    for (const l of RHEINUFER) {
      const x0 = (l.a[0] + l.b[0]) / 2, z0 = l.a[1], [, steg] = l.decks!, p = steg.pts, n = Math.hypot(p[3] - p[0], p[5] - p[2]), qx = -(p[5] - p[2]) / n, qz = (p[3] - p[0]) / n;
      for (const k of [0, 0.25, 0.5, 0.75, 0.95]) {
        const x = x0 + p[0] + (p[3] - p[0]) * k, z = z0 + p[2] + (p[5] - p[2]) * k, y = l.y + p[1] + (p[4] - p[1]) * k; let g: number | null = null;
        for (const [a, b] of [[x, z], [x0, z0]]) { const t = tile(a, b), d = deckAt(t.decks, x - t.cx * CHUNK_SIZE, z - t.cz * CHUNK_SIZE, y + 0.5); if (d !== null && (g === null || d > g)) g = d; expect(solidPush(t.solids, x, z, 0.4, y), `${l.model} ${k}`).toBeNull(); }
        expect(g, `${l.model} ${k}`).not.toBeNull(); expect(Math.abs(g! - y), `${l.model} ${k}`).toBeLessThan(0.2);
        if (k === 0.5) expect(solidPush(tile(x + qx, z + qz).solids, x + qx, z + qz, 0.25, y), `${l.model} Geländer`).not.toBeNull();
      }
    }
  });
});
