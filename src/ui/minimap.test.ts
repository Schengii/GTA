import { describe, expect, it } from 'vitest';
import { WILD_LABELS, districtLabels, placeLabel, roadLines } from './minimap';
import { bigMapDots, landmarkDots, type MapSource } from './mapDots';
import { AIRPORT, BASE, SEA_LEVEL, biomeWeights, isCityChunk, terrainHeight } from '../world/terrain';
import { CHUNK_SIZE } from '../world/dims';
import { CELL } from '../world/city';
import { ROAD_CENTER } from '../traffic/trafficAI';

describe('Minikarte', () => {
  it('roadLines liefert Straßenmitten im Rastermaß, auch bei negativen Koordinaten', () => {
    const l = roadLines(-200, 200);
    expect(l.length).toBeGreaterThan(4);
    for (const x of l) {
      expect(x).toBeGreaterThanOrEqual(-200);
      expect(x).toBeLessThanOrEqual(200);
      expect((x - ROAD_CENTER) % CELL).toBeCloseTo(0, 6);
    }
    expect(l[1] - l[0]).toBe(CELL);
    expect(roadLines(ROAD_CENTER, ROAD_CENTER)).toEqual([ROAD_CENTER]);
  });
});

import { BIGMAP_RANGE, toMap, zoomRange } from './bigMap';
describe('Große Karte', () => {
  it('Zoom bleibt im erlaubten Bereich und ist umkehrbar nahe der Mitte', () => {
    let r = BIGMAP_RANGE.start;
    for (let i = 0; i < 20; i++) r = zoomRange(r, 1);
    expect(r).toBe(BIGMAP_RANGE.max);
    for (let i = 0; i < 20; i++) r = zoomRange(r, -1);
    expect(r).toBe(BIGMAP_RANGE.min);
    expect(zoomRange(700, 1)).toBeGreaterThan(700);
    expect(zoomRange(700, -1)).toBeLessThan(700);
  });
  it('toMap: Spieler liegt in der Mitte, Norden (kleineres z) liegt oben, Osten rechts', () => {
    const m = toMap(100, 200, 100, 200, 600, 500);
    expect(m).toEqual({ x: 300, y: 300 });
    const north = toMap(100, 100, 100, 200, 600, 500);
    expect(north.y).toBeLessThan(300);
    const east = toMap(200, 200, 100, 200, 600, 500);
    expect(east.x).toBeGreaterThan(300);
    expect(toMap(100, 200 - 500, 100, 200, 600, 500).y).toBeCloseTo(0);
  });
});

import { roadSegments } from './minimap';
describe('roadSegments', () => {
  it('liefert pro Kreuzung zwei Abschnitte mit gültigem Typ, Hauptstraßen an jeder dritten Linie', () => {
    const segs = roadSegments(-300, 300, -300, 300);
    expect(segs.length).toBeGreaterThan(50);
    expect(segs.some((s) => s.type === 'main')).toBe(true);
    expect(segs.some((s) => s.type === 'oneway' || s.type === 'deadend' || s.type === 'closed')).toBe(true);
    for (const s of segs) expect(Math.hypot(s.x2 - s.x1, s.z2 - s.z1)).toBeCloseTo(62);
  });
});

import { fromMap } from './bigMap';
describe('Markierung auf der Karte', () => {
  it('fromMap kehrt toMap um', () => {
    for (const [x, z] of [[120, -80], [-300, 410], [100, 200]]) {
      const m = toMap(x, z, 100, 200, 600, 500);
      const w = fromMap(m.x, m.y, 100, 200, 600, 500);
      expect(w.x).toBeCloseTo(x, 6);
      expect(w.z).toBeCloseTo(z, 6);
    }
  });
});

import { thinGlyphs } from './bigMap';
describe('Kartencluster', () => {
  it('gleiche Symbole dicht beieinander werden zu einem, größere gewinnen, andere Symbole bleiben', () => {
    const keep = thinGlyphs([
      { x: 100, y: 100, glyph: 'H', size: 4 },
      { x: 105, y: 102, glyph: 'H', size: 5 }, // größer, gewinnt
      { x: 103, y: 101, glyph: 'P', size: 4 }, // anderes Symbol, bleibt
      { x: 300, y: 300, glyph: 'H', size: 4 }, // weit weg, bleibt
    ], 16);
    expect([...keep].sort()).toEqual([1, 2, 3]);
  });
});

describe('Straßennamen der Minikarte', () => {
  it('überlappende Beschriftungen werden ausgelassen, nebeneinander passende gesetzt', () => {
    const placed: { x: number; y: number; w: number; h: number }[] = [];
    expect(placeLabel(placed, 100, 50, 70, 12)).toBe(true);
    expect(placeLabel(placed, 130, 54, 60, 12)).toBe(false); // Kreuzung: zweiter Name läge darüber
    expect(placeLabel(placed, 100, 70, 70, 12)).toBe(true); // darunter frei
    expect(placeLabel(placed, 190, 50, 60, 12)).toBe(true); // daneben frei
    expect(placed).toHaveLength(3);
  });
});

describe('Bezirksnamen der großen Karte', () => {
  it('liefert Bezirke nur in der Stadt, das Zentrum am Ursprung', () => {
    const near = districtLabels(-400, 400, -400, 400);
    expect(near.filter((d) => d.name === 'Zentrum')).toEqual([{ name: 'Zentrum', x: 0, z: 0 }]);
    expect(districtLabels(20000, 20600, 20000, 20600)).toHaveLength(0); // weit draußen im Umland
  });
});

describe('Große Karte: Umland', () => {
  it('Gebietsnamen liegen im passenden Gelände, außerhalb der Stadt', () => {
    for (const l of WILD_LABELS) {
      expect(isCityChunk(Math.floor(l.x / CHUNK_SIZE), Math.floor(l.z / CHUNK_SIZE)), l.name).toBe(false);
      const w = biomeWeights(l.x, l.z), h = terrainHeight(l.x, l.z);
      if (l.kind === 'sea') expect(h, l.name).toBeLessThan(SEA_LEVEL);
      if (l.kind === 'desert') expect(w.desert, l.name).toBeGreaterThan(0.5);
      if (l.kind === 'hills') expect(w.hills, l.name).toBeGreaterThan(0.5);
      if (l.kind === 'beach') expect(h, l.name).toBeGreaterThan(SEA_LEVEL);
    }
  });

  it('Flughafen und Basis als feste Symbole, auch ohne geladene Chunks; geladene Wachen werden nicht doppelt gezeigt', () => {
    const marks = landmarkDots();
    expect(marks.map((d) => d.glyph)).toEqual(['✈', '✈', 'M']);
    const near = (d: { x: number; z: number }) => Math.abs(d.x - (AIRPORT.x0 + AIRPORT.x1) / 2) < 400 && Math.abs(d.z - (AIRPORT.z0 + AIRPORT.z1) / 2) < 400;
    expect(near(marks[0])).toBe(true);
    expect(marks[2].x).toBeGreaterThan(BASE.x0); expect(marks[2].x).toBeLessThan(BASE.x1);
    const src = {
      city: { shopsNear: () => [], atmsNear: () => [], busStopsNear: () => [], parkingNear: () => [], stationsNear: (x: number) => (x > 1500 ? [{ x: marks[0].x + 20, z: marks[0].z, kind: 'airport', big: true }] : []) },
      police: { cops: [], blocks: [], officers: [], heli: null, armyHeli: null },
      onMission: false, flash: false, owned: [], fleet: [], trams: [], trainXs: [0], stuntMask: 0,
    } as unknown as MapSource;
    const far = bigMapDots(src, 0, 0, 3500).filter((d) => d.glyph === '✈');
    expect(far).toHaveLength(2);
    const at = bigMapDots(src, 2100, -500, 700).filter((d) => d.glyph === '✈');
    expect(at).toHaveLength(2);
  });
});

import { railCarDots } from './mapDots';
describe('Zugpunkte', () => {
  it('zeigt Ring- und Regionalzüge in Reichweite mit dem Ring in der Linienfarbe', () => {
    const src = { railCars: [{ x: 10, z: 10, color: '#f08a1c' }, { x: 900, z: 0, color: '#2f7fd0' }] };
    const d = railCarDots(src, 0, 0, 220);
    expect(d).toHaveLength(1);
    expect(d[0].ring).toBe('#f08a1c');
    expect(railCarDots({}, 0, 0, 220)).toEqual([]);
  });
});
