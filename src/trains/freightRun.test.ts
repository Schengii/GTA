import { afterEach, describe, expect, it } from 'vitest';
import { FREIGHT, FREIGHT_ROADS, FREIGHT_STOPS, FREIGHT_RAIL, freightLift, freightState, freightStop } from '../world/freight';
import { FREIGHT_DWELL, FREIGHT_SPEED, FreightRun, OFFSETS, TRAIN_LEN, VALUE, WAGONS } from './freightRun';

const DT = 0.05;
afterEach(() => { freightState.closed.clear(); freightState.cars = []; freightState.speed = 0; });

describe('Güterzug', () => {
  it('pendelt zwischen Hafen und Kieswerk und hält an beiden Enden', () => {
    const t = new FreightRun(), stops: number[] = []; let last = t.atStop, top = 0;
    for (let k = 0; k < 700 / DT; k++) {
      const x0 = t.x; t.update(DT); top = Math.max(top, t.speed);
      expect(Math.abs(t.x - x0)).toBeLessThan(FREIGHT_SPEED * DT * 1.2);
      expect(t.wagonX(0) - WAGONS[0].len / 2).toBeGreaterThanOrEqual(FREIGHT.x0 - 0.1); expect(t.wagonX(5) + WAGONS[5].len / 2).toBeLessThanOrEqual(FREIGHT.x1 + 0.1);
      if (t.atStop && !last) stops.push(t.x);
      last = t.atStop;
    }
    expect(stops.length).toBeGreaterThanOrEqual(3);
    stops.forEach((x, k) => expect(x).toBe(FREIGHT_STOPS[k % 2 ? 0 : 1].x));
    expect(top).toBeGreaterThan(14); expect(top).toBeLessThanOrEqual(FREIGHT_SPEED);
  });
  it('schließt jeden Übergang rechtzeitig vor der Lok und öffnet ihn erst hinter dem letzten Wagen', () => {
    const t = new FreightRun(), since = new Map<number, number>(); let time = 0;
    for (let k = 0; k < 400 / DT; k++) {
      t.update(DT); time += DT;
      for (const r of FREIGHT_ROADS) {
        if (freightState.closed.has(r)) { if (!since.has(r)) since.set(r, time); } else since.delete(r);
        const over = Math.abs(r - t.x) < TRAIN_LEN / 2 + 2;
        if (over && t.speed > 0) { expect(since.has(r), `${r}`).toBe(true); expect(time - since.get(r)!, `${r}`).toBeGreaterThan(6); }
      }
    }
  });
  it('bremst vor einem Hindernis und fährt danach weiter', () => {
    const t = new FreightRun(); t.x = 900; t.dir = 1; t.dwell = 0; t.speed = 14;
    const wall = t.front + 150;
    for (let k = 0; k < 60 / DT; k++) { t.update(DT, wall - t.front); expect(t.front).toBeLessThan(wall); }
    expect(t.speed).toBeLessThan(0.5);
    for (let k = 0; k < 20 / DT; k++) t.update(DT);
    expect(t.speed).toBeGreaterThan(5);
  });
  it('steht nach dem Aufbrechen still und fährt nach Ablauf weiter', () => {
    const t = new FreightRun(); t.x = 900; t.dwell = 0; t.speed = 12; t.held = 20;
    for (let k = 0; k < 10 / DT; k++) t.update(DT);
    const x = t.x; expect(t.speed).toBe(0);
    for (let k = 0; k < 5 / DT; k++) t.update(DT);
    expect(t.x).toBe(x);
    for (let k = 0; k < 20 / DT; k++) t.update(DT);
    expect(t.x).toBeGreaterThan(x + 10);
  });
  it('Wagen folgen lückenlos aufeinander, genau ein Wertwaggon', () => {
    for (let k = 1; k < WAGONS.length; k++) expect(OFFSETS[k] - WAGONS[k].len / 2 - (OFFSETS[k - 1] + WAGONS[k - 1].len / 2)).toBeCloseTo(0.9);
    expect(WAGONS.filter((w) => w.kind === 'value').length).toBe(1); expect(WAGONS[VALUE].kind).toBe('value');
    expect(OFFSETS[0] - WAGONS[0].len / 2).toBeCloseTo(-TRAIN_LEN / 2);
  });
  it('Haltelinie gilt nur vor geschlossenen Übergängen, die Fahrbahn steigt dort sanft auf Schienenhöhe', () => {
    const r = FREIGHT_ROADS[1];
    expect(freightStop(r, FREIGHT.z - 40, 1)).toBeNull();
    freightState.closed.add(r);
    expect(freightStop(r, FREIGHT.z - 40, 1)).toBeCloseTo(32.5); expect(freightStop(r, FREIGHT.z + 40, 1)).toBeNull(); expect(freightStop(r, FREIGHT.z + 40, -1)).toBeCloseTo(32.5);
    let last = 0; for (let z = FREIGHT.z - 7; z <= FREIGHT.z + 7; z += 0.1) { const h = freightLift(r, z); expect(Math.abs(h - last)).toBeLessThan(0.02); last = h; }
    expect(freightLift(r, FREIGHT.z)).toBe(FREIGHT_RAIL);
  });
  it('Haltezeit am Hafen reicht für die Verladung', () => { expect(FREIGHT_DWELL).toBeGreaterThanOrEqual(30); });
});
