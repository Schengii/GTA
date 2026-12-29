import { beforeAll, describe, expect, it } from 'vitest';
import { carModel } from '../vehicles/carData';
import { CHUNK_SIZE } from '../world/dims';
import { facadeGeometry } from '../world/facadeScene';
import { buildTile, type BonnBuilt } from './build';
import { deckAt } from './buildParts';
import { klarGeometry } from './durchsicht';
import { AUE, GLASHALTE, HALTE, HALTESTELLEN, STEIG, aueSteig, schiene } from './halte';
import { bonnSurface, setBonnBase, setBonnGround } from './region';
import { solidPush } from './solids';

const node = (globalThis as unknown as { process: { getBuiltinModule(n: string): never } }).process, fs = node.getBuiltinModule('node:fs') as { readFileSync(p: string): Uint8Array }, zlib = node.getBuiltinModule('node:zlib') as { gunzipSync(b: Uint8Array): Uint8Array };
const load = (n: string) => new Uint8Array(zlib.gunzipSync(fs.readFileSync(`public/bonn/${n}.bin`))), kacheln = new Map<string, BonnBuilt>();
const kachel = (x: number, z: number) => {
  const cx = Math.floor(x / CHUNK_SIZE), cz = Math.floor(z / CHUNK_SIZE), k = `${cx}_${cz}`; let b = kacheln.get(k); if (b) return b; b = buildTile(load(k), cx, cz); kacheln.set(k, b);
  const { decks } = b, ox = cx * CHUNK_SIZE, oz = cz * CHUNK_SIZE; setBonnGround(cx, cz, { h: b.h, raise: b.raise, ...(b.cuts.length && { cuts: b.cuts }), ...(decks.length && { deck: (px: number, pz: number, y: number) => deckAt(decks, px - ox, pz - oz, y) }) }); return b;
};
beforeAll(() => setBonnBase(load('basis')));

describe('Bonn: Haltestellen an der B9', () => {
  it('von der Straße führt über Übergang und Rampe ein freier Weg bis ans Ende jedes Bahnsteigs', () => {
    const fehler: string[] = [];
    for (const h of HALTE) for (const seite of [-1, 1]) {
      const r = Math.sign(h.rampe), ende = r > 0 ? h.steig[0] : h.steig[1]; let y = NaN;
      for (let s = h.rampe + r * 3; r > 0 ? s > ende + 0.6 : s < ende - 0.6; s -= r * 0.5) {
        const v = 4.6 * seite, x = h.at[0] + h.u[0] * s - h.u[1] * v, z = h.at[1] + h.u[1] * s + h.u[0] * v, b = kachel(x, z), g = bonnSurface(x, z, Number.isNaN(y) ? Infinity : y + 0.4);
        if (Math.abs(g - y) > 0.12) fehler.push(`${h.model} Stufe ${(g - y).toFixed(2)} bei ${s.toFixed(1)}`); if (solidPush(b.solids, x, z, 0.35, g + 0.1)) fehler.push(`${h.model} versperrt bei ${s.toFixed(1)}/${v}`); y = g;
      }
      expect(y - h.y - schiene(h, ende)).toBeCloseTo(STEIG, 1);
    }
    expect(fehler).toEqual([]);
  });
  it('Tannenbusch Süd und Mitte: die Steige liegen auf Höhe des Modells, und an Dächern, Sitzen und Leuchten vorbei bleibt ein freier Weg', () => {
    const fehler: string[] = [];
    for (const h of GLASHALTE) for (const [a, b, kante, ruecken] of h.steige) for (const quer of h.mittig ? [kante + 0.75, ruecken - 0.75] : [kante + Math.sign(ruecken - kante) * 1.1]) for (let s = a + 4; s < b - 4; s += 0.5) { // an beiden Enden 4 m Rampe
      const x = h.at[0] + h.u[0] * s - h.u[1] * quer, z = h.at[1] + h.u[1] * s + h.u[0] * quer, tile = kachel(x, z), g = bonnSurface(x, z, h.y + 0.6);
      if (Math.abs(g - h.y) > 0.15) fehler.push(`${h.model} Höhe ${g.toFixed(2)} bei ${s.toFixed(1)}/${quer}`); if (solidPush(tile.solids, x, z, 0.35, g + 0.1)) fehler.push(`${h.model} versperrt bei ${s.toFixed(1)}/${quer}`);
    }
    expect(fehler).toEqual([]);
  });
  it('Rheinaue: vom Platz unter der Brücke führen Stufen und Rampe ohne Hindernis auf den Bahnsteig, der Rollsteig daneben auch', () => {
    const fehler: string[] = [], welt = (s: number, v: number) => [AUE.at[0] + AUE.u[0] * s - AUE.u[1] * v, AUE.at[1] + AUE.u[1] * s + AUE.u[0] * v]; for (const s of [-100, 0, 47]) kachel(...(welt(s, 0) as [number, number]));
    for (const quer of [-0.9, 1.63]) {
      let y = NaN; for (let s = -100; s < 46; s += 0.25) {
        const [x, z] = welt(s, s < -41 ? quer : -1.2), b = kachel(x, z), g = bonnSurface(x, z, Number.isNaN(y) ? 12.5 : y + 0.4);
        if (Math.abs(g - y) > 0.3) fehler.push(`Stufe ${(g - y).toFixed(2)} bei ${s}/${quer}`); if (solidPush(b.solids, x, z, 0.35, g + 0.1)) fehler.push(`versperrt bei ${s}/${quer}`); y = g;
      }
      expect(y).toBeCloseTo(aueSteig(46), 1);
    }
    expect(fehler).toEqual([]); const [x, z] = welt(-80, 0); kachel(x, z); expect(bonnSurface(x, z, 20)).toBeGreaterThan(16.8); // oben auf der Decke zwischen den Gleisen
    const [a, b] = welt(-55, 6.28); expect(solidPush(kachel(a, b).solids, a, b, 0.3, 17)).toBeTruthy(); // Leitwand zur Autobahn
  });
  it('die Scheiben sind durchsichtig und fehlen in der gemeinsamen Szene', () => {
    for (const l of HALTESTELLEN) {
      const klar = klarGeometry(l.model)!, rest = facadeGeometry(l.model), alle = carModel(l.model)!.parts.reduce((s, p) => s + p.g.attributes.position.count, 0);
      expect(klar.attributes.position.count).toBeGreaterThan(150); expect(klar.attributes.position.count + rest.attributes.position.count).toBe(alle);
    }
  });
});
