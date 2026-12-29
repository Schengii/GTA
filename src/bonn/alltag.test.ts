import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { setCarData } from '../vehicles/carData';
import type { Collider } from '../world/city';
import { CHUNK_SIZE } from '../world/dims';
import { Alltag, type AlltagLage } from './alltag';
import { AUE_TISCHE } from './aue';
import { schulen } from './alltagStart';
import { GAERTEN } from './alltagsplan';
import { buildTile } from './build';
import { type OrteKachel, readOrte } from './freizeit';
import { setBonnBase, setBonnGround } from './region';
import { type SolidData, solidPush } from './solids';

const node = (globalThis as unknown as { process: { getBuiltinModule(n: string): never } }).process, fs = node.getBuiltinModule('node:fs') as { readFileSync(p: string): Uint8Array }, zlib = node.getBuiltinModule('node:zlib') as { gunzipSync(b: Uint8Array): Uint8Array };
const load = (n: string) => new Uint8Array(zlib.gunzipSync(fs.readFileSync(`public/bonn/${n}.bin`)));
let orte: Map<string, OrteKachel>; const kacheln = new Map<string, SolidData>();
beforeAll(() => { for (const f of ['src/bonn/alltag', 'src/world/market']) setCarData(Uint8Array.from(fs.readFileSync(`${f}.bin`)).buffer as ArrayBuffer); setBonnBase(load('basis')); orte = readOrte(load('orte')); });
/** Lädt die echten Kacheln um eine Stelle: Boden und Hindernisse wie im Spiel. */
function lade(x: number, z: number, r: number) {
  for (let cx = Math.floor((x - r) / CHUNK_SIZE); cx <= Math.floor((x + r) / CHUNK_SIZE); cx++) for (let cz = Math.floor((z - r) / CHUNK_SIZE); cz <= Math.floor((z + r) / CHUNK_SIZE); cz++) {
    const k = `${cx},${cz}`; if (kacheln.has(k)) continue; const b = buildTile(load(`${cx}_${cz}`), cx, cz, orte.get(`${cx}_${cz}`)); setBonnGround(cx, cz, { h: b.h, raise: b.raise, cuts: b.cuts }); kacheln.set(k, b.solids);
  }
}
const stadt = () => ({ has: (k: string) => kacheln.has(k), extraColliders: [] as Collider[], pushOutCircle(x: number, z: number, r: number, y?: number) { let hit: { x: number; z: number } | null = null; for (const s of kacheln.values()) { const p = solidPush(s, x, z, r, y); if (p) hit = p; } return hit; } });
const lage = (px: number, pz: number, mehr: Partial<AlltagLage> = {}): AlltagLage => ({ px, pz, stunde: 12, regen: 0, nacht: 0, wagen: null, ...mehr });

describe('Alltag in Bonn auf echten Kacheln', () => {
  it('Wochenmarkt steht mittags mit Kundschaft und ist nachts abgebaut', () => {
    const x = -9956, z = -437; lade(x, z, 40); const scene = new THREE.Scene(), c = stadt(), a = new Alltag(scene, c, []), lauf = (s: number, u: AlltagLage) => { for (let i = 0; i < s * 10; i++) a.update(0.1, u); };
    lauf(8, lage(x, z)); expect(a.staende(x, z, 60).length).toBeGreaterThan(15); expect(a.leute).toBeGreaterThan(6); expect(c.extraColliders.some((q) => q.r > 0)).toBe(true);
    a.schreck(x, z); lauf(15, lage(x, z)); expect(a.leute).toBe(0);
    lauf(60, lage(x, z, { stunde: 21 })); expect(a.staende(x, z, 60).length).toBe(0); expect(c.extraColliders.every((q) => q.r < 0)).toBe(true);
    a.update(1, lage(x + 900, z)); expect(scene.children.length).toBe(0); expect(c.extraColliders.length).toBe(0);
  });
  it('In jedem Biergarten stehen Tische, abends sitzen Gäste daran', () => {
    for (const g of GAERTEN) {
      const x = g.ring.reduce((s, p) => s + p[0], 0) / g.ring.length, z = g.ring.reduce((s, p) => s + p[1], 0) / g.ring.length; lade(x, z, 45); const c = stadt(), a = new Alltag(new THREE.Scene(), c, []); for (let i = 0; i < 60; i++) a.update(0.1, lage(x, z, { stunde: Math.min(19.5, g.zeit[1] - 1) }));
      const m = (n: string) => a.orte[0].ort.dinge.filter((d) => d.m === n).length; expect(m('AL-ausschank'), g.name).toBe(1); expect(m('AL-garnitur'), g.name).toBeGreaterThan(g.name === 'Bastei' ? 0 : 3); expect(a.leute, g.name).toBeGreaterThan(5);
    }
  });
  it('Hofgarten und Rheinaue sind belebt, an Schulen warten Eltern', () => {
    lade(-9775, -120, 110); lade(-7254, 2432, 40); const s = schulen(orte); expect(s.length).toBeGreaterThan(150); const a = new Alltag(new THREE.Scene(), stadt(), [], AUE_TISCHE), t = (x: number, z: number, stunde: number) => { for (let i = 0; i < 60; i++) a.update(0.1, lage(x, z, { stunde })); return a.leute; };
    expect(t(-9775, -120, 18)).toBeGreaterThan(12); expect(t(-7254, 2432, 20)).toBeGreaterThan(14);
    let ohne = 0; const probe = s.filter((_, i) => i % 9 === 0); for (const q of probe) { lade(q.x, q.z, 12); const b = new Alltag(new THREE.Scene(), stadt(), [q]); for (let i = 0; i < 30; i++) b.update(0.1, lage(q.x, q.z, { stunde: 7.8 })); if (!b.leute) ohne++; } expect(ohne).toBeLessThan(probe.length / 3);
  });
});
