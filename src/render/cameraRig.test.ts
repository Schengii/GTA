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

import * as THREE from 'three';
import { EGO_EYE_FOOT, createCameraRig, egoEye, type CameraCtx } from './cameraRig';
import { VEHICLE_SPECS, Vehicle } from '../vehicles/vehicle';

describe('Ego-Ansicht', () => {
  it('egoEye: Sitzfigur bestimmt das Auge, sonst die Maße; Zweirad mittig, Auto links vorn', () => {
    const seat = { x: 0.35, y: 0.5, z: 0.2, s: 1 };
    const e = egoEye(VEHICLE_SPECS.sedan, seat);
    expect(e.x).toBe(0.35); expect(e.y).toBeGreaterThan(seat.y + 0.5); expect(e.z).toBeLessThan(seat.z);
    expect(egoEye(VEHICLE_SPECS.bike, null).x).toBe(0);
    const t = egoEye(VEHICLE_SPECS.tank, null);
    expect(t.y).toBeGreaterThan(VEHICLE_SPECS.tank.bodyH + VEHICLE_SPECS.tank.cabinH);
    const c = egoEye(VEHICLE_SPECS.truck, null);
    expect(c.x).toBeGreaterThan(0); expect(c.z).toBeGreaterThan(0);
  });

  const world = { rayHit: () => null, crownsNear: () => [] } as unknown as Parameters<typeof createCameraRig>[1];
  const base = (over: Partial<CameraCtx>): CameraCtx => ({ yaw: 0, pitch: 0.22, free: false, zoom: 0, interior: null, flying: null, follow: null, driving: null, player: new THREE.Object3D(), aim: false, crouchK: 0, ...over });

  it('im Fahrzeug sitzt die Kamera am Fahrerkopf und blickt mit dem Wagen nach vorn', () => {
    const cam = new THREE.PerspectiveCamera(), rig = createCameraRig(cam, world, []);
    const v = new Vehicle(VEHICLE_SPECS.sedan, 10, 20, Math.PI / 2); v.sync(); // Fahrt nach +x
    let yaw = 0, pitch = 0.3;
    for (let i = 0; i < 120; i++) ({ yaw, pitch } = rig.update(1 / 30, base({ yaw, pitch, follow: v, driving: v, ego: true })));
    const dir = new THREE.Vector3(); cam.getWorldDirection(dir);
    expect(dir.x).toBeGreaterThan(0.95); // nach vorn, in Fahrtrichtung
    expect(Math.abs(dir.y)).toBeLessThan(0.1);
    expect(Math.hypot(cam.position.x - v.x, cam.position.z - v.z)).toBeLessThan(v.spec.length / 2); // im Wagen
    expect(cam.position.y).toBeGreaterThan(v.group.position.y + 0.6);
  });

  it('mit Mausblick (free) bleibt der Blick, wohin man schaut', () => {
    const cam = new THREE.PerspectiveCamera(), rig = createCameraRig(cam, world, []);
    const v = new Vehicle(VEHICLE_SPECS.sedan, 0, 0, 0); v.sync();
    const r = rig.update(1 / 30, base({ yaw: 1.2, pitch: -0.5, free: true, follow: v, driving: v, ego: true }));
    expect(r.yaw).toBe(1.2); expect(r.pitch).toBe(-0.5);
    const dir = new THREE.Vector3(); cam.getWorldDirection(dir);
    expect(dir.y).toBeGreaterThan(0.3); // Blick nach oben (negative Neigung)
  });

  it('zu Fuß: Augenhöhe, Kopf ausgeblendet und beim Ausschalten wieder da', () => {
    const cam = new THREE.PerspectiveCamera(), rig = createCameraRig(cam, world, []), player = new THREE.Object3D();
    player.position.set(5, 0, 5);
    let head = true; const headless = (on: boolean) => { head = !on; };
    rig.update(1 / 30, base({ player, ego: true, pitch: 0, headless }));
    expect(cam.position.y).toBeCloseTo(EGO_EYE_FOOT);
    expect(head).toBe(false); expect(player.visible).toBe(true); // Körper, Arme und Waffe bleiben im Bild
    rig.update(1 / 30, base({ player, ego: true, pitch: 0, crouchK: 1 }));
    expect(cam.position.y).toBeCloseTo(EGO_EYE_FOOT - 0.45);
    rig.update(1 / 30, base({ player, ego: false, headless }));
    expect(head).toBe(true);
  });
});
