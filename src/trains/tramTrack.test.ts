import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { signalState } from '../traffic/signals';
import { generateChunk, CHUNK_SIZE } from '../world/city';
import { tramRows, tramShelter } from '../world/stopDecor';
import { TRACK_HALF, TRAM_HALF_W, TRAM_MASTS, TRAM_MAST_SIDE, TRAM_SECTIONS, TRAM_STOP_SPOTS, tramBeside, tramDistance } from '../world/tramRoute';
import { TramSystem } from './tram';
import { TRACK_REACH, TramTrack, WIRE_Y, buildPiece, trackColliders, trackPieces, tramAspect } from './tramTrack';

describe('Strecke der Straßenbahn', () => {
  it('jeder Block lässt den Lichtraum der Bahn frei und bleibt klein', () => {
    for (const p of trackPieces()) {
      const m = buildPiece(p), tris = m.tris, a = m.build().getAttribute('position').array;
      expect(tris).toBeLessThan(2600);
      for (let i = 0; i < a.length; i += 3) {
        expect(Number.isFinite(a[i]) && Number.isFinite(a[i + 1]) && Number.isFinite(a[i + 2])).toBe(true);
        if (a[i + 1] > 0.15 && a[i + 1] < 3.3) expect(tramDistance(a[i], a[i + 2])).toBeGreaterThan(TRAM_HALF_W + 0.3);
      }
    }
  });
  it('baut je Bild höchstens einen Block und nur in der Nähe', () => {
    const t = new TramTrack(), s = tramBeside(TRAM_MASTS[4], 0), blocks = () => t.group.children.filter((o) => o.name === 'tram-block');
    t.update(s.x, s.z, 0); expect(blocks().length).toBe(1);
    for (let k = 0; k < 60; k++) t.update(s.x, s.z, 0);
    expect(blocks().length).toBeGreaterThan(5); expect(blocks().length).toBeLessThan(trackPieces().length);
    t.update(s.x + 5000, s.z, 0); expect(blocks().every((o) => !o.visible)).toBe(true);
    expect(TRACK_REACH).toBeGreaterThan(200);
  });
  it('Fahrsignal folgt der Ampel', () => {
    for (let s = 0; s < 60; s += 0.5) expect(tramAspect(s, 'x')).toBe({ green: 'fahrt', yellow: 'erwarten', red: 'halt' }[signalState(s, 'x')]);
  });
  it('Masten stehen auf dem Gehweg, nicht im Haus und nicht im Baum', () => {
    expect(WIRE_Y).toBeGreaterThan(4.5);
    for (const c of trackColliders()) expect(tramDistance(c.x, c.z)).toBeGreaterThan(TRACK_HALF + 3);
    const seen = new Map<string, ReturnType<typeof generateChunk>>(), chunk = (x: number, z: number) => { const k = `${x}/${z}`; let c = seen.get(k); if (!c) seen.set(k, c = generateChunk(x, z)); return c; }; // jedes Viertel nur einmal
    for (const s of TRAM_MASTS) {
      const p = tramBeside(s, TRAM_MAST_SIDE), d = chunk(Math.floor(p.x / CHUNK_SIZE), Math.floor(p.z / CHUNK_SIZE));
      expect(d.buildings.some((b) => Math.abs(b.x - p.x) < b.w / 2 && Math.abs(b.z - p.z) < b.d / 2)).toBe(false);
      expect(d.trees.some((t) => Math.hypot(t.x - p.x, t.z - p.z) < 1.8)).toBe(false);
    }
  });
});

describe('Haltestellen', () => {
  it('Wartehalle bleibt hinter der Bordsteinkante', () => {
    const g = tramShelter().build(); g.computeBoundingBox();
    expect(g.boundingBox!.max.x).toBeLessThanOrEqual(0.6); // Bordstein bei x = 0,6
    expect(g.getAttribute('position').count / 3).toBeLessThan(2500);
  });
  it('Anzeige zeigt die wirkliche Ankunft', () => {
    const sys = new TramSystem(new THREE.Scene()), i = sys.trams[0].nextStop, first = sys.arrivals(i);
    expect(first.length).toBe(sys.trams.length); expect(first[0]).toBeLessThanOrEqual(first[1]);
    let t = 0; const want = first[0];
    while (sys.arrivals(i)[0] > 0 && t < 400) { t += 0.05; sys.update(0.05, { time: t, blockers: [], night: 0 }); }
    expect(t).toBeLessThan(want + 60);
    expect(tramRows(sys.arrivals(i))[0].text).toBe('Jetzt');
    expect(tramRows([12, 95]).map((r) => r.text)).toEqual(['Einfahrt', '2 min']);
    expect(TRAM_STOP_SPOTS.length).toBe(12); expect(TRAM_SECTIONS.length).toBe(3);
  });
});
