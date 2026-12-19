import { describe, expect, it } from 'vitest';
import { generateChunk } from './city';
import { BLOCK, CELL, ROAD } from './dims';
import { canLeave, segmentFrom } from './network';
import { isCityChunk } from './terrain';
import { guideRows, guideTurn } from './roadSigns';
import { SIGNS } from '../render/trafficSigns';
import { stripePolygons } from '../render/trafficKit';

const chunks = (() => { const out = []; for (let cx = -3; cx <= 3; cx++) for (let cz = -3; cz <= 3; cz++) if (isCityChunk(cx, cz)) out.push(generateChunk(cx, cz)); return out; })();
const RC = BLOCK + ROAD / 2;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

/** Abschnitt, an dessen Anfang ein dem Fahrer zugewandtes Schild steht: nächste Kreuzung, die in Blickrichtung des Schilds liegt. */
function entryOf(l: { x: number; z: number; ry: number }) {
  const dx = -Math.round(Math.sin(l.ry)), dz = -Math.round(Math.cos(l.ry)); // Fahrtrichtung
  return { i: Math.round((l.x - dx * 13 - RC) / CELL), j: Math.round((l.z - dz * 13 - RC) / CELL), dx, dz };
}

describe('Beschilderung nach Straßennetz', () => {
  const labels = chunks.flatMap((c) => c.labels);
  it('Sackgasse, Einfahrt verboten und Tempo-30-Zone stehen am richtigen Abschnitt', () => {
    const count = { dead: 0, closed: 0, zone: 0 };
    for (const l of labels) {
      if (l.style !== 'dead' && l.style !== 'closed' && l.style !== 'zone') continue;
      const e = entryOf(l), seg = segmentFrom(e.i, e.j, e.dx, e.dz), open = canLeave(e.i, e.j, e.dx, e.dz);
      count[l.style]++;
      if (l.style === 'dead') { expect(seg.type).toBe('deadend'); expect(open).toBe(true); }
      if (l.style === 'closed') { expect(seg.type).toBe('oneway'); expect(open).toBe(false); }
      if (l.style === 'zone') expect(seg.type).toBe('side');
    }
    for (const n of Object.values(count)) expect(n).toBeGreaterThan(5);
  });

  it('der Pfeil der Einbahnstraße zeigt in die erlaubte Richtung', () => {
    let n = 0;
    for (const l of labels) if (l.style === 'oneway') {
      // Betrachter schaut gegen die Tafelnormale (sin, cos); links davon liegt (-cos, sin)
      const dx = -Math.round(Math.cos(l.ry)), dz = Math.round(Math.sin(l.ry));
      const i = Math.round((l.x - dx * 13 - RC) / CELL), j = Math.round((l.z - dz * 13 - RC) / CELL);
      expect(segmentFrom(i, j, dx, dz).type).toBe('oneway');
      expect(canLeave(i, j, dx, dz)).toBe(true);
      n++;
    }
    expect(n).toBeGreaterThan(5);
  });

  it('Verkehrszeichen stehen nicht in der Schleppkurve rechts abbiegender Busse', () => {
    const R = 24, LANE = 3.5, HALF = 1.3;
    for (const l of labels) if (['dead', 'closed', 'zone', 'oneway', 'living', 'narrow'].includes(l.style) && l.sign !== undefined) {
      const rel = (v: number) => Math.abs(v - RC - CELL * Math.round((v - RC) / CELL)), d = Math.hypot(LANE + R - rel(l.x), LANE + R - rel(l.z));
      if (rel(l.x) < LANE + R && rel(l.z) < LANE + R) expect(Math.abs(d - R), `${l.style} ${l.x} ${l.z}`).toBeGreaterThan(HALF + 0.3);
    }
  });

  it('jede Tafel mit Kennung hat ihren Mast, Kennungen sind je Chunk eindeutig', () => {
    for (const c of chunks) {
      const posts = c.colliders.filter((o) => o.sign !== undefined), ids = new Set(posts.map((o) => o.sign));
      expect(ids.size).toBe(posts.length);
      for (const l of c.labels) if (l.sign !== undefined) {
        const o = posts.find((q) => q.sign === l.sign)!;
        expect(o).toBeDefined();
        expect(Math.hypot(o.x - l.x, o.z - l.z)).toBeLessThan(4.5);
      }
    }
  });

  it('Wegweiser hängen hoch genug für Busse und nennen nur Ziele vor oder neben dem Fahrer', () => {
    const guides = labels.filter((l) => l.style === 'guide');
    expect(guides.length).toBeGreaterThan(10);
    for (const l of guides) expect(l.y - l.h / 2).toBeGreaterThan(4.2);
    expect(guideTurn(0, 0, 1, 0, { x: 500, z: 100 })).toBe('s');
    expect(guideTurn(0, 0, 1, 0, { x: 100, z: 500 })).toBe('r'); // Fahrt nach +x: rechts ist +z
    expect(guideTurn(0, 0, 1, 0, { x: 100, z: -500 })).toBe('l');
    expect(guideTurn(0, 0, 1, 0, { x: -500, z: 0 })).toBeNull();
    for (const [dx, dz] of DIRS) expect(guideRows(55, 55, dx, dz).length).toBeLessThanOrEqual(3);
  });

  it('jedes verwendete Verkehrszeichen hat eine Zeichnung', () => {
    const other = /^(street|number|poster|shop|ground|track|andreas|guide)/;
    for (const s of new Set(labels.map((l) => l.style))) if (!other.test(s)) expect(SIGNS[s], s).toBeDefined();
  });

  it('Schrägstreifen der Bake bleiben auf der Tafel', () => {
    const polys = stripePolygons(0.25, 1, 0.17);
    expect(polys.length).toBeGreaterThan(2);
    for (const [x, y] of polys.flat()) { expect(Math.abs(x)).toBeLessThanOrEqual(0.1251); expect(Math.abs(y)).toBeLessThanOrEqual(0.5001); }
  });
});
