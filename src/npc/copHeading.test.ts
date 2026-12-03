import { describe, expect, it } from 'vitest';
import { ROAD_OFFSET, WILD_ROAD_SPACING } from '../world/terrain';
import { copHeading } from './police';

describe('Streifenwagen in der Wildnis', () => {
  const road = ROAD_OFFSET + 8 * WILD_ROAD_SPACING; // Nord-Süd-Landstraße weit im Osten
  const z = 2000;
  it('fährt auf der Straße in Richtung Spieler', () => {
    const h = copHeading(road + 1, z, road + 120, z + 500);
    expect(Math.abs(Math.sin(h))).toBeLessThan(0.2);
    expect(Math.cos(h)).toBeGreaterThan(0.9);
    expect(Math.cos(copHeading(road, z, road, z - 500))).toBeLessThan(-0.9);
  });
  it('lenkt abseits zur Straße ein statt quer durchs Gelände', () => {
    const h = copHeading(road + 40, z, road + 200, z + 500); // Straße liegt links (-x)
    expect(Math.sin(h)).toBeLessThan(0);
    expect(Math.cos(h)).toBeGreaterThan(0);
  });
  it('nah am Spieler direkt zu ihm', () => {
    expect(copHeading(road + 30, z, road + 60, z + 20)).toBeCloseTo(Math.atan2(30, 20), 5);
  });
});

import { terrainSteer } from './police';
describe('Geländeausweichen', () => {
  it('weicht Wasser voraus seitlich aus, bleibt bei freier Strecke geradeaus', () => {
    const water = (x: number, _z: number, px: number) => px > x + 5; // Wand im Osten
    const free = terrainSteer(0, 0, Math.PI / 2, 0, () => false);
    expect(free.angle).toBe(Math.PI / 2);
    const r = terrainSteer(0, 0, Math.PI / 2, 0, water);
    expect(r.angle).not.toBe(Math.PI / 2);
    expect(Math.abs(Math.sin(r.angle))).toBeLessThan(0.95); // nicht mehr direkt hinein
    expect(Math.abs(r.side)).toBe(1);
  });
});

import { trackProgress, LOST_AFTER } from './police';
describe('trackProgress', () => {
  it('meldet hängende Wagen erst nach LOST_AFTER Sekunden ohne Annäherung', () => {
    const c = { bestDist: Infinity, lostT: 0 };
    expect(trackProgress(c, 200, 1)).toBe(false);
    let lost = false;
    for (let t = 0; t < LOST_AFTER + 2; t++) lost = trackProgress(c, 195, 1);
    expect(lost).toBe(true);
  });
  it('setzt den Zähler bei Annäherung zurück', () => {
    const c = { bestDist: 200, lostT: 7 };
    expect(trackProgress(c, 150, 1)).toBe(false);
    expect(c.lostT).toBe(0);
  });
});

describe('trackProgress: abgehängt ist nicht festgefahren', () => {
  it('ein flott fahrender Wagen ohne Annäherung wird nicht als festgefahren ersetzt', () => {
    const c = { bestDist: 200, lostT: 0 };
    let lost = false;
    for (let t = 0; t < 30; t++) lost = trackProgress(c, 200 + t * 5, 1, 15) || lost;
    expect(lost).toBe(false);
  });
});
