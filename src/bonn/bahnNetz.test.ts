import { beforeAll, describe, expect, it } from 'vitest';
import { type Betrieb as B, Betrieb, type Kurs, liesNetz, STUMPF, zugLaenge, zugTeile } from './bahnNetz';
import { setBonnBase } from './region';

const node = (globalThis as unknown as { process: { getBuiltinModule(n: string): never } }).process, fs = node.getBuiltinModule('node:fs') as { readFileSync(p: string): Uint8Array }, zlib = node.getBuiltinModule('node:zlib') as { gunzipSync(b: Uint8Array): Uint8Array };
const load = (n: string) => new Uint8Array(zlib.gunzipSync(fs.readFileSync(`public/bonn/${n}.bin`)));
let K: Kurs[] = []; beforeAll(() => { setBonnBase(load('basis')); K = liesNetz(load('bahn')); });
const fern = { x: 1e6, z: 0, hindernisse: [], gruen: () => true, sichtbar: () => false };

describe('Bahnen in Bonn', () => {
  it('neun Linien in beiden Richtungen, Halte in Fahrtrichtung geordnet', () => {
    expect(K.length).toBe(18); expect(new Set(K.map((k) => k.linie)).size).toBe(9);
    for (const k of K) { expect(k.gegen?.gegen, k.linie).toBe(k); expect(k.halte.length).toBeGreaterThan(4); k.halte.forEach((h, i) => { expect(h.s).toBeLessThanOrEqual(k.laenge); if (i) expect(h.s - k.halte[i - 1].s, `${k.linie} ${h.name}`).toBeGreaterThan(29); }); }
    expect(K.find((k) => k.linie === '16')!.halte.find((h) => h.name === 'Universität / Markt')!.tief).toBe(true); expect(K.find((k) => k.linie === '66')!.halte.find((h) => h.name === 'Rheinaue')!.tief).toBe(false);
  });
  it('kein Punkt steiler als 10 %, tief im Tunnel unter dem Gelände', () => { for (const k of K) for (let i = 1; i < k.n; i++) { expect(Math.abs(k.y[i] - k.y[i - 1])).toBeLessThan(0.1 * (k.s[i] - k.s[i - 1]) + 0.02); expect(k.tief[i] > STUMPF && !(k.art[i] & 1)).toBe(false); } });
  it('Wagenteile bleiben auch im Bogen am Gleis und hängen zusammen', () => {
    for (const k of [K[0], K.find((q) => q.linie === '61')!]) for (let s = 60; s < k.laenge - 5; s += 37) {
      const t = zugTeile(k, s), n = t.filter((q) => q.art !== 'balg'), p = k.punkt(s); expect(Math.hypot(n[0].x + Math.sin(n[0].heading) * n[0].len / 2 - p.x, n[0].z + Math.cos(n[0].heading) * n[0].len / 2 - p.z), `${k.linie} ${s}`).toBeLessThan(2.2);
      for (let i = 1; i < n.length; i++) { const d = Math.hypot(n[i].x - n[i - 1].x, n[i].z - n[i - 1].z), soll = (n[i].len + n[i - 1].len) / 2 + 0.7; expect(d).toBeGreaterThan(soll * 0.85); expect(d).toBeLessThan(soll + 0.35); }
    }
  });
  it('eine halbe Stunde Betrieb: alle Züge kommen voran, halten mit offenen Türen und stehen nie ineinander', () => {
    const b: B = new Betrieb(K), auf = new Map<number, number>(); b.onDoors = (a, z) => { if (a) { auf.set(z.nr, (auf.get(z.nr) ?? 0) + 1); expect(Math.abs(z.s - Math.min(z.kurs.laenge - 1, z.kurs.halte[z.nextStop].s + zugLaenge(z.kurs.bauart) / 2))).toBeLessThan(0.5); } };
    let eng = 0; for (let t = 0; t < 1800; t += 0.2) { b.update(0.2, fern); if (Math.round(t * 5) % 300 === 0) for (const z of b.zuege) for (const o of b.zuege) if (o.nr > z.nr && o.kurs !== z.kurs.gegen && Math.hypot((o.p.x + o.e.x - z.p.x - z.e.x) / 2, (o.p.z + o.e.z - z.p.z - z.e.z) / 2) < 14 && (o.p.x - o.e.x) * (z.p.x - z.e.x) + (o.p.z - o.e.z) * (z.p.z - z.e.z) > 500) eng++; }
    const faul = b.zuege.filter((z) => (auf.get(z.nr) ?? 0) < 8); expect(faul.map((z) => `${z.kurs.linie} ${z.kurs.nach} ${Math.round(z.s)}/${Math.round(z.kurs.laenge)} ${auf.get(z.nr) ?? 0} Halte`)).toEqual([]); expect(eng).toBeLessThan(6);
  });
});
