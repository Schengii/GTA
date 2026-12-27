import { beforeAll, describe, expect, it } from 'vitest';
import { carModel } from '../vehicles/carData';
import { FAEHREN, FAEHRANLEGER, Faehren } from './faehren';
import { bonnCoarse, setBonnBase } from './region';
import { RHEIN_Y, Rheinschiffe } from './rhein';

const node = (globalThis as unknown as { process: { getBuiltinModule(n: string): never } }).process, fs = node.getBuiltinModule('node:fs') as { readFileSync(p: string): Uint8Array }, zlib = node.getBuiltinModule('node:zlib') as { gunzipSync(b: Uint8Array): Uint8Array };
beforeAll(() => { setBonnBase(new Uint8Array(zlib.gunzipSync(fs.readFileSync('public/bonn/basis.bin')))); });

describe('Fähren in Bonn', () => {
  it('jede Fassung und jeder Anleger hat ein Modell', () => {
    for (const l of FAEHRANLEGER) expect(carModel(l.model), l.model).toBeTruthy(); const w = new Faehren({ kreuzt: () => false }), da = new Set<string>();
    for (let t = 0; t < 1200; t++) for (const l of FAEHREN) for (const s of w.update(0.25, l.a.x, l.a.z)) da.add(s.model); for (const m of da) expect(carModel(m), m).toBeTruthy(); expect(da.size).toBe(9);
  });
  it('sie pendeln stetig zwischen den Ufern und fahren in der Strommitte im tiefen Wasser', () => {
    const w = new Faehren({ kreuzt: () => false }); for (const l of FAEHREN) {
      const d = Math.hypot(l.a.x - l.b.x, l.a.z - l.b.z); let vor: { x: number; z: number; ry: number } | null = null, a = false, b = false;
      for (let t = 0; t < 2400; t++) { const s = w.update(0.25, l.a.x, l.a.z).find((q) => q.model.startsWith(l.model)); expect(s, l.model).toBeTruthy(); if (vor) { expect(Math.hypot(s!.x - vor.x, s!.z - vor.z)).toBeLessThan(l.v * 0.5); expect(Math.abs(s!.ry - vor.ry)).toBeLessThan(0.02); } vor = { x: s!.x, z: s!.z, ry: s!.ry }; if (Math.hypot(s!.x - l.a.x, s!.z - l.a.z) < 0.5) a = true; if (Math.hypot(s!.x - l.b.x, s!.z - l.b.z) < 0.5) b = true; }
      expect(a && b, l.model).toBe(true); expect(d).toBeGreaterThan(20); if (l.rhein) for (const k of [0.3, 0.5, 0.7]) expect(bonnCoarse(l.a.x + (l.b.x - l.a.x) * k, l.a.z + (l.b.z - l.a.z) * k), `${l.model} ${k}`).toBeLessThan(RHEIN_Y - 0.8);
    }
  });
  it('kommt keinem Schiff in die Quere und fährt trotzdem', () => {
    const r = new Rheinschiffe(), w = new Faehren(r); let nah = 1e9, fahrten = 0; const alt = new Map<string, boolean>();
    for (let t = 0; t < 7200; t++) for (const l of FAEHREN.slice(0, 3)) {
      const x = (l.a.x + l.b.x) / 2, z = (l.a.z + l.b.z) / 2, s = w.update(l === FAEHREN[0] ? 0.5 : 0, x, z).find((q) => q.model.startsWith(l.model))!, steht = s.model.endsWith('liegt'); if (!steht && alt.get(l.model)) fahrten++; alt.set(l.model, steht); if (steht) { r.update(l === FAEHREN[0] ? 0.5 : 0, x, z); continue; }
      for (const q of r.update(l === FAEHREN[0] ? 0.5 : 0, x, z)) if (q.frei) nah = Math.min(nah, Math.hypot(q.x - s.x, q.z - s.z));
    }
    expect(fahrten).toBeGreaterThan(20); expect(nah).toBeGreaterThan(75);
  }, 20000);
});
