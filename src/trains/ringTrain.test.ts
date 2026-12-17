import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { RingTrain } from './ringTrain';
import { pathAt, ringLine } from '../world/ringLine';
import { GROUND_EAST, SPUR_Z, ringSpur } from '../world/ringSpur';
import { RING_TRACK, railState } from '../world/rail';

const run = (t: RingTrain, sec: number, each?: () => void) => { for (let i = 0; i < sec / 0.1; i++) { t.update(0.1, 0, 0); each?.(); } };

describe('Ringbahn-Zug mit Abstecher in den Hauptbahnhof', () => {
  const scene = new THREE.Scene();
  const train = new RingTrain(scene);

  it('beginnt am Bahnsteig Ost und fährt dann Hauptbahnhof, Süd, West, Nord, Ost, Hauptbahnhof', () => {
    const seen: string[] = [];
    train.onAnnounce = (t, from) => { if (from === train && t.startsWith('ANKUNFT')) seen.push(t.slice(8)); };
    run(train, 1500);
    const n = train.stations.map((s) => s.name.toUpperCase());
    expect(n[n.length - 1]).toBe('HAUPTBAHNHOF');
    expect(seen.slice(0, 6)).toEqual(['HAUPTBAHNHOF', n[0], n[1], n[2], n[3], 'HAUPTBAHNHOF']);
  });

  it('wendet im Hauptbahnhof: das andere Ende fährt voran, die Wagenreihe und die Lichter wechseln', () => {
    const t = new RingTrain(new THREE.Scene());
    expect(t.flipped).toBe(false);
    const hub = t.stations.length - 1;
    for (let i = 0; i < 20000 && !(t.target === hub && t.atStation); i++) t.update(0.1, 0, 0);
    expect(t.atStation?.name).toBe('Hauptbahnhof');
    const before = t.cars.map((c) => ({ x: c.x, z: c.z }));
    const lead = t.cars[2].group.position.x; // Nase steht im Westen
    run(t, 40);
    expect(t.flipped).toBe(true);
    expect(t.cars[0].x).toBeGreaterThan(lead); // das alte Ende fährt jetzt ostwärts voran
    for (const c of t.cars) expect(Number.isFinite(c.x + c.z)).toBe(true);
    expect(before.every((b) => Math.abs(b.z - SPUR_Z) < 0.1)).toBe(true); // Gleis 2
  });

  it('auf der Bodenstrecke melden die Wagen sich für Fußgänger und Schranken', () => {
    const t = new RingTrain(new THREE.Scene());
    const hub = t.stations.length - 1;
    let closedSeen = false;
    for (let i = 0; i < 20000 && !(t.target === hub && t.atStation); i++) { t.update(0.1, 0, 0); if (railState.parts[RING_TRACK]?.closed.size) closedSeen = true; }
    expect(closedSeen).toBe(true);
    expect(railState.parts[RING_TRACK].cars.length).toBeGreaterThan(0);
  });

  it('bremst am Boden und fährt oben mit voller Fahrt', () => {
    const t = new RingTrain(new THREE.Scene());
    let maxGround = 0, maxUp = 0;
    for (let i = 0; i < 30000; i++) {
      t.update(0.1, 0, 0);
      const y = pathAt(t.path, t.s).y;
      if (y < 0.7) maxGround = Math.max(maxGround, t.speed); else if (y > 8) maxUp = Math.max(maxUp, t.speed);
    }
    expect(maxGround).toBeLessThan(19);
    expect(maxUp).toBeGreaterThan(25);
  });

  it('der zweite Zug fährt den reinen Ring und hält nie im Hauptbahnhof', () => {
    const twin = train.twin!;
    expect(twin).not.toBeNull();
    expect(twin.stations).toBe(ringLine().stations);
    const seen = new Set<string>();
    for (let i = 0; i < 20000; i++) { twin.update(0.1, 0, 0); if (twin.atStation) seen.add(twin.atStation.name); }
    expect(seen.size).toBe(ringLine().stations.length);
    expect(seen.has('Hauptbahnhof')).toBe(false);
  });

  it('schätzt die Wartezeit und steht am Ende bei 0', () => {
    const t = new RingTrain(new THREE.Scene());
    expect(t.eta(t.target)).toBe(0);
    run(t, 60);
    for (let i = 0; i < t.stations.length; i++) expect(t.eta(i)).toBeGreaterThanOrEqual(0);
    while (!t.atStation) run(t, 0.1);
    expect(t.eta(t.target)).toBe(0);
    expect(t.waitingAt(t.target)).toBe(t);
  });

  it('zeichnet ferne Abschnitte nicht', () => {
    const s = new THREE.Scene(), t = new RingTrain(s);
    t.update(0.1, 100_000, 0);
    expect(s.children.every((o) => !o.visible)).toBe(true);
  });

  it('die Bodenstrecke liegt auf Gleis 2 bis zum Rampenfuß', () => {
    const sp = ringSpur();
    for (const p of sp.out.pts.filter((q) => q.x < GROUND_EAST - 8)) expect(p.z).toBeCloseTo(SPUR_Z, 3);
  });
});
