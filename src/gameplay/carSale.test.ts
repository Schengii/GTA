import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { SoldCars, SALE_SPEED, SALE_WAIT, SALE_DRIVE } from './carSale';
import { Vehicle, VEHICLE_SPECS } from '../vehicles/vehicle';

function setup() {
  const scene = new THREE.Scene();
  const vehicles: Vehicle[] = [];
  const car = new Vehicle(VEHICLE_SPECS.sedan, 0, 0, 0);
  scene.add(car.group); vehicles.push(car);
  const sold = new SoldCars(scene, vehicles);
  sold.add(car, { x: 2, z: 0 }, { x: 12, z: -2 });
  return { scene, vehicles, car, sold };
}

describe('Autoverkauf: Käufer holt den Wagen ab', () => {
  it('Wagen bleibt erst stehen, Käufer geht hin, steigt ein, danach fährt der Wagen gemächlich weg', () => {
    const { car, sold } = setup();
    expect(sold.has(car)).toBe(true);
    for (let t = 0; t < SALE_WAIT - 0.2; t += 0.05) sold.update(0.05, null, 0, 0);
    expect(car.speed).toBeCloseTo(0, 1);
    expect(sold.list[0].phase).toBe('wait');
    let sawEnter = false, doorOpen = 0, maxSpeed = 0, buyerVisibleAtEnd = true;
    for (let t = 0; t < 30 && sold.list.length; t += 0.05) {
      sold.update(0.05, null, 0, 0);
      const s = sold.list[0];
      if (s?.phase === 'enter') { sawEnter = true; doorOpen = Math.max(doorOpen, 1); expect(car.speed).toBeCloseTo(0, 1); }
      if (s?.phase === 'drive') { maxSpeed = Math.max(maxSpeed, car.speed); buyerVisibleAtEnd = s.buyer.group.visible; }
    }
    expect(sawEnter).toBe(true);
    expect(buyerVisibleAtEnd).toBe(false); // sitzt im Wagen
    expect(maxSpeed).toBeGreaterThan(3);
    expect(maxSpeed).toBeLessThanOrEqual(SALE_SPEED + 0.5);
  });
  it('nach der Fahrt ist alles aufgeräumt (Wagen, Käufer, Szene)', () => {
    const { scene, vehicles, sold } = setup();
    for (let t = 0; t < 60 && sold.list.length; t += 0.05) sold.update(0.05, null, 0, 0);
    expect(sold.list.length).toBe(0);
    expect(vehicles.length).toBe(0);
    expect(scene.children.length).toBe(0);
    expect(SALE_DRIVE).toBeGreaterThan(0);
  });
  it('Käufer geht nicht durch den Spieler: er steigt hinter der Fahrertür ein', () => {
    const { sold } = setup();
    expect(sold.list[0].door.z).toBeLessThan(0); // 1,3 m hinter der Tür (Fahrtrichtung +z)
  });
});
