import { describe, expect, it } from 'vitest';
import { SPEED_FOV, SPEED_FOV_AT, roomRayLimit, speedFovFor, wallSideOffset } from './cameraRig';

describe('speedFovFor (Tempogefühl)', () => {
  it('weitet erst bei Tempo, voll ab SPEED_FOV_AT, gedämpft bei Bewegung reduzieren', () => {
    expect(speedFovFor(0, false)).toBe(0);
    expect(speedFovFor(10, false)).toBeLessThan(2);
    expect(speedFovFor(SPEED_FOV_AT * 2, false)).toBe(SPEED_FOV);
    expect(speedFovFor(-SPEED_FOV_AT, false)).toBe(SPEED_FOV); // rückwärts gleich
    expect(speedFovFor(SPEED_FOV_AT, true)).toBeCloseTo(SPEED_FOV * 0.33);
  });
});
import { ROOM } from '../world/interiorLayout';

describe('roomRayLimit (Kamera im Innenraum)', () => {
  it('lässt eine Kamera im Raum unverändert', () => {
    expect(roomRayLimit(0, 0, 2, 3, 0, 0, 0.5)).toBe(1);
  });

  it('kürzt die Strecke bis kurz vor die Seitenwand, statt seitlich zu verschieben', () => {
    // Figur 1 m vor der rechten Wand, Kamera 6 m schräg dahinter
    const px = ROOM.hx - 1, cx = px + 4, cz = 4;
    const t = roomRayLimit(px, 0, cx, cz, 0, 0, 0.5);
    expect(t).toBeCloseTo(0.5 / 4, 5);
    // gekürzter Punkt liegt auf der Linie zur Figur und im Raum
    expect(px + (cx - px) * t).toBeCloseTo(ROOM.hx - 0.5, 5);
  });

  it('nimmt die engere der beiden Wände', () => {
    const t = roomRayLimit(0, 0, ROOM.hx * 2, ROOM.hz * 2, 0, 0, 0);
    expect(t).toBeCloseTo(0.5, 5);
  });
});

describe('wallSideOffset (Figur an der Innenwand)', () => {
  it('ändert nichts in der Raummitte', () => {
    expect(wallSideOffset(0, 0, 1, 5)).toEqual({ x: 1, z: 5 });
  });
  it('rückt die Kamera an der rechten Wand zur Mitte', () => {
    const px = ROOM.hx - 0.8;
    expect(wallSideOffset(px, 0, ROOM.hx - 0.5, 4).x).toBeCloseTo(px - 2.8, 6);
  });
  it('lässt eine Kamera, die schon weiter innen steht, in Ruhe', () => {
    const px = -(ROOM.hx - 0.8);
    expect(wallSideOffset(px, 0, 0, 4).x).toBe(0);
  });
});
