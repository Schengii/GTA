import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CROSSOVERS, HUB, SERVICES, STATIONS, nextOnService, serviceDest } from '../world/rail';
import { TrainSystem } from './train';

describe('Linien der Hauptbahn', () => {
  it('drei Linien mit verschiedenen Zielen, alle halten im Hauptbahnhof', () => {
    expect(SERVICES).toHaveLength(3);
    for (const sv of SERVICES) { expect(sv.stops, sv.code).toContain(HUB); expect(sv.stops).toEqual([...sv.stops].sort((a, b) => a - b)); }
    const ends = SERVICES.map((sv) => `${serviceDest(sv, -1)}-${serviceDest(sv, 1)}`);
    expect(new Set(ends).size).toBe(3);
    expect(new Set(SERVICES.map((sv) => sv.code)).size).toBe(3);
  });

  it('jeder Bahnhof wird von mindestens einer Linie bedient, Marktplatz und Messe nur von einer S-Bahn', () => {
    STATIONS.forEach((_, i) => expect(SERVICES.some((sv) => sv.stops.includes(i))).toBe(true));
    expect(SERVICES.filter((sv) => sv.stops.includes(1))).toHaveLength(1);
    expect(SERVICES.filter((sv) => sv.stops.includes(3))).toHaveLength(1);
  });

  it('nextOnService: weiter in Fahrtrichtung, am Ende wenden, Express überspringt Halte', () => {
    const [s1, , re] = SERVICES;
    expect(nextOnService(s1, 0, 1)).toEqual({ next: 1, dir: 1 });
    expect(nextOnService(s1, 2, 1)).toEqual({ next: 1, dir: -1 });
    expect(nextOnService(s1, 0, -1)).toEqual({ next: 1, dir: 1 });
    expect(nextOnService(re, 0, 1)).toEqual({ next: HUB, dir: 1 });
  });

  it('Züge fahren nur ihre Halte an und wenden an den Endpunkten', () => {
    for (const [track, sv] of SERVICES.entries()) {
      const t = new TrainSystem(new THREE.Scene(), track, sv.stops[0]);
      const halts = new Set<number>();
      for (let i = 0; i < 9000; i++) { t.update(0.1, 0, 0, 0); if (t.atStation) halts.add(STATIONS.indexOf(t.atStation)); }
      expect([...halts].sort(), sv.code).toEqual([...sv.stops].sort());
    }
  });

  it('Weichenstraßen liegen in Blöcken ohne Bahnhof und verbinden benachbarte Gleise', () => {
    for (const c of CROSSOVERS) {
      expect(STATIONS.some((s) => s.i === c.i), `Block ${c.i}`).toBe(false);
      expect(Math.abs(c.a - c.b)).toBe(1);
      expect(c.t1 - c.t0).toBeGreaterThan(12);
    }
    expect(new Set(CROSSOVERS.map((c) => c.i)).size).toBeGreaterThanOrEqual(8);
  });
});

import { laneAt, laneTrack } from '../world/rail';
import { TRACK_ZS } from '../world/rail';
describe('Gleiswechsel der S1 über die Weichen', () => {
  it('ostwärts auf Gleis 1, westwärts ab dem Hauptbahnhof auf Gleis 2, dazwischen stetig', () => {
    expect(laneAt(0, -38, 1).z).toBe(TRACK_ZS[0]); // Hauptbahnhof ostwärts
    expect(laneAt(0, -472, -1).z).toBe(TRACK_ZS[1]); // Marktplatz westwärts
    expect(laneAt(0, -472, 1).z).toBe(TRACK_ZS[0]); // Marktplatz ostwärts
    expect(laneAt(0, -844, 1).z).toBe(TRACK_ZS[1]); // Westend: Abfahrt auf Gleis 2, Wechsel erst östlich
    let last = laneAt(0, -130, -1).z, max = 0;
    for (let x = -130; x < -90; x += 0.5) { const z = laneAt(0, x, -1).z; max = Math.max(max, Math.abs(z - last)); last = z; }
    expect(max).toBeLessThan(0.5);
    expect(laneAt(1, -500, -1).z).toBe(TRACK_ZS[1]); // andere Gleise bleiben
  });
  it('laneTrack nennt das Gleis für Tafeln und Signale', () => {
    expect(laneTrack(0, -472, 1)).toBe(0);
    expect(laneTrack(0, -472, -1)).toBe(1);
    expect(laneTrack(1, -38, -1)).toBe(1);
    expect(laneTrack(2, -38, 1)).toBe(2);
  });
});
