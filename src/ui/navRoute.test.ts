import { describe, expect, it } from 'vitest';
import { NAV_REFRESH, createNav, navPath, pathLength, routeDirection } from './navRoute';
import { CELL } from '../world/city';
import { ROAD_CENTER, intersectionCenter, roadClosure } from '../traffic/trafficAI';

const at = (i: number, j: number) => intersectionCenter(i, j);
const onStreet = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.abs(a.x - b.x) < 1 || Math.abs(a.z - b.z) < 1;

describe('Navi-Weg', () => {
  it('zeigt die Richtung zum nächsten Routenpunkt in acht Himmelsrichtungen', () => {
    expect(routeDirection([{ x: 0, z: 0 }, { x: 0, z: 10 }])).toBe('Norden');
    expect(routeDirection([{ x: 0, z: 0 }, { x: 10, z: 10 }])).toBe('Nordosten');
    expect(routeDirection([{ x: 0, z: 0 }])).toBeNull();
  });
  it('führt zwischen Figur und Ziel nur über Straßen', () => {
    const a = at(0, 0), b = at(3, 2), path = navPath(a.x, a.z, b.x, b.z, null);
    expect(path[0]).toEqual({ x: a.x, z: a.z });
    expect(path[path.length - 1]).toEqual({ x: b.x, z: b.z });
    for (let i = 1; i < path.length; i++) expect(onStreet(path[i - 1], path[i])).toBe(true);
    expect(pathLength(path)).toBeGreaterThanOrEqual(5 * CELL - 1);
  });
  it('macht mitten im Abschnitt keinen Haken zur Kreuzung dahinter', () => {
    const b = at(3, 0), px = ROAD_CENTER + 0.4 * CELL, path = navPath(px, ROAD_CENTER, b.x, b.z, null);
    for (let i = 1; i < path.length; i++) expect(path[i].x).toBeGreaterThanOrEqual(path[i - 1].x - 0.01);
    expect(pathLength(path)).toBeCloseTo(b.x - px, 0);
  });
  it('führt um eine Vollsperrung herum, ohne Umweg ins Leere, wenn das Ziel darin liegt', () => {
    const a = at(0, 0), b = at(3, 0), inside = (x: number, z: number) => Math.abs(z - ROAD_CENTER) < 7 && x > at(1, 0).x + 7 && x < at(2, 0).x - 7;
    roadClosure.at = inside;
    try {
      const path = navPath(a.x, a.z, b.x, b.z, null);
      for (let i = 1; i < path.length; i++) for (let t = 0; t <= 1; t += 0.05) expect(inside(path[i - 1].x + (path[i].x - path[i - 1].x) * t, path[i - 1].z + (path[i].z - path[i - 1].z) * t)).toBe(false);
      expect(pathLength(path)).toBeGreaterThan(3 * CELL + 1);
      const mid = (at(1, 0).x + at(2, 0).x) / 2;
      expect(pathLength(navPath(a.x, a.z, mid, a.z, null))).toBeCloseTo(mid - a.x, 0);
    } finally { roadClosure.at = null; }
  });
  it('im Umland folgt der Weg den Landstraßen, Anfang und Ende bleiben erhalten', () => {
    const p = navPath(0, 0, 3000, 0, null);
    expect(p[0]).toEqual({ x: 0, z: 0 });
    expect(p[p.length - 1]).toEqual({ x: 3000, z: 0 });
    expect(p.length).toBeGreaterThan(2);
  });
  it('rechnet nur in Abständen neu, der Anfang folgt der Figur', () => {
    const nav = createNav(), t = at(4, 4);
    const first = nav(0, 0, 0, t, null)!, len = first.length;
    const again = nav(0.1, 5, 0, t, null)!;
    expect(again).toBe(first);
    expect(again[0]).toEqual({ x: 5, z: 0 });
    expect(again).toHaveLength(len);
    expect(nav(NAV_REFRESH, 5, 0, t, null)).not.toBe(first);
    expect(nav(0, 5, 0, null, null)).toBeNull();
  });
});
