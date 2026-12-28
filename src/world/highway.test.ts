import { describe, expect, it } from 'vitest';
import { generateChunk } from './city';
import { CHUNK_SIZE } from './dims';
import { HW_ENG, HW_HALF, HW_X0, HW_Z, hwVoll, ROAD_OFFSET, WILD_ROAD_SPACING, highwayHeight } from './terrain';

const cz = Math.floor(HW_Z / CHUNK_SIZE);
/** Autobahn-Modelle rund um die Anschlussstelle bei x ≈ 2300. */
const xr = ROAD_OFFSET + Math.round((2300 - ROAD_OFFSET) / WILD_ROAD_SPACING) * WILD_ROAD_SPACING;
const chunks = Array.from({ length: 7 }, (_, i) => generateChunk(Math.floor(xr / CHUNK_SIZE) + i - 3, cz));
const list = chunks.flatMap((c) => c.furniture ?? []), of = (name: string) => list.filter((f) => f.model === name);

describe('Autobahn-Ausstattung', () => {
  it('Planken und Schutzwand enden an der Anschlussstelle abgesenkt, das tiefe Ende zeigt zur Kreuzung', () => {
    expect(of('Schutzplanke').length).toBeGreaterThan(40);
    for (const name of ['Schutzwand-Ende', 'Planke-Ende-R', 'Planke-Ende-L']) {
      const ends = of(name).filter((f) => Math.abs(f.x - xr) < 40);
      expect(ends.length).toBe(2);
      for (const f of ends) expect(Math.cos(f.ry) * (name === 'Planke-Ende-L' ? -1 : 1) * (xr - f.x), name).toBeGreaterThan(0);
    }
  });

  it('die Stücke folgen der Steigung ohne Stufe am Stoß', () => {
    for (const f of [...of('Schutzplanke'), ...of('Schutzwand')]) {
      const rise = Math.tan(f.tilt!) * Math.cos(f.ry); // je Meter nach +x
      for (const s of [-3, 3]) expect(Math.abs(f.y + rise * s - highwayHeight(f.x + s))).toBeLessThan(0.01);
    }
  });

  it('Tafeln hängen über der eigenen Fahrbahn und zeigen dem ankommenden Verkehr die Schrift', () => {
    const signs = chunks.flatMap((c) => c.labels.filter((l) => l.style === 'motorway'));
    expect(of('Schilderbruecke').length).toBeGreaterThanOrEqual(2);
    expect(signs.length).toBe(of('Schilderbruecke').length * 2);
    for (const l of signs) {
      const east = l.z > HW_Z; // Rechtsverkehr: nach Osten fährt man auf der Seite +z
      expect(Math.sin(l.ry)).toBeCloseTo(east ? -1 : 1);
      expect(l.y - highwayHeight(l.x) - l.h / 2).toBeGreaterThan(5);
    }
  });

  it('vor Bonn enden Planken und Wand vor der Verengung, die Tafeln nennen die Ziele', () => {
    const nah = Array.from({ length: 24 }, (_, i) => generateChunk(Math.floor(HW_X0 / CHUNK_SIZE) + i, cz)), f = nah.flatMap((c) => c.furniture ?? []).filter((q) => Math.abs(q.z - HW_Z) < HW_HALF + 1);
    const planken = f.filter((q) => /^(Schutz|Planke)/.test(q.model)); expect(planken.length).toBeGreaterThan(20); for (const q of planken) expect(q.x).toBeGreaterThan(HW_X0 + HW_ENG - 3);
    expect(f.some((q) => q.model === 'Leitpfosten' && q.x < HW_X0 + 60)).toBe(true); expect([hwVoll(HW_X0), hwVoll(HW_X0 + HW_ENG)]).toEqual([0, 1]);
    const texte = nah.flatMap((c) => c.labels.filter((l) => l.style === 'motorway')).map((l) => l.text); expect(texte).toContain('A1:s:Bonn'); expect(texte).toContain('A1:s:Stadt · Ost');
  });
});
