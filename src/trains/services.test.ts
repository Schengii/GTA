import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { HUB, RAIL2_DZ, RAIL_Z, SERVICES, STATIONS, TRACK_ZS, laneAt, laneTrack, nextOnService, serviceDest } from '../world/rail';
import { TrainSystem } from './train';

describe('Linie der Hauptbahn', () => {
  it('es gibt nur Gleis 1 mit der Linie S1, sie bedient alle Bahnhöfe und hält im Hauptbahnhof', () => {
    expect(TRACK_ZS).toEqual([RAIL_Z, RAIL_Z + RAIL2_DZ]); // Gleis 2 gehört nur der Ringbahn (Abstecher in den Hauptbahnhof)
    expect(SERVICES).toHaveLength(1);
    const [s1] = SERVICES;
    expect(s1.code).toBe('S1');
    expect(s1.stops).toEqual(STATIONS.map((_, i) => i));
    expect(s1.stops).toContain(HUB);
    expect(serviceDest(s1, -1)).toBe('Westend');
    expect(serviceDest(s1, 1)).toBe('Ostbahnhof');
  });

  it('nextOnService: weiter in Fahrtrichtung, am Ende wenden', () => {
    const [s1] = SERVICES;
    expect(nextOnService(s1, 0, 1)).toEqual({ next: 1, dir: 1 });
    expect(nextOnService(s1, 4, 1)).toEqual({ next: 3, dir: -1 });
    expect(nextOnService(s1, 0, -1)).toEqual({ next: 1, dir: 1 });
  });

  it('der Zug fährt alle Halte an und wendet an beiden Endpunkten', () => {
    const t = new TrainSystem(new THREE.Scene(), 0, SERVICES[0].stops[0]);
    const halts = new Set<number>();
    for (let i = 0; i < 20000; i++) { t.update(0.1, 0, 0, 0); if (t.atStation) halts.add(STATIONS.indexOf(t.atStation)); }
    expect([...halts].sort()).toEqual([0, 1, 2, 3, 4]);
  });

  it('der Zug bleibt immer auf dem einen Gleis (keine Weichen mehr)', () => {
    for (const x of [-900, -472, -38, 458, 892]) { expect(laneAt(0, x).z).toBe(RAIL_Z); expect(laneTrack(0, x, 1)).toBe(0); }
  });
});
