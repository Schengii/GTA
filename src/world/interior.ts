import * as THREE from 'three';
import { createHuman, type Human } from '../npc/human';
import { SHOPS, type ShopKind } from '../gameplay/shops';
import { VEHICLE_SPECS, Vehicle } from '../vehicles/vehicle';

/**
 * Begehbare Läden: Der Innenraum steht 300 m unter der Stadt direkt unter dem Eingang.
 * So bleiben Chunk-Streaming, Spieler-x/z und Kollisionen unverändert, die Stadt darüber ist durch die Decke verdeckt.
 */
export const INTERIOR_Y = -300;
export const ROOM = { hx: 8, hz: 5.6, h: 4 };
/** Lokale Position des Verkäufers (hinter dem Tresen) und der Tür. */
export const CLERK_Z = -3.4;
export const DOOR_Z = ROOM.hz - 0.4;

const THEME: Record<ShopKind, { wall: number; floor: number; accent: number }> = {
  food: { wall: 0xf1dcae, floor: 0x8a5a3c, accent: 0xf0a020 },
  gun: { wall: 0x4a4f58, floor: 0x2a2d33, accent: 0xd03a2a },
  garage: { wall: 0x7a8088, floor: 0x555a60, accent: 0x2f80e0 },
  dealer: { wall: 0xe6eaee, floor: 0x2c3036, accent: 0x20b2aa },
};

export interface Interior {
  kind: ShopKind;
  group: THREE.Group;
  clerk: Human;
}

function box(w: number, h: number, d: number, color: number, x: number, y: number, z: number) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color }));
  m.position.set(x, y, z);
  return m;
}

function nameplate(text: string, accent: number) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 96;
  const g = c.getContext('2d')!;
  g.fillStyle = '#' + accent.toString(16).padStart(6, '0');
  g.fillRect(0, 0, 512, 96);
  g.fillStyle = '#fff';
  g.font = '700 54px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 256, 50);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(4.5, 0.85), new THREE.MeshBasicMaterial({ map: tex }));
}

/** Ausstellungsraum: acht Fahrzeuge längs an den Seitenwänden auf Sockeln. */
function addShowroom(group: THREE.Group) {
  const show: [keyof typeof VEHICLE_SPECS, number, number, number][] = [
    ['sport', -4.6, -3.9, Math.PI / 2], ['taxi', -4.6, -1.3, Math.PI / 2], ['suv', -4.6, 1.3, Math.PI / 2], ['hatch', -4.6, 3.9, Math.PI / 2],
    ['sedan', 4.6, -3.9, -Math.PI / 2], ['bike', 4.6, -1.3, -Math.PI / 2], ['pickup', 4.6, 1.3, -Math.PI / 2], ['scooter', 4.6, 3.9, -Math.PI / 2],
  ];
  for (const [key, x, z, heading] of show) {
    const spec = VEHICLE_SPECS[key];
    group.add(box(spec.length + 0.8, 0.18, 2.4, 0x1b1e22, x, 0.09, z)); // Sockel
    group.add(box(spec.length + 0.9, 0.04, 2.5, 0x20b2aa, x, 0.2, z)); // Leuchtkante
    const v = new Vehicle(spec, 0, 0, 0);
    v.group.position.set(x, 0.2, z);
    v.group.rotation.y = heading;
    group.add(v.group);
  }
}

export function buildInterior(kind: ShopKind): Interior {
  const { hx, hz, h } = ROOM;
  const t = THEME[kind];
  const group = new THREE.Group();

  // Raumhülle: Innenseiten sichtbar
  const shell = new THREE.Mesh(new THREE.BoxGeometry(hx * 2, h, hz * 2), new THREE.MeshLambertMaterial({ color: t.wall, side: THREE.BackSide }));
  shell.position.y = h / 2;
  group.add(shell);
  group.add(box(hx * 2 - 0.02, 0.1, hz * 2 - 0.02, t.floor, 0, 0.05, 0));
  group.add(box(hx * 2, 0.35, 0.3, t.accent, 0, 0.9, -hz + 0.2)); // Zierleiste hinten

  // Tresen und Regale
  group.add(box(5.4, 1.05, 0.9, t.accent, 0, 0.55, CLERK_Z + 1.5));
  group.add(box(5.6, 0.1, 1.1, 0xdddddd, 0, 1.1, CLERK_Z + 1.5));
  group.add(box(0.5, 2.0, hz * 1.6, 0x3b3f46, -hx + 0.4, 1.0, -0.5));
  if (kind === 'dealer') addShowroom(group);
  const palette = kind === 'food' ? [0xe05a2a, 0xf5d142, 0x6aa84f, 0xffffff] : kind === 'gun' ? [0x222222, 0x666b73, 0x8a2b2b, 0x3a4a3a] : [0x2f80e0, 0xdddddd, 0x222222, 0xe0a020];
  for (let row = 0; row < 3 && kind !== 'dealer'; row++) {
    for (let i = 0; i < 7; i++) {
      group.add(box(0.32, 0.3, 0.32, palette[(i + row) % palette.length], -hx + 0.75, 0.55 + row * 0.6, -3.3 + i * 0.95));
      group.add(box(0.32, 0.3, 0.32, palette[(i + row + 2) % palette.length], hx - 0.75, 0.55 + row * 0.6, -3.3 + i * 0.95));
    }
  }
  if (kind !== 'dealer') group.add(box(0.5, 2.0, hz * 1.6, 0x3b3f46, hx - 0.4, 1.0, -0.5));

  // Schild an der Rückwand und Tür
  const plate = nameplate(SHOPS[kind].name, t.accent);
  plate.position.set(0, 3.0, -hz + 0.06);
  group.add(plate);
  group.add(box(2.2, 2.6, 0.12, 0x2a1f16, 0, 1.3, hz - 0.06));
  const exit = box(2.2, 0.3, 0.14, 0x28e060, 0, 2.85, hz - 0.08);
  (exit.material as THREE.MeshLambertMaterial).emissive.setHex(0x28e060);
  group.add(exit);

  // Verkäufer
  const clerk = createHuman({ shirt: t.accent, pants: 0x222833, skin: 0xe0b48c, scale: 1.1 });
  clerk.group.position.set(0, 0.1, CLERK_Z + 0.4);
  clerk.group.rotation.y = 0; // blickt zur Tür (+z)
  group.add(clerk.group);

  // Licht nur mit begrenzter Reichweite, damit die Stadt darüber nicht beeinflusst wird
  const l1 = new THREE.PointLight(0xfff0d8, 45, 16, 1.2);
  l1.position.set(0, h - 0.5, -1.5);
  const l2 = new THREE.PointLight(0xfff0d8, 35, 16, 1.2);
  l2.position.set(0, h - 0.5, 2.5);
  group.add(l1, l2);
  return { kind, group, clerk };
}

/** Hält eine Weltposition innerhalb des Raums (Mittelpunkt cx,cz). */
export function clampToRoom(x: number, z: number, cx: number, cz: number, margin = 0.6) {
  return {
    x: Math.max(cx - ROOM.hx + margin, Math.min(cx + ROOM.hx - margin, x)),
    z: Math.max(cz - ROOM.hz + margin, Math.min(cz + ROOM.hz - margin, z)),
  };
}
