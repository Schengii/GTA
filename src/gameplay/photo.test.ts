import { describe, expect, it } from 'vitest';
import { PHOTO_COOLDOWN, PHOTO_FIRST, PHOTO_SALE, PhotoAlbum, hasPhoto, photoCount, pickSubject, type View } from './photo';

const view: View = { x: 0, y: 1.6, z: 0, dx: 0, dy: 0, dz: 1 };

describe('Tierfotos', () => {
  it('erfasst das nächste Tier im Bildkegel, nicht daneben, zu weit oder Wanderer', () => {
    const deer = { kind: 'deer', x: 0, y: 1, z: 40 }, gull = { kind: 'gull', x: 2, y: 1, z: 20 };
    expect(pickSubject(view, [deer, gull])).toBe(gull);
    expect(pickSubject(view, [{ kind: 'deer', x: 30, y: 1, z: 10 }])).toBeNull(); // seitlich
    expect(pickSubject(view, [{ kind: 'deer', x: 0, y: 1, z: 90 }])).toBeNull(); // zu weit
    expect(pickSubject(view, [{ kind: 'deer', x: 0, y: 1, z: 74 }])).toBeNull(); // knapp zu weit ab der Kamera
    expect(pickSubject({ ...view, back: 6 }, [{ kind: 'deer', x: 0, y: 1, z: 74 }])).not.toBeNull(); // Kamera 6 m hinter der Figur
    expect(pickSubject(view, [{ kind: 'deer', x: 0, y: 1, z: -20 }])).toBeNull(); // hinter der Kamera
    expect(pickSubject(view, [{ kind: 'hiker', x: 0, y: 1, z: 10 }])).toBeNull();
  });

  it('zahlt die Prämie für eine neue Art, wenig für weitere Tiere, nichts für Serienbilder', () => {
    const a = new PhotoAlbum(), d1 = { kind: 'deer', x: 0, y: 1, z: 30 }, d2 = { kind: 'deer', x: 1, y: 1, z: 25 };
    const r1 = a.shoot(view, [d1], 0);
    expect(r1.pay).toBe(PHOTO_FIRST);
    expect(hasPhoto(r1.mask, 'deer')).toBe(true);
    expect(a.shoot(view, [d1], r1.mask).text).toMatch(/speichert/); // Sperrzeit
    a.update(PHOTO_COOLDOWN);
    expect(a.shoot(view, [d1], r1.mask).pay).toBe(0); // dasselbe Tier
    a.update(PHOTO_COOLDOWN);
    const r3 = a.shoot(view, [d2], r1.mask);
    expect(r3.pay).toBe(PHOTO_SALE);
    expect(photoCount(r3.mask)).toBe(1);
    a.update(PHOTO_COOLDOWN);
    expect(a.shoot(view, [], r3.mask)).toMatchObject({ pay: 0, mask: r3.mask });
  });
});
