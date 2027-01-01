import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Objective } from '../gameplay/story';
import { BONN_ROOM } from '../gameplay/bonnShops';
import { CHUNK_SIZE } from '../world/dims';
import { BONN_RAUB, Belagerung, WAFFENRUHE, ZIELE, abstellplatz, kellerausgang, type Tatort } from './raub';
import { buildTile, type BonnBuilt } from './build';
import { bonnHeight, bonnTown, setBonnBase, setBonnGround } from './region';
import { strassenmeter } from './rennen';
import { solidPush } from './solids';
import { SHOPS } from './format';
import { bonnDatei } from './testdaten';
import { BonnTown, bonnDrive } from './town';
import { BELAGERN, Zugriff, belagerPlatz } from './zugriff';

const kacheln = new Map<string, BonnBuilt>();
const kachel = (cx: number, cz: number) => { const k = `${cx}_${cz}`; let b = kacheln.get(k); if (!b) { b = buildTile(bonnDatei(k), cx, cz); setBonnGround(cx, cz, { h: b.h, raise: b.raise, cuts: b.cuts }); kacheln.set(k, b); } return b; };
const um = (x: number, z: number, r: number) => { const l = new Set<BonnBuilt>(); for (const i of [-r, r]) for (const j of [-r, r]) l.add(kachel(Math.floor((x + i) / CHUNK_SIZE), Math.floor((z + j) / CHUNK_SIZE))); return [...l]; };
const frei = (x: number, z: number, r: number) => !um(x, z, r + 2).some((t) => !!solidPush(t.solids, x, z, r, bonnHeight(x, z)) || t.things.colliders.some((c) => c.r > 0 && Math.hypot(c.x - x, c.z - z) < c.r + r));
const P = (p: unknown) => p as { x: number; z: number; h?: number };
let town: BonnTown;
beforeAll(() => { setBonnBase(bonnDatei('basis')); town = new BonnTown(bonnDatei('karte')); Object.assign(bonnTown, { map: town, drive: bonnDrive }); return () => { Object.assign(bonnTown, { map: null, drive: null }); }; });

describe('Bankraub in Bonn', () => {
  it('Kontakt, Wagen und Versteck liegen frei', () => {
    const c = P(BONN_RAUB.contact), h = P(BONN_RAUB.hideout); expect(frei(c.x, c.z, 0.6)).toBe(true); expect(frei(c.x + 3.6, c.z + 3.4, 0.4)).toBe(true); expect(frei(h.x, h.z, 1.5)).toBe(true);
    for (const w of [BONN_RAUB.car, BONN_RAUB.van].map(P)) for (const l of [-1.7, 0, 1.7]) expect(frei(w.x + Math.sin(w.h!) * l, w.z + Math.cos(w.h!) * l, 1), `Wagen ${w.x}, ${w.z}`).toBe(true);
  }, 60_000);

  it('an jedem Ziel gibt es einen Laden, eine Straße und Platz für die Belagerung', () => {
    for (const art of ['bank', 'jewelry'] as const) for (const z of ZIELE[art]) {
      const name = `${art} ${z.x}, ${z.z}`, laden = um(z.x, z.z, 3).flatMap((t) => t.tueren).find((s) => BONN_ROOM[SHOPS[s.art - 1]] === art && Math.hypot(s.x - z.x, s.z - z.z) < 1.5); expect(laden, name).toBeTruthy();
      const d = abstellplatz(z); expect(Math.hypot(d.x - z.x, d.z - z.z), name).toBeLessThan(150); const weg = strassenmeter(town, P(BONN_RAUB.contact), d), heim = strassenmeter(town, d, P(BONN_RAUB.hideout)); expect(weg, name).toBeLessThan(5000); expect(heim, name).toBeLessThan(7000);
      const b = { ...z, frei: (x: number, q: number) => frei(x, q, 0.6) }, plaetze = Array.from({ length: 8 }, (_, i) => belagerPlatz(b, i, BELAGERN)); expect(new Set(plaetze.map((p) => `${p.x.toFixed(1)}_${p.z.toFixed(1)}`)).size, name).toBeGreaterThanOrEqual(6);
      for (const p of plaetze) { expect(b.frei(p.x, p.z), name).toBe(true); expect(Math.hypot(p.x - z.x, p.z - z.z), name).toBeGreaterThan(4.5); }
    }
  }, 60_000);

  it('der Keller führt hinter den Block, möglichst ohne Sicht auf die Tür', () => {
    const o: Tatort = { x: 0, z: 0, nx: 1, nz: 0 }, p = kellerausgang(o, (x, z) => ({ x, z }), (x) => x < -50, (_a, _b, _x, z) => z > -20)!; expect(p.x).toBeLessThan(-50); expect(p.z).toBeLessThanOrEqual(-20);
    expect(kellerausgang(o, (x, z) => ({ x, z }), () => false, () => false)).toBeNull();
  });

  it('solange der Spieler drin ist, wird umstellt und nicht geschossen; Geiseln bringen eine Waffenruhe', () => {
    const scene = new THREE.Scene(), z = new Zugriff(), halten = vi.fn(), l = new Belagerung({ scene, boden: () => 0, frei: () => true, zugriff: () => z, halten }), o = ZIELE.bank[0], hold = { type: 'hold' } as Objective;
    l.update(0.1, hold, o, true, 4); expect(z.belagert).not.toBeNull(); expect(halten).toHaveBeenCalled(); const beamter = { kraft: 'sek', x: o.x + 30, z: o.z } as never; expect(z.schiesst(beamter)).toBe(false); const a = z.auftrag(beamter)!; expect(Math.hypot(a.x - o.x, a.z - o.z)).toBeCloseTo(BELAGERN, 0); expect(z.auftrag(beamter)).toMatchObject({ x: a.x, z: a.z });
    l.update(0.1, null, o, false, 4); expect(z.belagert).toBeNull(); // Ausbruch: Sie greifen sofort ein
    l.update(0.1, hold, o, true, 4); l.freilassen(o); expect(l.geiseln).toHaveLength(4); for (let t = 0; t < WAFFENRUHE - 1; t += 0.1) l.update(0.1, null, o, false, 3); expect(z.belagert).not.toBeNull(); expect(l.geiseln.every((g) => Math.hypot(g.x - o.x, g.z - o.z) > 8)).toBe(true);
    for (let t = 0; t < 20; t += 0.1) l.update(0.1, null, null, false, 3); expect(z.belagert).toBeNull(); expect(l.geiseln).toHaveLength(0); expect(scene.children).toHaveLength(0);
  });
});
