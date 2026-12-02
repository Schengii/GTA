import { describe, expect, it } from 'vitest';
import { HUMAN, aimAt, humanZone, rayAabb, rayCylinder, rayObb, vehicleTop, type Ray } from './hitbox';

const ray = (ox: number, oy: number, oz: number, dx: number, dy: number, dz: number): Ray => {
  const l = Math.hypot(dx, dy, dz);
  return { ox, oy, oz, dx: dx / l, dy: dy / l, dz: dz / l };
};

describe('rayAabb', () => {
  it('trifft einen Quader von vorn mit dem richtigen Abstand', () => {
    expect(rayAabb(ray(0, 1, -10, 0, 0, 1), -1, 0, -1, 1, 3, 1, 50)).toBeCloseTo(9);
  });
  it('verfehlt seitlich, zu hoch und außerhalb der Reichweite', () => {
    expect(rayAabb(ray(5, 1, -10, 0, 0, 1), -1, 0, -1, 1, 3, 1, 50)).toBeNull();
    expect(rayAabb(ray(0, 5, -10, 0, 0, 1), -1, 0, -1, 1, 3, 1, 50)).toBeNull();
    expect(rayAabb(ray(0, 1, -10, 0, 0, 1), -1, 0, -1, 1, 3, 1, 5)).toBeNull();
  });
  it('trifft von oben schräg und hinter dem Ursprung nicht', () => {
    expect(rayAabb(ray(0, 10, 0, 0, -1, 0), -1, 0, -1, 1, 3, 1, 50)).toBeCloseTo(7);
    expect(rayAabb(ray(0, 1, 10, 0, 0, 1), -1, 0, -1, 1, 3, 1, 50)).toBeNull();
  });
});

describe('rayObb', () => {
  it('Fahrzeug quer zur Welt-x-Achse: Längsachse folgt dem Heading', () => {
    // Heading 90°: Fahrzeug zeigt in +x, ist 4 m lang (hl=2) und 2 m breit (hw=1)
    const t = rayObb(ray(-10, 1, 0, 1, 0, 0), 0, 0, Math.PI / 2, 1, 2, 0, 2, 50);
    expect(t).toBeCloseTo(8);
    // Von der Seite (z-Richtung) ist die Breite maßgeblich
    expect(rayObb(ray(0, 1, -10, 0, 0, 1), 0, 0, Math.PI / 2, 1, 2, 0, 2, 50)).toBeCloseTo(9);
  });
  it('verfehlt über dem Dach', () => {
    expect(rayObb(ray(-10, 3, 0, 1, 0, 0), 0, 0, Math.PI / 2, 1, 2, 0, 2, 50)).toBeNull();
  });
});

describe('rayCylinder', () => {
  it('trifft Körper, verfehlt daneben und über dem Kopf', () => {
    expect(rayCylinder(ray(0, 1, -10, 0, 0, 1), 0, 0, 0.36, 0, 1.95, 50)).toBeCloseTo(9.64, 2);
    expect(rayCylinder(ray(1, 1, -10, 0, 0, 1), 0, 0, 0.36, 0, 1.95, 50)).toBeNull();
    expect(rayCylinder(ray(0, 2.5, -10, 0, 0, 1), 0, 0, 0.36, 0, 1.95, 50)).toBeNull();
  });
  it('trifft auch von oben auf den Kopf (Deckel) und aus dem Inneren', () => {
    expect(rayCylinder(ray(0, 5, 0, 0, -1, 0), 0, 0, 0.36, 0, 1.95, 50)).toBeCloseTo(3.05, 2);
    expect(rayCylinder(ray(0, 1, 0, 1, 0, 0), 0, 0, 0.36, 0, 1.95, 50)).not.toBeNull();
  });
  it('schräger Schuss von unten trifft die Beine, nicht den Kopf', () => {
    const t = rayCylinder(ray(0, 0.1, -6, 0, 0.1, 1), 0, 0, 0.36, 0, 1.95, 50)!;
    expect(t).not.toBeNull();
    const y = 0.1 + (0.1 / Math.hypot(0.1, 1)) * t;
    expect(humanZone(y)).toBe('body');
  });
});

describe('Zonen und Hilfen', () => {
  it('Kopf liegt oben, Körper darunter', () => {
    expect(humanZone(1.7)).toBe('head');
    expect(humanZone(1.0)).toBe('body');
    expect(HUMAN.height).toBeGreaterThan(HUMAN.headY);
  });
  it('vehicleTop: Motorrad mit Fahrer ist höher als es der Rumpf vermuten lässt, Bus am höchsten', () => {
    expect(vehicleTop({ bodyH: 0.4, cabinH: 0, kind: 'bike' })).toBeGreaterThan(1.5);
    expect(vehicleTop({ bodyH: 1.9, cabinH: 0, kind: 'bus' })).toBeGreaterThan(vehicleTop({ bodyH: 0.55, cabinH: 0.5 }));
  });
  it('aimAt normiert und liefert null bei Nullabstand', () => {
    const a = aimAt(0, 0, 0, 3, 4, 0)!;
    expect(a.len).toBeCloseTo(5);
    expect(Math.hypot(a.dx, a.dy, a.dz)).toBeCloseTo(1);
    expect(aimAt(1, 1, 1, 1, 1, 1)).toBeNull();
  });
});
