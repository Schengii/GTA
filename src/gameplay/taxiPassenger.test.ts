import { describe, it, expect } from 'vitest';
import { TaxiPassenger, BOARD_TIME, EXIT_TIME, type PassengerBody } from './taxiPassenger';

function body() {
  const pos = { x: 0, y: 0, z: 0 };
  const b: PassengerBody & { crouchK: number; pos: typeof pos; waving: boolean } = {
    pos, crouchK: 0, waving: false, wave(on: boolean) { this.waving = on; },
    group: { visible: false, position: { set: (x, y, z) => { pos.x = x; pos.y = y; pos.z = z; } }, rotation: { y: 0 } },
    crouch(k) { this.crouchK = k; }, animate() {},
  };
  return b;
}
const taxi = { x: 10, z: 20, y: 0, heading: 0 };

describe('Taxi-Fahrgast', () => {
  it('wartet sichtbar, läuft zur Tür, ist dann unsichtbar-eingestiegen und sitzt hinten', () => {
    const b = body(), p = new TaxiPassenger(b, () => 0);
    p.update(0.1, 'pickup', null);
    expect(b.group.visible).toBe(true);
    p.startBoard(8, 20);
    expect(p.boarding).toBe(true);
    p.update(0.5, 'ride', taxi);
    expect(b.group.visible).toBe(true);
    expect(b.pos.x).toBeGreaterThan(11); // unterwegs zur rechten Tür (x + 1,7)
    p.update(BOARD_TIME, 'ride', taxi);
    expect(p.boarding).toBe(false);
    p.update(0.1, 'ride', taxi); // sitzt
    expect(b.crouchK).toBe(1);
    expect(b.pos.x).toBeCloseTo(10 + 0.42, 1);
  });
  it('steigt nach der Fahrt aus, geht weg und verschwindet nach 6 s', () => {
    const b = body(), p = new TaxiPassenger(b, () => 0);
    p.startExit(taxi);
    expect(p.leaving).toBe(true);
    p.update(1, 'none', null);
    const x1 = b.pos.x;
    p.update(2, 'none', null);
    expect(b.pos.x).toBeGreaterThan(x1);
    expect(b.group.visible).toBe(true);
    p.update(EXIT_TIME, 'none', null);
    expect(b.group.visible).toBe(false);
    expect(p.leaving).toBe(false);
    p.update(0.1, 'none', null);
    expect(b.group.visible).toBe(false); // ohne Fahrt unsichtbar
  });
  it('Beginn einer neuen Fahrt bricht das Aussteigen ab', () => {
    const b = body(), p = new TaxiPassenger(b, () => 0);
    p.startExit(taxi);
    p.startBoard(5, 5);
    p.update(0.1, 'ride', taxi);
    expect(p.leaving).toBe(false);
  });

  it('Fahrgast winkt, solange er auf das Taxi wartet, und hört beim Einsteigen auf', () => {
    const b = body(), p = new TaxiPassenger(b, () => 0);
    p.update(0.1, 'pickup', null);
    expect(b.waving).toBe(true);
    p.startBoard(8, 20);
    p.update(0.1, 'ride', taxi);
    expect(b.waving).toBe(false);
  });
});
