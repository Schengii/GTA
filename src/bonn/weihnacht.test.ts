import * as THREE from 'three';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { setCarData } from '../vehicles/carData';
import type { Collider } from '../world/city';
import { CHUNK_SIZE } from '../world/dims';
import { SOMMER, WINTER, jahrUniform } from '../world/jahreszeit';
import { Alltag, type AlltagLage } from './alltag';
import { buildTile } from './build';
import { type OrteKachel, readOrte } from './freizeit';
import { setBonnBase, setBonnGround } from './region';
import { type SolidData, solidPush } from './solids';
import { WEIHNACHT } from './weihnachtsplan';

const node = (globalThis as unknown as { process: { getBuiltinModule(n: string): never } }).process, fs = node.getBuiltinModule('node:fs') as { readFileSync(p: string): Uint8Array }, zlib = node.getBuiltinModule('node:zlib') as { gunzipSync(b: Uint8Array): Uint8Array };
const load = (n: string) => new Uint8Array(zlib.gunzipSync(fs.readFileSync(`public/bonn/${n}.bin`)));
const kacheln = new Map<string, SolidData>(); let orte: Map<string, OrteKachel>;
beforeAll(() => {
  for (const f of ['src/bonn/alltag', 'src/bonn/weihnacht', 'src/world/market']) setCarData(Uint8Array.from(fs.readFileSync(`${f}.bin`)).buffer as ArrayBuffer); setBonnBase(load('basis')); orte = readOrte(load('orte'));
  for (const m of WEIHNACHT) for (let cx = Math.floor((m.x - m.r) / CHUNK_SIZE); cx <= Math.floor((m.x + m.r) / CHUNK_SIZE); cx++) for (let cz = Math.floor((m.z - m.r) / CHUNK_SIZE); cz <= Math.floor((m.z + m.r) / CHUNK_SIZE); cz++) {
    const k = `${cx},${cz}`; if (kacheln.has(k)) continue; const b = buildTile(load(`${cx}_${cz}`), cx, cz, orte.get(`${cx}_${cz}`)); setBonnGround(cx, cz, { h: b.h, raise: b.raise, cuts: b.cuts }); kacheln.set(k, b.solids);
  }
}, 60000);
afterEach(() => { jahrUniform.value = SOMMER; });
const stadt = () => ({ has: (k: string) => kacheln.has(k), extraColliders: [] as Collider[], pushOutCircle(x: number, z: number, r: number, y?: number) { for (const s of kacheln.values()) { const p = solidPush(s, x, z, r, y); if (p) return p; } return null; } });
const lage = (px: number, pz: number, mehr: Partial<AlltagLage> = {}): AlltagLage => ({ px, pz, stunde: 18, regen: 0, nacht: 0, wagen: null, ...mehr });
const neu = () => { const scene = new THREE.Scene(), a = new Alltag(scene, stadt() as never, []); a.holeWinter = () => Promise.resolve(WEIHNACHT); return { scene, a }; };
const lauf = (a: Alltag, s: number, u: AlltagLage) => { for (let i = 0; i < s * 10; i++) a.update(0.1, u); };

describe('Weihnachtsmarkt auf echten Kacheln', () => {
  it('steht nur im Winter und verschwindet beim Wechsel der Jahreszeit', async () => {
    const { x, z } = WEIHNACHT[0], { scene, a } = neu(); lauf(a, 2, lage(x, z)); expect(a.orte.map((o) => o.ort.name)).not.toContain('Weihnachtsmarkt Münsterplatz');
    jahrUniform.value = WINTER; lauf(a, 1, lage(x, z)); await Promise.resolve(); await Promise.resolve(); lauf(a, 8, lage(x, z));
    const m = a.orte.find((o) => o.ort.name === 'Weihnachtsmarkt Münsterplatz')!, n = (s: string) => m.ort.dinge.filter((d) => d.m.startsWith(s)).length;
    expect(n('WM-baum')).toBe(1); expect(n('WM-rad-lauf')).toBe(1); expect(n('WM-gondel')).toBe(8); expect(n('WM-huette') + n('WM-imbiss') + n('WM-gluehwein')).toBeGreaterThan(25); expect(a.leute).toBeGreaterThan(8);
    expect(a.staende(x, z, 70).length).toBeGreaterThan(20); expect(a.staende(x, z, 70)[0].winter).toBe(true);
    lauf(a, 1, lage(x, z, { stunde: 23 })); expect(a.staende(x, z, 70).length).toBe(0); // abends sind die Klappen zu, die Hütten bleiben
    jahrUniform.value = SOMMER; lauf(a, 2, lage(x, z)); expect(a.orte.some((o) => o.ort.name.startsWith('Weihnachtsmarkt'))).toBe(false); expect(scene.children.some((c) => c.name.includes('Weihnacht'))).toBe(false);
  });
  it('Hütten stehen frei: nicht ineinander, nicht in Häusern und Bäumen, auf jedem Platz', () => {
    const c = stadt(), frei = (x: number, z: number, r: number) => !c.pushOutCircle(x, z, r);
    for (const m of WEIHNACHT.slice(0, 3)) {
      const o = m.bau(frei), bau = o.dinge.filter((d) => d.hart.length && !/tisch/.test(d.m)); expect(bau.length, o.name).toBeGreaterThan(12);
      const kreise = bau.map((d) => d.hart.map(([a, b, r]) => ({ x: d.x + a * Math.cos(d.ry) + b * Math.sin(d.ry), z: d.z - a * Math.sin(d.ry) + b * Math.cos(d.ry), r })));
      kreise.forEach((k, i) => { for (const p of k) { expect(c.pushOutCircle(p.x, p.z, p.r * 0.8), `${o.name} ${bau[i].m}`).toBeNull(); for (const q of kreise.slice(i + 1).flat()) expect(Math.hypot(p.x - q.x, p.z - q.z), `${o.name} ${bau[i].m}`).toBeGreaterThan(p.r + q.r - 0.4); } });
    }
  });
});
