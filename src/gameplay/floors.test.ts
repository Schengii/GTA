import { describe, expect, it } from 'vitest';
import { LIFTS, LIFT_REACH, LIFT_Z, groundOf, nearLift, otherFloors } from './floors';
import { PRIVATE_KINDS, SERVICE_KINDS, SHOPS, type ShopKind } from './shops';
import { ROOM, DOOR_Z, CLERK_Z } from '../world/interiorLayout';
import { interiorBoxes } from '../world/interiorLayout';

describe('Stockwerke', () => {
  const kinds = Object.keys(LIFTS) as ShopKind[];
  it('jedes Stockwerk kennt den Aufzug, das Erdgeschoss hat den Ausgang', () => {
    for (const k of kinds) {
      expect(LIFTS[k]!.floors.some((f) => f.kind === k)).toBe(true);
      expect(SHOPS[k]).toBeDefined();
      expect(SERVICE_KINDS.includes(k) || PRIVATE_KINDS.includes(k)).toBe(true); // keine Ladenkasse
      expect(otherFloors(k).some((f) => f.kind === k)).toBe(false);
      expect(otherFloors(k).length).toBe(LIFTS[k]!.floors.length - 1);
    }
    expect(groundOf('fbi')).toBeNull();
    expect(groundOf('fbi2')).toBe('fbi');
    expect(groundOf('kiosk')).toBeNull();
    expect(otherFloors('kiosk')).toEqual([]);
  });
  it('der Aufzug überschneidet sich nicht mit Tür und Tresen', () => {
    expect(nearLift('fbi', ROOM.hx - 0.6, LIFT_Z, ROOM.hx)).toBe(true);
    expect(nearLift('kiosk', ROOM.hx - 0.6, LIFT_Z, ROOM.hx)).toBe(false);
    expect(nearLift('fbi', 0, DOOR_Z - 0.5, ROOM.hx)).toBe(false);
    expect(nearLift('fbi', 0, CLERK_Z + 1, ROOM.hx)).toBe(false);
  });
  it('vor der Aufzugtür steht kein Möbel', () => {
    for (const k of kinds) for (const b of interiorBoxes(k)) {
      const dx = Math.max(0, Math.abs(b.x - (ROOM.hx - 1.2)) - b.hx), dz = Math.max(0, Math.abs(b.z - LIFT_Z) - b.hz);
      expect(Math.hypot(dx, dz), `${k}: Möbel bei ${b.x}, ${b.z}`).toBeGreaterThan(0.4);
    }
    expect(LIFT_REACH).toBeLessThan(2.5);
  });
});
