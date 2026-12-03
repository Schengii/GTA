import { describe, expect, it } from 'vitest';
import { CROSSHAIR_CONE, HUMAN, aimAt, humanZone, pickAimTarget, pickCrosshairTarget, rayAabb, rayCylinder, rayObb, vehicleTop, type Ray } from './hitbox';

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

describe('Zielhilfe (pickAimTarget)', () => {
  const free = () => false;
  it('nimmt das Ziel mit dem kleinsten Winkel im Kegel, nichts außerhalb oder zu weit weg', () => {
    const a = pickAimTarget([{ x: 2, z: 10, feetY: 0 }, { x: 0.5, z: 10, feetY: 0 }], 0, 1, 0, 1.2, 0, 0.3, free)!;
    expect(a.dx).toBeCloseTo(0.5 / Math.hypot(0.5, 10), 3);
    expect(pickAimTarget([{ x: 10, z: 10, feetY: 0 }], 0, 1, 0, 1.2, 0, 0.3, free)).toBeNull();
    expect(pickAimTarget([{ x: 0, z: 50, feetY: 0 }], 0, 1, 0, 1.2, 0, 0.3, free)).toBeNull();
  });
  it('überspringt Ziele hinter Wänden und nimmt dann das nächstbeste', () => {
    const wall = (_ox: number, _oy: number, _oz: number, dx: number) => Math.abs(dx) < 0.03; // genau geradeaus verdeckt
    const a = pickAimTarget([{ x: 0, z: 10, feetY: 0 }, { x: 1.5, z: 10, feetY: 0 }], 0, 1, 0, 1.2, 0, 0.3, wall)!;
    expect(a.dx).toBeGreaterThan(0.1);
    expect(pickAimTarget([{ x: 0, z: 10, feetY: 0 }], 0, 1, 0, 1.2, 0, 0.3, wall)).toBeNull();
  });
  it('Bedrohungen: weiterer Kegel und Vorrang vor Passanten bei ähnlichem Winkel', () => {
    expect(pickAimTarget([{ x: 3.6, z: 10, feetY: 0, threat: true }], 0, 1, 0, 1.2, 0, 0.3, free)).not.toBeNull(); // ~0,35 rad
    const a = pickAimTarget([{ x: -1, z: 10, feetY: 0 }, { x: 1.2, z: 10, feetY: 0, threat: true }], 0, 1, 0, 1.2, 0, 0.3, free)!;
    expect(a.dx).toBeGreaterThan(0);
  });
});

describe('Zielhilfe am Fadenkreuz (pickCrosshairTarget)', () => {
  const free = () => false;
  const cam = { x: 0.8, y: 2.2, z: -4 }, muzzle = { x: 0, y: 1.35, z: 0.7 };
  const dir = (tx: number, ty: number, tz: number) => { const l = Math.hypot(tx - cam.x, ty - cam.y, tz - cam.z); return { x: (tx - cam.x) / l, y: (ty - cam.y) / l, z: (tz - cam.z) / l }; };
  it('wählt das Ziel unter dem Fadenkreuz, nicht das vor der Figur', () => {
    const d = dir(6, 1.25, 20);
    const a = pickCrosshairTarget([{ x: 0, z: 20, feetY: 0 }, { x: 6, z: 20, feetY: 0 }], cam, d, muzzle, CROSSHAIR_CONE, free)!;
    expect(a.x).toBe(6);
    // Richtung von der Mündung trifft den Zielpunkt (keine Parallaxe)
    const t = (a.z - muzzle.z) / a.dz;
    expect(muzzle.x + a.dx * t).toBeCloseTo(6, 3);
  });
  it('ignoriert Ziele weit neben dem Fadenkreuz und hinter Wänden', () => {
    const d = dir(0, 1.25, 30);
    expect(pickCrosshairTarget([{ x: 12, z: 30, feetY: 0 }], cam, d, muzzle, CROSSHAIR_CONE, free)).toBeNull();
    expect(pickCrosshairTarget([{ x: 0, z: 30, feetY: 0 }], cam, d, muzzle, CROSSHAIR_CONE, () => true)).toBeNull();
  });
});
