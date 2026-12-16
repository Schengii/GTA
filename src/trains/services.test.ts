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
describe('Gleiswechsel der S1 über die Weiche im Block −7', () => {
  it('Marktplatz und Westend auf Gleis 2, Hauptbahnhof auf Gleis 1, dazwischen stetig und auf dem Verbindungsgleis', () => {
    expect(laneAt(0, -38).z).toBe(TRACK_ZS[0]); // Hauptbahnhof
    expect(laneAt(0, -472).z).toBe(TRACK_ZS[1]); // Marktplatz
    expect(laneAt(0, -844).z).toBe(TRACK_ZS[1]); // Westend
    const c = CROSSOVERS.find((q) => q.i === -7)!;
    expect(laneAt(0, -7 * 62 + c.t0).z).toBe(TRACK_ZS[c.a]); // Westende des Verbindungsgleises: Gleis a
    expect(laneAt(0, -7 * 62 + c.t1).z).toBe(TRACK_ZS[c.b]); // Ostende: Gleis b
    let last = laneAt(0, -440).z, max = 0;
    for (let x = -440; x < -396; x += 0.5) { const z = laneAt(0, x).z; max = Math.max(max, Math.abs(z - last)); last = z; }
    expect(max).toBeLessThan(0.5);
    expect(laneAt(1, -500).z).toBe(TRACK_ZS[1]); // andere Gleise bleiben
  });
  it('laneTrack nennt das Gleis für Tafeln und Signale', () => {
    expect(laneTrack(0, -472, 1)).toBe(1);
    expect(laneTrack(0, -472, -1)).toBe(1);
    expect(laneTrack(0, -38, 1)).toBe(0);
    expect(laneTrack(1, -38, -1)).toBe(1);
    expect(laneTrack(2, -38, 1)).toBe(2);
  });
});

describe('Gleiswechsel der S2 über die Weichen in Block 12 und 2', () => {
  const c12 = CROSSOVERS.find((q) => q.i === 12)!, c2 = CROSSOVERS.find((q) => q.i === 2)!;
  it('ostwärts Gleis 2, westwärts Messe auf Gleis 1, Hauptbahnhof und Ostbahnhof auf Gleis 2', () => {
    expect(laneTrack(1, 458, 1)).toBe(1); // Messe ostwärts
    expect(laneTrack(1, 458, -1)).toBe(0); // Messe westwärts
    expect(laneTrack(1, 892, -1)).toBe(1); // Ostbahnhof
    expect(laneTrack(1, -38, -1)).toBe(1); // Hauptbahnhof
  });
  it('die Kurve liegt auf den Verbindungsgleisen (Westende a, Ostende b) und ist stetig', () => {
    expect(laneAt(1, 12 * 62 + c12.t0, -1).z).toBe(TRACK_ZS[c12.a]);
    expect(laneAt(1, 12 * 62 + c12.t1, -1).z).toBe(TRACK_ZS[c12.b]);
    expect(laneAt(1, 2 * 62 + c2.t0, -1).z).toBe(TRACK_ZS[c2.a]);
    expect(laneAt(1, 2 * 62 + c2.t1, -1).z).toBe(TRACK_ZS[c2.b]);
    let last = laneAt(1, 900, -1).z, max = 0;
    for (let x = 900; x > -60; x -= 0.5) { const z = laneAt(1, x, -1).z; max = Math.max(max, Math.abs(z - last)); last = z; }
    expect(max).toBeLessThan(0.5);
  });
  it('Haltepunkte und Zugenden liegen außerhalb der Weichenbereiche (kein Wechsel im Stand)', () => {
    for (const [x, c] of [[458, c12], [892, c12], [-38, c2], [458, c2]] as const) {
      const w0 = c.i * 62 + c.t0, w1 = c.i * 62 + c.t1;
      expect(x + 23 < w0 || x - 23 > w1, `${x}`).toBe(true);
    }
  });
  it('die Gleisbereiche verschiedener Linien überlappen sich nie (auch nicht in Gegenrichtung)', () => {
    const range = [[-880, -10], [-65, 920], [-880, 920]]; // S1, S2, RE3: Zugenden
    for (let x = -880; x <= 920; x += 1) for (const d1 of [1, -1] as const) for (const d2 of [1, -1] as const) {
      for (let a = 0; a < 3; a++) for (let b = a + 1; b < 3; b++) {
        if (x < range[a][0] || x > range[a][1] || x < range[b][0] || x > range[b][1]) continue;
        expect(Math.abs(laneAt(a, x, d1).z - laneAt(b, x, d2).z), `${a}/${b} x=${x}`).toBeGreaterThan(4);
      }
    }
  });
});
