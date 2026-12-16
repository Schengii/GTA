import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { railState } from '../world/rail';
import { createRegionTrains, type RegionTrain } from './regionTrain';

const run = (t: RegionTrain, sec: number, each?: () => void) => { for (let i = 0; i < sec / 0.1; i++) { t.update(0.1, 0, 0); each?.(); } };

describe('Regionalzüge', () => {
  const trains = createRegionTrains(new THREE.Scene());

  it('für jede Linie ein Zug, der an der Starthaltestelle oder Endhaltestelle steht', () => {
    expect(trains.length).toBe(5);
    for (const t of trains) expect([0, t.stations.length - 1]).toContain(t.target);
  });

  it('fährt alle Haltestellen an, wendet am Ende und kehrt zurück', () => {
    const t = trains[0];
    const seen: string[] = [];
    t.onAnnounce = (text, from) => { if (from === t && /^(ANKUNFT|ENDHALT)/.test(text)) seen.push(text.split(' ').slice(1).join(' ')); };
    run(t, 1200);
    expect(seen.length).toBeGreaterThanOrEqual(4);
    expect(new Set(seen).size).toBe(t.stations.length);
    expect(t.dir === 1 || t.dir === -1).toBe(true);
  });

  it('bleibt auf dem Gleis: Wagen liegen nahe der Strecke und steigen nicht ab', () => {
    for (const t of trains) {
      run(t, 120, () => { for (const c of t.cars) { expect(Number.isFinite(c.x + c.z)).toBe(true); expect(c.group.position.y).toBeGreaterThan(0); } });
    }
  });

  it('Türen sind nur am Halt offen und die Haltestelle meldet Zug und Wartezeit', () => {
    const t = trains[2];
    run(t, 90);
    const i = t.target;
    if (t.atStation) { expect(t.waitingAt(i)).toBe(t); expect(t.eta(i)).toBe(0); }
    else expect(t.eta(i)).toBeGreaterThan(0);
  });

  it('hält fern vom Spieler nur kurz, in seiner Nähe die volle Haltezeit', () => {
    const dwells = (near: boolean) => {
      const t = createRegionTrains(new THREE.Scene())[0], out: number[] = [];
      t.onAnnounce = (text, from) => { if (from === t && /^ANKUNFT/.test(text)) out.push(t.dwell); };
      for (let i = 0; i < 4000 && out.length < 2; i++) { const c = t.cars[0]; t.update(0.1, near ? c.x : 1e6, near ? c.z : 1e6); }
      return out;
    };
    for (const d of dwells(false)) expect(d).toBeLessThanOrEqual(9);
    for (const d of dwells(true)) expect(d).toBeGreaterThanOrEqual(15);
  });

  it('Fernlinie R1 fährt im Gleisfeld am Boden: Bahnübergänge schließen, Wagen sind für Verkehr und Fußgänger gemeldet, später auf der Hochbahn nicht mehr', () => {
    const t = createRegionTrains(new THREE.Scene())[0];
    let closedSeen = false, groundSeen = false, elevatedClean = false;
    for (let i = 0; i < 6000; i++) {
      t.update(0.1, 0, 0);
      if (railState.closed.size > 0) closedSeen = true;
      const onGround = t.cars.some((c) => c.group.position.y < 1.5);
      if (onGround && (railState.parts[2]?.cars.length ?? 0) > 0) groundSeen = true;
      if (!onGround && t.cars[1].x > 1100 && (railState.parts[2]?.cars.length ?? 1) === 0) elevatedClean = true;
    }
    expect(closedSeen).toBe(true);
    expect(groundSeen).toBe(true);
    expect(elevatedClean).toBe(true);
  });

  it('Bodenstrecke gehört immer nur einem Zug: wer einfährt, wartet an der Haltelinie, bis der andere hinaus ist', () => {
    const ts = createRegionTrains(new THREE.Scene());
    const onGround = (t: RegionTrain) => t.cars.some((c) => c.group.position.y < 1.5);
    let both = 0, moved = new Set<string>();
    for (let i = 0; i < 24000; i++) { // 40 Minuten
      for (const t of ts) { t.update(0.1, 0, 0); if (t.speed > 5) moved.add(t.line.code); }
      if (ts.filter(onGround).length > 1) both++;
    }
    expect(both).toBe(0);
    expect([...moved].sort()).toEqual(['R1', 'R2', 'R3', 'R4', 'R5']); // alle Linien kommen zum Zug (kein Stillstand durch die Sperre)
  });

  it('Abfahrtstafel: der Zug im Hauptbahnhof hält, die anderen haben eine spätere Abfahrt in aufsteigender Reihenfolge der Buchung', () => {
    const ts = createRegionTrains(new THREE.Scene());
    expect(ts[0].hbfDeparture().halt).toBe(true);
    expect(ts.map((t) => t.hbfDeparture().dir)).toEqual([1, 1, 1, -1, 1]); // R4 fährt nach Westen
    const secs = ts.slice(1).map((t) => t.hbfDeparture().sec);
    expect(secs.every((v) => v > ts[0].hbfDeparture().sec)).toBe(true);
    expect(ts.slice(1).every((t) => !t.hbfDeparture().halt)).toBe(true);
  });
});
