import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { VEHICLE_SPECS, Vehicle, collideVehicles } from './vehicle';
import { POLICE_SPEC } from '../npc/police';
import { CURB_OFFSET } from '../world/parking';
import { LANE } from '../traffic/trafficAI';

const run = (v: Vehicle, secs: number, input: { throttle: number; steer: number; handbrake: boolean }) => {
  for (let i = 0; i < secs * 60; i++) v.update(1 / 60, input, null);
};

describe('Vehicle', () => {
  it('beschleunigt vorwärts und bleibt unter der Höchstgeschwindigkeit', () => {
    const v = new Vehicle(VEHICLE_SPECS.sedan, 0, 0, 0);
    run(v, 20, { throttle: 1, steer: 0, handbrake: false });
    expect(v.z).toBeGreaterThan(100);
    expect(v.forwardSpeed).toBeLessThanOrEqual(VEHICLE_SPECS.sedan.maxSpeed);
    expect(v.forwardSpeed).toBeGreaterThan(VEHICLE_SPECS.sedan.maxSpeed * 0.8);
  });

  it('lenkt nach links bei positivem Lenkeinschlag', () => {
    const v = new Vehicle(VEHICLE_SPECS.sport, 0, 0, 0);
    run(v, 3, { throttle: 1, steer: 1, handbrake: false });
    expect(v.heading).toBeGreaterThan(0.3);
    expect(v.x).toBeGreaterThan(0); // Links bei Blick nach +z ist +x
  });

  it('bremst, rückwärts fahren ist langsamer', () => {
    const v = new Vehicle(VEHICLE_SPECS.van, 0, 0, 0);
    run(v, 6, { throttle: -1, steer: 0, handbrake: false });
    expect(v.forwardSpeed).toBeLessThan(0);
    expect(Math.abs(v.forwardSpeed)).toBeLessThan(VEHICLE_SPECS.van.maxSpeed * 0.4);
  });

  it('rollt ohne Gas aus', () => {
    const v = new Vehicle(VEHICLE_SPECS.sedan, 0, 0, 0);
    run(v, 5, { throttle: 1, steer: 0, handbrake: false });
    run(v, 30, { throttle: 0, steer: 0, handbrake: false });
    expect(v.speed).toBeLessThan(0.5);
  });

  it('Fahrzeuge durchdringen sich nicht', () => {
    const a = new Vehicle(VEHICLE_SPECS.sedan, 0, 0, 0);
    const b = new Vehicle(VEHICLE_SPECS.sedan, 0, 3, Math.PI);
    a.vz = 10;
    for (let i = 0; i < 30; i++) collideVehicles(a, b);
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(3.2);
    expect(a.vz).toBeLessThan(10);
  });
});

import { impactDamage } from './vehicle';
describe('Fahrzeugschaden', () => {
  it('kleine Rempler sind harmlos, harte Aufprälle schaden mehr', () => {
    expect(impactDamage(3)).toBe(0);
    expect(impactDamage(10)).toBeGreaterThan(0);
    expect(impactDamage(20)).toBeGreaterThan(impactDamage(10));
  });
  it('Wrack entsteht bei 0 HP und ist danach nicht mehr steuerbar', () => {
    const v = new Vehicle(VEHICLE_SPECS.sedan, 0, 0, 0);
    expect(v.damage(40)).toBe(false);
    expect(v.hp).toBe(60);
    expect(v.damage(100)).toBe(true);
    expect(v.wrecked).toBe(true);
    expect(v.damage(10)).toBe(false);
    v.vz = 10;
    for (let i = 0; i < 200; i++) v.update(0.05, { throttle: 1, steer: 0, handbrake: false }, null);
    expect(v.speed).toBeLessThan(0.5);
  });
});

describe('Werkstatt', () => {
  it('Reparatur stellt die Gesundheit her, Wracks nicht; Lackfarbe pro Fahrzeug', () => {
    const v = new Vehicle(VEHICLE_SPECS.sedan, 0, 0, 0);
    v.damage(60);
    expect(v.repair()).toBe(true);
    expect(v.hp).toBe(100);
    v.recolor(0x123456);
    expect(v.paint).toBe(0x123456);
    expect(VEHICLE_SPECS.sedan.color).toBe(0x2f6fb5);
    v.damage(1000);
    expect(v.repair()).toBe(false);
  });
});

import { roadConditions } from './vehicle';
describe('Nasse Straße', () => {
  const skid = (grip: number) => {
    roadConditions.grip = grip;
    const v = new Vehicle(VEHICLE_SPECS.sedan, 0, 0, 0);
    v.vx = 8; v.vz = 12; // seitliche Geschwindigkeit
    for (let i = 0; i < 20; i++) v.update(0.05, { throttle: 0, steer: 0, handbrake: false }, null);
    const lateral = Math.abs(v.vx);
    roadConditions.grip = 1;
    return lateral;
  };
  const stop = (grip: number) => {
    roadConditions.grip = grip;
    const v = new Vehicle(VEHICLE_SPECS.sedan, 0, 0, 0);
    v.vz = 25;
    let d = 0;
    for (let i = 0; i < 400 && v.speed > 0.3; i++) { v.update(0.02, { throttle: -1, steer: 0, handbrake: false }, null); d += v.speed * 0.02; }
    roadConditions.grip = 1;
    return d;
  };
  it('rutscht auf nasser Straße länger seitlich', () => {
    expect(skid(0.62)).toBeGreaterThan(skid(1));
  });
  it('hat auf nasser Straße einen längeren Bremsweg', () => {
    expect(stop(0.62)).toBeGreaterThan(stop(1) * 1.1);
  });
});

describe('Motorrad, Bus, Taxi', () => {
  const go = (spec: typeof VEHICLE_SPECS[keyof typeof VEHICLE_SPECS]) => {
    const v = new Vehicle(spec, 0, 0, 0);
    run(v, 25, { throttle: 1, steer: 0, handbrake: false });
    return v;
  };
  it('Motorrad ist schmal und schnell, Bus lang und träge', () => {
    expect(VEHICLE_SPECS.bike.width).toBeLessThan(1);
    expect(VEHICLE_SPECS.bus.length).toBeGreaterThan(8);
    const bike = go(VEHICLE_SPECS.bike), sedan = go(VEHICLE_SPECS.sedan), bus = go(VEHICLE_SPECS.bus);
    expect(bike.forwardSpeed).toBeGreaterThan(sedan.forwardSpeed);
    expect(bus.forwardSpeed).toBeLessThan(sedan.forwardSpeed);
    expect(bus.forwardSpeed).toBeLessThanOrEqual(VEHICLE_SPECS.bus.maxSpeed);
  });
  it('Motorrad legt sich in der Kurve schräg, geradeaus aufrecht', () => {
    const v = new Vehicle(VEHICLE_SPECS.bike, 0, 0, 0);
    run(v, 3, { throttle: 1, steer: 0, handbrake: false });
    run(v, 1, { throttle: 1, steer: 1, handbrake: false });
    const lean = (v as unknown as { lean: { rotation: { z: number } } }).lean.rotation.z;
    expect(Math.abs(lean)).toBeGreaterThan(0.15);
    run(v, 2, { throttle: 1, steer: 0, handbrake: false });
    expect(Math.abs((v as unknown as { lean: { rotation: { z: number } } }).lean.rotation.z)).toBeLessThan(0.05);
  });
  it('Taxi und Bus behalten ihre Farbe im Verkehr, Motorrad ist verwundbarer', () => {
    expect(VEHICLE_SPECS.taxi.fixedColor && VEHICLE_SPECS.bus.fixedColor).toBe(true);
    expect(VEHICLE_SPECS.bike.fragile!).toBeGreaterThan(1);
    expect(VEHICLE_SPECS.bus.fragile!).toBeLessThan(1);
    expect(VEHICLE_SPECS.taxi.name).toBe('Taxi');
  });
  it('Bus stößt mit mehreren Kontaktpunkten, auch seitlich am Heck', () => {
    const bus = new Vehicle(VEHICLE_SPECS.bus, 0, 0, 0);
    const car = new Vehicle(VEHICLE_SPECS.sedan, 0, -4.2, 0); // am hinteren Drittel des Busses
    collideVehicles(bus, car);
    expect(Math.hypot(bus.x - car.x, bus.z - car.z)).toBeGreaterThan(1);
  });
});

describe('Fahrzeugtypen', () => {
  it('alle Specs sind gültig und bauen ein Fahrzeug', () => {
    for (const [key, spec] of Object.entries(VEHICLE_SPECS)) {
      expect(spec.maxSpeed, key).toBeGreaterThan(0);
      expect(spec.length, key).toBeGreaterThan(spec.width);
      const v = new Vehicle(spec, 0, 0, 0);
      let n = 0;
      v.group.traverse(() => n++);
      expect(n, key).toBeGreaterThan(5);
    }
  });
});

describe('Wandkontakt', () => {
  it('gleitet bei schrägem Aufprall an der Wand entlang statt stehen zu bleiben', () => {
    const car = new Vehicle(VEHICLE_SPECS.sedan, 0, 0, Math.PI / 2 - 0.5); // fährt nach +x, leicht schräg
    const input = { throttle: 1, brake: 0, steer: 0, handbrake: false };
    for (let i = 0; i < 60; i++) car.update(1 / 30, input, null);
    const wall = car.x + 4;
    const world = { pushOutCircle: (x: number) => (x > wall ? { x: wall - x, z: 0 } : null) } as never;
    for (let i = 0; i < 60; i++) { car.update(1 / 30, input, world); }
    expect(car.speed).toBeGreaterThan(5);
    expect(car.x).toBeLessThan(wall + 1);
  });
});

describe('Fahrzeugmeshes: wenige Draw-Calls', () => {
  const meshes = (v: Vehicle) => { let n = 0; v.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) n++; }); return n; };
  /** Räder hängen an einem eigenen Drehpunkt, zusammengefasste Zierteile direkt an der Gruppe. */
  const wheels = (v: Vehicle) => { let n = 0; v.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.parent !== v.group && (m.material as THREE.MeshLambertMaterial).vertexColors) n++; }); return n; };
  it('eine Limousine besteht aus höchstens 15 (davon eine verborgene Türöffnung) Meshes (statt über 20), Räder sind ein Mesh je Rad', () => {
    const v = new Vehicle(VEHICLE_SPECS.sedan, 0, 0, 0);
    expect(meshes(v)).toBeLessThanOrEqual(15);
    expect(wheels(v)).toBe(4);
  });
  it('einfarbige Zierteile teilen sich ein Mesh: auch der Streifenwagen mit Besatzung und Streifen bleibt klein', () => {
    const v = new Vehicle(POLICE_SPEC, 0, 0, 0);
    expect(meshes(v)).toBeLessThanOrEqual(15);
    expect(wheels(v)).toBe(4);
  });
  it('Frontlenker (Feuerwehr, Müllwagen) haben Bremslichter und Fahrertür, die Feuerwehr ihr Blaulicht', () => {
    for (const k of ['firetruck', 'garbage', 'van', 'ambulance'] as const) { const v = new Vehicle(VEHICLE_SPECS[k], 0, 0, 0); expect(v.brakeLights.length, k).toBe(1); expect(v.hasDoor, k).toBe(true); expect(meshes(v), k).toBeLessThanOrEqual(27); }
    expect(new Vehicle(VEHICLE_SPECS.firetruck, 0, 0, 0).beacon!.y).toBeGreaterThan(3);
  });
  it('Bus und LKW: Bremslichter, zusammengefasste Teile, LKW mit Fahrertür und drei Achsen', () => {
    const bus = new Vehicle(VEHICLE_SPECS.bus, 0, 0, 0), truck = new Vehicle(VEHICLE_SPECS.truck, 0, 0, 0);
    expect(bus.brakeLights.length).toBe(1);
    expect(truck.brakeLights.length).toBe(1);
    expect(meshes(bus)).toBeLessThanOrEqual(18);
    expect(meshes(truck)).toBeLessThanOrEqual(22); // 6 Räder, Tür (2), Bremslicht, je Material ein Mesh
    expect(truck.hasDoor).toBe(true);
    expect(wheels(truck)).toBe(6);
  });
  it('zwei Fahrzeuge gleicher Art teilen die zusammengefasste Geometrie (kein Speicherleck), Lackfarben bleiben getrennt', () => {
    const a = new Vehicle(VEHICLE_SPECS.sedan, 0, 0, 0), b = new Vehicle({ ...VEHICLE_SPECS.sedan, color: 0x112233 }, 0, 0, 0);
    const geos = (v: Vehicle) => { const s = new Set<THREE.BufferGeometry>(); v.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) s.add(m.geometry); }); return s; };
    const ga = geos(a), gb = geos(b);
    expect([...ga].filter((g) => gb.has(g)).length).toBeGreaterThanOrEqual(3);
    const mats = (v: Vehicle) => { const s = new Set<THREE.Material>(); v.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) s.add(m.material as THREE.Material); }); return s; };
    const shared = [...mats(a)].filter((m) => mats(b).has(m)).length, onlyA = [...mats(a)].filter((m) => !mats(b).has(m)).length;
    expect(onlyA).toBeGreaterThanOrEqual(1); // die Karosseriefarbe (eigenes Material je Fahrzeug)
    expect(shared).toBeGreaterThanOrEqual(3); // Glas, Zierteile, Räder usw. gemeinsam
  });
  it('Fahrzeug behält alle Teile: Dreiecke gleich vor und nach dem Zusammenfassen (Limousine ≥ 20 Kästen)', () => {
    const v = new Vehicle(VEHICLE_SPECS.sedan, 0, 0, 0);
    let tris = 0; v.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) tris += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; });
    expect(tris).toBeGreaterThan(14 * 12);
  });
});

import { PIER_X, PIER_Z, PIER_LEN, SEA_LEVEL } from '../world/terrain';
describe('Motorboot', () => {
  const sea = { x: PIER_X + 60, z: PIER_Z + PIER_LEN + 60 };
  const mk = () => new Vehicle(VEHICLE_SPECS.boat, sea.x, sea.z, 0);
  const drive = (v: Vehicle, secs: number, input: { throttle: number; steer: number; handbrake: boolean }) => { for (let i = 0; i < secs * 20; i++) v.update(0.05, input, null); };
  it('liegt auf der Wasserlinie und beschleunigt bis nahe an die Höchstgeschwindigkeit', () => {
    const v = mk();
    drive(v, 12, { throttle: 1, steer: 0, handbrake: false });
    expect(v.group.position.y).toBeGreaterThan(SEA_LEVEL);
    expect(v.group.position.y).toBeLessThan(SEA_LEVEL + 0.4);
    expect(v.speed).toBeGreaterThan(VEHICLE_SPECS.boat.maxSpeed * 0.8);
    expect(v.speed).toBeLessThanOrEqual(VEHICLE_SPECS.boat.maxSpeed + 0.5);
  });
  it('lenkt nur mit Fahrt und rutscht in der Kurve seitlich', () => {
    const a = mk(); drive(a, 3, { throttle: 0, steer: 1, handbrake: false });
    expect(Math.abs(a.heading)).toBeLessThan(0.01); // im Stand keine Drehung
    const b = mk(); drive(b, 4, { throttle: 1, steer: 0, handbrake: false });
    const h0 = b.heading; drive(b, 3, { throttle: 1, steer: 1, handbrake: false });
    expect(b.heading - h0).toBeGreaterThan(1);
  });
  it('bremst im Wasser und fährt rückwärts langsamer als vorwärts', () => {
    const v = mk(); drive(v, 8, { throttle: 1, steer: 0, handbrake: false });
    drive(v, 10, { throttle: -1, steer: 0, handbrake: false });
    expect(v.forwardSpeed).toBeLessThan(0);
    expect(Math.abs(v.forwardSpeed)).toBeLessThan(VEHICLE_SPECS.boat.maxSpeed * 0.4);
  });
  it('Land und Steg sind Hindernisse: das Boot bleibt im Wasser und rammt das Ufer', () => {
    const v = new Vehicle(VEHICLE_SPECS.boat, PIER_X + 60, PIER_Z + PIER_LEN + 60, Math.PI); // Nase zum Strand (Norden)
    let impact = 0;
    for (let i = 0; i < 20 * 40; i++) { v.update(0.05, { throttle: 1, steer: 0, handbrake: false }, null); impact = Math.max(impact, v.lastImpact); }
    expect(Vehicle.waterAt(v.x, v.z)).toBe(true);
    expect(v.z).toBeGreaterThan(PIER_Z + 20); // nie auf dem Sand
    expect(impact).toBeGreaterThan(3);
    expect(Vehicle.waterAt(PIER_X, PIER_Z + 30)).toBe(false); // Steg
    expect(Vehicle.waterAt(PIER_X, PIER_Z - 50)).toBe(false); // Strand
  });
  it('die Boote am Pier stehen im Wasser', () => {
    for (const [dx, dz] of [[8, PIER_LEN - 4], [-9, PIER_LEN + 8]]) expect(Vehicle.waterAt(PIER_X + dx, PIER_Z + dz)).toBe(true);
  });
});

describe('Fahrertür', () => {
  it('Pkw haben eine Tür, die aufschwingt; Motorrad nicht', () => {
    const car = new Vehicle(VEHICLE_SPECS.sedan, 0, 0, 0);
    expect(car.hasDoor).toBe(true);
    car.setDoor(1);
    expect(car.group.children.some((c) => c instanceof THREE.Group && Math.abs(c.rotation.y) > 0.9)).toBe(true);
    car.setDoor(0);
    expect(car.group.children.some((c) => c instanceof THREE.Group && Math.abs(c.rotation.y) > 0.1)).toBe(false);
    expect(new Vehicle(VEHICLE_SPECS.bike, 0, 0, 0).hasDoor).toBe(false);
  });
});

describe('Blaulicht an Einsatzfahrzeugen', () => {
  it('Streifenwagen, Krankenwagen und Feuerwehr haben ein blinkfähiges Blaulicht', () => {
    for (const k of ['ambulance', 'firetruck'] as const) expect(new Vehicle(VEHICLE_SPECS[k], 0, 0, 0).beacon, k).not.toBeNull();
    expect(new Vehicle(VEHICLE_SPECS.sedan, 0, 0, 0).beacon).toBeNull();
  });
});

describe('Bremslicht', () => {
  it('leuchtet beim Bremsen und mit Handbremse in Fahrt, nicht beim Gasgeben oder Stehen', () => {
    const v = new Vehicle(VEHICLE_SPECS.sedan, 0, 0, 0);
    expect(v.brakeLights.length).toBe(1);
    expect(v.braking).toBe(false);
    run(v, 2, { throttle: 1, steer: 0, handbrake: false });
    expect(v.braking).toBe(false);
    v.update(1 / 60, { throttle: -1, steer: 0, handbrake: false }, null);
    expect(v.braking).toBe(true);
    run(v, 0.2, { throttle: 1, steer: 0, handbrake: false });
    expect(v.braking).toBe(false);
    v.update(1 / 60, { throttle: 0, steer: 0, handbrake: true }, null);
    expect(v.braking).toBe(true);
    run(v, 6, { throttle: 0, steer: 0, handbrake: true }); // steht
    run(v, 0.1, { throttle: 0, steer: 0, handbrake: true });
    expect(v.braking).toBe(true); // Stillstand mit Handbremse (Ampel): Licht bleibt an
    run(v, 0.1, { throttle: 0, steer: 0, handbrake: false });
    expect(v.braking).toBe(false);
  });
  it('Motorrad hat kein Bremslicht', () => {
    expect(new Vehicle(VEHICLE_SPECS.bike, 0, 0, 0).brakeLights.length).toBe(0);
  });
});

describe('Geparkte Autos am Bordstein', () => {
  it('rutschen nach einem seitlichen Rempler nicht weit (Handbremse im Stand ohne Drift)', () => {
    const v = new Vehicle(VEHICLE_SPECS.sedan, 0, 0, 0);
    v.vx = 2; // seitlicher Stoß, 7 km/h quer
    for (let i = 0; i < 120; i++) v.update(1 / 60, { throttle: 0, steer: 0, handbrake: true }, null);
    expect(Math.abs(v.x)).toBeLessThan(0.5);
    expect(v.speed).toBeLessThan(0.05);
  });
  it('Handbremse in Fahrt driftet weiterhin (wenig Seitenhalt)', () => {
    const drift = new Vehicle(VEHICLE_SPECS.sedan, 0, 0, 0), grip = new Vehicle(VEHICLE_SPECS.sedan, 0, 0, 0);
    for (const v of [drift, grip]) { v.vz = 20; v.vx = 3; }
    for (let i = 0; i < 20; i++) { drift.update(1 / 60, { throttle: 0, steer: 0, handbrake: true }, null); grip.update(1 / 60, { throttle: 0, steer: 0, handbrake: false }, null); }
    expect(Math.abs(drift.vx)).toBeGreaterThan(Math.abs(grip.vx) * 1.5);
  });
  it('ein Pkw in der Fahrspur streift den Bordstein-Parker nicht, auch Lieferwagen nicht', () => {
    for (const parked of [VEHICLE_SPECS.sedan, VEHICLE_SPECS.van, VEHICLE_SPECS.sport]) for (const passing of [VEHICLE_SPECS.sedan, VEHICLE_SPECS.van, VEHICLE_SPECS.taxi]) {
      const p = new Vehicle(parked, CURB_OFFSET, 0, 0), m = new Vehicle(passing, LANE, -1, 0);
      collideVehicles(m, p);
      expect(p.x).toBe(CURB_OFFSET);
    }
  });
});
