import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { RingTrain } from './ringTrain';
import { ringAt, ringLine } from '../world/ringLine';

const run = (t: RingTrain, sec: number, each?: () => void) => { for (let i = 0; i < sec / 0.1; i++) { t.update(0.1, 0, 0); each?.(); } };

describe('Ringbahn-Zug', () => {
  const scene = new THREE.Scene();
  const train = new RingTrain(scene);

  it('fährt alle Haltestellen der Reihe nach an und kommt wieder am Anfang an', () => {
    const seen: string[] = [];
    train.onAnnounce = (t, from) => { if (from === train && t.startsWith('ANKUNFT')) seen.push(t.slice(8)); };
    run(train, 420);
    const names = ringLine().stations.map((s) => s.name.toUpperCase());
    expect(seen.slice(0, 4)).toEqual([names[1], names[2], names[3], names[0]]);
  });

  it('die Wagen bleiben auf dem Deck', () => {
    run(train, 40, () => { for (const c of train.cars) { const g = c.group.position; expect(Number.isFinite(g.x + g.y + g.z)).toBe(true); } });
    const p = ringAt(train.s), mid = train.cars[1];
    expect(Math.hypot(mid.x - p.x, mid.z - p.z)).toBeLessThan(1);
    expect(Math.abs(mid.group.position.y - p.y)).toBeLessThan(0.2);
  });

  it('schätzt die Wartezeit und steht am Ende bei 0', () => {
    const next = train.target;
    expect(train.eta(next)).toBeGreaterThanOrEqual(0);
    while (!train.atStation) run(train, 0.1);
    expect(train.eta(train.target)).toBe(0);
  });

  it('der zweite Zug fährt gegenüber und halbiert die Wartezeit', () => {
    const twin = train.twin!, { length, stations } = ringLine();
    expect(twin).not.toBeNull();
    run(train, 100, () => {
      const gap = (((twin.s - train.s) % length) + length) % length;
      expect(Math.abs(gap - length / 2)).toBeLessThan(400);
    });
    stations.forEach((_, i) => expect(train.eta(i)).toBeLessThan(length / 2 / 30 + 80));
    for (let k = 0; k < 4000 && !twin.atStation; k++) train.update(0.1, 0, 0);
    expect(train.waitingAt(twin.target)).toBe(twin);
  });

  it('zeichnet ferne Abschnitte nicht', () => {
    train.update(0.1, 100_000, 0);
    expect(scene.children.every((o) => !o.visible)).toBe(true);
  });
});
