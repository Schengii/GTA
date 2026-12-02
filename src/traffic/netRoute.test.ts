import { describe, expect, it } from 'vitest';
import { dirIndexOfHeading, netRoute, nodeIndex, passableForEmergency } from './netRoute';
import { intersectionCenter } from './trafficAI';
import { CELL } from '../world/city';
import { segment } from '../world/network';

/** Sucht einen gesperrten Abschnitt entlang der x-Achse: Kreuzung (i, j) zu (i+1, j). */
function findClosedX(): { i: number; j: number } {
  for (let j = -20; j <= 20; j++) for (let i = -20; i <= 20; i++) if (segment('x', j, i).type === 'closed') return { i, j };
  throw new Error('kein gesperrter Abschnitt gefunden');
}
function findTypeX(type: string): { i: number; j: number } {
  for (let j = -20; j <= 20; j++) for (let i = -20; i <= 20; i++) if (segment('x', j, i).type === type) return { i, j };
  throw new Error('Typ nicht gefunden: ' + type);
}

const idx = (p: { x: number; z: number }) => nodeIndex(p.x, p.z);

/** Prüft: zusammenhängend (je Schritt eine Nachbarkreuzung), nur befahrbare Abschnitte, Start und Ziel stimmen. */
function expectValid(route: { x: number; z: number }[], from: [number, number], to: [number, number]) {
  expect(idx(route[0])).toEqual(from);
  expect(idx(route[route.length - 1])).toEqual(to);
  for (let k = 1; k < route.length; k++) {
    const [i0, j0] = idx(route[k - 1]), [i1, j1] = idx(route[k]);
    const dx = i1 - i0, dz = j1 - j0;
    expect(Math.abs(dx) + Math.abs(dz), `Schritt ${k}`).toBe(1);
    expect(passableForEmergency(i0, j0, dx, dz), `Schritt ${k} von ${i0},${j0} nach ${i1},${j1}`).toBe(true);
  }
}

describe('netRoute', () => {
  it('Start gleich Ziel liefert genau eine Kreuzung', () => {
    const c = intersectionCenter(2, 3);
    expect(netRoute(c.x, c.z, c.x, c.z)).toEqual([c]);
  });

  it('auf einer Hauptstraße ist der Weg gerade und kürzestmöglich', () => {
    const a = intersectionCenter(0, 0), b = intersectionCenter(6, 0); // Linie j = 0 ist Hauptstraße
    const r = netRoute(a.x, a.z, b.x, b.z);
    expectValid(r, [0, 0], [6, 0]);
    expect(r).toHaveLength(7);
  });

  it('umfährt einen gesperrten Abschnitt, den der gerade Weg benutzen würde', () => {
    const { i, j } = findClosedX();
    const a = intersectionCenter(i, j), b = intersectionCenter(i + 1, j); // direkter Nachbar hinter der Sperre
    const r = netRoute(a.x, a.z, b.x, b.z);
    expectValid(r, [i, j], [i + 1, j]);
    expect(r.length).toBeGreaterThan(2);   // nicht der direkte Schritt
    for (let k = 1; k < r.length; k++) {   // der gesperrte Abschnitt kommt in keiner Richtung vor
      const p = idx(r[k - 1]), q = idx(r[k]);
      const usesClosed = p[1] === j && q[1] === j && Math.min(p[0], q[0]) === i && Math.max(p[0], q[0]) === i + 1;
      expect(usesClosed).toBe(false);
    }
  });

  it('nutzt Einbahnstraßen auch gegen die Richtung, Sackgassen nie', () => {
    const one = findTypeX('oneway');
    const dead = findTypeX('deadend');
    expect(passableForEmergency(one.i, one.j, 1, 0)).toBe(true);
    expect(passableForEmergency(one.i + 1, one.j, -1, 0)).toBe(true);
    expect(passableForEmergency(dead.i, dead.j, 1, 0)).toBe(false);
    expect(passableForEmergency(dead.i + 1, dead.j, -1, 0)).toBe(false);
  });

  it('findet an vielen Orten einen gültigen Weg (das Netz ist zusammenhängend)', () => {
    let n = 0;
    for (let k = 0; k < 60; k++) {
      const i0 = (k * 7) % 17 - 8, j0 = (k * 11) % 15 - 7, i1 = (k * 5 + 3) % 19 - 9, j1 = (k * 13 + 1) % 13 - 6;
      const a = intersectionCenter(i0, j0), b = intersectionCenter(i1, j1);
      const r = netRoute(a.x, a.z, b.x, b.z);
      expect(r.length, `von ${i0},${j0} nach ${i1},${j1}`).toBeGreaterThan(0);
      expectValid(r, [i0, j0], [i1, j1]);
      n++;
    }
    expect(n).toBe(60);
  });

  it('der Weg ist höchstens wenige Schritte länger als der Manhattan-Abstand', () => {
    for (let k = 0; k < 40; k++) {
      const i0 = (k * 3) % 11 - 5, j0 = (k * 5) % 9 - 4, i1 = (k * 7 + 2) % 13 - 6, j1 = (k * 11) % 7 - 3;
      const a = intersectionCenter(i0, j0), b = intersectionCenter(i1, j1);
      const r = netRoute(a.x, a.z, b.x, b.z);
      const manhattan = Math.abs(i1 - i0) + Math.abs(j1 - j0);
      expect(r.length - 1, `von ${i0},${j0} nach ${i1},${j1}`).toBeLessThanOrEqual(manhattan + 8);
    }
  });

  it('startDir verbietet das sofortige Wenden', () => {
    const a = intersectionCenter(0, 0), b = intersectionCenter(-3, 0);
    const free = netRoute(a.x, a.z, b.x, b.z, -1);
    expect(idx(free[1])).toEqual([-1, 0]);
    const east = netRoute(a.x, a.z, b.x, b.z, dirIndexOfHeading(Math.PI / 2)); // fährt nach +x: nicht zurück
    expect(idx(east[1])).not.toEqual([-1, 0]);
    expectValid(east, [0, 0], [-3, 0]);
  });

  it('dirIndexOfHeading ordnet Blickwinkel den vier Richtungen zu', () => {
    expect(dirIndexOfHeading(Math.PI / 2)).toBe(0);   // +x
    expect(dirIndexOfHeading(-Math.PI / 2)).toBe(1);  // -x
    expect(dirIndexOfHeading(0)).toBe(2);             // +z
    expect(dirIndexOfHeading(Math.PI)).toBe(3);       // -z
  });

  it('Zellgröße stimmt mit dem Raster überein (Kreuzungsabstand)', () => {
    const a = intersectionCenter(0, 0), b = intersectionCenter(1, 0);
    expect(Math.hypot(b.x - a.x, b.z - a.z)).toBe(CELL);
  });
});
