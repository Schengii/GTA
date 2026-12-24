import type * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { carModel } from '../vehicles/carData';
import { CHUNK_SIZE, generateChunk, SIDEWALK_H, type ChunkData } from './city';
import { specialGeometry } from './specialScene';
import type { Owned, Special } from './specials';
import { isCityChunk } from './terrain';
import { AIRPORT_CENTER } from './airport';
import { bridgesBetween } from './bridgeArch';
import { FB, FB_DECK } from './footbridge';
import { OP, OP_REACH, profileAt } from './overpass';
import './wild';

const LISTS = ['buildings', 'trims', 'props', 'gables', 'roofs', 'glows', 'shops', 'antennas'] as const;
const chunks: ChunkData[] = [];
for (let cx = -4; cx <= 4; cx++) for (let cz = -4; cz <= 4; cz++) if (isCityChunk(cx, cz)) chunks.push(generateChunk(cx, cz));
// dazu beide Flughäfen und eine Bogenbrücke im Umland
const arch = bridgesBetween(-6000, 0).at(-1)!, far = new Set([[AIRPORT_CENTER.x, AIRPORT_CENTER.z], [2238, -565], [1992, -600], [2212, -613], [-1215, -6], [-1268, -14], [-1135, -50], [-1290, -283], [arch.xc, arch.zr]].map(([x, z]) => `${Math.floor(x / CHUNK_SIZE)},${Math.floor(z / CHUNK_SIZE)}`));
for (const k of far) { const [cx, cz] = k.split(',').map(Number); if (!isCityChunk(cx, cz)) chunks.push(generateChunk(cx, cz)); }
const all = chunks.flatMap((d) => d.specials), geos = new Map<string, THREE.BufferGeometry>();
const geo = (s: Special) => { const k = s.model + !!s.mirror; if (!geos.has(k)) geos.set(k, specialGeometry(s.model, s.mirror)); return geos.get(k)!; };
const name = (s: Special) => `${s.model} ${s.x.toFixed(0)}, ${s.z.toFixed(0)}`;

describe('Sondergebäude aus Blender', () => {
  it('haben ein Modell und stehen an vielen Orten', () => {
    expect(all.length).toBeGreaterThan(300);
    expect(all.filter((s) => !carModel(s.model)).map(name)).toEqual([]);
    for (const m of ['Kirche', 'Schule', 'Bankhaus', 'Hotel', 'Krankenhaus', 'Feuerwache', 'Rettungswache', 'Polizeiwache', 'Polizeipraesidium', 'Bibliothek', 'Cafe', 'Juwelier', 'Gartenhaus-A', 'Gartenhaus-B', 'Gartenhaus-C']) expect(all.some((s) => s.model === m), m).toBe(true);
  });

  it('gehören zum selben Chunk wie ihre einfachen Teile, keins steht ohne einfachen Bau', () => {
    for (const d of chunks) {
      const used = new Set(LISTS.flatMap((k) => (d[k] as Owned[]).map((o) => o.sp)));
      for (const sp of used) if (sp) expect(d.specials, name(sp)).toContain(sp);
      const lonely = d.specials.filter((s) => !used.has(s) && !d.specials.some((o) => o !== s && used.has(o) && o.x === s.x && o.z === s.z));
      expect(lonely.map(name)).toEqual([]);
    }
  });

  it('lassen den Weg zur Tür frei: 1,2 m breit bis unter 2 m Höhe', () => {
    const bad: string[] = [];
    for (const d of chunks) for (const door of d.shops) for (const s of d.specials) {
      if (s.model === 'Ueberfuehrung') { // Läden neben der Rampe: Der Gehweg zwischen Mauer und Haus ist schmal, aber begehbar (Türpunkt mindestens 0,5 m vor der Mauer)
        const [along, across] = s.mirror ? [door.x - s.x, door.z - s.z] : [door.z - s.z, door.x - s.x];
        if (Math.abs(along) < OP_REACH && Math.abs(across) < OP.half + 0.5) bad.push(`${name(s)} vor ${door.kind}`);
        continue;
      }
      if (Math.hypot(s.x - door.x, s.z - door.z) > 32) continue;
      const p = geo(s).attributes.position, c = Math.cos(s.ry), n = Math.sin(s.ry), [ax, ay, az] = [s.sx ?? 1, s.sy ?? 1, s.sz ?? 1];
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i) * ay + s.y - SIDEWALK_H;
        if (y < 0.35 || y > 2) continue;
        const lx = p.getX(i) * ax, lz = p.getZ(i) * az, dx = s.x + lx * c + lz * n - door.x, dz = s.z - lx * n + lz * c - door.z;
        if (Math.abs(dx * door.nz - dz * door.nx) < 0.6 && Math.abs(dx * door.nx + dz * door.nz - 0.4) < 0.9) { bad.push(`${name(s)} vor ${door.kind}`); break; }
      }
    }
    expect(bad).toEqual([]);
  });

  it('zeigen gespiegelt wie ungespiegelt nach außen (Dreiecke laufen in Richtung ihrer Normalen)', () => {
    for (const mirror of [false, true]) {
      const g = specialGeometry('Hotel', mirror), p = g.attributes.position.array, n = g.attributes.normal.array;
      let good = 0;
      for (let i = 0; i < p.length; i += 9) {
        const u = [p[i + 3] - p[i], p[i + 4] - p[i + 1], p[i + 5] - p[i + 2]], v = [p[i + 6] - p[i], p[i + 7] - p[i + 1], p[i + 8] - p[i + 2]];
        if ((u[1] * v[2] - u[2] * v[1]) * n[i] + (u[2] * v[0] - u[0] * v[2]) * n[i + 1] + (u[0] * v[1] - u[1] * v[0]) * n[i + 2] >= 0) good++;
      }
      expect(good / (p.length / 9)).toBeGreaterThan(0.99);
    }
  });

  it('decken Flughäfen, Bahnhöfe und Brücken ab', () => {
    const there = new Set(all.map((s) => s.model));
    for (const m of ['Terminal', 'Kontrollturm', 'Hangar-36', 'Stadtterminal', 'Kontrollturm-Stadt', 'Hauptbahnhof', 'Gleishalle', 'Bahnhofsportal', 'Fahrkartenhaus', 'Bahnhofshotel', 'Postamt', 'Ueberfuehrung', 'Flussbruecke', 'Bogenbruecke']) expect(there.has(m), m).toBe(true);
  });

  /** Dreiecke des Modells, deren Umfang in den Kasten [x0, x1, y0, y1, z0, z1] ragt (`lift`: Höhe der Fahrbahn an z). */
  const inside = (model: string, [x0, x1, y0, y1, z0, z1]: number[], lift = (_z: number) => 0) => {
    const p = specialGeometry(model).attributes.position; let n = 0;
    for (let i = 0; i < p.count; i += 3) {
      const at = [0, 1, 2].map((k) => [p.getX(i + k), p.getY(i + k) - lift(p.getZ(i + k)), p.getZ(i + k)]), over = (k: number, a: number, b: number) => Math.max(...at.map((q) => q[k])) > a && Math.min(...at.map((q) => q[k])) < b;
      if (over(0, x0, x1) && over(1, y0, y1) && over(2, z0, z1)) n++;
    }
    return n;
  };
  it('Brücken lassen Fahrbahn, Durchfahrt und Gehweg frei', () => {
    const deck = (z: number) => Math.max(profileAt(z), 0);
    expect(inside('Ueberfuehrung', [-4.6, 4.6, 0.1, 4.5, -OP_REACH, OP_REACH], deck), 'auf der Hochstraße').toBe(0);
    expect(inside('Ueberfuehrung', [-OP.half, OP.half, 0.05, 3.2, -7, 7]), 'unter der Hochstraße').toBe(0);
    expect(inside('Bogenbruecke', [-38, 38, 0.15, 4.3, -4.6, 4.6]), 'auf der Bogenbrücke').toBe(0);
    expect(inside('Fussgaengersteg', [-0.9, 0.9, FB_DECK + 0.05, FB_DECK + 2.4, -FB.flat, FB.flat]), 'auf dem Steg').toBe(0);
    expect(inside('Fussgaengersteg', [-FB.width / 2, FB.width / 2, 0.05, 4.4, -6.6, 6.6]), 'unter dem Steg').toBe(0);
  });

  it('bleiben bezahlbar: kein Modell über 18 000 Dreiecke (Gefängnismauer als ganzer Blockring 28 000)', () => {
    for (const s of all) expect(geo(s).attributes.position.count / 3, s.model).toBeLessThan(s.model === 'Gefaengnismauer' ? 28000 : 18000);
  });
});
