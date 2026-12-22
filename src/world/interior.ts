/** Innenräume der Läden und Wohnungen bauen (wird nachgeladen; Maße und Kollision in `interiorLayout.ts`). */
import * as THREE from 'three';
import { createHuman, type Human, randomLook } from '../npc/human';
import { SHOPS, type ShopKind } from '../gameplay/shops';
import { VEHICLE_SPECS, Vehicle } from '../vehicles/vehicle';
import { CLERK_Z, ROOM, type Interior, GUESTS, guestSip } from './interiorLayout';
import { extrudeZ, type Geo, merge, rod, vbox, vcyl } from '../render/vcGeo';
import { detailGeometry } from './interiorDetails';
import { LIFTS } from '../gameplay/floors';
import { addEvidenceRoom, addLiftDoor, addOpsFloor, type RoomKit } from './fbiFloors';
export * from './interiorLayout';

const THEME: Record<ShopKind, { wall: number; floor: number; accent: number }> = {
  hotel: { wall: 0xf3ecdc, floor: 0x7d6a58, accent: 0xb57edc },
  house: { wall: 0xefe6d6, floor: 0x9a7a52, accent: 0xc9473a },
  office: { wall: 0xe4e8ee, floor: 0x5a6068, accent: 0x6f8fb0 },
  school: { wall: 0xeadfc9, floor: 0x8a6a48, accent: 0xb5523a },
  kinder: { wall: 0xfdf1d0, floor: 0x7fc8a9, accent: 0xf08a9c },
  church: { wall: 0xe9e2d2, floor: 0x8a8478, accent: 0xd8b23a },
  library: { wall: 0xe8dcc4, floor: 0x7a5a3a, accent: 0x8a3a34 },
  cafe: { wall: 0xf2e4c8, floor: 0x8a6a48, accent: 0xc4281c },
  gym: { wall: 0xdfe4ea, floor: 0x3a4048, accent: 0x2a9ac8 },
  jewelry: { wall: 0xe9e4da, floor: 0x3a3a42, accent: 0xc9a227 },
  food: { wall: 0xf1dcae, floor: 0x8a5a3c, accent: 0xf0a020 },
  gun: { wall: 0x7a808a, floor: 0x5a5e66, accent: 0xc8483a },
  garage: { wall: 0x7a8088, floor: 0x555a60, accent: 0x2f80e0 },
  dealer: { wall: 0xe6eaee, floor: 0x50555c, accent: 0x20b2aa },
  home: { wall: 0xd9d2c3, floor: 0x7a5a3c, accent: 0x3ddc84 },
  hospital: { wall: 0xdfe8ec, floor: 0xa9b8c0, accent: 0xd0202a },
  prison: { wall: 0x8c9096, floor: 0x55585d, accent: 0xe0a21f },
  market: { wall: 0xe8dcc0, floor: 0x9a8a68, accent: 0x3fa34d },
  police: { wall: 0xc9d3de, floor: 0x4a4f58, accent: 0x2a6bff },
  fire: { wall: 0xe6e2da, floor: 0x6a6e74, accent: 0xc8281c },
  station: { wall: 0xe4dccb, floor: 0x8a8f96, accent: 0x1f4e8c },
  fbi: { wall: 0xc4c9cf, floor: 0x363b43, accent: 0xd4ad35 },
  fbi2: { wall: 0xd3d8de, floor: 0x3d4a5c, accent: 0x24527a },
  fbi3: { wall: 0x8f959b, floor: 0x5a5e63, accent: 0x7a6a3a },
  rescue: { wall: 0xeef2f4, floor: 0x9aa6ae, accent: 0xe8453c },
  bounty: { wall: 0xb89a72, floor: 0x4a3422, accent: 0x7a1f1a },
  military: { wall: 0x7d8468, floor: 0x4a4f3c, accent: 0x6b8e3a },
  airport: { wall: 0xdfe6ee, floor: 0x9aa3ad, accent: 0x2f80e0 },
  tower: { wall: 0xd5dbe2, floor: 0x6a7480, accent: 0x2f80e0 },
  armory: { wall: 0xb9b69a, floor: 0x4a4c3e, accent: 0x6b8e3a },
  infirmary: { wall: 0xe9eee8, floor: 0x7a8a7a, accent: 0xd0202a },
  barracks: { wall: 0xc9c2a4, floor: 0x5a5a48, accent: 0x6b8e3a },
  hangar: { wall: 0xb8bcc0, floor: 0x55585d, accent: 0xe0a21f },
  realtor: { wall: 0xece6d6, floor: 0x8a7a5a, accent: 0xe8c64a },
  bank: { wall: 0xe4e9e4, floor: 0x6b7a6e, accent: 0x2e9e5b },
  kiosk: { wall: 0xf0e6d0, floor: 0x5a5a5a, accent: 0xe07b1a },
};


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
  g.fillText(text, 256, 50, 476); // lange Namen werden schmaler, nie abgeschnitten
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(4.5, 0.85), new THREE.MeshBasicMaterial({ map: tex }));
}

/** Begehbare Gebäude ohne Verkäufer: Einrichtung je Art (Wohnhaus, Büro mit Schreibtischen, Klassenzimmer, Kindergarten). */
/** Geparktes Auto als Dekoration im Innenraum (Garage, Tiefgarage). */
function addPrivateRoom(group: THREE.Group, kind: 'house' | 'office' | 'school' | 'kinder' | 'church' | 'library' | 'cafe' | 'gym') {
  const { hx, hz } = ROOM;
  const acc = THEME[kind].accent;
  const plant = (x: number, z: number) => group.add(box(0.5, 0.9, 0.5, 0x2f6a3a, x, 0.5, z));
  if (kind === 'house') {
    group.add(box(2.6, 0.5, 1.0, 0x6a7a9a, -4.5, 0.3, -2.9), box(2.6, 0.55, 0.25, 0x6a7a9a, -4.5, 0.75, -2.5)); // Sofa, Blick zum Fernseher
    group.add(box(1.2, 0.4, 0.7, 0x6a4a2a, -4.5, 0.25, -4.0)); // Couchtisch
    group.add(box(1.6, 0.9, 0.12, 0x1d1f24, -4.5, 1.0, -hz + 0.25), box(1.9, 0.5, 0.45, 0x4a3422, -4.5, 0.3, -hz + 0.3)); // Fernseher auf Lowboard
    group.add(box(2.4, 0.5, 2.0, 0xe6e0f0, 5.2, 0.3, -3.6), box(2.4, 0.6, 0.2, 0x8a5a3a, 5.2, 0.6, -4.7)); // Bett
    group.add(box(3.2, 0.95, 0.7, 0xdad6cc, 0.8, 0.5, -hz + 0.5)); // Küchenzeile
    group.add(box(1.8, 0.1, 1.0, 0x7a5a3a, 0.5, 0.78, -0.5)); // Esstisch
    for (const dx of [-0.6, 1.6]) group.add(box(0.45, 0.5, 0.45, 0x5a3a22, dx, 0.3, -0.5));
    group.add(box(3.2, 0.02, 2.2, 0x8a3a34, -4.5, 0.12, -3.5)); // Teppich vor dem Sofa (über dem Parkett)
    group.add(box(0.9, 0.5, 0.9, 0x5a6a8a, -6.4, 0.3, -1.9), box(0.9, 0.5, 0.2, 0x5a6a8a, -6.4, 0.7, -1.55)); // Sessel, ebenfalls zum Fernseher
    group.add(box(0.4, 2.2, 2.6, 0x6a4a2a, -hx + 0.25, 1.15, 1.6)); // Bücherregal
    for (const [z, c] of [[0.8, 0xb03a2e], [1.3, 0x2e6ab0], [1.9, 0xd8b23a], [2.4, 0x3a8a4a]] as const) group.add(box(0.3, 0.32, 0.4, c, -hx + 0.3, 1.45, z)); // Bücher
    group.add(box(1.4, 0.9, 0.4, 0x7a5a3a, 4.2, 0.5, 3.6), box(0.08, 1.7, 0.08, 0x2a2a2a, 6.2, 0.9, 4.3)); // Schuhschrank und Garderobe an der Tür
    plant(hx - 0.9, 3.5);
  } else if (kind === 'office') {
    for (const x of [-5, -1.7, 1.7, 5]) for (const z of [-3.2, 0.2]) {
      group.add(box(2.0, 0.08, 0.9, 0x8a8e96, x, 0.8, z)); // Schreibtisch
      group.add(box(0.6, 0.4, 0.06, 0x14171c, x, 1.1, z - 0.25)); // Bildschirm
      group.add(box(0.5, 0.5, 0.5, 0x2a3440, x, 0.3, z + 0.7)); // Stuhl
    }
    group.add(box(3.6, 0.9, 0.5, acc, 0, 0.5, -hz + 0.3)); // Aktenregal
    group.add(box(1.2, 1.6, 0.8, 0x9aa0a8, hx - 1.0, 0.9, -hz + 0.6)); // Drucker/Schrank
    group.add(box(3.0, 0.08, 1.3, 0x5a4a3a, -4.6, 0.8, 3.6)); // Besprechungstisch
    for (const dx of [-5.6, -3.6]) for (const dz of [2.7, 4.5]) group.add(box(0.5, 0.5, 0.5, 0x2a3440, dx, 0.3, dz));
    group.add(box(0.4, 1.2, 0.4, 0xe8eef2, 5.6, 0.65, 4.2), box(0.32, 0.4, 0.32, 0x6ab0e0, 5.6, 1.45, 4.2)); // Wasserspender
    plant(hx - 0.9, 3.0); plant(-hx + 0.9, 0.2);
  } else if (kind === 'school') {
    group.add(box(6, 1.6, 0.1, 0x1f3a2c, 0, 1.9, -hz + 0.1)); // Tafel
    group.add(box(2.0, 0.08, 1.0, 0x6a4a2a, -3.6, 0.8, -3.6)); // Lehrerpult
    for (const x of [-5.2, -2.6, 0, 2.6, 5.2]) for (const z of [-1.2, 1.0]) {
      group.add(box(1.2, 0.07, 0.7, 0xc9a56a, x, 0.72, z)); // Schülertisch
      group.add(box(0.4, 0.45, 0.4, acc, x, 0.25, z + 0.55)); // Stuhl
    }
    group.add(box(0.3, 0.9, 3.0, 0x7a8088, -hx + 0.3, 0.5, 2.0)); // Garderobe
    group.add(box(0.4, 1.8, 3.2, 0x6a4a2a, hx - 0.25, 0.95, 3.0)); // Bücherregal
    for (const [z, c] of [[1.8, 0xb03a2e], [2.5, 0x2e6ab0], [3.3, 0xd8b23a], [4.0, 0x3a8a4a]] as const) group.add(box(0.3, 0.3, 0.5, c, hx - 0.3, 1.2, z));
    group.add(box(0.36, 0.36, 0.36, 0x3a7ac8, -3.2, 1.05, -3.6)); // Globus auf dem Pult
  } else if (kind === 'cafe') {
    group.add(box(7, 1.0, 0.8, 0x6a4a2a, 0, 0.55, -2.2), box(7.2, 0.08, 1.0, 0xe6dfd0, 0, 1.08, -2.2)); // Theke (der Verkäufer steht dahinter)
    group.add(box(1.0, 0.6, 0.7, 0x2a2d31, -2.2, 1.4, -2.4), box(0.4, 0.5, 0.4, 0xc0c4c8, 1.4, 1.35, -2.2)); // Kaffeemaschine, Kuchenglocke
    for (const x of [-4.5, -1.5, 1.5, 4.5]) for (const z of [0.2, 3.2]) {
      group.add(box(0.9, 0.06, 0.9, 0xe6dfd0, x, 0.8, z), box(0.08, 0.75, 0.08, 0x555555, x, 0.4, z)); // Tisch
      group.add(box(0.4, 0.45, 0.4, 0xc4281c, x - 0.75, 0.25, z), box(0.4, 0.45, 0.4, 0xc4281c, x + 0.75, 0.25, z)); // Stühle
    }
    for (const x of [-2.5, 0.8, 4.2]) group.add(box(0.3, 0.3, 0.3, 0x2f6a3a, x, 1.3 + 0.0, -hz + 0.35)); // Pflanzen auf dem Regal
  } else if (kind === 'gym') {
    for (const x of [-5.4, -3.2, -1.0]) { group.add(box(0.8, 0.15, 1.8, 0x1a1c20, x, 0.2, -3.4), box(0.08, 1.3, 0.08, 0x777777, x - 0.3, 0.85, -4.2), box(0.08, 1.3, 0.08, 0x777777, x + 0.3, 0.85, -4.2), box(0.8, 0.3, 0.2, 0x14171c, x, 1.45, -4.2)); } // Laufbänder
    group.add(box(3.4, 0.1, 1.4, 0x2a2d31, 3.8, 0.12, -3.2)); // Hantelbank-Matte
    group.add(box(0.5, 0.7, 2.6, 0x5a5e66, 3.0, 0.45, -3.2), box(1.8, 0.08, 0.08, 0x9aa0a8, 3.8, 1.3, -3.9));
    for (const [dx, c] of [[-0.8, 0xc4281c], [0, 0x2a9ac8], [0.8, 0x3a8a4a]] as const) group.add(box(0.3, 0.3, 0.3, c, 5.2 + dx * 0.5, 0.25, 0.5 + dx)); // Kurzhanteln
    group.add(box(6, 0.1, 3, 0x2a9ac8, -3.5, 0.12, 2.8)); // Yogamatten
    group.add(box(3.4, 1.0, 0.2, 0xaec4d4, 0, 1.5, -hz + 0.15)); // Wandspiegel
  } else if (kind === 'library') {
    for (const x of [-5.4, -2.7, 0, 2.7, 5.4]) {
      group.add(box(0.5, 2.2, 5.2, 0x6a4a2a, x, 1.15, -2.2)); // Regalreihe
      for (const [z, c] of [[-4, 0xb03a2e], [-3, 0x2e6ab0], [-2, 0xd8b23a], [-1, 0x3a8a4a], [0, 0x8a4aa0]] as const) group.add(box(0.56, 0.4, 0.5, c, x, 1.0 + (Math.abs(z) % 2) * 0.6, z - 0.4)); // Buchrücken
    }
    group.add(box(3.0, 0.08, 1.0, 0x7a5a3a, -4.2, 0.8, 4.2), box(3.0, 0.08, 1.0, 0x7a5a3a, 1.0, 0.8, 4.2)); // Lesetische
    for (const x of [-5.2, -3.2, -0.2, 1.8]) group.add(box(0.5, 0.5, 0.5, 0x8a3a34, x, 0.3, 4.9));
    group.add(box(2.6, 1.0, 0.8, 0x5a3a22, hx - 1.8, 0.55, hz - 1.6)); // Ausleihtresen
  } else if (kind === 'church') {
    group.add(box(1.6, 0.04, hz * 1.5, 0x8a2a2a, 0, 0.13, 0.6)); // Mittelgang, roter Läufer
    for (const z of [-1.4, 0.4, 2.2, 4.0]) for (const sx of [-1, 1]) {
      group.add(box(3.2, 0.45, 0.5, 0x6a4a2a, sx * 3.1, 0.3, z), box(3.2, 0.5, 0.1, 0x6a4a2a, sx * 3.1, 0.75, z + 0.3)); // Kirchenbank mit Lehne
    }
    group.add(box(3.4, 0.25, 1.6, 0xc9c3b6, 0, 0.22, -hz + 1.1)); // Altarstufe
    group.add(box(1.8, 1.0, 0.7, 0xf2eee4, 0, 0.9, -hz + 1.0), box(1.9, 0.08, 0.8, 0xd8b23a, 0, 1.44, -hz + 1.0)); // Altar mit Tuch
    group.add(box(0.14, 1.1, 0.14, 0xd8b23a, 0, 2.03, -hz + 0.3), box(0.7, 0.14, 0.14, 0xd8b23a, 0, 2.25, -hz + 0.3)); // Kreuz an der Stirnwand, unter dem Schild
    for (const sx of [-1, 1]) group.add(box(0.3, 1.2, 0.3, 0xe8e0c8, sx * 1.6, 0.8, -hz + 1.0), box(0.1, 0.25, 0.1, 0xf8d878, sx * 1.6, 1.5, -hz + 1.0)); // Kerzenständer
  } else {
    for (const [x, z, c] of [[-4.6, -3.2, 0xf2c14e], [-1.2, -3.2, 0x7fc8a9], [2.2, -3.2, 0xf08a9c], [5.4, -3.2, 0x8ab6f0]] as const) {
      group.add(box(1.5, 0.08, 1.1, c, x, 0.5, z)); // niedriger Tisch
      group.add(box(0.4, 0.3, 0.4, 0xc9473a, x - 0.5, 0.2, z + 0.9), box(0.4, 0.3, 0.4, 0x2f80c8, x + 0.5, 0.2, z + 0.9)); // Hocker
    }
    group.add(box(3.4, 0.14, 2.8, 0xf08a9c, -3.0, 0.1, 1.2)); // Spielteppich
    for (let k = 0; k < 5; k++) group.add(box(0.4, 0.4, 0.4, [0xc9473a, 0x2f80c8, 0xf2c200, 0x3fa34d, 0xb455e0][k], -4.0 + k * 0.7, 0.34, 1.2 + (k % 2) * 0.6)); // Bauklötze
    group.add(box(0.5, 1.2, 3.2, 0xd9c28c, hx - 0.4, 0.7, 1.5)); // Spielzeugregal
  }
  dressPrivateRoom(group, kind);
}

/** Hotel-Lobby: Läufer, Aufzugtüren rechts hinten, Gepäckwagen, Sitzgruppe rechts, Säulen, Kronleuchter, Bilder. */
function addHotelLobby(group: THREE.Group) {
  const { hx, hz } = ROOM, GOLD = 0xc9a227, parts: THREE.BufferGeometry[] = [];
  group.add(box(3.2, 0.02, hz * 2 - 2.4, 0x6a2a5a, 0, 0.11, 0.8)); // Läufer zur Rezeption
  // Aufzüge an der rechten Seitenwand: Türen, Rahmen, Leuchtanzeige
  for (const z of [-3.6, -1.4]) {
    parts.push(vbox(0.06, 2.5, 1.5, hx - 0.04, 1.25, z, GOLD), vbox(0.05, 2.3, 0.65, hx - 0.08, 1.2, z - 0.34, 0x9aa0a8), vbox(0.05, 2.3, 0.65, hx - 0.08, 1.2, z + 0.34, 0x9aa0a8));
    group.add(glowBox(0.03, 0.18, 0.5, 0xffb020, hx - 0.08, 2.75, z));
  }
  // Säulen beiderseits des Läufers
  for (const sx of [-1, 1]) for (const z of [0.4]) parts.push(vcyl(0.2, 0.2, 3.9, sx * 2.8, 0, z, 0xf2ead8, 12), vbox(0.55, 0.2, 0.55, sx * 2.8, 0.1, z, GOLD), vbox(0.55, 0.15, 0.55, sx * 2.8, 3.9, z, GOLD));
  // Sitzgruppe rechts vorne: zwei Sessel, Tisch, Stehlampe
  for (const dz of [-0.9, 0.9]) parts.push(vbox(0.9, 0.45, 0.9, 5.5, 0.28, 2.6 + dz, 0x8a5a7a), vbox(0.25, 0.55, 0.9, 6.05, 0.72, 2.6 + dz, 0x8a5a7a));
  parts.push(vcyl(0.4, 0.4, 0.06, 5.0, 0.55, 2.6, 0x5a4a3a, 12), vcyl(0.05, 0.05, 0.45, 5.0, 0.1, 2.6, GOLD, 6));
  // Gepäckwagen links neben der Rezeption
  parts.push(vbox(1.1, 0.06, 0.6, -3.9, 0.25, -0.6, GOLD), vbox(0.05, 1.5, 0.05, -4.42, 1.0, -0.6, GOLD), vbox(0.05, 1.5, 0.05, -3.38, 1.0, -0.6, GOLD), vbox(1.1, 0.05, 0.05, -3.9, 1.75, -0.6, GOLD));
  parts.push(vbox(0.5, 0.65, 0.3, -4.1, 0.6, -0.6, 0x2a4a7a), vbox(0.45, 0.4, 0.3, -3.6, 0.48, -0.6, 0x8a3a2a));
  group.add(vcMesh(parts));
  // Kronleuchter und Bilder an der linken Wand
  for (const z of [3.6]) { group.add(box(0.03, 0.3, 0.03, GOLD, 0, 3.85, z)); for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; group.add(glowBox(0.1, 0.16, 0.1, 0xfff0c8, Math.cos(a) * 0.55, 3.65, z + Math.sin(a) * 0.55)); } } // hoch, verdeckt das Schild nicht
  const art = (a: string, b: string) => (g: CanvasRenderingContext2D) => { g.fillStyle = GOLD_CSS; g.fillRect(0, 0, 64, 48); g.fillStyle = a; g.fillRect(4, 4, 56, 40); g.fillStyle = b; g.beginPath(); g.arc(32, 30, 12, 0, 7); g.fill(); };
  group.add(canvasPlane(1.4, 1.0, 64, 48, art('#2a3a5a', '#e8a040'), -hx + 0.06, 2.3, -0.8, { rotY: Math.PI / 2 }), canvasPlane(1.4, 1.0, 64, 48, art('#5a7a4a', '#f2e6c8'), -hx + 0.06, 2.3, 1.6, { rotY: Math.PI / 2 }));
}
const GOLD_CSS = '#c9a227';

/** Fenster an beiden Seitenwänden (Tageslicht als Leuchtfläche, Rahmen und Sprossen in einem Mesh). */
function addSideWindows(group: THREE.Group, zs: readonly number[], frame: number) {
  const { hx } = ROOM, parts: THREE.BufferGeometry[] = [];
  for (const sx of [-1, 1]) for (const z of zs) {
    const x = sx * (hx - 0.03);
    group.add(glowBox(0.02, 1.3, 1.4, 0xcfe6f5, x, 2.1, z));
    const fx = sx * (hx - 0.06);
    parts.push(vbox(0.06, 0.08, 1.56, fx, 2.79, z, frame), vbox(0.06, 0.1, 1.56, fx, 1.41, z, frame), vbox(0.06, 1.44, 0.08, fx, 2.1, z - 0.74, frame), vbox(0.06, 1.44, 0.08, fx, 2.1, z + 0.74, frame));
    parts.push(vbox(0.05, 1.3, 0.05, fx, 2.1, z, frame), vbox(0.05, 0.05, 1.4, fx, 2.1, z, frame)); // Sprossen
    parts.push(vbox(0.2, 0.05, 1.6, sx * (hx - 0.12), 1.36, z, 0xeeeeee)); // Fensterbank
  }
  group.add(vcMesh(parts));
}

/** Parkett (Dielen mit Fugen), für Wohnhaus und Zuhause. */
const parquet = (g: CanvasRenderingContext2D) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#9a7448' : '#a8804f'; g.fillRect(0, i * 16, 128, 16); g.fillStyle = '#7a5a34'; g.fillRect(((i * 37) % 128), i * 16, 2, 16); g.fillRect(0, i * 16, 128, 1); } };

/** Bodenmuster, Fenster, Lampen und Wandschmuck der begehbaren Privaträume. */
function dressPrivateRoom(group: THREE.Group, kind: 'house' | 'office' | 'school' | 'kinder' | 'church' | 'library' | 'cafe' | 'gym') {
  const { hx, hz } = ROOM;
  const floor = (draw: (g: CanvasRenderingContext2D) => void, rep: [number, number]) =>
    group.add(canvasPlane(hx * 2 - 0.1, hz * 2 - 0.1, 128, 128, draw, 0, 0.105, 0, { rotX: -Math.PI / 2, repeat: rep }));
  const lamps = (color: number, w: number) => { for (const x of [-4, 0, 4]) for (const z of [-2, 2]) group.add(glowBox(w, 0.05, w, color, x, 3.95, z)); };
  if (kind === 'house') {
    floor(parquet, [hx * 0.5, hz * 0.6]);
    addSideWindows(group, [-1.0, 2.2], 0xf2f2f2);
    // Bilder über dem Sofa und neben dem Bett, Stehlampe, Pendelleuchte über dem Esstisch
    const pic = (sky: string, land: string) => (g: CanvasRenderingContext2D) => { g.fillStyle = '#5a3a22'; g.fillRect(0, 0, 64, 48); g.fillStyle = sky; g.fillRect(4, 4, 56, 26); g.fillStyle = land; g.fillRect(4, 30, 56, 14); g.fillStyle = '#f2d060'; g.beginPath(); g.arc(44, 14, 5, 0, 7); g.fill(); };
    group.add(canvasPlane(1.4, 1.0, 64, 48, pic('#8ec5e8', '#5a9a4a'), -4.5, 2.4, -hz + 0.06), canvasPlane(1.0, 0.75, 64, 48, pic('#f0a060', '#3a6a8a'), 3.2, 2.2, -hz + 0.06));
    group.add(box(0.05, 1.6, 0.05, 0x2a2a2a, -6.8, 0.85, -3.4), glowBox(0.45, 0.35, 0.45, 0xfff0c8, -6.8, 1.75, -3.4));
    group.add(box(0.02, 0.9, 0.02, 0x2a2a2a, 0.5, 3.55, -0.5), glowBox(0.6, 0.2, 0.6, 0xffe2a8, 0.5, 3.05, -0.5));
  } else if (kind === 'office') {
    floor((g) => { for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? '#5d6670' : '#66707a'; g.fillRect(i * 32, j * 32, 32, 32); } }, [hx * 0.25, hz * 0.25]);
    addSideWindows(group, [-2.8, -0.2, 2.4], 0x3a4048);
    lamps(0xf4f8ff, 1.2);
    // Whiteboard mit Diagramm, Tastaturen vor den Bildschirmen
    group.add(canvasPlane(2.4, 1.2, 128, 64, (g) => { g.fillStyle = '#f8f8f8'; g.fillRect(0, 0, 128, 64); g.strokeStyle = '#2a6fd8'; g.lineWidth = 3; g.beginPath(); g.moveTo(10, 52); g.lineTo(40, 36); g.lineTo(70, 42); g.lineTo(115, 12); g.stroke(); g.fillStyle = '#d8342a'; g.font = '700 12px sans-serif'; g.fillText('Q4 +12 %', 12, 16); }, -4.6, 2.2, -hz + 0.06, { basic: true }));
    const keys: THREE.BufferGeometry[] = [];
    for (const x of [-5, -1.7, 1.7, 5]) for (const z of [-3.2, 0.2]) keys.push(vbox(0.5, 0.03, 0.16, x, 0.86, z + 0.1, 0x2a2d31), vbox(0.06, 0.75, 0.06, x - 0.9, 0.38, z, 0x5a5e66), vbox(0.06, 0.75, 0.06, x + 0.9, 0.38, z, 0x5a5e66));
    group.add(vcMesh(keys));
  } else if (kind === 'cafe') {
    floor((g) => { for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? '#c9a878' : '#b8935f'; g.fillRect(i * 32, j * 32, 32, 32); } }, [hx * 0.3, hz * 0.3]);
    addSideWindows(group, [-2.8, 0, 2.8], 0xf2c14e);
    lamps(0xffe2a8, 0.9);
  } else if (kind === 'gym') {
    floor((g) => { g.fillStyle = '#3a4048'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#444b53'; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) g.fillRect(i * 32, j * 32, 32, 32); }, [hx * 0.3, hz * 0.3]);
    addSideWindows(group, [-2.8, 0, 2.8], 0x3a4048);
    lamps(0xf4f8ff, 1.2);
  } else if (kind === 'library') {
    floor((g) => { g.fillStyle = '#7a5a3a'; g.fillRect(0, 0, 128, 128); for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#6e5033' : '#85633f'; g.fillRect(0, i * 8, 128, 8); } }, [hx * 0.3, hz * 0.3]);
    addSideWindows(group, [-2.8, 0, 2.8], 0x8a6a48);
    lamps(0xffe8b8, 1.0);
  } else if (kind === 'church') {
    floor((g) => { for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? '#8e887a' : '#7c766a'; g.fillRect(i * 32, j * 32, 32, 32); } }, [hx * 0.3, hz * 0.3]);
    addSideWindows(group, [-4.2, -1.4, 1.4, 4.2], 0x6a8ac8);
    lamps(0xffe2a8, 0.9);
  } else if (kind === 'school') {
    floor((g) => { g.fillStyle = '#b07a48'; g.fillRect(0, 0, 128, 128); for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#a36f40' : '#bb8552'; g.fillRect(0, i * 8, 128, 8); } }, [hx * 0.3, hz * 0.3]);
    addSideWindows(group, [-2.6, 0, 2.6], 0xf2f2f2);
    lamps(0xf4f8ff, 1.4);
    // Kreideschrift auf der Tafel, Weltkarte, Uhr
    group.add(canvasPlane(5.8, 1.5, 256, 64, (g) => { g.fillStyle = '#1f3a2c'; g.fillRect(0, 0, 256, 64); g.fillStyle = '#eef2e8'; g.font = '700 14px sans-serif'; g.fillText('Mathe: 3 + 4 = 7', 12, 24); g.fillText('12 × 3 = 36', 12, 48); g.fillText('Hausaufgaben:', 146, 24); g.fillText('Seite 42', 146, 48); }, 0, 1.9, -hz + 0.16, { basic: true }));
    group.add(canvasPlane(2.0, 1.2, 128, 64, (g) => { g.fillStyle = '#7ab8e0'; g.fillRect(0, 0, 128, 64); g.fillStyle = '#6aa85a'; for (const [x, y, w, h] of [[14, 10, 30, 22], [24, 34, 16, 24], [56, 8, 26, 18], [60, 28, 18, 22], [88, 10, 34, 26], [100, 44, 18, 12]]) g.fillRect(x, y, w, h); }, 5.3, 2.0, -hz + 0.06, { basic: true })); // Weltkarte rechts neben der Tafel
    const clock = cyl(0.3, 0.05, 0xf8f8f8, 4.2, 3.2, -hz + 0.05);
    clock.rotation.x = Math.PI / 2; // Zifferblatt zur Raummitte
    group.add(clock, box(0.02, 0.22, 0.02, 0x1a1a1a, 4.2, 3.27, -hz + 0.09), box(0.15, 0.02, 0.02, 0x1a1a1a, 4.26, 3.2, -hz + 0.09));
    const legs: THREE.BufferGeometry[] = [];
    for (const x of [-5.2, -2.6, 0, 2.6, 5.2]) for (const z of [-1.2, 1.0]) {
      for (const [dx, dz] of [[-0.52, -0.28], [0.52, -0.28], [-0.52, 0.28], [0.52, 0.28]]) legs.push(vbox(0.05, 0.7, 0.05, x + dx, 0.36, z + dz, 0x6a7077));
      legs.push(vbox(0.4, 0.45, 0.05, x, 0.7, z + 0.76, THEME.school.accent)); // Stuhllehne
    }
    group.add(vcMesh(legs));
  } else {
    floor((g) => { g.fillStyle = '#a8e6c8'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#94dcbb'; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) g.fillRect(i * 32, j * 32, 32, 32); }, [hx * 0.25, hz * 0.25]);
    addSideWindows(group, [-2.4, 1.6], 0xf2c14e);
    // Bunte Wandbilder (Sonne, Haus, Blumen), Wimpelkette quer durch den Raum
    group.add(canvasPlane(3.0, 1.2, 128, 52, (g) => {
      g.fillStyle = '#fff8e8'; g.fillRect(0, 0, 128, 52); g.fillStyle = '#f2c200'; g.beginPath(); g.arc(18, 16, 10, 0, 7); g.fill();
      g.fillStyle = '#c9473a'; g.fillRect(44, 24, 26, 20); g.beginPath(); g.moveTo(40, 26); g.lineTo(57, 10); g.lineTo(74, 26); g.fill();
      for (const [x, c] of [[92, '#b455e0'], [106, '#2f80c8'], [120, '#f08a9c']] as const) { g.fillStyle = '#3fa34d'; g.fillRect(x - 1, 30, 2, 16); g.fillStyle = c; g.beginPath(); g.arc(x, 28, 5, 0, 7); g.fill(); }
    }, 4.4, 2.3, -hz + 0.06, { basic: true }));
    const flags: THREE.BufferGeometry[] = [], cols = [0xc9473a, 0x2f80c8, 0xf2c200, 0x3fa34d, 0xb455e0];
    const sag = (x: number) => 3.7 - Math.cos((x / 7.9) * Math.PI / 2) * 0.45; // Schnur von Wand zu Wand, in der Mitte durchhängend
    for (let x = -7.9; x < 7.9; x += 0.5) flags.push(rod(x, sag(x), 0.5, x + 0.5, sag(x + 0.5), 0.5, 0.012, 0xf2f2f2, 4));
    for (let k = 0; k < 14; k++) { const x = -6.5 + k * 1.0, y = sag(x) - 0.02; flags.push(extrudeZ([[x - 0.2, y], [x + 0.2, y], [x, y - 0.42]], 0.49, 0.51, cols[k % cols.length])); }
    group.add(vcMesh(flags));
    lamps(0xfff6e0, 1.0);
  }
}

/** Gefängnis: Betonraum mit Sockelanstrich, gesicherter Schalter hinter Panzerglas, Metalldetektor, zwei geschlossene Zellen, Besucherbank, Dienstschreibtisch. */
function addPrisonRoom(group: THREE.Group) {
  const { hx, hz, h } = ROOM;
  const steel = 0x2a2c30, conc = 0x7d8288, band = 0x3f4a47, yel = 0xe0a21f;
  // Boden mit Fliesenfugen, Besucherlinie, Wände mit Sockelanstrich
  group.add(canvasPlane(hx * 2 - 0.1, hz * 2 - 0.1, 256, 256, (g) => {
    g.fillStyle = '#5b5e63'; g.fillRect(0, 0, 256, 256);
    g.strokeStyle = '#4a4d52'; g.lineWidth = 3; for (let k = 0; k <= 4; k++) { g.beginPath(); g.moveTo(k * 64, 0); g.lineTo(k * 64, 256); g.moveTo(0, k * 64); g.lineTo(256, k * 64); g.stroke(); }
    for (let k = 0; k < 90; k++) { g.fillStyle = k % 2 ? '#64676c' : '#505358'; g.fillRect((k * 53) % 250, (k * 91) % 250, 3, 2); }
  }, 0, 0.115, 0, { rotX: -Math.PI / 2, repeat: [5, 3.5] }));
  group.add(box(hx * 2 - 0.4, 0.012, 0.14, yel, 0, 0.125, 0.55)); // Besucherlinie
  group.add(box(0.14, 0.012, 3.6, yel, 0.6, 0.125, 3.4), box(0.14, 0.012, 3.6, yel, -0.6, 0.125, 3.4)); // Laufweg zum Schalter
  group.add(box(hx * 2 - 0.04, 1.3, 0.06, band, 0, 0.75, -hz + 0.05), box(0.06, 1.3, hz * 2 - 0.04, band, -hx + 0.05, 0.75, 0), box(0.06, 1.3, hz * 2 - 0.04, band, hx - 0.05, 0.75, 0));
  for (const s of [-1, 1]) group.add(box(hx - 1.2, 1.3, 0.06, band, s * (hx / 2 + 0.6), 0.75, hz - 0.05)); // Frontwand mit Lücke für die Tür
  group.add(box(hx * 2 - 0.04, 0.05, 0.08, yel, 0, 1.42, -hz + 0.06), box(0.08, 0.05, hz * 2 - 0.04, yel, -hx + 0.06, 1.42, 0), box(0.08, 0.05, hz * 2 - 0.04, yel, hx - 0.06, 1.42, 0)); // Zierlinie
  // Decke: Betonbalken, vergitterte Lampen, Kuppelkameras
  for (const z of [-3.4, 0, 3.4]) group.add(box(hx * 2 - 0.1, 0.22, 0.3, 0x6d7177, 0, h - 0.12, z));
  for (const [x, z] of [[-4.6, -1.6], [4.6, -1.6], [-4.6, 2.2], [4.6, 2.2], [0, 3.6]] as const) {
    group.add(glowBox(1.0, 0.06, 0.34, 0xfff6e0, x, h - 0.26, z));
    group.add(box(1.1, 0.04, 0.04, steel, x, h - 0.3, z - 0.18), box(1.1, 0.04, 0.04, steel, x, h - 0.3, z + 0.18)); // Schutzgitter
  }
  for (const [x, z] of [[-hx + 0.35, -hz + 0.35], [hx - 0.35, -hz + 0.35], [hx - 0.35, hz - 0.35], [-hx + 0.35, hz - 0.35]] as const) {
    group.add(box(0.28, 0.16, 0.28, steel, x, h - 0.3, z), glowBox(0.06, 0.06, 0.06, 0xff2a1a, x, h - 0.36, z));
  }
  // Sichtfenster hinter dem Schalter: Panzerglas im Stahlrahmen mit Sprechgitter und Durchreiche
  group.add(glassBox(5.4, 0.95, 0.05, 0, 1.62, CLERK_Z + 1.9, 0x9fc0cc, 0.28));
  for (const x of [-2.7, 0, 2.7]) group.add(box(0.08, 1.0, 0.08, steel, x, 1.62, CLERK_Z + 1.9));
  group.add(box(5.5, 0.06, 0.1, steel, 0, 2.12, CLERK_Z + 1.9), box(5.5, 0.06, 0.1, steel, 0, 1.12, CLERK_Z + 1.9));
  for (let k = 0; k < 6; k++) group.add(box(0.03, 0.18, 0.02, steel, -0.15 + k * 0.06, 1.55, CLERK_Z + 1.93)); // Sprechgitter
  group.add(box(0.5, 0.05, 0.3, 0x9aa0a6, 1.4, 1.18, CLERK_Z + 1.72)); // Durchreiche
  // Schlüsselschrank, Hausordnung, Notrufmelder und Feuerlöscher an der Rückwand
  group.add(box(1.5, 1.1, 0.14, 0x4a5258, -5.2, 2.0, -hz + 0.16));
  for (let r = 0; r < 3; r++) for (let k = 0; k < 6; k++) group.add(box(0.07, 0.1, 0.04, yel, -5.85 + k * 0.23, 1.72 + r * 0.28, -hz + 0.25));
  group.add(canvasPlane(1.5, 1.05, 256, 180, (g) => {
    g.fillStyle = '#f2ecd8'; g.fillRect(0, 0, 256, 180); g.fillStyle = '#7a1f1a'; g.fillRect(0, 0, 256, 34);
    g.fillStyle = '#fff'; g.font = '700 24px sans-serif'; g.textAlign = 'center'; g.fillText('HAUSORDNUNG', 128, 25);
    g.fillStyle = '#2a2c30'; g.textAlign = 'left'; g.font = '600 16px sans-serif';
    ['1. Besuchszeit nur mit Anmeldung', '2. Keine Gegenstände übergeben', '3. Anweisungen der Wärter folgen', '4. Fluchtversuch: Strafverlängerung'].forEach((t, i) => g.fillText(t, 10, 62 + i * 30, 236));
  }, 3.6, 2.35, -hz + 0.12));
  group.add(box(0.3, 0.55, 0.2, 0xd0202a, 6.9, 1.5, -hz + 0.2), box(0.1, 0.1, 0.1, 0x2a2c30, 6.9, 1.9, -hz + 0.34)); // Feuerlöscher
  group.add(box(0.28, 0.34, 0.1, 0xd0202a, 6.2, 1.6, -hz + 0.12), glowBox(0.12, 0.12, 0.04, 0xff4a3a, 6.2, 1.6, -hz + 0.19)); // Notruftaster
  // Metalldetektor am Eingang (durchgehbar), Gitter an der Tür
  for (const s of [-1, 1]) group.add(box(0.14, 2.3, 0.5, 0x9aa0a6, s * 0.95, 1.25, 2.7));
  group.add(box(2.04, 0.22, 0.5, 0x9aa0a6, 0, 2.4, 2.7), glowBox(0.5, 0.08, 0.04, 0x30ff60, 0, 2.4, 2.44));
  // Zellen: abgeschlossene Räume (Mauer, Trennwand), Gitterfront mit Tür, Stockbett, Toilette, Waschbecken, Fenster
  for (const [zc, side] of [[1.2, 1], [3.4, -1]] as const) {
    group.add(box(4.0, 2.7, 0.18, conc, -6.0, 1.45, zc - side * 1.1 - (side > 0 ? 0 : 0) )); // Wand zur Gangseite (Zelle 1: Nord, Zelle 2: Süd)
    for (const k of [0, 1]) group.add(box(0.07, 0.05, 2.1, steel, -4.0, 0.6 + k * 0.9, zc)); // Querstreben
    group.add(box(0.12, 0.12, 2.2, steel, -4.0, 2.7, zc), box(0.12, 0.12, 2.2, steel, -4.0, 0.14, zc));
    group.add(box(0.14, 0.9, 0.14, 0x40454b, -3.94, 1.1, zc + 0.78), glowBox(0.05, 0.05, 0.05, 0xff3a2a, -3.86, 1.5, zc + 0.78)); // Schloss
    // Stockbett an der Außenwand
    for (const y of [0.42, 1.3]) { group.add(box(0.85, 0.08, 1.9, 0x5a5e66, -7.45, y, zc), box(0.8, 0.12, 1.8, 0x5a6a8a, -7.45, y + 0.1, zc), box(0.7, 0.08, 0.4, 0xf2f2f2, -7.45, y + 0.2, zc + (side > 0 ? 0.6 : -0.6))); }
    for (const [dx, dz] of [[-0.4, -0.93], [0.4, -0.93], [-0.4, 0.93], [0.4, 0.93]]) group.add(box(0.06, 1.7, 0.06, steel, -7.45 + dx, 0.95, zc + dz));
    group.add(box(0.5, 0.05, 0.06, steel, -6.9, 0.7, zc - 0.4), box(0.5, 0.05, 0.06, steel, -6.9, 1.0, zc - 0.4), box(0.5, 0.05, 0.06, steel, -6.9, 1.3, zc - 0.4)); // Leiter
    // Toilette und Waschbecken aus Edelstahl an der Gangwand
    const wz = zc - side * 0.78;
    group.add(box(0.42, 0.42, 0.4, 0xb8bcc2, -5.0, 0.35, wz), box(0.4, 0.08, 0.36, 0xdadde0, -5.0, 0.6, wz), box(0.38, 0.3, 0.1, 0xb8bcc2, -5.0, 0.85, zc - side * 0.97));
    group.add(box(0.5, 0.2, 0.36, 0xb8bcc2, -6.1, 0.95, wz), box(0.06, 0.16, 0.06, 0x80848a, -6.1, 1.12, zc - side * 0.94), box(0.5, 0.4, 0.03, 0xc8d0d6, -6.1, 1.5, zc - side * 0.99)); // Waschbecken, Spiegel
    // vergittertes Fenster mit Tageslicht, Strichliste, Zellennummer
    group.add(glowBox(0.04, 0.4, 0.7, 0xbfdcec, -hx + 0.1, 2.5, zc), ...[-0.2, 0, 0.2].map((o) => box(0.05, 0.42, 0.04, steel, -hx + 0.13, 2.5, zc + o)));
    group.add(canvasPlane(0.7, 0.45, 128, 80, (g) => { g.fillStyle = '#80868c'; g.fillRect(0, 0, 128, 80); g.strokeStyle = '#2a2c30'; g.lineWidth = 3; for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) { const x = 12 + k * 28 + (r % 2) * 4, y = 12 + r * 22; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 16); g.stroke(); g.beginPath(); g.moveTo(x + 6, y); g.lineTo(x + 6, y + 16); g.stroke(); } }, -hx + 0.07, 1.9, zc - 0.6 * side, { rotY: Math.PI / 2 }));
    group.add(canvasPlane(0.5, 0.22, 128, 56, (g) => { g.fillStyle = '#e8e8e0'; g.fillRect(0, 0, 128, 56); g.fillStyle = '#2a2c30'; g.font = '700 34px sans-serif'; g.textAlign = 'center'; g.fillText(`ZELLE ${side > 0 ? 1 : 2}`, 64, 40, 120); }, -3.9, 2.45, zc - 0.7, { rotY: Math.PI / 2 }));
  }
  group.add(box(4.0, 2.7, 0.18, conc, -6.0, 1.45, 2.3)); // Trennwand zwischen den Zellen
  // Besucherbank an der rechten Wand, Dienstschreibtisch mit Bildschirm, Stuhl, Aktenschrank mit Schubladen, Spinde
  group.add(box(0.45, 0.07, 2.0, 0x6a5a48, 7.45, 0.5, 3.5), box(0.07, 0.5, 2.0, 0x6a5a48, 7.7, 0.8, 3.5), box(0.06, 0.5, 0.06, steel, 7.45, 0.25, 2.6), box(0.06, 0.5, 0.06, steel, 7.45, 0.25, 4.4));
  group.add(box(0.5, 0.35, 0.05, steel, 4.8, 1.15, 1.8), box(0.44, 0.28, 0.02, 0x5a8aa8, 4.8, 1.15, 1.77), box(0.1, 0.12, 0.1, steel, 4.8, 0.99, 1.85), box(0.4, 0.03, 0.14, 0x40454b, 4.8, 0.94, 2.1)); // Bildschirm, Tastatur
  group.add(box(0.5, 0.06, 0.5, steel, 4.8, 0.55, 2.7), box(0.46, 0.5, 0.06, steel, 4.8, 0.85, 2.92), box(0.06, 0.5, 0.06, steel, 4.8, 0.25, 2.7)); // Stuhl
  group.add(box(0.3, 0.02, 0.22, 0xe8e4d4, 4.3, 0.93, 2.2), box(0.1, 0.1, 0.1, 0xc9302c, 5.3, 0.97, 2.3)); // Akte, Stempel
  for (let k = 0; k < 3; k++) group.add(box(0.8, 0.02, 0.04, 0x1f2226, 6.8, 0.25 + k * 0.5, 0.74), box(0.2, 0.04, 0.04, 0xb8bcc2, 6.8, 0.3 + k * 0.5, 0.78)); // Schubladenfugen und Griffe
  for (let k = 0; k < 4; k++) { group.add(box(0.5, 1.9, 0.05, 0x4a5a6a, 7.55, 1.05, -3.9 + k * 0.52), box(0.04, 0.2, 0.04, 0xc8ccd0, 7.5, 1.1, -3.75 + k * 0.52)); } // Spinde
  group.add(box(0.3, 0.5, 0.3, 0x3a3e44, 5.4, 0.35, 4.5), box(0.28, 0.04, 0.28, 0x1f2226, 5.4, 0.62, 4.5)); // Mülleimer
}

/** Polizeiwache: Empfangstresen hinter Glas, Fahndungstafel, Waffenschrank, Beweisspinde, Erfassungstisch, zwei geschlossene Zellen, Dienstplätze, Wartebank. */
function addPoliceRoom(group: THREE.Group) {
  const { hx, hz, h } = ROOM;
  const blue = 0x1b3d7a, navy = 0x14284e, steel = 0x2a2c30, conc = 0x7d8288, white = 0xf2f4f6;
  const p: Geo[] = [];
  // Boden mit Fliesenfugen, blauer Läufer von der Tür zum Tresen, Fußmatte
  group.add(canvasPlane(hx * 2 - 0.1, hz * 2 - 0.1, 256, 256, (g) => {
    g.fillStyle = '#8f969e'; g.fillRect(0, 0, 256, 256);
    g.strokeStyle = '#7b828a'; g.lineWidth = 3; for (let k = 0; k <= 4; k++) { g.beginPath(); g.moveTo(k * 64, 0); g.lineTo(k * 64, 256); g.moveTo(0, k * 64); g.lineTo(256, k * 64); g.stroke(); }
    for (let k = 0; k < 80; k++) { g.fillStyle = k % 2 ? '#99a0a8' : '#848b93'; g.fillRect((k * 53) % 250, (k * 91) % 250, 3, 2); }
  }, 0, 0.115, 0, { rotX: -Math.PI / 2, repeat: [5, 3.5] }));
  p.push(vbox(2.0, 0.012, 6.6, 0, 0.125, 1.75, blue), vbox(0.07, 0.014, 6.6, -1.05, 0.126, 1.75, white), vbox(0.07, 0.014, 6.6, 1.05, 0.126, 1.75, white), vbox(1.8, 0.015, 1.0, 0, 0.127, 4.9, 0x2a2c30));
  // Wände: blauer Sockel mit weißer Leiste
  p.push(vbox(hx * 2 - 0.04, 1.1, 0.06, 0, 0.65, -hz + 0.05, blue), vbox(0.06, 1.1, hz * 2 - 0.04, -hx + 0.05, 0.65, 0, blue), vbox(0.06, 1.1, hz * 2 - 0.04, hx - 0.05, 0.65, 0, blue));
  for (const s of [-1, 1]) p.push(vbox(hx - 1.2, 1.1, 0.06, s * (hx / 2 + 0.6), 0.65, hz - 0.05, blue));
  p.push(vbox(hx * 2 - 0.04, 0.05, 0.08, 0, 1.22, -hz + 0.06, white), vbox(0.08, 0.05, hz * 2 - 0.04, -hx + 0.06, 1.22, 0, white), vbox(0.08, 0.05, hz * 2 - 0.04, hx - 0.06, 1.22, 0, white));
  // Decke: Balken, Leuchtpaneele, Kuppelkameras
  for (const z of [-3.4, 3.4]) p.push(vbox(hx * 2 - 0.1, 0.16, 0.25, 0, h - 0.1, z, 0xdfe3e8));
  for (const [x, z] of [[-4.6, 0.4], [4.6, 0.4], [-4.6, 3.6], [4.6, 3.6], [0, 3.4], [0, -3.6]] as const) group.add(glowBox(1.2, 0.05, 0.45, 0xfff6e0, x, h - 0.05, z));
  for (const [x, z] of [[-hx + 0.4, -hz + 0.4], [hx - 0.4, hz - 0.4]] as const) { p.push(vcyl(0.14, 0.14, 0.1, x, h - 0.4, z, steel, 10)); group.add(glowBox(0.05, 0.05, 0.05, 0xff2a1a, x, h - 0.43, z + 0.1)); }
  // Tresen: Sicherheitsglas, Rahmen, Sprechgitter; Bildschirm, Klingel, Formulare; Nummernautomat
  group.add(glassBox(5.4, 0.8, 0.04, 0, 1.55, CLERK_Z + 1.8, 0x9fc0cc, 0.3));
  p.push(vbox(5.5, 0.05, 0.08, 0, 1.15, CLERK_Z + 1.8, steel), vbox(5.5, 0.05, 0.08, 0, 1.97, CLERK_Z + 1.8, steel), ...[-2.7, 0, 2.7].map((x) => vbox(0.06, 0.85, 0.06, x, 1.55, CLERK_Z + 1.8, steel)));
  for (let k = 0; k < 6; k++) p.push(vbox(0.03, 0.16, 0.02, -0.15 + k * 0.06, 1.35, CLERK_Z + 1.83, steel));
  p.push(vbox(0.5, 0.34, 0.04, 1.3, 1.36, CLERK_Z + 0.75, 0x14171c), vbox(0.1, 0.1, 0.1, 1.3, 1.22, CLERK_Z + 0.8, steel), vcyl(0.06, 0.07, 0.05, -1.4, 1.15, CLERK_Z + 1.35, 0xd8b23a, 10), vbox(0.4, 0.04, 0.3, -0.5, 1.17, CLERK_Z + 1.3, 0xe8e4d4));
  group.add(glowBox(0.44, 0.27, 0.01, 0x5a8aa8, 1.3, 1.36, CLERK_Z + 0.78));
  p.push(vbox(0.34, 1.0, 0.34, -3.4, 0.62, -1.0, navy), vbox(0.3, 0.24, 0.06, -3.4, 1.0, -0.82, 0xe8e4d4));
  group.add(glowBox(0.22, 0.1, 0.02, 0x40e070, -3.4, 1.0, -0.78));
  // Rückwand links: Wappen, Waffenschrank mit Gewehren hinter Glas, Flaggen
  group.add(canvasPlane(1.4, 1.4, 256, 256, (g) => {
    g.fillStyle = '#d8b23a'; g.beginPath(); g.arc(128, 128, 120, 0, 7); g.fill();
    g.fillStyle = '#1b3d7a'; g.beginPath(); g.arc(128, 128, 98, 0, 7); g.fill();
    g.fillStyle = '#f2f4f6'; g.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 5, r = k % 2 ? 36 : 82; g.lineTo(128 + Math.cos(a) * r, 120 + Math.sin(a) * r); } g.closePath(); g.fill();
    g.fillStyle = '#fff'; g.font = '700 28px sans-serif'; g.textAlign = 'center'; g.fillText('POLIZEI', 128, 222);
  }, -5.5, 3.05, -hz + 0.06, { basic: true }));
  p.push(vbox(2.6, 2.2, 0.5, -6.0, 1.2, -hz + 0.35, 0x2f3338), vbox(2.7, 0.08, 0.55, -6.0, 2.34, -hz + 0.35, steel));
  group.add(glassBox(2.3, 1.9, 0.04, -6.0, 1.25, -hz + 0.64, 0x9fc0cc, 0.28), glowBox(0.1, 0.1, 0.03, 0xff3a2a, -4.85, 1.25, -hz + 0.67));
  for (let k = 0; k < 5; k++) p.push(vbox(0.06, 1.4, 0.08, -6.9 + k * 0.45, 1.3, -hz + 0.5, 0x1a1c20), vbox(0.07, 0.55, 0.1, -6.9 + k * 0.45, 0.7, -hz + 0.5, 0x6a4a2a));
  for (const [x, c1, c2] of [[-3.2, 0x151515, 0xc8281c], [-4.1, 0x1b3d7a, 0xf2f2f2]] as const) { // Fahnen an Standfuß
    p.push(vcyl(0.2, 0.22, 0.05, x, 0.1, -hz + 0.45, steel, 12), vcyl(0.03, 0.035, 2.9, x, 0.1, -hz + 0.45, 0xc8ccd0, 8));
    [c1, c2, c1 === 0x151515 ? 0xf2c200 : 0xf2f2f2].forEach((col, r) => p.push(vbox(0.8, 0.22, 0.03, x + 0.42, 2.7 - r * 0.22, -hz + 0.45, col)));
  }
  // Rückwand rechts: Fahndungstafel, Erfassungstisch mit Fingerabdruckleser, Größenskala
  group.add(canvasPlane(4.2, 1.7, 420, 170, (g) => {
    g.fillStyle = '#1b2f55'; g.fillRect(0, 0, 420, 170); g.fillStyle = '#c8281c'; g.fillRect(0, 0, 420, 28);
    g.fillStyle = '#fff'; g.font = '700 22px sans-serif'; g.textAlign = 'center'; g.fillText('GESUCHT', 210, 22);
    for (let k = 0; k < 5; k++) {
      const x = 12 + k * 80;
      g.fillStyle = k % 2 ? '#f2e6c8' : '#e8dcb0'; g.fillRect(x, 40, 70, 112);
      g.fillStyle = '#6a5a48'; g.beginPath(); g.arc(x + 35, 76, 17, 0, 7); g.fill(); g.fillRect(x + 12, 94, 46, 28);
      g.fillStyle = '#7a1f1a'; g.font = '700 12px sans-serif'; g.fillText(['$ 5.000', '$ 12.000', '$ 2.500', '$ 20.000', '$ 8.000'][k], x + 35, 142, 64);
    }
  }, 5.4, 2.4, -hz + 0.06, { basic: true }));
  p.push(vbox(1.8, 0.85, 0.7, 5.2, 0.55, -hz + 0.5, 0x6a6e74), vbox(1.9, 0.06, 0.8, 5.2, 1.0, -hz + 0.5, 0xdfe3e8), vbox(0.5, 0.34, 0.04, 5.8, 1.2, -hz + 0.6, 0x14171c), vbox(0.4, 0.03, 0.28, 4.6, 1.04, -hz + 0.5, steel));
  group.add(glowBox(0.3, 0.02, 0.2, 0x30c0ff, 4.6, 1.06, -hz + 0.5), glowBox(0.44, 0.27, 0.01, 0x5a8aa8, 5.8, 1.2, -hz + 0.63));
  group.add(canvasPlane(0.8, 2.0, 64, 160, (g) => { g.fillStyle = '#e8e4d4'; g.fillRect(0, 0, 64, 160); g.fillStyle = '#2a2c30'; g.font = '600 9px sans-serif'; for (let k = 0; k < 9; k++) { g.fillRect(0, 8 + k * 17, k % 2 ? 16 : 28, 2); if (!(k % 2)) g.fillText(String(200 - k * 10), 32, 16 + k * 17); } }, 2.85, 1.35, -hz + 0.06, { basic: true }));
  // Beweisspinde an der rechten Wand
  for (let k = 0; k < 5; k++) {
    const z = -4.75 + k * 0.7;
    p.push(vbox(0.55, 2.0, 0.66, hx - 0.3, 1.1, z, 0x4a5a6a), vbox(0.03, 1.8, 0.6, hx - 0.59, 1.1, z, 0x56677a), vbox(0.04, 0.22, 0.04, hx - 0.61, 1.1, z + 0.22, 0xc8ccd0));
    for (let v = 0; v < 3; v++) p.push(vbox(0.03, 0.03, 0.34, hx - 0.6, 1.75 + v * 0.07, z, 0x1f2226));
    p.push(vbox(0.03, 0.14, 0.2, hx - 0.6, 0.35, z - 0.15, 0xe8e4d4));
  }
  // Dienstplätze: zwei Schreibtische mit Bildschirm, Stuhl, Telefon, Akten und Becher
  for (const z of [0.8, 3.2]) {
    p.push(vbox(1.9, 0.07, 0.8, 4.9, 0.78, z, 0xdad6cc), vbox(0.05, 0.75, 0.7, 4.0, 0.4, z, 0x6a6e74), vbox(0.05, 0.75, 0.7, 5.8, 0.4, z, 0x6a6e74));
    p.push(vbox(0.5, 0.34, 0.04, 4.5, 1.08, z - 0.15, 0x14171c), vbox(0.08, 0.14, 0.08, 4.5, 0.9, z - 0.15, steel), vbox(0.4, 0.02, 0.14, 4.5, 0.83, z + 0.1, 0x40454b), vbox(0.2, 0.06, 0.16, 5.3, 0.84, z, 0x2a2e34), vbox(0.3, 0.03, 0.22, 5.5, 0.83, z + 0.2, 0xe8e4d4), vcyl(0.04, 0.035, 0.1, 5.7, 0.82, z - 0.15, 0xc8281c, 8));
    p.push(vbox(0.5, 0.06, 0.5, 4.9, 0.55, z - 0.8, steel), vbox(0.46, 0.5, 0.06, 4.9, 0.85, z - 1.02, steel), vbox(0.06, 0.45, 0.06, 4.9, 0.3, z - 0.8, steel));
    group.add(glowBox(0.44, 0.27, 0.01, 0x5a8aa8, 4.5, 1.08, z - 0.12));
  }
  // Zellen: geschlossene Räume mit Gitterfront, Pritsche, Toilette, Waschbecken, Fenster, Nummernschild
  for (const z of [0.2, 2.4, 4.6]) p.push(vbox(4.0, 2.7, 0.18, -6.0, 1.45, z, conc));
  for (let k = 0; k < 21; k++) p.push(rod(-4.0, 0.12, 0.35 + k * 0.2, -4.0, 2.7, 0.35 + k * 0.2, 0.025, steel, 6));
  for (const y of [0.12, 0.9, 1.8, 2.7]) p.push(vbox(0.1, 0.09, 4.5, -4.0, y, 2.4, steel));
  for (const [zc, n] of [[1.3, 1], [3.5, 2]] as const) {
    p.push(vbox(0.12, 2.1, 0.08, -4.0, 1.15, zc - 0.45, 0x3a4a6a), vbox(0.12, 2.1, 0.08, -4.0, 1.15, zc + 0.45, 0x3a4a6a), vbox(0.12, 0.08, 0.98, -4.0, 2.2, zc, 0x3a4a6a), vbox(0.16, 0.3, 0.12, -3.94, 1.1, zc + 0.3, 0x9aa0a6));
    group.add(glowBox(0.05, 0.05, 0.05, 0xff3a2a, -3.86, 1.3, zc + 0.3));
    p.push(vbox(0.7, 0.1, 1.9, -7.5, 0.5, zc, 0x5a5e66), vbox(0.62, 0.1, 1.8, -7.5, 0.6, zc, 0x5a6a8a), vbox(0.4, 0.08, 0.5, -7.5, 0.68, zc - 0.6, white));
    const wz = zc - 0.75;
    p.push(vbox(0.4, 0.4, 0.4, -5.2, 0.32, wz, 0xb8bcc2), vbox(0.38, 0.08, 0.36, -5.2, 0.56, wz, 0xdadde0), vbox(0.5, 0.2, 0.34, -6.1, 0.95, wz, 0xb8bcc2), vbox(0.06, 0.16, 0.06, -6.1, 1.12, wz - 0.1, 0x80848a));
    group.add(glowBox(0.04, 0.4, 0.7, 0xbfdcec, -hx + 0.1, 2.4, zc), glowBox(0.5, 0.04, 0.2, 0xfff0d8, -6.0, 2.62, zc));
    group.add(canvasPlane(0.5, 0.22, 128, 56, (g) => { g.fillStyle = '#e8e8e0'; g.fillRect(0, 0, 128, 56); g.fillStyle = '#2a2c30'; g.font = '700 34px sans-serif'; g.textAlign = 'center'; g.fillText(`ZELLE ${n}`, 64, 40, 120); }, -3.9, 2.45, zc - 0.7, { rotY: Math.PI / 2 }));
  }
  // Wartebank, Wasserspender, Anschlagtafel, Dienstplan, Pflanze
  p.push(vbox(2.2, 0.08, 0.5, -5.6, 0.5, -2.4, 0x6a5a48), vbox(2.2, 0.55, 0.08, -5.6, 0.85, -2.64, 0x6a5a48), vbox(0.08, 0.5, 0.45, -6.6, 0.25, -2.4, steel), vbox(0.08, 0.5, 0.45, -4.6, 0.25, -2.4, steel));
  p.push(vbox(0.4, 1.0, 0.4, -7.4, 0.6, -2.4, 0xdfe3e8), vcyl(0.15, 0.15, 0.4, -7.4, 1.1, -2.4, 0x6ab0e8, 10));
  group.add(canvasPlane(1.5, 1.1, 192, 140, (g) => {
    g.fillStyle = '#e8e4d4'; g.fillRect(0, 0, 192, 140); g.fillStyle = '#1b3d7a'; g.fillRect(0, 0, 192, 30);
    g.fillStyle = '#fff'; g.font = '700 20px sans-serif'; g.textAlign = 'center'; g.fillText('BEKANNTMACHUNG', 96, 22);
    g.fillStyle = '#2a2c30'; g.textAlign = 'left'; g.font = '600 14px sans-serif';
    ['Anzeigen: rund um die Uhr', 'Fundbüro: Mo bis Fr', 'Notruf: 110', 'Bitte Nummer ziehen'].forEach((t, i) => g.fillText(t, 10, 54 + i * 24, 172));
  }, -hx + 0.07, 2.2, -2.2, { rotY: Math.PI / 2 }));
  group.add(canvasPlane(2.0, 1.2, 200, 120, (g) => {
    g.fillStyle = '#f4f6f8'; g.fillRect(0, 0, 200, 120); g.strokeStyle = '#8a9096'; g.lineWidth = 2; g.strokeRect(1, 1, 198, 118);
    g.fillStyle = '#1b3d7a'; g.font = '700 16px sans-serif'; g.fillText('DIENSTPLAN', 10, 22);
    g.fillStyle = '#2a2c30'; g.font = '600 13px sans-serif';
    ['Früh   Streife 1, Streife 2', 'Spät   Streife 3, Wache', 'Nacht  Streife 4, Bereitschaft'].forEach((t, i) => g.fillText(t, 10, 52 + i * 26, 182));
  }, hx - 0.07, 2.2, 2.2, { rotY: -Math.PI / 2 }));
  p.push(vbox(0.5, 0.4, 0.5, hx - 0.9, 0.3, hz - 1.2, 0x6a4a2a), vbox(0.4, 0.8, 0.4, hx - 0.9, 0.9, hz - 1.2, 0x2f6a3a));
  group.add(new THREE.Mesh(merge(p), vcMat));
}

/** FBI-Empfang mit kontrolliertem Zugang, Lagekarte und Besprechungsplätzen. */
function addFbiRoom(group: THREE.Group) {
  const { hx, hz } = ROOM, dark = 0x242a32, steel = 0x77818c, gold = 0xd4ad35;
  group.add(canvasPlane(hx * 2 - 0.1, hz * 2 - 0.1, 256, 192, (g) => {
    g.fillStyle = '#363b43'; g.fillRect(0, 0, 256, 192);
    g.strokeStyle = '#424850'; g.lineWidth = 2;
    for (let k = 1; k < 8; k++) { g.beginPath(); g.moveTo(k * 32, 0); g.lineTo(k * 32, 192); g.stroke(); }
    for (let k = 1; k < 6; k++) { g.beginPath(); g.moveTo(0, k * 32); g.lineTo(256, k * 32); g.stroke(); }
  }, 0, 0.115, 0, { rotX: -Math.PI / 2, repeat: [5, 3.5] }));
  group.add(canvasPlane(5.8, 3.0, 290, 150, (g) => {
    g.fillStyle = '#101a25'; g.fillRect(0, 0, 290, 150);
    g.strokeStyle = '#33485a'; g.lineWidth = 1;
    for (let x = 20; x < 290; x += 24) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 150); g.stroke(); }
    for (let y = 16; y < 150; y += 22) { g.beginPath(); g.moveTo(0, y); g.lineTo(290, y); g.stroke(); }
    g.strokeStyle = '#e0b83f'; g.lineWidth = 4; g.beginPath(); g.moveTo(20, 118); g.lineTo(78, 91); g.lineTo(116, 105); g.lineTo(168, 50); g.lineTo(228, 66); g.lineTo(264, 28); g.stroke();
    g.fillStyle = '#f2f2eb'; g.font = '700 17px sans-serif'; g.fillText('EINSATZLAGE · STADT', 14, 22);
    g.fillStyle = '#e84c3d'; for (const [x, y] of [[78, 91], [168, 50], [228, 66]]) { g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); }
  }, 0, 2.45, -hz + 0.09));
  group.add(box(6.0, 0.9, 0.8, dark, 0, 0.55, -1.7), box(6.1, 0.08, 0.85, gold, 0, 1.02, -1.7));
  group.add(glassBox(5.9, 0.75, 0.05, 0, 1.5, -1.65, 0x92a6b0, 0.24));
  group.add(box(0.7, 0.5, 0.08, 0x111820, 1.8, 1.42, -1.2), glowBox(0.62, 0.4, 0.03, 0x3180a0, 1.8, 1.42, -1.25));
  group.add(box(3.8, 0.12, 1.8, 0x4b5158, -4.8, 0.95, 1.2), box(0.12, 0.9, 0.12, steel, -6.5, 0.5, 0.5), box(0.12, 0.9, 0.12, steel, -3.1, 0.5, 0.5));
  group.add(canvasPlane(1.7, 1.15, 170, 115, (g) => {
    g.fillStyle = '#d6d3c8'; g.fillRect(0, 0, 170, 115); g.fillStyle = '#233b54'; g.fillRect(10, 12, 150, 12);
    g.fillStyle = '#536b79'; g.fillRect(15, 42, 62, 6); g.fillRect(15, 56, 90, 6); g.fillRect(15, 70, 50, 6);
    g.fillStyle = '#c23b30'; g.fillRect(124, 42, 26, 34); g.fillStyle = '#2c333b'; g.font = '700 12px sans-serif'; g.fillText('AKTE · 04', 16, 23);
  }, -4.8, 1.03, 1.15, { rotX: -Math.PI / 2 }));
  group.add(box(2.6, 2.25, 0.48, dark, 5.8, 1.12, -4.65));
  for (let k = 0; k < 3; k++) group.add(box(2.35, 0.06, 0.52, steel, 5.8, 0.48 + k * 0.62, -4.38));
  group.add(box(0.12, 2.5, 0.18, steel, -7.25, 1.35, 0), box(1.0, 1.4, 0.05, 0x162638, -6.7, 2.05, 0), glowBox(0.16, 0.16, 0.06, 0x42c77a, -6.7, 2.05, 0.04));
  group.add(glowBox(0.72, 0.05, 0.28, 0xf2e5bf, -4.8, 3.88, 1.2), glowBox(0.72, 0.05, 0.28, 0xf2e5bf, 4.8, 3.88, 1.2));
}

/** Feuerwache: Tresen mit Spendenbox, Spinde mit Einsatzkleidung, Atemschutz und Schlauchhaspel, Schlauchregal, Rutschstange, Aufenthaltstisch, Einsatzplan. */
function addFireRoom(group: THREE.Group) {
  const { hx, hz, h } = ROOM;
  const red = 0xc8281c, dark = 0x2a2c30, steel = 0x8a9096, yel = 0xe6b21a, white = 0xf2f4f6;
  const p: Geo[] = [];
  group.add(canvasPlane(hx * 2 - 0.1, hz * 2 - 0.1, 256, 256, (g) => {
    g.fillStyle = '#7b8086'; g.fillRect(0, 0, 256, 256);
    g.strokeStyle = '#6a6f75'; g.lineWidth = 3; for (let k = 0; k <= 2; k++) { g.beginPath(); g.moveTo(k * 128, 0); g.lineTo(k * 128, 256); g.moveTo(0, k * 128); g.lineTo(256, k * 128); g.stroke(); }
    for (let k = 0; k < 90; k++) { g.fillStyle = k % 2 ? '#848990' : '#71767c'; g.fillRect((k * 47) % 250, (k * 83) % 250, 3, 2); }
  }, 0, 0.115, 0, { rotX: -Math.PI / 2, repeat: [4, 3] }));
  // Tresen mit Rotband
  p.push(vbox(5.4, 1.05, 0.9, 0, 0.55, CLERK_Z + 1.5, red), vbox(5.6, 0.1, 1.1, 0, 1.1, CLERK_Z + 1.5, 0xdddddd), vbox(5.4, 0.1, 0.03, 0, 0.75, CLERK_Z + 1.96, white));
  // Sicherheitslinie quer vor dem Tresen (gelb-schwarz)
  for (let k = 0; k < 38; k++) p.push(vbox(0.4, 0.012, 0.28, -7.4 + k * 0.4, 0.125, -0.8, k % 2 ? 0x1a1a1a : yel));
  // Wände: roter Sockel mit weißer Leiste
  p.push(vbox(hx * 2 - 0.04, 1.0, 0.06, 0, 0.6, -hz + 0.05, 0xa0231c), vbox(0.06, 1.0, hz * 2 - 0.04, -hx + 0.05, 0.6, 0, 0xa0231c), vbox(0.06, 1.0, hz * 2 - 0.04, hx - 0.05, 0.6, 0, 0xa0231c));
  for (const s of [-1, 1]) p.push(vbox(hx - 1.2, 1.0, 0.06, s * (hx / 2 + 0.6), 0.6, hz - 0.05, 0xa0231c));
  p.push(vbox(hx * 2 - 0.04, 0.05, 0.08, 0, 1.12, -hz + 0.06, white), vbox(0.08, 0.05, hz * 2 - 0.04, -hx + 0.06, 1.12, 0, white), vbox(0.08, 0.05, hz * 2 - 0.04, hx - 0.06, 1.12, 0, white));
  // Decke: Stahlträger, Leuchtbänder, Alarmlampe und Hupe über der Tür
  for (const z of [-3.4, 0, 3.4]) p.push(vbox(hx * 2 - 0.1, 0.2, 0.3, 0, h - 0.12, z, 0x5a5e66));
  for (const [x, z] of [[-4.6, -1.6], [4.6, -1.6], [-4.6, 2.0], [4.6, 2.0], [0, 3.6]] as const) group.add(glowBox(1.6, 0.05, 0.3, 0xfff6e0, x, h - 0.26, z));
  p.push(vbox(0.3, 0.22, 0.2, 1.7, 3.3, hz - 0.15, dark), vcyl(0.12, 0.12, 0.1, 2.2, 3.28, hz - 0.15, steel, 10));
  group.add(glowBox(0.22, 0.16, 0.06, 0xff3a2a, 1.7, 3.3, hz - 0.27));
  // Spinde mit Einsatzkleidung: gelbe Jacke mit Reflexstreifen, roter Helm, Stiefel
  for (let k = 0; k < 5; k++) {
    const x = -7.3 + k * 0.8, z = -hz + 0.4;
    p.push(vbox(0.76, 2.3, 0.55, x, 1.3, z, 0x3a4048), vbox(0.64, 2.1, 0.04, x, 1.3, z + 0.21, 0x2a2e33));
    p.push(vbox(0.5, 0.95, 0.18, x, 1.5, z + 0.26, 0xd8b020), vbox(0.52, 0.06, 0.19, x, 1.3, z + 0.26, 0xcfd3d6), vbox(0.52, 0.06, 0.19, x, 1.5, z + 0.26, 0xcfd3d6));
    p.push(vbox(0.7, 0.04, 0.5, x, 2.1, z + 0.02, steel), vcyl(0.15, 0.2, 0.17, x, 2.14, z + 0.2, red, 10), vbox(0.22, 0.04, 0.1, x, 2.2, z + 0.4, 0x1a1a1a));
    for (const dx of [-0.13, 0.13]) p.push(vbox(0.14, 0.34, 0.26, x + dx, 0.3, z + 0.2, 0x1a1a1a), vbox(0.15, 0.06, 0.27, x + dx, 0.2, z + 0.2, yel));
    p.push(vbox(0.34, 0.08, 0.02, x, 2.3, z + 0.29, white));
  }
  // Rückwand rechts: Atemschutzgeräte, Schlauchhaspel, Werkzeugbrett, Feuerlöscher
  p.push(vbox(2.0, 0.08, 0.5, 5.9, 0.45, -hz + 0.4, 0x4a4f55), vbox(2.0, 0.06, 0.12, 5.9, 1.62, -hz + 0.1, 0x4a4f55));
  for (let k = 0; k < 4; k++) p.push(vcyl(0.1, 0.1, 0.75, 5.2 + k * 0.45, 0.5, -hz + 0.4, k % 2 ? 0xc8ccd0 : yel, 12), vbox(0.14, 0.16, 0.12, 5.2 + k * 0.45, 1.3, -hz + 0.4, dark), vbox(0.05, 0.4, 0.05, 5.2 + k * 0.45, 1.5, -hz + 0.2, 0x1a1a1a));
  p.push(rod(3.7, 1.35, -hz + 0.45, 3.7, 1.35, -hz + 0.8, 0.4, red, 14), rod(3.7, 1.35, -hz + 0.8, 3.7, 1.35, -hz + 0.86, 0.12, 0xc8ccd0, 8), vbox(0.9, 0.06, 0.4, 3.7, 0.52, -hz + 0.5, 0x4a4f55), vbox(0.06, 0.9, 0.06, 3.3, 0.9, -hz + 0.5, 0x4a4f55), vbox(0.06, 0.9, 0.06, 4.1, 0.9, -hz + 0.5, 0x4a4f55));
  p.push(vbox(2.0, 0.9, 0.05, 5.9, 2.35, -hz + 0.06, 0x6a4a2a), rod(5.1, 2.1, -hz + 0.12, 5.1, 2.7, -hz + 0.12, 0.03, 0x6a4a2a), vbox(0.28, 0.12, 0.04, 5.1, 2.7, -hz + 0.12, red), rod(5.7, 2.1, -hz + 0.12, 6.4, 2.75, -hz + 0.12, 0.03, steel), vbox(0.4, 0.06, 0.04, 6.0, 2.45, -hz + 0.12, steel), rod(6.5, 2.1, -hz + 0.12, 6.5, 2.75, -hz + 0.12, 0.035, yel));
  for (const x of [7.2, 7.5]) p.push(vcyl(0.08, 0.08, 0.5, x, 0.9, -hz + 0.2, red, 10), vbox(0.06, 0.08, 0.08, x, 1.42, -hz + 0.2, dark));
  // Rechte Wand: Schlauchregal mit gerollten Schläuchen, Rutschstange mit Bodenscheibe, Plakat
  p.push(vbox(0.5, 1.5, 2.0, hx - 0.3, 0.8, -0.2, 0x4a4f55));
  for (const [y, z] of [[0.5, -0.75], [0.5, -0.2], [0.5, 0.35], [1.1, -0.75], [1.1, -0.2], [1.1, 0.35]] as const) p.push(rod(hx - 0.55, y, z, hx - 0.15, y, z, 0.22, z > -0.3 ? yel : red, 12));
  p.push(vcyl(0.045, 0.045, 3.9, 6.3, 0.1, 4.2, 0xc8a24a, 10), vcyl(0.5, 0.5, 0.03, 6.3, 0.115, 4.2, 0x3a3d42, 18), vcyl(0.46, 0.46, 0.12, 6.3, h - 0.12, 4.2, 0x1a1c1e, 18), vcyl(0.54, 0.54, 0.02, 6.3, 0.14, 4.2, yel, 18));
  group.add(canvasPlane(1.3, 1.0, 160, 120, (g) => {
    g.fillStyle = '#f2ecd8'; g.fillRect(0, 0, 160, 120); g.fillStyle = '#c8281c'; g.fillRect(0, 0, 160, 30);
    g.fillStyle = '#fff'; g.font = '700 18px sans-serif'; g.textAlign = 'center'; g.fillText('BRANDSCHUTZ', 80, 22);
    g.fillStyle = '#2a2c30'; g.font = '600 13px sans-serif'; ['Rauchmelder retten Leben', 'Fluchtwege freihalten', 'Notruf 112'].forEach((t, i) => g.fillText(t, 80, 56 + i * 24, 148));
  }, hx - 0.07, 2.2, 1.9, { rotY: -Math.PI / 2 }));
  // Linke Wand: Einsatzplan, Aufenthaltstisch mit Stühlen, kleine Küche
  group.add(canvasPlane(2.6, 1.6, 260, 160, (g) => {
    g.fillStyle = '#e8e4d4'; g.fillRect(0, 0, 260, 160); g.fillStyle = '#c8281c'; g.fillRect(0, 0, 260, 26);
    g.fillStyle = '#fff'; g.font = '700 18px sans-serif'; g.textAlign = 'center'; g.fillText('EINSATZPLAN', 130, 20);
    g.fillStyle = '#b9bfc4'; for (let k = 0; k < 6; k++) g.fillRect(14 + k * 42, 34, 8, 118); for (let k = 0; k < 4; k++) g.fillRect(14, 48 + k * 30, 232, 8);
    g.fillStyle = '#c8281c'; for (const [x, y] of [[60, 52], [144, 82], [186, 112], [102, 142]]) { g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill(); }
    g.fillStyle = '#1b3d7a'; g.fillRect(30, 130, 12, 12);
  }, -hx + 0.07, 2.3, 0.4, { rotY: Math.PI / 2 }));
  p.push(vbox(2.0, 0.07, 1.0, -5.0, 0.78, 2.9, 0x8a6a48), ...[[-0.9, -0.4], [0.9, -0.4], [-0.9, 0.4], [0.9, 0.4]].map(([dx, dz]) => vbox(0.07, 0.75, 0.07, -5.0 + dx, 0.4, 2.9 + dz, 0x4a4036)));
  for (const [dx, dz, ry] of [[-0.5, -0.75, 0], [0.5, -0.75, 0], [-0.5, 0.75, Math.PI], [0.5, 0.75, Math.PI]] as const) p.push(vbox(0.42, 0.06, 0.42, -5.0 + dx, 0.5, 2.9 + dz, red), vbox(0.42, 0.45, 0.06, -5.0 + dx, 0.75, 2.9 + dz + (ry ? 0.2 : -0.2), red), vbox(0.06, 0.45, 0.06, -5.0 + dx, 0.28, 2.9 + dz, dark));
  p.push(vbox(0.3, 0.14, 0.22, -5.4, 0.85, 2.9, white), vcyl(0.05, 0.04, 0.1, -4.6, 0.82, 2.8, 0xf4f0e6, 8), vcyl(0.05, 0.04, 0.1, -4.4, 0.82, 3.1, 0xf4f0e6, 8), vbox(0.3, 0.08, 0.22, -5.0, 0.83, 2.9, 0xe8c64a));
  p.push(vbox(0.6, 0.9, 1.4, -hx + 0.4, 0.55, 4.4, 0xdad6cc), vbox(0.62, 0.05, 1.5, -hx + 0.4, 1.02, 4.4, 0x6a6e74), vbox(0.3, 0.3, 0.3, -hx + 0.4, 1.2, 4.0, dark), vcyl(0.05, 0.04, 0.1, -hx + 0.4, 1.05, 4.7, 0xf4f0e6, 8));
  p.push(vbox(0.6, 1.8, 0.7, -hx + 0.4, 1.0, 3.4, 0xc9ced3), vbox(0.04, 1.4, 0.05, -hx + 0.72, 1.1, 3.2, steel)); // Kühlschrank
  // Tresen: Modellauto, Spendenbox, Prospekte
  p.push(vbox(0.55, 0.14, 0.22, -1.7, 1.22, CLERK_Z + 1.5, red), vbox(0.18, 0.12, 0.22, -1.52, 1.34, CLERK_Z + 1.5, red), vbox(0.4, 0.02, 0.07, -1.78, 1.31, CLERK_Z + 1.5, 0xe8e4d4));
  for (const dx of [-0.2, 0.2]) for (const dz of [-0.1, 0.1]) p.push(vcyl(0.04, 0.04, 0.03, -1.7 + dx, 1.15, CLERK_Z + 1.5 + dz, dark, 8));
  p.push(vbox(0.32, 0.4, 0.3, 1.9, 1.35, CLERK_Z + 1.5, red), vbox(0.2, 0.02, 0.02, 1.9, 1.56, CLERK_Z + 1.65, dark), vbox(0.22, 0.2, 0.02, 1.9, 1.3, CLERK_Z + 1.66, white), vbox(0.3, 0.04, 0.22, 0.8, 1.17, CLERK_Z + 1.3, 0xe8e4d4));
  p.push(vbox(0.5, 0.34, 0.04, 0.9, 1.4, CLERK_Z + 0.75, 0x14171c));
  group.add(glowBox(0.44, 0.27, 0.01, 0x5a8aa8, 0.9, 1.4, CLERK_Z + 0.78));
  // Fußmatte, Rauchmelder, Pflanze
  p.push(vbox(1.8, 0.015, 1.0, 0, 0.127, 4.9, 0x2a2c30), vcyl(0.1, 0.1, 0.04, -3.2, h - 0.04, 1.0, white, 12), vbox(0.5, 0.4, 0.5, hx - 0.9, 0.3, hz - 1.2, 0x6a4a2a), vbox(0.4, 0.8, 0.4, hx - 0.9, 0.9, hz - 1.2, 0x2f6a3a));
  group.add(new THREE.Mesh(merge(p), vcMat));
}

/**
 * Rettungswache: Tresen mit Tablet und Spendenbox, Behandlungsliege mit Infusionsständer und Waschbecken, Fahrtrage mit Decke,
 * Spinde mit Warnjacken und Notfallrucksäcken, Sauerstoffflaschen und Materialregal, Medikamentenschrank, Defibrillator,
 * Aufenthaltstisch mit Kaffeemaschine, Einsatz- und Dienstplan. Alles an Wänden oder in `interiorBoxes('rescue')` erfasst.
 */
function addRescueRoom(group: THREE.Group) {
  const { hx, hz, h } = ROOM;
  const red = 0xe8453c, dark = 0x2a2c30, steel = 0x9aa0a6, white = 0xf4f6f8, blue = 0x2f6fd0, orange = 0xf08a1c, green = 0x2e9e5b, hivis = 0xd6e020;
  const p: Geo[] = [];
  group.add(canvasPlane(hx * 2 - 0.1, hz * 2 - 0.1, 256, 256, (g) => {
    g.fillStyle = '#a9b3ba'; g.fillRect(0, 0, 256, 256);
    g.strokeStyle = '#97a2aa'; g.lineWidth = 2; for (let k = 0; k <= 4; k++) { g.beginPath(); g.moveTo(k * 64, 0); g.lineTo(k * 64, 256); g.moveTo(0, k * 64); g.lineTo(256, k * 64); g.stroke(); }
    for (let k = 0; k < 60; k++) { g.fillStyle = k % 2 ? '#b2bcc2' : '#9ea9b1'; g.fillRect((k * 47) % 250, (k * 83) % 250, 4, 2); }
  }, 0, 0.115, 0, { rotX: -Math.PI / 2, repeat: [4, 3] }));
  // Tresen weiß mit Rotband, Tablet, Telefon, Spendenbox
  p.push(vbox(5.4, 1.05, 0.9, 0, 0.55, CLERK_Z + 1.5, white), vbox(5.4, 0.12, 0.92, 0, 0.8, CLERK_Z + 1.5, red), vbox(5.6, 0.1, 1.1, 0, 1.1, CLERK_Z + 1.5, 0xdddddd));
  p.push(vbox(0.5, 0.34, 0.04, 0.9, 1.4, CLERK_Z + 0.75, 0x14171c), vbox(0.3, 0.1, 0.22, -1.2, 1.2, CLERK_Z + 1.5, dark), vbox(0.3, 0.4, 0.3, 2.0, 1.35, CLERK_Z + 1.5, red), vbox(0.2, 0.02, 0.02, 2.0, 1.56, CLERK_Z + 1.65, dark), vbox(0.22, 0.04, 0.02, 2.0, 1.32, CLERK_Z + 1.66, white));
  group.add(glowBox(0.44, 0.27, 0.01, 0x5a8aa8, 0.9, 1.4, CLERK_Z + 0.78));
  // Sockel an den Wänden: weiß mit rotem Streifen
  p.push(vbox(hx * 2 - 0.04, 1.0, 0.06, 0, 0.6, -hz + 0.05, white), vbox(0.06, 1.0, hz * 2 - 0.04, -hx + 0.05, 0.6, 0, white), vbox(0.06, 1.0, hz * 2 - 0.04, hx - 0.05, 0.6, 0, white));
  for (const s of [-1, 1]) p.push(vbox(hx - 1.2, 1.0, 0.06, s * (hx / 2 + 0.6), 0.6, hz - 0.05, white));
  p.push(vbox(hx * 2 - 0.04, 0.12, 0.08, 0, 1.05, -hz + 0.06, red), vbox(0.08, 0.12, hz * 2 - 0.04, -hx + 0.06, 1.05, 0, red), vbox(0.08, 0.12, hz * 2 - 0.04, hx - 0.06, 1.05, 0, red));
  // Decke: Leuchtbänder, Rundumlicht über der Tür
  for (const [x, z] of [[-4.6, -1.6], [4.6, -1.6], [-4.6, 2.2], [4.6, 2.2], [0, 3.8]] as const) group.add(glowBox(1.8, 0.05, 0.4, 0xf2f8ff, x, h - 0.1, z));
  p.push(vbox(0.3, 0.2, 0.2, 1.7, 3.3, hz - 0.15, dark));
  group.add(glowBox(0.22, 0.16, 0.06, 0x5aa8ff, 1.7, 3.3, hz - 0.27));
  // Spinde (links hinten): orange Türen, Warnjacken, Helme, Notfallrucksäcke darunter auf der Bank
  for (let k = 0; k < 5; k++) {
    const x = -7.3 + k * 0.8, z = -hz + 0.4;
    p.push(vbox(0.76, 2.3, 0.55, x, 1.3, z, 0x3a4048), vbox(0.66, 2.12, 0.04, x, 1.3, z + 0.29, k % 2 ? orange : 0xd8761a));
    p.push(vbox(0.4, 0.04, 0.02, x, 1.9, z + 0.32, 0x1a1a1a), vbox(0.08, 0.3, 0.03, x + 0.22, 1.3, z + 0.32, steel));
    p.push(vbox(0.34, 0.07, 0.02, x, 2.0, z + 0.32, white), vbox(0.07, 0.34, 0.02, x, 2.0, z + 0.32, red));
  }
  p.push(vbox(4.0, 0.06, 0.5, -5.7, 0.35, -hz + 0.7, 0x5a5e66));
  for (let k = 0; k < 3; k++) p.push(vbox(0.5, 0.4, 0.3, -6.9 + k * 1.2, 0.58, -hz + 0.7, k === 1 ? orange : red), vbox(0.52, 0.06, 0.32, -6.9 + k * 1.2, 0.62, -hz + 0.7, hivis), vbox(0.2, 0.2, 0.03, -6.9 + k * 1.2, 0.58, -hz + 0.88, white));
  // Rückwand rechts: Sauerstoffflaschen im Gestell, Materialregal mit Verbandsmaterial
  p.push(vbox(2.0, 0.08, 0.5, 4.2, 0.45, -hz + 0.4, 0x4a4f55), vbox(2.0, 0.06, 0.12, 4.2, 1.5, -hz + 0.1, 0x4a4f55));
  for (let k = 0; k < 4; k++) p.push(vcyl(0.11, 0.11, 1.0, 3.5 + k * 0.45, 0.5, -hz + 0.4, k % 2 ? blue : white, 12), vcyl(0.04, 0.06, 0.12, 3.5 + k * 0.45, 1.5, -hz + 0.4, steel, 8), vbox(0.2, 0.16, 0.05, 3.5 + k * 0.45, 1.0, -hz + 0.62, green));
  p.push(vbox(2.2, 2.0, 0.45, 6.6, 1.1, -hz + 0.35, 0xdfe3e6));
  for (const y of [0.55, 1.05, 1.55, 2.05]) p.push(vbox(2.1, 0.04, 0.42, 6.6, y, -hz + 0.35, steel));
  for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) p.push(vbox(0.4, 0.3, 0.34, 5.8 + k * 0.5, 0.72 + r * 0.5, -hz + 0.38, (k + r) % 3 === 0 ? white : (k + r) % 3 === 1 ? 0xe9d9b0 : 0xbfe0c8), vbox(0.18, 0.1, 0.02, 5.8 + k * 0.5, 0.74 + r * 0.5, -hz + 0.56, red));
  // Rechte Wand: Medikamentenschrank mit Glastür, Defibrillator, Erste-Hilfe-Kasten
  p.push(vbox(0.5, 1.9, 1.9, hx - 0.3, 1.1, -0.2, white), vbox(0.04, 1.5, 1.6, hx - 0.57, 1.25, -0.2, 0x9ac8e8), vbox(0.04, 0.06, 1.62, hx - 0.58, 1.0, -0.2, steel), vbox(0.04, 0.06, 1.62, hx - 0.58, 1.5, -0.2, steel));
  for (let k = 0; k < 5; k++) p.push(vbox(0.12, 0.2, 0.2, hx - 0.45, 1.12, -0.85 + k * 0.32, k % 2 ? 0xe9d9b0 : 0xbfe0c8), vbox(0.12, 0.2, 0.2, hx - 0.45, 1.62, -0.85 + k * 0.32, k % 2 ? white : 0xf0c0a0));
  p.push(vbox(0.2, 0.34, 0.3, hx - 0.14, 1.7, 2.2, green), vbox(0.04, 0.12, 0.12, hx - 0.26, 1.7, 2.2, white), vbox(0.04, 0.04, 0.12, hx - 0.26, 1.7, 2.2, green), vbox(0.04, 0.28, 0.04, hx - 0.26, 1.7, 2.2, white));
  group.add(glowBox(0.05, 0.05, 0.05, 0x3aff7a, hx - 0.27, 1.82, 2.34));
  p.push(vbox(0.14, 0.4, 0.4, hx - 0.1, 1.4, 3.3, white), vbox(0.04, 0.3, 0.1, hx - 0.18, 1.4, 3.3, green), vbox(0.04, 0.1, 0.3, hx - 0.18, 1.4, 3.3, green));
  // Linke Wand: Behandlungsliege mit Infusionsständer, Waschbecken, Spender
  p.push(vbox(0.9, 0.12, 2.0, -hx + 0.7, 0.75, 1.2, 0xe9edf0), vbox(0.86, 0.14, 1.9, -hx + 0.7, 0.88, 1.2, 0x6aa0c8), vbox(0.7, 0.1, 0.4, -hx + 0.7, 0.98, 0.35, white), vbox(0.7, 0.35, 0.05, -hx + 0.7, 1.12, 0.12, 0xc8d0d6));
  for (const dz of [-0.85, 0.85]) p.push(vbox(0.08, 0.7, 0.08, -hx + 0.3, 0.4, 1.2 + dz, steel), vbox(0.08, 0.7, 0.08, -hx + 1.1, 0.4, 1.2 + dz, steel));
  p.push(vcyl(0.025, 0.025, 1.8, -hx + 1.3, 0.12, 2.35, steel, 8), vbox(0.4, 0.03, 0.03, -hx + 1.3, 1.9, 2.35, steel), vbox(0.1, 0.18, 0.08, -hx + 1.15, 1.7, 2.35, 0xcfe8f4), vbox(0.1, 0.18, 0.08, -hx + 1.45, 1.7, 2.35, 0xcfe8f4), vcyl(0.22, 0.22, 0.03, -hx + 1.3, 0.12, 2.35, dark, 12));
  p.push(vbox(0.6, 0.9, 0.9, -hx + 0.4, 0.55, 3.9, white), vbox(0.62, 0.05, 0.95, -hx + 0.4, 1.02, 3.9, steel), vbox(0.3, 0.06, 0.4, -hx + 0.45, 1.06, 3.9, 0xdfe6ea), vbox(0.06, 0.25, 0.06, -hx + 0.2, 1.2, 3.9, steel), vbox(0.2, 0.05, 0.05, -hx + 0.28, 1.34, 3.9, steel));
  p.push(vbox(0.16, 0.3, 0.12, -hx + 0.12, 1.6, 3.3, white), vbox(0.04, 0.08, 0.08, -hx + 0.2, 1.7, 3.3, blue)); // Desinfektionsspender
  // Fahrtrage im Raum: Rahmen, Matratze, rote Decke, Gurte, Räder, Kopfteil
  p.push(vbox(2.0, 0.06, 0.55, 5.0, 0.55, 2.6, steel), vbox(1.9, 0.12, 0.52, 5.0, 0.65, 2.6, dark), vbox(1.8, 0.1, 0.5, 5.0, 0.77, 2.6, white), vbox(1.1, 0.1, 0.52, 5.35, 0.85, 2.6, red), vbox(0.5, 0.12, 0.4, 4.3, 0.85, 2.6, white), vbox(0.06, 0.04, 0.54, 5.1, 0.92, 2.6, 0x1a1a1a), vbox(0.06, 0.04, 0.54, 5.5, 0.92, 2.6, 0x1a1a1a));
  for (const dx of [-0.85, 0.85]) for (const dz of [-0.2, 0.2]) p.push(vcyl(0.08, 0.08, 0.05, 5.0 + dx, 0.12, 2.6 + dz, dark, 10), vbox(0.04, 0.4, 0.04, 5.0 + dx, 0.2, 2.6 + dz, steel));
  // Aufenthalt: Tisch mit Stühlen, Kaffeemaschine, Tassen
  p.push(vbox(1.6, 0.07, 0.9, -3.6, 0.78, 3.4, 0xcfd6dc), ...[[-0.7, -0.35], [0.7, -0.35], [-0.7, 0.35], [0.7, 0.35]].map(([dx, dz]) => vbox(0.07, 0.75, 0.07, -3.6 + dx, 0.4, 3.4 + dz, steel)));
  for (const [dx, dz] of [[-0.45, -0.75], [0.45, -0.75], [-0.45, 0.75], [0.45, 0.75]] as const) p.push(vbox(0.4, 0.06, 0.4, -3.6 + dx, 0.5, 3.4 + dz, red), vbox(0.4, 0.4, 0.05, -3.6 + dx, 0.75, 3.4 + dz + (dz > 0 ? 0.18 : -0.18), red), vbox(0.05, 0.4, 0.05, -3.6 + dx, 0.28, 3.4 + dz, dark));
  p.push(vbox(0.3, 0.34, 0.28, -3.9, 0.98, 3.4, dark), vbox(0.24, 0.04, 0.2, -3.9, 1.16, 3.4, steel), vcyl(0.05, 0.04, 0.1, -3.3, 0.82, 3.2, white, 8), vcyl(0.05, 0.04, 0.1, -3.1, 0.82, 3.55, white, 8));
  // Pflanze, Fußmatte, Rauchmelder
  p.push(vbox(1.8, 0.015, 1.0, 0, 0.127, 4.9, 0x2a2c30), vcyl(0.1, 0.1, 0.04, -3.2, h - 0.04, 1.0, white, 12), vbox(0.5, 0.4, 0.5, hx - 0.9, 0.3, hz - 1.2, 0x6a4a2a), vbox(0.4, 0.8, 0.4, hx - 0.9, 0.9, hz - 1.2, 0x2f6a3a));
  // Wandbilder: Einsatzplan, Erste-Hilfe-Plakat, Wanduhr
  group.add(canvasPlane(2.6, 1.5, 260, 150, (g) => {
    g.fillStyle = '#eef2f4'; g.fillRect(0, 0, 260, 150); g.fillStyle = '#e8453c'; g.fillRect(0, 0, 260, 26);
    g.fillStyle = '#fff'; g.font = '700 17px sans-serif'; g.textAlign = 'center'; g.fillText('DIENSTPLAN RETTUNGSDIENST', 130, 19);
    g.fillStyle = '#2a2c30'; g.font = '600 13px sans-serif'; g.textAlign = 'left';
    ['RTW 1   Früh 06-14   Team A', 'RTW 1   Spät 14-22   Team B', 'RTW 2   Nacht 22-06  Team C', 'NEF      Bereitschaft  Team D'].forEach((t, i) => g.fillText(t, 14, 52 + i * 24, 236));
  }, -hx + 0.07, 2.3, -1.4, { rotY: Math.PI / 2 }));
  group.add(canvasPlane(1.2, 1.5, 150, 190, (g) => {
    g.fillStyle = '#f4f8f6'; g.fillRect(0, 0, 150, 190); g.fillStyle = '#2e9e5b'; g.fillRect(0, 0, 150, 34);
    g.fillStyle = '#fff'; g.font = '700 17px sans-serif'; g.textAlign = 'center'; g.fillText('ERSTE HILFE', 75, 23);
    g.fillStyle = '#2a2c30'; g.font = '600 12px sans-serif'; ['1  Notruf 112', '2  Ansprechen', '3  Atmung prüfen', '4  Stabile Seitenlage', '5  Herzdruckmassage'].forEach((t, i) => g.fillText(t, 75, 62 + i * 24, 138));
    g.fillStyle = '#e8453c'; g.fillRect(63, 150, 24, 8); g.fillRect(71, 142, 8, 24);
  }, hx - 0.07, 2.3, -3.9, { rotY: -Math.PI / 2 }));
  group.add(canvasPlane(0.5, 0.5, 96, 96, (g) => {
    g.fillStyle = '#f4f6f8'; g.beginPath(); g.arc(48, 48, 46, 0, 7); g.fill(); g.strokeStyle = '#2a2c30'; g.lineWidth = 5; g.stroke();
    g.lineWidth = 4; g.beginPath(); g.moveTo(48, 48); g.lineTo(48, 18); g.moveTo(48, 48); g.lineTo(68, 56); g.stroke();
  }, -3.4, 3.2, -hz + 0.07, {}));
  group.add(new THREE.Mesh(merge(p), vcMat));
}

/**
 * Bahnhofshalle (Empfangsgebäude): Reisezentrum-Tresen mit Glasscheibe, Fahrkartenautomaten, große Abfahrtstafel, Gepäckschließfächer,
 * Bäckerei mit Vitrine, Wartebänke, Liniennetzplan, Wegweiser zu den Gleisen, Wanduhr, Blindenleitstreifen vom Eingang zum Schalter.
 */
function addStationHall(group: THREE.Group) {
  const { hx, hz, h } = ROOM;
  const blue = 0x1f4e8c, dark = 0x2a2c30, steel = 0x9aa0a6, white = 0xf4f6f8, wood = 0x8a6a48, yel = 0xe3c93a;
  const p: Geo[] = [];
  group.add(canvasPlane(hx * 2 - 0.1, hz * 2 - 0.1, 256, 256, (g) => {
    g.fillStyle = '#b9b4a8'; g.fillRect(0, 0, 256, 256);
    for (let a = 0; a < 8; a++) for (let b = 0; b < 8; b++) { g.fillStyle = (a + b) % 2 ? '#c8c3b6' : '#a7a296'; g.fillRect(a * 32, b * 32, 32, 32); }
    g.strokeStyle = '#8c887c'; g.lineWidth = 2; for (let k = 0; k <= 8; k++) { g.beginPath(); g.moveTo(k * 32, 0); g.lineTo(k * 32, 256); g.moveTo(0, k * 32); g.lineTo(256, k * 32); g.stroke(); }
  }, 0, 0.115, 0, { rotX: -Math.PI / 2, repeat: [4, 3] }));
  // Reisezentrum: Tresen blau mit weißer Platte, Glasscheibe mit Durchreiche, Bildschirm, Stempel, Prospektständer
  p.push(vbox(5.4, 1.05, 0.9, 0, 0.55, CLERK_Z + 1.5, blue), vbox(5.6, 0.1, 1.1, 0, 1.1, CLERK_Z + 1.5, white), vbox(5.4, 0.08, 0.03, 0, 0.8, CLERK_Z + 1.96, 0xd8dde2));
  p.push(vbox(5.4, 0.9, 0.04, 0, 1.65, CLERK_Z + 1.2, 0x9ac8e8), vbox(5.5, 0.06, 0.06, 0, 2.12, CLERK_Z + 1.2, steel), vbox(5.5, 0.06, 0.06, 0, 1.2, CLERK_Z + 1.2, steel), vbox(1.0, 0.3, 0.06, 0, 1.3, CLERK_Z + 1.2, 0x6a7078));
  p.push(vbox(0.5, 0.34, 0.04, 1.6, 1.4, CLERK_Z + 0.75, 0x14171c), vbox(0.3, 0.06, 0.24, -1.6, 1.17, CLERK_Z + 1.4, dark), vbox(0.2, 0.16, 0.1, 2.1, 1.2, CLERK_Z + 1.5, 0xd0202a));
  group.add(glowBox(0.44, 0.27, 0.01, 0x5a8aa8, 1.6, 1.4, CLERK_Z + 0.78));
  // Sockel mit Leiste, Decke mit Leuchtbändern
  p.push(vbox(hx * 2 - 0.04, 1.0, 0.06, 0, 0.6, -hz + 0.05, 0x6e7378), vbox(0.06, 1.0, hz * 2 - 0.04, -hx + 0.05, 0.6, 0, 0x6e7378), vbox(0.06, 1.0, hz * 2 - 0.04, hx - 0.05, 0.6, 0, 0x6e7378));
  for (const s of [-1, 1]) p.push(vbox(hx - 1.2, 1.0, 0.06, s * (hx / 2 + 0.6), 0.6, hz - 0.05, 0x6e7378));
  p.push(vbox(hx * 2 - 0.04, 0.08, 0.08, 0, 1.14, -hz + 0.06, blue), vbox(0.08, 0.08, hz * 2 - 0.04, -hx + 0.06, 1.14, 0, blue), vbox(0.08, 0.08, hz * 2 - 0.04, hx - 0.06, 1.14, 0, blue));
  for (const z of [-3.4, 0, 3.4]) p.push(vbox(hx * 2 - 0.1, 0.18, 0.3, 0, h - 0.1, z, 0x7a6e5a));
  for (const [x, z] of [[-4.6, -1.6], [4.6, -1.6], [-4.6, 2.4], [4.6, 2.4], [0, 3.8], [0, -3.6]] as const) group.add(glowBox(1.8, 0.05, 0.4, 0xfff6e0, x, h - 0.22, z));
  // Blindenleitstreifen vom Eingang zum Schalter
  for (let k = 0; k < 15; k++) p.push(vbox(0.34, 0.012, 0.3, 0, 0.123, 5.0 - k * 0.45, yel));
  // Fahrkartenautomaten an der linken Wand (drei Stück: Gehäuse, Bildschirm, Kartenleser, Ausgabeschacht)
  for (let k = 0; k < 3; k++) {
    const z = 1.3 + k * 1.3;
    p.push(vbox(0.55, 1.85, 0.9, -hx + 0.45, 1.05, z, 0x3a4a60), vbox(0.05, 0.5, 0.6, -hx + 0.74, 1.6, z, 0x101418), vbox(0.06, 0.22, 0.3, -hx + 0.74, 1.15, z, steel), vbox(0.06, 0.1, 0.4, -hx + 0.74, 0.8, z, dark), vbox(0.58, 0.14, 0.94, -hx + 0.45, 2.02, z, 0xd0202a));
    group.add(glowBox(0.03, 0.42, 0.52, 0x6fb0e0, -hx + 0.77, 1.6, z));
  }
  // Große Abfahrtstafel an der linken Wand
  group.add(canvasPlane(4.2, 1.5, 420, 150, (g) => {
    g.fillStyle = '#0c1830'; g.fillRect(0, 0, 420, 150); g.fillStyle = '#ffd23a'; g.font = '700 17px monospace'; g.textAlign = 'left';
    g.fillText('ABFAHRT   ZIEL            GLEIS', 14, 22);
    g.fillStyle = '#e8edf2'; g.font = '600 17px monospace';
    [['06:12', 'Ostbahnhof', '1'], ['06:27', 'Westend', '2'], ['06:41', 'Ostbahnhof', '1'], ['06:58', 'Westend', '3'], ['07:12', 'Ostbahnhof', '1']].forEach(([t, z, gl], i) => { g.fillText(t, 14, 52 + i * 24); g.fillText(z, 100, 52 + i * 24); g.fillText(gl, 340, 52 + i * 24); });
  }, -hx + 0.07, 3.0, 2.6, { rotY: Math.PI / 2 }));
  // Schließfächer an der rechten Wand: drei Reihen, bunte Türen mit Nummern
  p.push(vbox(0.7, 2.2, 4.4, hx - 0.4, 1.2, -0.8, 0x5a6068));
  for (let r = 0; r < 3; r++) for (let k = 0; k < 8; k++) p.push(vbox(0.04, 0.62, 0.5, hx - 0.77, 0.55 + r * 0.7, -2.75 + k * 0.54, (k + r) % 3 === 0 ? 0xe0a21f : (k + r) % 3 === 1 ? 0x2f80e0 : 0xd8dde2), vbox(0.04, 0.06, 0.08, hx - 0.8, 0.7 + r * 0.7, -2.55 + k * 0.54, dark));
  // Wegweiser Gleise (rechte Wand, vorn) und Liniennetzplan
  group.add(canvasPlane(2.2, 0.7, 220, 70, (g) => {
    g.fillStyle = '#1f4e8c'; g.fillRect(0, 0, 220, 70); g.fillStyle = '#fff'; g.font = '700 26px sans-serif'; g.textAlign = 'left'; g.fillText('Gleis 1-3  →', 18, 34);
    g.font = '600 15px sans-serif'; g.fillText('Zu den Zügen · Mittelbahnsteig', 18, 58);
  }, hx - 0.07, 2.7, 3.7, { rotY: -Math.PI / 2 }));
  p.push(vbox(2.6, 2.0, 0.12, 5.6, 1.2, -hz + 0.5, 0x3a3f46), vbox(0.1, 1.0, 0.1, 4.5, 0.5, -hz + 0.5, steel), vbox(0.1, 1.0, 0.1, 6.7, 0.5, -hz + 0.5, steel));
  group.add(canvasPlane(2.4, 1.8, 240, 180, (g) => {
    g.fillStyle = '#f2efe4'; g.fillRect(0, 0, 240, 180); g.fillStyle = '#1f4e8c'; g.fillRect(0, 0, 240, 28); g.fillStyle = '#fff'; g.font = '700 17px sans-serif'; g.textAlign = 'center'; g.fillText('LINIENNETZ BAHN', 120, 20);
    g.strokeStyle = '#d0202a'; g.lineWidth = 7; g.beginPath(); g.moveTo(24, 110); g.lineTo(216, 110); g.stroke();
    g.fillStyle = '#fff'; g.strokeStyle = '#2a2c30'; g.lineWidth = 3; for (const x of [34, 120, 206]) { g.beginPath(); g.arc(x, 110, 10, 0, 7); g.fill(); g.stroke(); }
    g.fillStyle = '#2a2c30'; g.font = '600 13px sans-serif'; g.fillText('Westend', 34, 140); g.fillText('Hauptbahnhof', 120, 140); g.fillText('Ostbahnhof', 206, 140); g.fillStyle = '#d0202a'; g.fillText('Ihr Standort', 120, 78);
  }, 5.6, 1.25, -hz + 0.57, { rotY: 0 }));
  // Bäckerei hinten links: Theke mit Glasvitrine, Brezeln, Kaffeemaschine, Schild
  p.push(vbox(4.0, 1.05, 0.9, -5.4, 0.55, -4.9, 0xc9a06a), vbox(4.1, 0.08, 1.0, -5.4, 1.08, -4.9, white), vbox(3.6, 0.5, 0.04, -5.4, 1.4, -4.55, 0x9ac8e8), vbox(3.7, 0.05, 0.5, -5.4, 1.66, -4.8, steel));
  for (let k = 0; k < 6; k++) p.push(vcyl(0.14, 0.14, 0.05, -6.8 + k * 0.5, 1.12, -4.85, 0xc98a3c, 12), vbox(0.3, 0.14, 0.14, -6.8 + k * 0.5, 1.7, -4.8, k % 2 ? 0xd9a35a : 0xe8c07a));
  p.push(vbox(0.4, 0.5, 0.35, -3.9, 1.38, -5.1, dark), vbox(0.3, 0.05, 0.25, -3.9, 1.66, -5.1, steel), vcyl(0.05, 0.04, 0.1, -3.9, 1.12, -4.7, white, 8));
  group.add(canvasPlane(3.0, 0.6, 300, 60, (g) => { g.fillStyle = '#7a4a22'; g.fillRect(0, 0, 300, 60); g.fillStyle = '#ffe9b8'; g.font = '700 32px serif'; g.textAlign = 'center'; g.fillText('BÄCKEREI & CAFÉ', 150, 42); }, -5.4, 2.9, -hz + 0.07, {}));
  // Wartebänke mit Rückenlehne (Blick zum Schalter) und Papierkorb
  for (const bx of [-3.2, 3.6]) {
    p.push(vbox(2.6, 0.08, 0.5, bx, 0.5, 3.0, wood), vbox(2.6, 0.5, 0.06, bx, 0.8, 3.27, wood), vbox(0.07, 0.4, 0.07, bx - 1.2, 0.3, 3.0, dark), vbox(0.07, 0.4, 0.07, bx + 1.2, 0.3, 3.0, dark));
  }
  p.push(vbox(0.4, 0.7, 0.3, -hx + 0.3, 0.5, hz - 0.3, 0x3a7a4a), vbox(0.42, 0.06, 0.32, -hx + 0.3, 0.88, hz - 0.3, dark));
  // Wanduhr über der Eingangswand, Pflanze, Rauchmelder
  group.add(canvasPlane(0.7, 0.7, 120, 120, (g) => {
    g.fillStyle = '#f4f6f8'; g.beginPath(); g.arc(60, 60, 56, 0, 7); g.fill(); g.strokeStyle = '#2a2c30'; g.lineWidth = 6; g.stroke();
    for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; g.beginPath(); g.moveTo(60 + Math.sin(a) * 46, 60 - Math.cos(a) * 46); g.lineTo(60 + Math.sin(a) * 52, 60 - Math.cos(a) * 52); g.lineWidth = 3; g.stroke(); }
    g.lineWidth = 5; g.beginPath(); g.moveTo(60, 60); g.lineTo(60, 28); g.moveTo(60, 60); g.lineTo(84, 70); g.stroke();
  }, -3.6, 3.1, hz - 0.07, { rotY: Math.PI }));
  p.push(vbox(0.5, 0.4, 0.5, hx - 0.9, 0.3, hz - 1.2, 0x6a4a2a), vbox(0.4, 0.8, 0.4, hx - 0.9, 0.9, hz - 1.2, 0x2f6a3a), vcyl(0.1, 0.1, 0.04, 3.2, h - 0.04, 1.0, white, 12));
  group.add(new THREE.Mesh(merge(p), vcMat));
}

/**
 * Krankenhaus-Empfang: Anmeldung mit Glasscheibe, Wartebereich mit Stuhlreihen, zwei Patientenbetten mit Vorhang, Monitor und Infusion,
 * Schaukasten mit Röntgenbildern, Wegweiser mit Farblinien am Boden, Medikamentenschrank, Rollstuhl, Wasser- und Kaffeeautomat,
 * Defibrillator, Desinfektionsspender, Besuchszeiten-Tafel.
 */
function addHospitalRoom(group: THREE.Group) {
  const { hx, hz, h } = ROOM;
  const red = 0xd0202a, white = 0xf4f6f8, dark = 0x2a2c30, steel = 0x9aa0a6, teal = 0x7ab8b0, blue = 0x2f6fd0, green = 0x2e9e5b;
  const p: Geo[] = [];
  group.add(canvasPlane(hx * 2 - 0.1, hz * 2 - 0.1, 256, 256, (g) => {
    g.fillStyle = '#c9d2d8'; g.fillRect(0, 0, 256, 256);
    g.strokeStyle = '#b6c0c7'; g.lineWidth = 2; for (let k = 0; k <= 4; k++) { g.beginPath(); g.moveTo(k * 64, 0); g.lineTo(k * 64, 256); g.moveTo(0, k * 64); g.lineTo(256, k * 64); g.stroke(); }
    for (let k = 0; k < 50; k++) { g.fillStyle = k % 2 ? '#d3dbe0' : '#bfc9d0'; g.fillRect((k * 47) % 250, (k * 83) % 250, 4, 2); }
  }, 0, 0.115, 0, { rotX: -Math.PI / 2, repeat: [4, 3] }));
  // Anmeldung: weißer Tresen mit rotem Band, Glasscheibe, Bildschirm, Klingel, Formulare
  p.push(vbox(5.4, 1.05, 0.9, 0, 0.55, CLERK_Z + 1.5, white), vbox(5.4, 0.12, 0.92, 0, 0.8, CLERK_Z + 1.5, red), vbox(5.6, 0.1, 1.1, 0, 1.1, CLERK_Z + 1.5, 0xdddddd));
  p.push(vbox(5.4, 0.8, 0.04, 0, 1.6, CLERK_Z + 1.2, 0x9ac8e8), vbox(5.5, 0.06, 0.06, 0, 2.0, CLERK_Z + 1.2, steel), vbox(5.5, 0.06, 0.06, 0, 1.2, CLERK_Z + 1.2, steel));
  p.push(vbox(0.5, 0.34, 0.04, 1.4, 1.4, CLERK_Z + 0.75, 0x14171c), vbox(0.14, 0.08, 0.14, -1.2, 1.18, CLERK_Z + 1.5, steel), vbox(0.3, 0.03, 0.22, -2.0, 1.17, CLERK_Z + 1.5, 0xf2ecd8));
  group.add(glowBox(0.44, 0.27, 0.01, 0x5a8aa8, 1.4, 1.4, CLERK_Z + 0.78));
  // Wandsockel weiß mit roter Leiste, Decke mit Leuchtbändern
  p.push(vbox(hx * 2 - 0.04, 1.0, 0.06, 0, 0.6, -hz + 0.05, teal), vbox(0.06, 1.0, hz * 2 - 0.04, -hx + 0.05, 0.6, 0, teal), vbox(0.06, 1.0, hz * 2 - 0.04, hx - 0.05, 0.6, 0, teal));
  for (const s of [-1, 1]) p.push(vbox(hx - 1.2, 1.0, 0.06, s * (hx / 2 + 0.6), 0.6, hz - 0.05, teal));
  p.push(vbox(hx * 2 - 0.04, 0.1, 0.08, 0, 1.12, -hz + 0.06, white), vbox(0.08, 0.1, hz * 2 - 0.04, -hx + 0.06, 1.12, 0, white), vbox(0.08, 0.1, hz * 2 - 0.04, hx - 0.06, 1.12, 0, white));
  for (const [x, z] of [[-4.6, -1.6], [4.6, -1.6], [-4.6, 2.4], [4.6, 2.4], [0, 3.8], [0, -3.6]] as const) group.add(glowBox(1.8, 0.05, 0.4, 0xf2f8ff, x, h - 0.1, z));
  // Leitlinien am Boden: rot zur Notaufnahme, blau zum Röntgen, grün zur Station (vom Eingang nach hinten rechts und links)
  for (let k = 0; k < 12; k++) p.push(vbox(0.14, 0.012, 0.4, 0.55, 0.123, 5.1 - k * 0.5, red), vbox(0.14, 0.012, 0.4, 0.85, 0.123, 5.1 - k * 0.5, blue));
  for (let k = 0; k < 6; k++) p.push(vbox(0.4, 0.012, 0.14, 1.2 + k * 0.5, 0.123, 0.0, green));
  // Wartebereich links: zwei Stuhlreihen, Zeitschriftentisch, Pflanze
  for (const z of [1.2, 3.4]) {
    p.push(vbox(2.4, 0.06, 0.45, -5.2, 0.5, z, teal), vbox(2.4, 0.5, 0.06, -5.2, 0.8, z + 0.22, teal), vbox(0.06, 0.4, 0.06, -6.3, 0.28, z, dark), vbox(0.06, 0.4, 0.06, -4.1, 0.28, z, dark), vbox(0.06, 0.4, 0.06, -5.2, 0.28, z, dark));
    for (const x of [-5.6, -4.8]) p.push(vbox(0.03, 0.32, 0.04, x, 0.6, z, steel));
  }
  p.push(vbox(0.5, 0.4, 0.5, -hx + 0.8, 0.3, hz - 0.8, 0x6a4a2a), vbox(0.4, 0.8, 0.4, -hx + 0.8, 0.9, hz - 0.8, 0x2f6a3a));
  // Rechts: zwei Betten mit Vorhang, Monitor und Infusionsständer
  for (const z of [1.1, 3.7]) {
    p.push(vbox(2.0, 0.12, 0.95, 6.2, 0.45, z, 0xe9edf0), vbox(1.6, 0.14, 0.9, 6.0, 0.6, z, 0x5aa0d8), vbox(0.4, 0.1, 0.7, 6.95, 0.68, z, white), vbox(0.06, 0.5, 0.95, 7.2, 0.8, z, 0xc8d0d6), vbox(0.06, 0.4, 0.95, 5.2, 0.7, z, 0xc8d0d6));
    for (const dx of [-0.85, 0.85]) for (const dz of [-0.4, 0.4]) p.push(vbox(0.05, 0.35, 0.05, 6.2 + dx, 0.2, z + dz, steel));
    p.push(vcyl(0.025, 0.025, 1.8, 5.0, 0.12, z + 0.6, steel, 8), vbox(0.4, 0.03, 0.03, 5.0, 1.9, z + 0.6, steel), vbox(0.1, 0.18, 0.08, 4.85, 1.72, z + 0.6, 0xcfe8f4), vbox(0.1, 0.18, 0.08, 5.15, 1.72, z + 0.6, 0xcfe8f4), vcyl(0.22, 0.22, 0.03, 5.0, 0.12, z + 0.6, dark, 12));
    p.push(vbox(0.5, 0.32, 0.3, 7.5, 1.5, z - 0.1, dark), vbox(0.4, 0.22, 0.02, 7.5, 1.5, z + 0.06, 0x14171c));
    group.add(glowBox(0.36, 0.18, 0.01, 0x3aff7a, 7.5, 1.5, z + 0.07));
  }
  p.push(vbox(2.6, 2.0, 0.04, 6.4, 1.5, 2.4, 0xcfe0dc)); // Vorhang zwischen den Betten (Wandstoff, hell)
  p.push(vbox(2.8, 0.05, 0.05, 6.4, 2.52, 2.4, steel));
  // Rückwand links: Medikamentenschrank, Desinfektionsspender; rechts: Röntgenschaukasten
  p.push(vbox(4.2, 2.0, 0.45, -5.5, 1.1, -hz + 0.35, 0xdfe3e6), vbox(4.0, 1.0, 0.04, -5.5, 1.7, -hz + 0.6, 0x9ac8e8), vbox(4.1, 0.04, 0.46, -5.5, 1.2, -hz + 0.35, steel));
  for (let k = 0; k < 8; k++) p.push(vbox(0.3, 0.26, 0.2, -7.0 + k * 0.4, 1.38, -hz + 0.45, k % 2 ? 0xe9d9b0 : 0xbfe0c8), vbox(0.3, 0.26, 0.2, -7.0 + k * 0.4, 1.92, -hz + 0.45, k % 3 ? white : 0xf0c0a0));
  p.push(vbox(0.16, 0.3, 0.12, -3.1, 1.5, -hz + 0.1, white), vbox(0.04, 0.08, 0.08, -3.1, 1.58, -hz + 0.18, blue));
  for (const [x, lit] of [[4.4, 0], [5.8, 1]] as const) { p.push(vbox(1.2, 1.0, 0.08, x, 1.8, -hz + 0.1, 0x2a2e33)); group.add(glowBox(1.05, 0.85, 0.02, lit ? 0xd8f0ff : 0xe8f4ff, x, 1.8, -hz + 0.16)); }
  group.add(canvasPlane(1.0, 0.8, 100, 80, (g) => { g.fillStyle = '#10202c'; g.fillRect(0, 0, 100, 80); g.strokeStyle = '#d8e8f0'; g.lineWidth = 3; g.beginPath(); g.arc(50, 24, 12, 0, 7); g.moveTo(50, 36); g.lineTo(50, 66); for (let k = 0; k < 4; k++) { g.moveTo(50, 40 + k * 7); g.quadraticCurveTo(28, 42 + k * 7, 26, 54 + k * 5); g.moveTo(50, 40 + k * 7); g.quadraticCurveTo(72, 42 + k * 7, 74, 54 + k * 5); } g.stroke(); }, 4.4, 1.8, -hz + 0.19, {}));
  // Automaten links an der Wand, Rollstuhl am Eingang
  p.push(vbox(0.6, 1.8, 0.9, -hx + 0.45, 1.0, -0.5, 0x3a4a60), vbox(0.05, 0.4, 0.5, -hx + 0.76, 1.5, -0.5, 0x101418), vbox(0.06, 0.5, 0.3, -hx + 0.76, 0.9, -0.5, steel));
  group.add(glowBox(0.03, 0.32, 0.42, 0x6fb0e0, -hx + 0.79, 1.5, -0.5));
  p.push(vbox(0.5, 0.08, 0.5, -1.6, 0.5, 4.5, 0x3a3f46), vbox(0.5, 0.5, 0.06, -1.6, 0.78, 4.72, 0x3a3f46), vbox(0.06, 0.36, 0.5, -1.85, 0.62, 4.5, steel), vbox(0.06, 0.36, 0.5, -1.35, 0.62, 4.5, steel));
  for (const dz of [-0.28, 0.28]) p.push(vcyl(0.28, 0.28, 0.04, -1.6, 0.14, 4.5 + dz, dark, 14), vcyl(0.28, 0.28, 0.04, -1.6, 0.14, 4.5 + dz, steel, 14));
  // Defibrillator und Erste-Hilfe-Kasten an der rechten Wand vorn
  p.push(vbox(0.2, 0.34, 0.3, hx - 0.14, 1.7, 4.4, green), vbox(0.04, 0.28, 0.04, hx - 0.26, 1.7, 4.4, white), vbox(0.04, 0.04, 0.12, hx - 0.26, 1.7, 4.4, white));
  group.add(glowBox(0.05, 0.05, 0.05, 0x3aff7a, hx - 0.27, 1.82, 4.54));
  // Wegweiser Fachbereiche (linke Wand), Besuchszeiten und Hygiene-Plakat (rechte Wand), Uhr
  group.add(canvasPlane(3.2, 1.5, 320, 150, (g) => {
    g.fillStyle = '#1f6f78'; g.fillRect(0, 0, 320, 150); g.fillStyle = '#fff'; g.font = '700 22px sans-serif'; g.textAlign = 'left'; g.fillText('WEGWEISER', 14, 30);
    g.font = '600 19px sans-serif';
    [['Notaufnahme', '#ff6a5a'], ['Röntgen · Labor', '#6fb0ff'], ['Station 1 – 3', '#6fe09a'], ['Apotheke · Cafeteria', '#ffe27a']].forEach(([t, c], i) => { g.fillStyle = c; g.fillRect(14, 48 + i * 27, 10, 16); g.fillStyle = '#fff'; g.fillText(t, 36, 62 + i * 27); });
  }, -hx + 0.07, 2.7, 2.3, { rotY: Math.PI / 2 }));
  group.add(canvasPlane(1.3, 1.1, 130, 110, (g) => {
    g.fillStyle = '#f4f8f6'; g.fillRect(0, 0, 130, 110); g.fillStyle = '#d0202a'; g.fillRect(0, 0, 130, 26); g.fillStyle = '#fff'; g.font = '700 15px sans-serif'; g.textAlign = 'center'; g.fillText('BESUCHSZEITEN', 65, 19);
    g.fillStyle = '#2a2c30'; g.font = '600 13px sans-serif'; ['Mo – Fr  14 – 19 Uhr', 'Sa, So  10 – 19 Uhr', 'Notaufnahme 24 h'].forEach((t, i) => g.fillText(t, 65, 50 + i * 22, 120));
  }, hx - 0.07, 2.4, -1.2, { rotY: -Math.PI / 2 }));
  p.push(vbox(1.8, 0.015, 1.0, 0, 0.127, 5.0, 0x2a2c30), vbox(0.5, 0.4, 0.5, hx - 0.9, 0.3, hz - 1.2, 0x6a4a2a), vbox(0.4, 0.8, 0.4, hx - 0.9, 0.9, hz - 1.2, 0x2f6a3a), vcyl(0.1, 0.1, 0.04, 3.2, h - 0.04, 1.0, white, 12));
  group.add(new THREE.Mesh(merge(p), vcMat));
}

/**
 * Zusatzdetails für Läden (ohne Kollision: Vorderwand, Decke und flach am Boden): Hinweisschilder und Preistafeln neben der Tür,
 * Feuerlöscher, Überwachungskamera, Rauchmelder, dazu je Art Deckenlampen, Leuchtreklame und Bodenmarken.
 */
function addShopExtras(group: THREE.Group, kind: ShopKind) {
  const { hx, hz, h } = ROOM;
  const dark = 0x2a2c30, steel = 0x9aa0a6, white = 0xf4f6f8, red = 0xc8281c;
  const p: Geo[] = [];
  const fz = hz - 0.07; // Vorderwand (Blick nach innen)
  const board = (w: number, hh: number, x: number, y: number, title: string, lines: string[], head: string, bg = '#f4f1e6', ink = '#2a2c30') =>
    group.add(canvasPlane(w, hh, 200, Math.round(200 * hh / w), (g) => {
      g.fillStyle = bg; g.fillRect(0, 0, 200, 400); g.fillStyle = head; g.fillRect(0, 0, 200, 30);
      g.fillStyle = '#fff'; g.font = '700 17px sans-serif'; g.textAlign = 'center'; g.fillText(title, 100, 21, 190);
      g.fillStyle = ink; g.font = '600 14px sans-serif'; lines.forEach((t, i) => g.fillText(t, 100, 54 + i * 22, 188));
    }, x, y, fz, { rotY: Math.PI }));
  // Gemeinsam: Öffnungszeiten, Feuerlöscher, Kamera, Rauchmelder
  board(0.9, 0.7, 2.6, 2.0, 'ÖFFNUNGSZEITEN', ['Mo – Sa  08 – 20 Uhr', 'So  geschlossen'], '#2a4a6a');
  p.push(vcyl(0.09, 0.09, 0.45, -2.6, 0.9, fz - 0.1, red, 10), vbox(0.1, 0.1, 0.1, -2.6, 1.4, fz - 0.1, dark), vbox(0.3, 0.5, 0.03, -2.6, 1.15, fz + 0.02, white), vbox(0.2, 0.2, 0.02, -2.6, 1.6, fz + 0.02, red));
  p.push(vcyl(0.16, 0.2, 0.14, hx - 0.7, h - 0.3, hz - 0.7, dark, 12), vcyl(0.05, 0.05, 0.1, hx - 0.7, h - 0.36, hz - 0.7, 0x111418, 8), vcyl(0.1, 0.1, 0.04, -hx + 1.0, h - 0.04, 1.0, white, 12));
  group.add(glowBox(0.05, 0.05, 0.05, 0xff2a1a, hx - 0.7, h - 0.2, hz - 0.84));
  if (kind === 'kiosk') {
    board(1.0, 1.0, -4.4, 2.1, 'LOTTO · RUBBELLOSE', ['Heute: 12 Mio. Jackpot', 'Rubbellose ab 2 $', 'Spielen ab 18 Jahren', 'Spielsucht kann süchtig machen'], '#c8281c');
    board(1.0, 0.8, 4.6, 2.1, 'PREPAID · TICKETS', ['Handy-Guthaben 10/20/50', 'Busfahrkarten', 'Briefmarken'], '#2f6fd0');
    group.add(canvasPlane(1.4, 0.4, 140, 40, (g) => { g.fillStyle = '#e07b1a'; g.fillRect(0, 0, 140, 40); g.fillStyle = '#fff'; g.font = '700 22px sans-serif'; g.textAlign = 'center'; g.fillText('KASSE', 70, 29); }, 3.1, 3.0, -ROOM.hz + 0.07, { rotY: 0 })); // an der Wand neben dem Ladenschild: davor hängend verdeckte sie es
  } else if (kind === 'food') {
    board(1.0, 1.0, -4.4, 2.1, 'FRÜHSTÜCK', ['Kaffee + Croissant $4', 'Rührei-Brötchen $5', 'Saft frisch $3', 'bis 11 Uhr'], '#c8321f');
    group.add(canvasPlane(1.1, 0.5, 110, 50, (g) => { g.fillStyle = '#10141a'; g.fillRect(0, 0, 110, 50); g.strokeStyle = '#ff3a6a'; g.lineWidth = 4; g.strokeRect(6, 6, 98, 38); g.fillStyle = '#ff5a8a'; g.font = '700 28px sans-serif'; g.textAlign = 'center'; g.fillText('OPEN', 55, 36); }, 4.6, 2.3, fz, { rotY: Math.PI }));
    group.add(glowBox(1.0, 0.03, 0.03, 0xff3a6a, 4.6, 2.03, fz - 0.03));
    for (const x of [-5.8, -3.0, 3.0, 5.8]) { p.push(vcyl(0.02, 0.02, 0.7, x, h - 0.7, 1.7, dark, 6), vcyl(0.07, 0.3, 0.25, x, h - 0.95, 1.7, red, 12)); group.add(glowBox(0.16, 0.04, 0.16, 0xffe7b0, x, h - 0.96, 1.7)); } // Hängelampen
    group.add(canvasPlane(1.35, 0.375, 180, 50, (g) => { g.fillStyle = '#c8321f'; g.fillRect(0, 0, 180, 50); g.fillStyle = '#ffe9b8'; g.font = '700 20px sans-serif'; g.textAlign = 'center'; g.fillText('HIER BESTELLEN', 90, 32); }, 2.98, 3.0, -ROOM.hz + 0.07, { rotY: 0 }));
    // Burger-Bude vertieft: Bestellnummern-Anzeige, zwei Bestellterminals, Tablett- und Mülltrennstation, Jukebox, Burger-Poster, Spender auf dem Tresen
    group.add(canvasPlane(1.5, 0.5, 150, 50, (g) => { g.fillStyle = '#0a0c10'; g.fillRect(0, 0, 150, 50); g.fillStyle = '#ff4a2a'; g.font = '700 30px monospace'; g.textAlign = 'center'; g.fillText('NR. 47', 75, 36); }, -2.6, 3.15, CLERK_Z + 1.0, { rotY: 0 }));
    for (const x of [-3.4, 3.4]) { p.push(vbox(0.5, 1.45, 0.4, x, 0.85, -0.6, 0xe8e2d0), vbox(0.42, 0.5, 0.04, x, 1.4, -0.38, 0x14171c), vbox(0.5, 0.08, 0.44, x, 1.62, -0.6, red)); group.add(glowBox(0.36, 0.4, 0.01, 0xffb347, x, 1.4, -0.36)); }
    p.push(vbox(0.8, 1.1, 0.7, -hx + 0.5, 0.65, 4.7, 0x6a7077), vbox(0.82, 0.05, 0.72, -hx + 0.5, 1.2, 4.7, dark));
    for (const k of [-1, 0, 1]) p.push(vbox(0.04, 0.22, 0.2, -hx + 0.88, 0.95, 4.7 + k * 0.22, k === 0 ? 0x2f8a4a : k < 0 ? 0x2f6fd0 : 0xf2c200));
    p.push(vbox(0.8, 1.5, 0.5, hx - 0.5, 0.85, 5.0, red), vbox(0.7, 0.3, 0.52, hx - 0.5, 1.7, 5.0, 0xc9ced3), vcyl(0.3, 0.3, 0.05, hx - 0.5, 1.82, 5.0, 0xc9ced3, 14), vbox(0.6, 0.5, 0.04, hx - 0.78, 1.1, 5.0, 0x14171c));
    group.add(glowBox(0.5, 0.4, 0.01, 0xff3a8a, hx - 0.8, 1.1, 5.0)); group.add(glowBox(0.03, 0.12, 0.5, 0xffe27a, hx - 0.24, 1.72, 5.0));
    for (const [z, k] of [[0.4, 0], [3.0, 1]] as const) for (const sx of [-1, 1]) group.add(canvasPlane(1.0, 0.8, 100, 80, (g) => { g.fillStyle = '#2a1a10'; g.fillRect(0, 0, 100, 80); for (const [y, c, hh] of [[14, '#e8b068', 12], [28, '#4fa03a', 7], [37, '#5a2e1a', 10], [49, '#f2c200', 5], [56, '#e8b068', 14]] as const) { g.fillStyle = c; g.fillRect(14 + k * 4, y + 4, 72 - k * 8, hh); } g.fillStyle = '#fff'; g.font = '700 11px sans-serif'; g.textAlign = 'center'; g.fillText(k ? 'DOPPELT GUT' : 'SAFTIG', 50, 76); }, sx * (hx - 0.07), 2.4, z, { rotY: -sx * Math.PI / 2 }));
    for (const x of [-2.4, -1.6]) p.push(vcyl(0.05, 0.05, 0.2, x, 1.15, CLERK_Z + 1.5, 0xc8321f, 8), vcyl(0.045, 0.045, 0.2, x + 0.18, 1.15, CLERK_Z + 1.5, 0xf2c200, 8));
    p.push(vbox(0.22, 0.14, 0.14, 1.2, 1.17, CLERK_Z + 1.5, 0xe8e2d0), vbox(0.4, 0.03, 0.3, 2.3, 1.16, CLERK_Z + 1.5, 0x9a6a3a), vbox(0.4, 0.03, 0.3, 2.3, 1.19, CLERK_Z + 1.5, 0x9a6a3a));
  } else if (kind === 'gun') {
    board(1.0, 1.0, -4.4, 2.1, 'ALTERSNACHWEIS', ['Waffenschein vorlegen', 'Verkauf ab 21 Jahren', 'Keine Rückgabe', 'Munition nur gegen Ausweis'], '#7a1f1a');
    board(1.0, 0.8, 4.6, 2.1, 'VIDEOÜBERWACHUNG', ['Dieser Laden wird', 'rund um die Uhr', 'überwacht'], '#2a2c30');
    for (const x of [-6.5, -2.2, 2.2, 6.5]) p.push(vbox(0.3, 0.26, hz * 2 - 1.0, x, h - 0.18, 0, 0x4a4f55)); // Stahlträger längs
    group.add(glowBox(0.2, 0.14, 0.2, 0xff2a1a, -hx + 0.6, h - 0.3, -hz + 0.6)); group.add(glowBox(0.2, 0.14, 0.2, 0xff2a1a, hx - 0.6, h - 0.3, -hz + 0.6));
    group.add(canvasPlane(0.9, 1.1, 90, 110, (g) => { g.fillStyle = '#f2ecd8'; g.fillRect(0, 0, 90, 110); g.strokeStyle = '#2a2c30'; g.lineWidth = 3; for (const r of [14, 26, 38]) { g.beginPath(); g.arc(45, 55, r, 0, 7); g.stroke(); } g.fillStyle = '#c8281c'; g.beginPath(); g.arc(45, 55, 6, 0, 7); g.fill(); g.fillStyle = '#2a2c30'; g.beginPath(); g.arc(58, 44, 3, 0, 7); g.fill(); }, -hx + 0.07, 2.0, 3.8, { rotY: Math.PI / 2 }));
    // Waffenladen vertieft: Panzerglas-Schaukasten, zwei Schutzwesten-Büsten, Messervitrine, Fingerabdruckleser, Sicherheitshinweis
    p.push(vbox(1.8, 0.85, 0.7, -3.6, 0.5, 1.8, 0x23262b), vbox(1.9, 0.05, 0.8, -3.6, 0.95, 1.8, 0x15171a));
    group.add(glassBox(1.76, 0.3, 0.66, -3.6, 1.12, 1.8, 0x9fd0e0, 0.25));
    for (let k = 0; k < 4; k++) p.push(vbox(0.34, 0.07, 0.12, -4.2 + k * 0.4, 1.0, 1.8, k % 2 ? 0x222222 : 0x8a2b2b), vbox(0.1, 0.12, 0.1, -4.26 + k * 0.4, 0.97, 1.8, 0x3a3a3a));
    for (const [x, z] of [[6.4, 4.5], [5.2, 4.8]] as const) p.push(vbox(0.5, 0.06, 0.5, x, 0.14, z, 0x2a2c30), vcyl(0.04, 0.04, 0.9, x, 0.14, z, steel, 8), vbox(0.46, 0.7, 0.28, x, 1.0, z, 0x4b5d3a), vbox(0.34, 0.4, 0.04, x, 1.1, z + 0.16, 0x2a2e33), vbox(0.2, 0.06, 0.18, x, 1.72, z, 0x4b5d3a), vbox(0.3, 0.12, 0.28, x - 0.34, 1.3, z, 0x4b5d3a), vbox(0.3, 0.12, 0.28, x + 0.34, 1.3, z, 0x4b5d3a));
    p.push(vbox(0.12, 0.9, 1.4, -hx + 0.1, 1.7, -4.3, 0x1a1c1f));
    group.add(glassBox(0.06, 0.8, 1.3, -hx + 0.17, 1.7, -4.3, 0x9fd0e0, 0.25));
    for (let k = 0; k < 4; k++) p.push(vbox(0.03, 0.12, 0.34 + (k % 2) * 0.1, -hx + 0.16, 1.45 + k * 0.2, -4.3, 0xc8ccd2), vbox(0.03, 0.12, 0.14, -hx + 0.16, 1.45 + k * 0.2, -3.9 - (k % 2) * 0.05, 0x3a2a1a));
    p.push(vbox(0.2, 0.22, 0.16, 2.2, 1.2, CLERK_Z + 1.5, dark), vbox(0.12, 0.02, 0.1, 2.2, 1.32, CLERK_Z + 1.46, 0x3aff7a));
    group.add(glowBox(0.1, 0.1, 0.01, 0x3aff7a, 2.2, 1.28, CLERK_Z + 1.4));
  } else if (kind === 'garage') {
    board(1.0, 1.0, -4.4, 2.1, 'PREISE', ['Ölwechsel ab $49', 'Reifenwechsel $39', 'Bremsen prüfen $29', 'Inspektion $149'], '#1f5fbf');
    board(1.0, 0.8, 4.6, 2.1, 'SICHERHEIT', ['Schutzbrille tragen', 'Kein Zutritt im', 'Arbeitsbereich'], '#e0a21f', '#f4f1e6', '#2a2c30');
    for (const x of [-5.0, -1.7, 1.7, 5.0]) { p.push(vbox(0.1, 0.06, 1.6, x, h - 0.1, 2.0, dark)); group.add(glowBox(0.06, 0.04, 1.5, 0xf2f8ff, x, h - 0.16, 2.0)); } // Neonröhren
    p.push(vcyl(0.3, 0.3, 0.14, hx - 1.6, h - 0.34, -1.0, 0x2f6fd0, 14), vcyl(0.12, 0.12, 0.04, hx - 1.6, h - 0.38, -1.0, dark, 10), vbox(0.02, 0.6, 0.02, hx - 1.6, h - 0.95, -1.0, 0x1a1a1a)); // Schlauchaufroller
    for (const [x, z] of [[-4.0, -4.6], [2.6, -4.7], [-1.0, 2.4]] as const) group.add(canvasPlane(1.1, 0.7, 64, 40, (g) => { g.fillStyle = '#1a1c1f'; g.beginPath(); g.ellipse(32, 20, 28, 14, 0.3, 0, 7); g.fill(); g.fillStyle = '#2a2c30'; g.beginPath(); g.ellipse(24, 16, 12, 6, 0.2, 0, 7); g.fill(); }, x, 0.125, z, { rotX: -Math.PI / 2 })); // Ölflecken
    // Werkstatt vertieft: Reifenmontier- und Wuchtmaschine, Kompressor, Diagnosewagen, Ersatzteilregal, Wartebereich, Abgasschlauch
    p.push(vbox(1.0, 0.9, 1.0, -3.2, 0.55, 3.4, 0x2a2d31), vbox(0.2, 1.3, 0.2, -3.5, 1.5, 3.4, 0x6a7077), vbox(0.8, 0.12, 0.12, -3.1, 2.2, 3.4, 0x6a7077), vcyl(0.34, 0.34, 0.2, -3.2, 1.02, 3.4, 0x1b1b1d, 16), vcyl(0.18, 0.18, 0.22, -3.2, 1.02, 3.4, 0x8a8f95, 12));
    p.push(vbox(1.0, 0.8, 0.9, -3.2, 0.5, 1.2, 0xc8321f), vbox(0.5, 0.5, 0.12, -3.2, 1.35, 0.9, 0x14171c), vcyl(0.3, 0.3, 0.08, -3.2, 0.95, 1.3, 0x1b1b1d, 16), vbox(0.02, 0.4, 0.02, -3.2, 1.0, 1.3, 0xc8ccd2));
    group.add(glowBox(0.4, 0.3, 0.01, 0x6fe0a0, -3.2, 1.35, 0.97));
    p.push(vcyl(0.42, 0.42, 1.1, -hx + 1.3, 0.12, 4.6, 0x1f5fbf, 14), vcyl(0.12, 0.12, 0.3, -hx + 1.3, 1.22, 4.6, 0x2a2d31, 10), vbox(0.5, 0.3, 0.5, -hx + 1.3, 1.5, 4.6, 0xc8321f), vcyl(0.06, 0.06, 0.3, -hx + 0.9, 0.12, 4.0, 0x8a9096, 8));
    p.push(vbox(0.6, 1.0, 0.5, -1.2, 0.6, 3.0, 0x2f6fd0), vbox(0.5, 0.35, 0.05, -1.2, 1.35, 2.82, 0x14171c), vbox(0.05, 0.4, 0.05, -1.45, 1.2, 2.9, steel), vbox(0.62, 0.05, 0.52, -1.2, 1.12, 3.0, 0xc9ced3));
    group.add(glowBox(0.4, 0.28, 0.01, 0x6fb0e0, -1.2, 1.35, 2.79));
    p.push(vbox(4.0, 2.0, 0.4, 4.6, 1.1, -hz + 0.35, 0x3b3f46));
    for (const y of [0.55, 1.15, 1.75]) p.push(vbox(3.9, 0.05, 0.38, 4.6, y, -hz + 0.35, steel));
    for (let r = 0; r < 3; r++) for (let k = 0; k < 7; k++) { const c = [0x1f5fbf, 0xf2c200, 0xc8321f, 0xe8e8e4][(k + r) % 4]; p.push(k % 2 ? vcyl(0.12, 0.12, 0.3, 2.9 + k * 0.5, 0.58 + r * 0.6, -hz + 0.35, c, 8) : vbox(0.3, 0.26, 0.28, 2.9 + k * 0.5, 0.71 + r * 0.6, -hz + 0.35, c)); }
    p.push(vbox(0.9, 0.06, 0.5, -4.6, 0.55, 4.9, 0x8a6a48), vbox(0.06, 0.45, 0.06, -4.9, 0.3, 4.9, dark), vbox(0.06, 0.45, 0.06, -4.3, 0.3, 4.9, dark), vbox(0.35, 0.35, 0.3, -4.8, 0.78, 4.9, dark), vcyl(0.05, 0.04, 0.1, -4.4, 0.62, 4.9, white, 8));
    for (const x of [-5.4, -3.8]) p.push(vbox(0.4, 0.06, 0.4, x, 0.5, 4.9, 0x1f5fbf), vbox(0.4, 0.4, 0.05, x, 0.75, 5.12, 0x1f5fbf));
    p.push(vcyl(0.07, 0.07, 1.3, 2.4, h - 1.3, 0.9, 0x2a2d31, 8), vcyl(0.1, 0.1, 0.06, 2.4, h - 0.06, 0.9, steel, 8));
  } else if (kind === 'dealer') {
    board(1.0, 1.0, -4.4, 2.1, 'FINANZIERUNG', ['ab 0,9 % effektiv', 'Inzahlungnahme', 'Probefahrt sofort', '5 Jahre Garantie'], '#20b2aa');
    board(1.0, 0.8, 4.6, 2.1, 'NEU · GEBRAUCHT', ['Sportwagen · Limousinen', 'Lieferwagen · Taxis', 'Wir kaufen Ihr Auto!'], '#c9302c');
    for (const x of [-5.6, -2.8, 2.8, 5.6]) { p.push(vcyl(0.07, 0.07, 0.06, x, h - 0.08, 1.2, dark, 8), vbox(0.05, 0.3, 0.05, x, h - 0.4, 1.2, steel)); group.add(glowBox(0.22, 0.05, 0.22, 0xfff6e0, x, h - 0.58, 1.2)); }
    group.add(canvasPlane(5.0, 0.6, 20, 20, (g) => { g.fillStyle = '#3a3f47'; g.fillRect(0, 0, 20, 20); }, 0, 0.125, 1.9, { rotX: -Math.PI / 2 })); // Läufer zum Ausstellungsbereich
    // Autohaus vertieft: Preisständer an jedem Fahrzeug, Konfigurator-Säule, Prospektständer, Schlüsselkasten, Felgenwand
    for (const [z, hi] of [[-3.9, 0], [-1.3, 1], [1.3, 0], [3.9, 1]] as const) for (const sx of [-1, 1]) { p.push(vbox(0.08, 0.9, 0.55, sx * 1.95, 0.55, z, 0x2a2c30), vbox(0.1, 0.05, 0.6, sx * 1.95, 1.02, z, 0xc9302c)); group.add(glowBox(0.02, 0.28, 0.4, hi ? 0xffe27a : 0xfff6e0, sx * 1.9, 0.8, z)); }
    p.push(vbox(0.5, 1.5, 0.4, -1.7, 0.85, 4.9, 0x2a2c30), vbox(0.42, 0.5, 0.04, -1.7, 1.45, 4.7, 0x14171c), vbox(0.5, 0.08, 0.44, -1.7, 1.62, 4.9, 0x20b2aa));
    group.add(glowBox(0.36, 0.4, 0.01, 0x6fe0e0, -1.7, 1.45, 4.68));
    p.push(vbox(0.5, 1.4, 0.3, 1.7, 0.8, 4.9, 0xc9ced3));
    for (let r = 0; r < 4; r++) for (const dx of [-0.12, 0.12]) p.push(vbox(0.2, 0.18, 0.04, 1.7 + dx, 0.5 + r * 0.28, 4.72, (r + (dx > 0 ? 1 : 0)) % 3 ? 0xc9302c : 0x2f80c8));
    p.push(vbox(1.8, 1.0, 0.06, -3.6, 1.9, -hz + 0.06, 0x2a2c30));
    for (let r = 0; r < 3; r++) for (let k = 0; k < 8; k++) p.push(vbox(0.06, 0.1, 0.04, -4.3 + k * 0.2, 1.55 + r * 0.3, -hz + 0.1, k % 3 ? 0xc8ccd2 : 0xc9a227));
    group.add(canvasPlane(1.6, 1.6, 120, 120, (g) => { g.fillStyle = '#1a1c1f'; g.fillRect(0, 0, 120, 120); for (const [x, y] of [[32, 32], [88, 32], [32, 88], [88, 88]] as const) { g.fillStyle = '#c8ccd2'; g.beginPath(); g.arc(x, y, 22, 0, 7); g.fill(); g.fillStyle = '#3a3f47'; g.beginPath(); g.arc(x, y, 8, 0, 7); g.fill(); g.strokeStyle = '#8a8f95'; g.lineWidth = 3; for (let a = 0; a < 5; a++) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a * 1.257) * 20, y + Math.sin(a * 1.257) * 20); g.stroke(); } } }, 5.6, 2.3, -hz + 0.07, {}));
  } else if (kind === 'bank') {
    board(1.0, 1.0, -4.4, 2.1, 'ZINSEN & KONDITIONEN', ['Tagesgeld 2,1 %', 'Sparbuch 0,8 %', 'Kredit ab 4,9 %', 'Konto kostenlos'], '#2e9e5b');
    board(1.0, 0.8, 4.6, 2.1, 'KONTO ERÖFFNEN', ['Ausweis mitbringen', 'Beratung am Tisch', 'Fragen? Fragen Sie uns'], '#1f4e8c');
    group.add(canvasPlane(hx * 2 - 0.4, hz * 2 - 0.4, 256, 256, (g) => { for (let a = 0; a < 8; a++) for (let b = 0; b < 8; b++) { g.fillStyle = (a + b) % 2 ? '#a8b5a4' : '#8fa08c'; g.fillRect(a * 32, b * 32, 32, 32); } }, 0, 0.116, 0, { rotX: -Math.PI / 2 })); // Marmorboden
    for (const x of [-3.2, 3.2]) { p.push(vcyl(0.03, 0.03, 0.5, x, h - 0.5, -1.0, dark, 6), vcyl(0.3, 0.3, 0.05, x, h - 0.55, -1.0, 0xc9a227, 16)); group.add(glowBox(0.4, 0.04, 0.4, 0xfff6e0, x, h - 0.6, -1.0)); }
    group.add(canvasPlane(1.2, 0.7, 60, 36, (g) => { g.fillStyle = '#10141a'; g.fillRect(0, 0, 60, 36); g.fillStyle = '#3aff7a'; g.font = '700 22px monospace'; g.textAlign = 'center'; g.fillText('24 h', 30, 26); }, 7.9, 2.4, -3.9, { rotY: -Math.PI / 2 }));
  } else if (kind === 'jewelry') {
    board(1.0, 1.0, -4.4, 2.1, 'ZERTIFIKATE', ['Alle Steine geprüft', 'Gold 585 / 750', 'Gravur kostenlos', 'Trauringe auf Wunsch'], '#8a6a1a');
    board(1.0, 0.8, 4.6, 2.1, 'ANKAUF', ['Gold · Silber · Uhren', 'Faire Schätzung', 'Bargeld sofort'], '#2a1a14');
  } else if (kind === 'realtor') {
    board(1.0, 1.0, -4.4, 2.1, 'ANGEBOTE', ['Loft · 2 Zi · $ 280.000', 'Penthouse · 4 Zi', 'Villa mit Garten', 'Besichtigung täglich'], '#e8c64a', '#f4f1e6', '#2a2c30');
    board(1.0, 0.8, 4.6, 2.1, 'ENERGIEAUSWEIS', ['Klasse A bis C', 'Alle Daten im Exposé'], '#2e9e5b');
  }
  group.add(new THREE.Mesh(merge(p.filter(Boolean)), vcMat));
}

/**
 * Flughafen-Terminal: Abfertigung mit Schalter und zwei Check-in-Tresen mit Gepäckband, Abflug- und Ankunftstafel, Sicherheitskontrolle
 * (Röntgenband, Metalldetektor, Wannen), Duty-Free-Regal, Wartereihen am Gate, Panoramafenster, Gepäckwagen, Infosäule.
 */
function addTerminalHall(group: THREE.Group) {
  const { hx, hz, h } = ROOM;
  const blue = 0x1f5fbf, dark = 0x2a2c30, steel = 0x9aa0a6, white = 0xf4f6f8, yel = 0xf2c200, red = 0xc8281c;
  const p: Geo[] = [];
  group.add(canvasPlane(hx * 2 - 0.1, hz * 2 - 0.1, 256, 256, (g) => {
    g.fillStyle = '#c9c6bd'; g.fillRect(0, 0, 256, 256);
    for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) { g.fillStyle = (a + b) % 2 ? '#d6d3ca' : '#bdbab0'; g.fillRect(a * 64, b * 64, 64, 64); }
    g.strokeStyle = '#a7a499'; g.lineWidth = 2; for (let k = 0; k <= 4; k++) { g.beginPath(); g.moveTo(k * 64, 0); g.lineTo(k * 64, 256); g.moveTo(0, k * 64); g.lineTo(256, k * 64); g.stroke(); }
  }, 0, 0.115, 0, { rotX: -Math.PI / 2, repeat: [3, 2] }));
  // Hauptschalter: blau mit weißer Platte, Waage, Bildschirm, Boardingkarten-Drucker
  p.push(vbox(5.4, 1.05, 0.9, 0, 0.55, CLERK_Z + 1.5, blue), vbox(5.6, 0.1, 1.1, 0, 1.1, CLERK_Z + 1.5, white), vbox(5.4, 0.1, 0.03, 0, 0.78, CLERK_Z + 1.96, yel));
  p.push(vbox(0.5, 0.34, 0.04, 1.4, 1.4, CLERK_Z + 0.75, 0x14171c), vbox(0.4, 0.12, 0.26, -1.6, 1.17, CLERK_Z + 1.5, dark), vbox(0.6, 0.05, 0.5, -0.4, 1.15, CLERK_Z + 1.5, steel), vbox(0.25, 0.1, 0.18, 2.1, 1.17, CLERK_Z + 1.5, dark));
  group.add(glowBox(0.44, 0.27, 0.01, 0x5a8aa8, 1.4, 1.4, CLERK_Z + 0.78));
  // Wandsockel, Decke, Leuchten
  p.push(vbox(hx * 2 - 0.04, 1.0, 0.06, 0, 0.6, -hz + 0.05, 0x7a8088), vbox(0.06, 1.0, hz * 2 - 0.04, -hx + 0.05, 0.6, 0, 0x7a8088), vbox(0.06, 1.0, hz * 2 - 0.04, hx - 0.05, 0.6, 0, 0x7a8088));
  for (const s of [-1, 1]) p.push(vbox(hx - 1.2, 1.0, 0.06, s * (hx / 2 + 0.6), 0.6, hz - 0.05, 0x7a8088));
  for (const z of [-3.4, 0.4, 3.8]) p.push(vbox(hx * 2 - 0.1, 0.2, 0.3, 0, h - 0.12, z, 0x8a9096));
  for (const [x, z] of [[-4.6, -1.6], [4.6, -1.6], [-4.6, 2.2], [4.6, 2.2], [0, 3.8], [0, -3.6]] as const) group.add(glowBox(1.8, 0.05, 0.4, 0xf2f8ff, x, h - 0.26, z));
  // Zwei Check-in-Tresen mit Gepäckband, Bildschirmen und Hängeschild (A links, B rechts)
  for (const [sx, name] of [[-1, 'A'], [1, 'B']] as const) {
    const x = sx * 5.8, z = -4.3;
    p.push(vbox(2.4, 1.0, 0.8, x, 0.55, z, 0xe8ecef), vbox(2.5, 0.06, 0.9, x, 1.08, z, blue), vbox(1.6, 0.25, 0.6, x, 0.3, z + 0.9, dark), vbox(1.6, 0.04, 0.5, x, 0.45, z + 0.9, steel));
    p.push(vbox(0.4, 0.3, 0.04, x - 0.6, 1.4, z - 0.2, 0x14171c), vbox(0.4, 0.3, 0.04, x + 0.6, 1.4, z - 0.2, 0x14171c));
    group.add(glowBox(0.34, 0.24, 0.01, 0x5a8aa8, x - 0.6, 1.4, z - 0.17), glowBox(0.34, 0.24, 0.01, 0x5a8aa8, x + 0.6, 1.4, z - 0.17));
    p.push(vbox(0.04, 0.7, 0.04, x - 0.9, h - 0.45, z + 0.5, dark), vbox(0.04, 0.7, 0.04, x + 0.9, h - 0.45, z + 0.5, dark));
    group.add(canvasPlane(1.9, 0.5, 190, 50, (g) => { g.fillStyle = '#1f5fbf'; g.fillRect(0, 0, 190, 50); g.fillStyle = '#fff'; g.font = '700 26px sans-serif'; g.textAlign = 'center'; g.fillText('CHECK-IN ' + name, 95, 35); }, x, h - 0.6, z + 0.5, { rotY: 0 }));
  }
  // Abflug- und Ankunftstafel (hoch an den Seitenwänden)
  const tafel = (title: string, rows: string[][], x: number, rot: number) => group.add(canvasPlane(4.4, 1.5, 440, 150, (g) => {
    g.fillStyle = '#0c1830'; g.fillRect(0, 0, 440, 150); g.fillStyle = '#ffd23a'; g.font = '700 18px monospace'; g.textAlign = 'left'; g.fillText(title, 14, 22);
    g.fillStyle = '#e8edf2'; g.font = '600 17px monospace'; rows.forEach((r, i) => { g.fillText(r[0], 14, 50 + i * 24); g.fillText(r[1], 90, 50 + i * 24); g.fillText(r[2], 330, 50 + i * 24); g.fillStyle = r[3] === 'pünktlich' ? '#6fe09a' : '#ffb347'; g.font = '600 12px monospace'; g.fillText(r[3], 370, 50 + i * 24); g.font = '600 17px monospace'; g.fillStyle = '#e8edf2'; });
  }, x, 3.25, -1.2, { rotY: rot }));
  tafel('ABFLUG', [['07:10', 'Hafenstadt', 'G1', 'pünktlich'], ['07:45', 'Inselhorn', 'G2', 'pünktlich'], ['08:20', 'Nordwacht', 'G1', 'verspätet'], ['09:05', 'Hauptstadt', 'G3', 'pünktlich']], hx - 0.07, -Math.PI / 2);
  tafel('ANKUNFT', [['06:55', 'Hafenstadt', 'B1', 'pünktlich'], ['07:30', 'Südküste', 'B2', 'verspätet'], ['08:00', 'Inselhorn', 'B1', 'pünktlich'], ['08:40', 'Nordwacht', 'B2', 'pünktlich']], -hx + 0.07, Math.PI / 2);
  // Sicherheitskontrolle vorn rechts: Röntgenband mit Tunnel, Wannen, Metalldetektor-Rahmen, Absperrband
  p.push(vbox(1.0, 0.85, 3.0, 6.4, 0.5, 2.9, 0x3a3f46), vbox(0.9, 0.04, 3.0, 6.4, 0.94, 2.9, 0x1a1a1c), vbox(1.0, 0.95, 1.0, 6.4, 1.45, 2.3, 0x4a5058), vbox(0.7, 0.65, 0.06, 6.4, 1.4, 1.78, 0x14171c));
  for (let k = 0; k < 3; k++) p.push(vbox(0.55, 0.08, 0.4, 6.4, 1.0 + k * 0.08, 3.9, 0x8a9096));
  for (const dx of [-0.55, 0.55]) p.push(vbox(0.1, 2.1, 0.1, 5.4 + dx, 1.15, 4.9, 0x9aa0a6)); p.push(vbox(1.2, 0.12, 0.14, 5.4, 2.2, 4.9, 0x9aa0a6));
  group.add(glowBox(0.5, 0.06, 0.02, 0x3aff7a, 5.4, 2.2, 4.82));
  for (const [x, z] of [[4.4, 1.5], [4.4, 3.2], [4.4, 4.9]] as const) p.push(vcyl(0.04, 0.04, 0.95, x, 0.12, z, steel, 8), vbox(0.1, 0.1, 0.1, x, 1.07, z, red));
  for (const z of [2.35, 4.05]) p.push(vbox(0.02, 0.06, 1.7, 4.4, 0.95, z, red));
  group.add(canvasPlane(1.3, 0.45, 130, 45, (g) => { g.fillStyle = '#ffd23a'; g.fillRect(0, 0, 130, 45); g.fillStyle = '#1a1a1c'; g.font = '700 22px sans-serif'; g.textAlign = 'center'; g.fillText('SICHERHEIT', 65, 31); }, 5.4, 3.3, 4.9, { rotY: 0 }));
  // Duty-Free-Regal an der linken Wand mit Flaschen und Parfümschachteln, Beleuchtung
  p.push(vbox(0.6, 2.1, 2.2, -hx + 0.4, 1.15, -0.2, 0x3a3f46));
  for (const y of [0.5, 1.0, 1.5, 2.0]) { p.push(vbox(0.55, 0.04, 2.1, -hx + 0.42, y, -0.2, steel)); for (let k = 0; k < 6; k++) p.push(y < 1.2 ? vcyl(0.08, 0.06, 0.32, -hx + 0.5, y + 0.04, -1.0 + k * 0.36, [0x2a6a4a, 0x7a2a2a, 0xc9a227][k % 3], 8) : vbox(0.2, 0.24, 0.22, -hx + 0.5, y + 0.04, -1.0 + k * 0.36, [0xe8d8c0, 0xd8a0b0, 0xa0c0d8][k % 3])); }
  group.add(glowBox(0.04, 2.0, 2.1, 0xfff0d8, -hx + 0.1, 1.2, -0.2));
  group.add(canvasPlane(1.8, 0.45, 180, 45, (g) => { g.fillStyle = '#1a1a1c'; g.fillRect(0, 0, 180, 45); g.fillStyle = '#e8c64a'; g.font = '700 24px serif'; g.textAlign = 'center'; g.fillText('DUTY FREE', 90, 32); }, -hx + 0.07, 2.25, -0.2, { rotY: Math.PI / 2 }));
  // Wartereihen am Gate (drei Reihen, vorn links) und Infosäule, Gepäckwagen am Eingang
  for (const z of [1.6, 2.8, 4.0]) { p.push(vbox(2.4, 0.07, 0.42, -5.5, 0.5, z, 0x3a4a5a), vbox(2.4, 0.5, 0.06, -5.5, 0.78, z + 0.2, 0x3a4a5a), vbox(0.06, 0.4, 0.06, -6.6, 0.3, z, dark), vbox(0.06, 0.4, 0.06, -4.4, 0.3, z, dark)); for (const dx of [-0.8, 0.8]) p.push(vbox(0.04, 0.35, 0.04, -5.5 + dx, 0.6, z, steel)); }
  p.push(vbox(0.5, 1.8, 0.5, 3.4, 1.0, 3.6, 0x2a3a5a), vbox(0.4, 0.5, 0.04, 3.4, 1.55, 3.34, 0x14171c), vbox(0.54, 0.08, 0.54, 3.4, 1.95, 3.6, yel));
  group.add(glowBox(0.34, 0.4, 0.01, 0x6fb0e0, 3.4, 1.55, 3.33));
  for (const dz of [0, 0.55]) p.push(vbox(0.6, 0.06, 0.5, -2.5, 0.3 + dz * 0.1, 4.6 + dz, steel), vbox(0.04, 0.8, 0.5, -2.8, 0.7, 4.6 + dz, steel), vbox(0.6, 0.04, 0.04, -2.5, 1.1, 4.6 + dz, dark), vcyl(0.04, 0.04, 0.06, -2.7, 0.12, 4.6 + dz, dark, 6), vcyl(0.04, 0.04, 0.06, -2.3, 0.12, 4.6 + dz, dark, 6));
  // Panoramafenster an der rechten Wand hinten und Pflanzen
  group.add(canvasPlane(3.0, 1.6, 300, 160, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, 160); gr.addColorStop(0, '#7ab8e8'); gr.addColorStop(0.7, '#cfe6f6'); gr.addColorStop(0.7, '#8a8d92'); gr.addColorStop(1, '#6a6d72'); g.fillStyle = gr; g.fillRect(0, 0, 300, 160);
    g.fillStyle = '#e8ecef'; g.fillRect(70, 92, 150, 14); g.beginPath(); g.moveTo(140, 92); g.lineTo(200, 60); g.lineTo(210, 60); g.lineTo(190, 92); g.fill(); g.fillStyle = '#2f6fb5'; g.fillRect(70, 98, 150, 3); g.fillRect(210, 70, 10, 24);
    g.strokeStyle = '#4a4d52'; g.lineWidth = 6; g.strokeRect(0, 0, 300, 160); g.beginPath(); g.moveTo(100, 0); g.lineTo(100, 160); g.moveTo(200, 0); g.lineTo(200, 160); g.stroke();
  }, hx - 0.07, 2.3, -3.8, { rotY: -Math.PI / 2 }));
  p.push(vbox(0.5, 0.4, 0.5, hx - 0.9, 0.3, hz - 1.2, 0x6a4a2a), vbox(0.4, 0.8, 0.4, hx - 0.9, 0.9, hz - 1.2, 0x2f6a3a), vbox(0.5, 0.4, 0.5, -hx + 0.8, 0.3, hz - 0.8, 0x6a4a2a), vbox(0.4, 0.8, 0.4, -hx + 0.8, 0.9, hz - 0.8, 0x2f6a3a), vbox(1.8, 0.015, 1.0, 0, 0.127, 5.0, 0x2a2c30));
  // Wegweiser zu den Gates (Boden) und Uhr
  for (let k = 0; k < 7; k++) p.push(vbox(0.7, 0.02, 0.18, 0, 0.12, 4.6 - k * 0.9, 0x2f80e0));
  group.add(canvasPlane(0.6, 0.6, 100, 100, (g) => { g.fillStyle = '#f4f6f8'; g.beginPath(); g.arc(50, 50, 47, 0, 7); g.fill(); g.strokeStyle = '#2a2c30'; g.lineWidth = 5; g.stroke(); g.lineWidth = 4; g.beginPath(); g.moveTo(50, 50); g.lineTo(50, 22); g.moveTo(50, 50); g.lineTo(70, 58); g.stroke(); }, -3.4, 3.3, -hz + 0.07, {}));
  group.add(new THREE.Mesh(merge(p), vcMat));
}

/**
 * Tower-Kanzel: Radarkonsolen, Lagekarte und Anflugschirm, Flugstreifen-Regal, Funkgeräte, Windanzeiger, Karten-Tisch, Fernglas, Drehstühle,
 * rundum Fenster mit Blick über das Vorfeld.
 */
function addTowerRoom(group: THREE.Group) {
  const { hx, hz, h } = ROOM;
  const dark = 0x2a2c30, steel = 0x9aa0a6, blue = 0x2f80e0, white = 0xf4f6f8;
  const p: Geo[] = [];
  group.add(canvasPlane(hx * 2 - 0.1, hz * 2 - 0.1, 128, 128, (g) => { g.fillStyle = '#4a525c'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#434a54'; for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) if ((a + b) % 2) g.fillRect(a * 32, b * 32, 32, 32); }, 0, 0.115, 0, { rotX: -Math.PI / 2, repeat: [3, 2] }));
  // Lotsentresen mit Mikrofon, Tasten, Bildschirmen
  p.push(vbox(5.4, 1.05, 0.9, 0, 0.55, CLERK_Z + 1.5, blue), vbox(5.6, 0.1, 1.1, 0, 1.1, CLERK_Z + 1.5, 0x2a2e34), vbox(0.03, 0.5, 0.03, -1.2, 1.4, CLERK_Z + 1.4, steel), vbox(0.12, 0.08, 0.12, -1.2, 1.67, CLERK_Z + 1.4, dark), vbox(0.5, 0.34, 0.04, 1.4, 1.4, CLERK_Z + 0.75, 0x14171c), vbox(0.4, 0.04, 0.3, 0.2, 1.16, CLERK_Z + 1.5, dark));
  for (let k = 0; k < 6; k++) p.push(vbox(0.1, 0.03, 0.1, -0.4 + k * 0.18, 1.17, CLERK_Z + 1.55, [0x3aff7a, 0xff3a2a, 0xf2c200][k % 3]));
  group.add(glowBox(0.44, 0.27, 0.01, 0x2a8a4a, 1.4, 1.4, CLERK_Z + 0.78));
  // Rundum-Fensterband: Seitenwände und Vorderwand mit Himmel und Blick auf Vorfeld
  const view = (g: CanvasRenderingContext2D, w: number, hh: number) => { const gr = g.createLinearGradient(0, 0, 0, hh); gr.addColorStop(0, '#6aa8e0'); gr.addColorStop(0.62, '#d6ecfa'); gr.addColorStop(0.62, '#9a9da2'); gr.addColorStop(1, '#7a7d82'); g.fillStyle = gr; g.fillRect(0, 0, w, hh); g.fillStyle = '#e8ecef'; g.fillRect(w * 0.25, hh * 0.62, w * 0.4, hh * 0.08); g.fillStyle = '#2f6fb5'; g.fillRect(w * 0.55, hh * 0.5, w * 0.05, hh * 0.15); g.strokeStyle = '#3a3d42'; g.lineWidth = 5; g.strokeRect(0, 0, w, hh); for (let k = 1; k < 3; k++) { g.beginPath(); g.moveTo((w * k) / 3, 0); g.lineTo((w * k) / 3, hh); g.stroke(); } };
  for (const sx of [-1, 1]) group.add(canvasPlane(7.2, 1.5, 360, 75, (g) => view(g, 360, 75), sx * (hx - 0.05), 2.5, 0, { rotY: -sx * Math.PI / 2 }));
  group.add(canvasPlane(4.8, 1.4, 240, 70, (g) => view(g, 240, 70), 5.2, 2.6, hz - 0.07, { rotY: Math.PI }));
  group.add(canvasPlane(4.8, 1.4, 240, 70, (g) => view(g, 240, 70), -5.2, 2.6, hz - 0.07, { rotY: Math.PI }));
  // Konsolen hinter dem Lotsen: drei Radar- und Wetterschirme, Funkgestell, Flugstreifen-Regal
  for (let k = 0; k < 3; k++) { p.push(vbox(1.8, 0.9, 0.8, -4.2 + k * 4.2, 0.55, -hz + 0.9, 0x2a2e34), vbox(1.7, 0.06, 0.7, -4.2 + k * 4.2, 1.03, -hz + 0.9, 0x3a3f46)); group.add(glowBox(1.5, 0.8, 0.05, [0x2a8a4a, 0x2a6a9a, 0x2a8a4a][k], -4.2 + k * 4.2, 1.5, -hz + 1.3)); }
  for (const sx of [-1, 1]) p.push(vbox(0.9, 2.0, 0.5, sx * 6.9, 1.1, -hz + 0.4, 0x3a3f46)); for (let r = 0; r < 6; r++) for (const sx of [-1, 1]) p.push(vbox(0.7, 0.14, 0.04, sx * 6.9, 0.4 + r * 0.3, -hz + 0.66, dark), vbox(0.06, 0.06, 0.02, sx * 6.9 - 0.2, 0.4 + r * 0.3, -hz + 0.69, r % 2 ? 0x3aff7a : 0xff3a2a));
  p.push(vbox(0.1, 0.7, 1.4, -hx + 0.1, 1.9, -3.6, 0x4a4036));
  for (let k = 0; k < 8; k++) p.push(vbox(0.04, 0.5, 0.1, -hx + 0.16, 1.9, -4.1 + k * 0.14, [0xf2f2e8, 0xf2c200, 0xc8281c, 0x2f80e0][k % 4]));
  // Karten- und Planungstisch links mit Flughafenplan, zwei Drehstühle
  p.push(vbox(2.4, 0.08, 1.2, -4.6, 0.88, 2.2, 0x6a5a3a), vbox(0.08, 0.85, 0.08, -5.7, 0.45, 1.7, dark), vbox(0.08, 0.85, 0.08, -3.5, 0.45, 1.7, dark), vbox(0.08, 0.85, 0.08, -5.7, 0.45, 2.7, dark), vbox(0.08, 0.85, 0.08, -3.5, 0.45, 2.7, dark));
  group.add(canvasPlane(2.2, 1.0, 220, 100, (g) => { g.fillStyle = '#e8e4d0'; g.fillRect(0, 0, 220, 100); g.fillStyle = '#4a4d52'; g.fillRect(20, 40, 180, 12); g.fillRect(40, 62, 140, 8); g.fillStyle = '#8a8d92'; g.fillRect(70, 76, 90, 14); g.fillStyle = '#c8281c'; g.fillRect(150, 22, 8, 8); g.fillStyle = '#2a2c30'; g.font = '700 11px sans-serif'; g.fillText('09', 8, 50); g.fillText('27', 196, 50); }, -4.6, 0.93, 2.2, { rotX: -Math.PI / 2 }));
  for (const sx of [-1, 1]) { const x = sx * 3.2, z = 3.6; p.push(vcyl(0.3, 0.3, 0.08, x, 0.5, z, dark, 12), vcyl(0.04, 0.04, 0.4, x, 0.12, z, steel, 8), vbox(0.5, 0.5, 0.08, x, 0.9, z + 0.28, dark), vcyl(0.28, 0.28, 0.04, x, 0.12, z, steel, 12)); }
  // Windsack-Anzeige (Windrichtung und -stärke) und Wetterstation an der rechten Wand, Fernglas am Fenster
  group.add(canvasPlane(1.2, 1.2, 120, 120, (g) => { g.fillStyle = '#10202c'; g.fillRect(0, 0, 120, 120); g.strokeStyle = '#6fe0a0'; g.lineWidth = 3; g.beginPath(); g.arc(60, 60, 44, 0, 7); g.stroke(); g.fillStyle = '#6fe0a0'; g.font = '700 14px sans-serif'; g.textAlign = 'center'; g.fillText('N', 60, 24); g.fillText('S', 60, 106); g.beginPath(); g.moveTo(60, 60); g.lineTo(88, 36); g.stroke(); g.font = '700 16px sans-serif'; g.fillText('12 kt', 60, 74); }, hx - 0.07, 1.7, 2.9, { rotY: -Math.PI / 2 }));
  p.push(vbox(0.2, 0.2, 0.3, hx - 0.5, 1.05, 1.0, dark), vcyl(0.06, 0.06, 0.3, hx - 0.5, 1.12, 0.9, 0x4a4f55, 8), vcyl(0.06, 0.06, 0.3, hx - 0.5, 1.12, 1.1, 0x4a4f55, 8));
  p.push(vcyl(0.1, 0.1, 0.04, 3.2, h - 0.04, 1.0, white, 12), vbox(0.5, 0.4, 0.5, hx - 0.9, 0.3, hz - 1.2, 0x6a4a2a), vbox(0.4, 0.8, 0.4, hx - 0.9, 0.9, hz - 1.2, 0x2f6a3a));
  group.add(canvasPlane(2.0, 0.5, 200, 50, (g) => { g.fillStyle = '#0c1830'; g.fillRect(0, 0, 200, 50); g.fillStyle = '#ffd23a'; g.font = '700 22px monospace'; g.textAlign = 'center'; g.fillText('TOWER  118.3', 100, 34); }, 0, 3.55, -hz + 0.07, {}));
  group.add(new THREE.Mesh(merge(p), vcMat));
}

/** Einrichtungen: Tresen mit Schalterkraft und Ausstattung je Art (Krankenbetten, Zellen, Kartentisch, Abflugtafel). */
function addServiceRoom(group: THREE.Group, kind: 'bank' | 'hospital' | 'prison' | 'police' | 'military' | 'airport' | 'realtor' | 'tower' | 'hangar' | 'barracks' | 'armory' | 'infirmary' | 'hotel' | 'bounty') {
  const { hx, hz } = ROOM;
  const acc = THEME[kind].accent;
  group.add(box(5.4, 1.05, 0.9, acc, 0, 0.55, CLERK_Z + 1.5));
  group.add(box(5.6, 0.1, 1.1, 0xdddddd, 0, 1.1, CLERK_Z + 1.5));
  if (kind === 'hotel') {
    group.add(box(2.4, 0.5, 0.9, 0x8a5a7a, -5.5, 0.3, 3.0), box(2.4, 0.5, 0.25, 0x8a5a7a, -5.5, 0.7, 3.4)); // Sofa
    group.add(box(0.8, 0.5, 0.8, 0x5a4a3a, -5.5, 0.28, 1.7)); // Couchtisch
    for (let k = 0; k < 6; k++) group.add(box(0.14, 0.2, 0.05, 0xd9a8ff, -1.2 + k * 0.5, 2.2, -hz + 0.2)); // Schlüsselbrett
    group.add(box(0.5, 0.9, 0.5, 0x2f6a3a, hx - 0.9, 0.5, hz - 1.2)); // Pflanze
    addHotelLobby(group);
  } else if (kind === 'hospital') {
    for (const sx of [-1, 1]) for (const z of [1.0, 3.4]) {
      group.add(box(2.0, 0.5, 0.95, 0xf2f5f7, sx * 5.8, 0.4, z)); // Bett
      group.add(box(1.5, 0.12, 0.9, 0x5aa0d8, sx * 5.5, 0.7, z)); // Decke
      group.add(box(0.35, 0.1, 0.7, 0xffffff, sx * 6.65, 0.72, z)); // Kissen
      group.add(box(0.06, 1.7, 0.06, 0xc8ccd0, sx * 4.7, 0.95, z + 0.55)); // Infusionsständer
    }
    group.add(box(0.5, 1.6, 0.12, 0xd0202a, 4.8, 2.9, -hz + 0.2), box(1.6, 0.5, 0.12, 0xd0202a, 4.8, 2.9, -hz + 0.2)); // rotes Kreuz (neben dem Schild)
  } else if (kind === 'bounty') {
    for (let k = 0; k < 8; k++) { // Fahndungswand: Steckbriefe in zwei Reihen neben dem Schild
      const x = (k < 4 ? -6.4 + k * 1.15 : 2.95 + (k - 4) * 1.15), y = k % 2 ? 1.95 : 2.25;
      group.add(box(0.85, 1.15, 0.04, k % 3 ? 0xe8dcb0 : 0xd9c38f, x, y, -hz + 0.2), box(0.5, 0.45, 0.045, 0x5a4636, x, y + 0.18, -hz + 0.22), box(0.6, 0.08, 0.045, 0x7a1f1a, x, y - 0.28, -hz + 0.22));
    }
    group.add(box(2.6, 0.45, 0.8, 0x5a3d22, -5.4, 0.35, 2.4), box(2.6, 0.7, 0.18, 0x5a3d22, -5.4, 0.8, 2.8)); // Wartebank
    group.add(box(1.8, 0.8, 0.9, 0x4a3422, 5.2, 0.45, 1.8), box(2.0, 0.06, 1.1, 0x6a4a2a, 5.2, 0.9, 1.8), box(0.3, 0.35, 0.3, 0x2f6a3a, 5.8, 1.1, 1.8)); // Kartentisch mit Lampe
    for (let k = 0; k < 3; k++) group.add(box(0.7, 1.5, 0.6, 0x5a5d62, ROOM.hx - 0.7, 0.8, -3.6 + k * 0.75)); // Aktenschränke
  } else if (kind === 'prison') {
    addPrisonRoom(group);
  } else if (kind === 'police') {
    addPoliceRoom(group);
  } else if (kind === 'military') {
    group.add(box(3.6, 0.15, 1.9, 0x4a5a3a, -5.2, 0.95, 0.4)); // Kartentisch
    for (const sx of [-1, 1]) group.add(box(0.15, 0.9, 0.15, 0x333333, -5.2 + sx * 1.6, 0.5, 0.4));
    group.add(canvasPlane(3.2, 1.5, 128, 64, (g) => { g.fillStyle = '#3d5a2c'; g.fillRect(0, 0, 128, 64); g.strokeStyle = '#d9d0a0'; g.lineWidth = 2; g.strokeRect(10, 8, 108, 48); g.fillStyle = '#c9302c'; g.fillRect(70, 22, 8, 8); }, -5.2, 1.04, 0.4, { rotX: -Math.PI / 2 }));
    for (let k = 0; k < 4; k++) group.add(box(0.12, 1.2, 0.5, 0x222426, ROOM.hx - 0.3, 1.5, -2.6 + k * 0.7)); // Gewehrständer
    for (const [x, z] of [[5.2, 3.6], [6.2, 3.6], [5.7, 3.6]] as const) group.add(box(0.9, 0.7, 0.9, 0x5a6444, x, 0.45, z)); // Kisten
    group.add(box(0.1, 2.6, 0.1, 0xcfd2d6, -hx + 0.5, 1.4, -hz + 0.5), box(1.5, 0.9, 0.04, 0x3a5a2a, -hx + 1.3, 2.4, -hz + 0.5)); // Flagge
    for (let k = 0; k < 3; k++) group.add(box(0.08, 0.95, 1.3, 0x1a1c20, hx - 0.06, 2.2, 1.9 + k * 1.45), glowBox(0.04, 0.8, 1.15, [0x2a8a4a, 0x2a6a9a, 0x8a6a1a][k], hx - 0.11, 2.2, 1.9 + k * 1.45)); // Bildschirmwand
    for (const z of [1.2, 2.7]) group.add(glowBox(0.5, 0.04, 0.35, 0x40d070, -5.2 + (z - 2) * 1.2, 1.06, z - 0.3 + 0.1)); // Leuchtfelder auf dem Kartentisch
  } else if (kind === 'tower') {
    for (let k = 0; k < 3; k++) { // Radar- und Wetterschirme
      group.add(box(1.8, 0.9, 0.8, 0x2a2e34, -4.2 + k * 4.2, 0.6, -hz + 0.9));
      group.add(glowBox(1.5, 0.8, 0.05, [0x2a8a4a, 0x2a6a9a, 0x2a8a4a][k], -4.2 + k * 4.2, 1.3, -hz + 1.3));
    }
    group.add(canvasPlane(3.0, 2.0, 128, 96, (g) => { g.fillStyle = '#0b2a14'; g.fillRect(0, 0, 128, 96); g.strokeStyle = '#46e07a'; g.lineWidth = 2; g.beginPath(); g.arc(64, 48, 40, 0, 7); g.moveTo(64, 48); g.lineTo(100, 28); g.stroke(); g.fillStyle = '#46e07a'; g.fillRect(80, 40, 4, 4); }, 6.2, 2.2, -hz + 0.2));
    for (const sx of [-1, 1]) group.add(box(0.8, 0.5, 0.8, 0x333840, sx * 5.2, 0.3, 3.4)); // Drehstühle
  } else if (kind === 'armory') {
    for (let k = 0; k < 5; k++) { // Gewehrständer an der Rückwand
      group.add(box(0.14, 1.3, 0.5, 0x222426, -6.4 + k * 1.2, 1.4, -hz + 0.5));
      group.add(box(0.5, 0.1, 0.1, 0x5a5d62, -6.4 + k * 1.2, 2.0, -hz + 0.5));
    }
    for (const [x, z, c] of [[-6.2, 3.4, 0x5a6444], [-5.2, 3.4, 0x4a5238], [-5.7, 3.4, 0x5a6444], [6.0, 3.6, 0x4a5238], [6.8, 3.6, 0x5a6444]] as const) group.add(box(0.9, 0.7, 0.9, c, x, 0.45, z)); // Munitionskisten
    group.add(box(2.6, 0.1, 0.9, 0x6a5a3a, 5.6, 0.9, 0.4), box(0.1, 0.8, 0.8, 0x333333, 4.4, 0.45, 0.4), box(0.1, 0.8, 0.8, 0x333333, 6.8, 0.45, 0.4)); // Werkbank
  } else if (kind === 'infirmary') {
    for (const sx of [-1, 1]) for (const z of [0.8, 3.4]) {
      group.add(box(2.0, 0.5, 0.95, 0xf2f5f7, sx * 5.8, 0.4, z), box(1.5, 0.12, 0.9, 0x7aa05a, sx * 5.5, 0.7, z), box(0.35, 0.1, 0.7, 0xffffff, sx * 6.65, 0.72, z)); // Feldbetten
    }
    group.add(box(0.5, 1.6, 0.12, 0xd0202a, 4.8, 2.9, -hz + 0.2), box(1.6, 0.5, 0.12, 0xd0202a, 4.8, 2.9, -hz + 0.2)); // rotes Kreuz (neben dem Schild)
    group.add(box(1.2, 1.8, 0.5, 0xdfe3e6, -4.2, 1.0, -hz + 0.5), box(1.2, 1.8, 0.5, 0xdfe3e6, 4.2, 1.0, -hz + 0.5)); // Medikamentenschränke
    for (const sx of [-1, 1]) for (const z of [0.8, 3.4]) group.add(box(0.06, 0.4, 0.55, 0x1a1c20, sx * (hx - 0.06), 1.9, z), glowBox(0.04, 0.32, 0.45, 0x40e080, sx * (hx - 0.1), 1.9, z)); // Vitalmonitore
    group.add(glowBox(1.1, 0.75, 0.04, 0xcfe8ff, -6.4, 2.1, -hz + 0.12)); // Leuchtkasten mit Röntgenbild
  } else if (kind === 'barracks') {
    for (const sx of [-1, 1]) for (const z of [0.6, 3.4]) { // Stockbetten
      group.add(box(2.0, 0.12, 0.95, 0x4a4036, sx * 5.8, 0.35, z), box(2.0, 0.12, 0.95, 0x4a4036, sx * 5.8, 1.2, z));
      group.add(box(1.9, 0.14, 0.9, 0x5a6444, sx * 5.8, 0.47, z), box(1.9, 0.14, 0.9, 0x5a6444, sx * 5.8, 1.32, z)); // Matratzen
      for (const [dx, dz] of [[-0.95, -0.45], [0.95, -0.45], [-0.95, 0.45], [0.95, 0.45]]) group.add(box(0.08, 1.4, 0.08, 0x333333, sx * 5.8 + dx, 0.7, z + dz));
    }
    for (let k = 0; k < 4; k++) group.add(box(0.8, 2.0, 0.5, 0x4a5238, -6.0 + k * 0.9, 1.1, -hz + 0.5)); // Spinde
    group.add(box(2.4, 0.1, 1.0, 0x6a5a3a, 0, 0.8, 4.2), box(0.1, 0.8, 0.8, 0x333333, -1.0, 0.4, 4.2), box(0.1, 0.8, 0.8, 0x333333, 1.0, 0.4, 4.2)); // Tisch
    group.add(box(0.1, 2.6, 0.1, 0xcfd2d6, 4.0, 1.4, -hz + 0.5), box(1.5, 0.9, 0.04, 0x3a5a2a, 4.8, 2.4, -hz + 0.5)); // Flagge
  } else if (kind === 'hangar') {
    group.add(box(3.6, 0.9, 0.8, 0x4a4036, -5.2, 0.5, -hz + 0.9), box(3.6, 0.06, 1.0, 0x9aa0a6, -5.2, 1.0, -hz + 0.9)); // Werkbank
    group.add(box(0.7, 1.4, 0.7, 0xc9302c, 5.8, 0.75, -hz + 0.9), box(0.7, 0.3, 0.7, 0x8a8f96, 5.8, 1.55, -hz + 0.9)); // Werkzeugwagen
    for (let k = 0; k < 4; k++) group.add(box(0.5, 0.5, 0.5, 0x2a2c30, -6.5 + k * 0.7, 0.3, 3.9)); // Reifen
    group.add(box(1.4, 0.35, 3.6, 0xe9e9ee, 5.0, 0.45, 2.4), box(0.2, 0.9, 3.2, 0x7a2fbf, 5.4, 0.9, 2.4)); // Tragfläche auf dem Bock
  } else if (kind === 'bank') {
    // Tresortür an der Rückwand, Panzerglas über dem Tresen, Geldautomat und Wartebänke
    // Tresor niedriger als bisher, damit das Schild „Bank“ darüber frei bleibt
    group.add(box(3.2, 2.3, 0.5, 0x8a9096, 0, 1.2, -hz + 0.4), box(2.0, 1.6, 0.2, 0x5d646b, 0, 1.2, -hz + 0.72), box(0.8, 0.8, 0.12, 0xc8a02a, 0, 1.2, -hz + 0.86));
    group.add(box(5.6, 0.9, 0.06, 0xbfe4f0, 0, 1.7, CLERK_Z + 1.9));
    group.add(box(1.0, 1.9, 0.8, 0x2a2f36, -6.4, 1.0, -hz + 1.2), glowBox(0.7, 0.5, 0.05, 0x40d070, -6.4, 1.5, -hz + 1.62));
    for (const sx of [-1, 1]) group.add(box(1.2, 0.5, 0.6, 0x3a4a5a, sx * 5.8, 0.3, 3.8));
    group.add(box(2.6, 0.04, 1.6, 0x2e9e5b, 4.8, 0.02, 0.6)); // Teppich im Wartebereich
    for (const z of [-0.2, 1.4]) group.add(box(1.4, 0.45, 0.5, 0x3a4a5a, 4.8, 0.28, z)); // Wartebänke
    // Beratungstisch mit Stuhl und Bildschirm, Absperrpfosten vor dem Schalter, Pflanzen und Bilder
    group.add(box(1.8, 0.08, 0.9, 0x6a4a2e, -5.0, 0.78, 1.0), box(1.7, 0.72, 0.08, 0x5a3e26, -5.0, 0.4, 1.4), box(0.6, 0.4, 0.05, 0x1a1c20, -5.0, 1.05, 0.75), glowBox(0.52, 0.32, 0.02, 0x3a7bd5, -5.0, 1.05, 0.78));
    group.add(box(0.55, 0.08, 0.55, 0x2a2f36, -5.0, 0.48, 0.1), box(0.55, 0.6, 0.08, 0x2a2f36, -5.0, 0.8, -0.16));
    for (const x of [-2.4, -0.8, 0.8, 2.4]) group.add(box(0.08, 0.95, 0.08, 0xc8a02a, x, 0.5, -0.4), box(0.3, 0.05, 0.3, 0x8a7020, x, 0.04, -0.4));
    for (const x of [-1.6, 0, 1.6]) group.add(box(1.5, 0.06, 0.06, 0x8a1a2a, x, 0.85, -0.4));
    for (const sx of [-1, 1]) group.add(box(0.6, 0.6, 0.6, 0x6a4a3a, sx * 7.2, 0.3, 4.8), box(0.75, 0.9, 0.75, 0x2f7a3a, sx * 7.2, 1.05, 4.8));
    for (const sx of [-1, 1]) group.add(box(0.05, 1.1, 1.6, 0xf2efe6, sx * (hx - 0.04), 2.2, -1.2), box(0.06, 0.9, 1.4, sx < 0 ? 0x3a7a9a : 0x9a6a3a, sx * (hx - 0.07), 2.2, -1.2));
    for (const k of [-2, 0, 2]) group.add(box(0.9, 0.1, 0.6, 0x1a1c20, k * 1.3, 1.18, CLERK_Z + 1.5)); // Kassenterminals
  } else if (kind === 'realtor') {
    // Modelltisch mit drei Häusern (Loft, Penthouse, Villa) und Aushänge an der Rückwand
    group.add(box(3.8, 0.12, 1.8, 0x6a5a3a, -5.2, 0.9, 0.4));
    for (const sx of [-1, 1]) group.add(box(0.15, 0.85, 0.15, 0x333333, -5.2 + sx * 1.7, 0.45, 0.4));
    group.add(box(0.9, 0.45, 0.7, 0xc9a77c, -6.2, 1.2, 0.4), box(0.6, 1.0, 0.6, 0x7d8da3, -5.2, 1.45, 0.4), box(1.0, 0.5, 0.8, 0xe8e0d0, -4.2, 1.2, 0.4));
    // Exposés links und rechts neben dem Schild (Haus, Name, Preis)
    const expose = (name: string, price: string, roof: string, body: string, tall: boolean) => (g: CanvasRenderingContext2D) => {
      g.fillStyle = '#f7f3ea'; g.fillRect(0, 0, 128, 96); g.fillStyle = '#e8c64a'; g.fillRect(0, 0, 128, 14);
      g.fillStyle = '#bfe0f0'; g.fillRect(8, 18, 112, 46); g.fillStyle = '#6fb36a'; g.fillRect(8, 56, 112, 8);
      g.fillStyle = body; if (tall) g.fillRect(48, 22, 32, 36); else g.fillRect(34, 38, 60, 20);
      g.fillStyle = roof; g.beginPath(); if (tall) { g.moveTo(44, 24); g.lineTo(64, 16); g.lineTo(84, 24); } else { g.moveTo(28, 40); g.lineTo(64, 24); g.lineTo(100, 40); } g.fill();
      g.fillStyle = '#23262b'; g.font = '700 13px sans-serif'; g.textAlign = 'center'; g.fillText(name, 64, 78); g.fillStyle = '#b8860b'; g.font = '700 11px sans-serif'; g.fillText(price, 64, 91);
    };
    const ads: [string, string, string, string, boolean, number][] = [['Loft', 'auf Anfrage', '#7a4a3a', '#d8c8a0', false, -5.9], ['Penthouse', 'Dachterrasse', '#3a4a5a', '#7d8da3', true, -3.8], ['Villa', 'mit Garten', '#a83a2a', '#f2eadc', false, 3.8], ['Apartment', 'zentral', '#5a5a5a', '#c9a77c', true, 5.9]];
    for (const [n, p, roof, body, tall, x] of ads) group.add(canvasPlane(1.6, 1.2, 128, 96, expose(n, p, roof, body, tall), x, 2.3, -hz + 0.06, { basic: true }));
    for (const sx of [-1, 1]) group.add(box(1.2, 0.5, 0.6, 0x3a4a5a, sx * 5.8, 0.3, 3.8)); // Besuchersitze
  } else {
    group.add(box(6.2, 0.12, 0.05, 0xf2c200, 0, 0.75, CLERK_Z + 1.97));
    group.add(glowBox(5.4, 1.1, 0.12, 0x1a1c20, 0, 3.0, -hz + 0.25)); // Abflugtafel
    for (let k = 0; k < 4; k++) group.add(glowBox(3.4, 0.1, 0.05, k % 2 ? 0xffb020 : 0x60d060, 0, 3.4 - k * 0.22, -hz + 0.33));
    for (const sx of [-1, 1]) for (let r = 0; r < 2; r++) group.add(box(0.7, 0.45, 2.6, 0x2a3a5a, sx * 5.4, 0.3, 1.2 + r * 2.6)); // Wartebänke
    for (const [x, z] of [[-6.8, 4.6], [-6.2, 4.7], [6.6, -0.4]] as const) group.add(box(0.7, 0.9, 0.35, 0x8a3a2a, x, 0.5, z)); // Koffer
  }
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

/** Wohnraum: Bett links hinten, Kleiderschrank rechts, Tresor und Waffenschrank an der Rückwand, Sofa, Teppich. */
function addHomeRoom(group: THREE.Group) {
  const { hx, hz } = ROOM;
  group.add(box(7, 0.04, 4, 0x6b3a3a, 0, 0.12, 0.6)); // Teppich
  group.add(box(2.2, 0.5, 3.0, 0x4a3a2a, -hx + 1.8, 0.35, -hz + 2.0)); group.add(box(2.1, 0.22, 2.9, 0xb03a2e, -hx + 1.8, 0.7, -hz + 2.0)); group.add(box(2.0, 0.2, 0.7, 0xf2f2ee, -hx + 1.8, 0.88, -hz + 0.8)); // Bett
  group.add(box(0.9, 2.3, 2.2, 0x6a4a2a, hx - 0.7, 1.15, -hz + 2.0)); group.add(box(0.05, 1.9, 0.9, 0x8a6a4a, hx - 1.18, 1.15, -hz + 1.4)); // Kleiderschrank
  group.add(box(1.1, 1.3, 1.0, 0x4a4f55, 0.4, 0.75, -hz + 0.9)); group.add(box(0.7, 0.7, 0.05, 0x2a2d31, 0.4, 0.8, -hz + 1.42)); // Tresor
  group.add(box(2.0, 2.2, 0.5, 0x3a2f28, 3.0, 1.1, -hz + 0.5)); // Waffenschrank
  for (let k = 0; k < 4; k++) group.add(box(0.12, 0.12, 0.7, 0x222222, 2.4 + k * 0.4, 1.3, -hz + 0.8));
  group.add(box(2.6, 0.5, 1.0, 0x3a5a7a, -1.5, 0.35, 2.6)); group.add(box(2.6, 0.55, 0.3, 0x3a5a7a, -1.5, 0.75, 3.1)); // Sofa
  group.add(box(1.2, 0.35, 0.7, 0x5a4630, -1.5, 0.3, 1.4)); // Couchtisch
  // Garagenplatz: ein Bodenfeld mit Schild an der linken Wand
  group.add(box(2.6, 0.03, 4.6, 0x3a3d42, hx - 2.2, 0.12, 2.6)); group.add(box(0.12, 0.04, 4.4, 0xe0d8a0, hx - 3.4, 0.14, 2.6));
  // Grundausstattung: Parkett und je ein Fenster an den Seitenwänden (Bilder, Lampen usw. kommen mit den Einrichtungsstufen)
  group.add(canvasPlane(hx * 2 - 0.1, hz * 2 - 0.1, 128, 128, parquet, 0, 0.105, 0, { rotX: -Math.PI / 2, repeat: [hx * 0.5, hz * 0.6] }));
  addSideWindows(group, [-1.2], 0xf2f2f2);
}


/**
 * Wohnlicher Schmuck je Einrichtungsstufe (Aufwertung „Einrichtung“ in home.ts): Stufe 1 Bild und Stehlampe, 2 dazu Fernseher und Pflanze,
 * 3 dazu Kronleuchter, Bar und goldene Leiste. Liefert eine eigene Gruppe, die beim Betreten an den Wohnraum gehängt wird.
 */
export function homeDecor(level: number): THREE.Group {
  const g = new THREE.Group();
  const { hx, hz, h } = ROOM;
  if (level >= 1) {
    g.add(box(1.8, 1.1, 0.05, 0x2a2d31, -1.6, 2.2, -hz + 0.1)); g.add(box(1.6, 0.9, 0.06, 0x5a8fb0, -1.6, 2.2, -hz + 0.12)); // Bild
    g.add(cyl(0.05, 1.7, 0x33363b, -hx + 0.7, 0.95, 3.4)); g.add(glowBox(0.5, 0.35, 0.5, 0xffe9b0, -hx + 0.7, 1.9, 3.4)); // Stehlampe
  }
  if (level >= 2) {
    g.add(box(0.12, 0.95, 1.7, 0x16181b, -hx + 0.12, 1.5, 0.6)); g.add(glowBox(0.04, 0.8, 1.55, 0x4a7ac0, -hx + 0.2, 1.5, 0.6)); // Fernseher
    g.add(box(0.5, 0.4, 0.5, 0x8a4a2a, hx - 0.8, 0.2, hz - 1.4)); g.add(box(0.7, 0.9, 0.7, 0x2f7a3a, hx - 0.8, 0.85, hz - 1.4)); // Pflanze
  }
  if (level >= 3) {
    g.add(glowBox(1.4, 0.12, 1.4, 0xf0c860, 0, h - 0.35, 0.6)); g.add(box(0.06, 0.4, 0.06, 0xc9a24a, 0, h - 0.15, 0.6)); // Kronleuchter
    g.add(box(0.9, 1.05, 2.4, 0x3a2418, hx - 0.6, 0.55, -0.6)); g.add(box(1.0, 0.08, 2.5, 0xc9a24a, hx - 0.6, 1.1, -0.6)); // Bar
    for (let k = 0; k < 3; k++) g.add(cyl(0.07, 0.3, 0x6fd0a0, hx - 0.6, 1.3, -1.4 + k * 0.8)); // Flaschen
    g.add(box(hx * 2 - 0.1, 0.12, 0.06, 0xc9a24a, 0, 2.6, -hz + 0.08)); // goldene Leiste
  }
  return g;
}

function cyl(r: number, h: number, color: number, x: number, y: number, z: number) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 14), new THREE.MeshLambertMaterial({ color }));
  m.position.set(x, y, z);
  return m;
}

/** Leuchtender Quader (Neon, Lampen): sichtbar auch im dunklen Raum. */
function glowBox(w: number, h: number, d: number, color: number, x: number, y: number, z: number) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color }));
  m.position.set(x, y, z);
  return m;
}

function glassBox(w: number, h: number, d: number, x: number, y: number, z: number, color = 0x9fd0e0, opacity = 0.32) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color, transparent: true, opacity, depthWrite: false }));
  m.position.set(x, y, z);
  return m;
}

/** Fläche mit Canvas-Textur (Karos, Tafeln, Poster). */
function canvasPlane(w: number, h: number, pw: number, ph: number, draw: (g: CanvasRenderingContext2D) => void, x: number, y: number, z: number, opts: { rotY?: number; rotX?: number; repeat?: [number, number]; basic?: boolean } = {}) {
  const c = document.createElement('canvas');
  c.width = pw; c.height = ph;
  draw(c.getContext('2d')!);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (opts.repeat) { tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(opts.repeat[0], opts.repeat[1]); }
  const mat = opts.basic ? new THREE.MeshBasicMaterial({ map: tex }) : new THREE.MeshLambertMaterial({ map: tex });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y, z);
  if (opts.rotX) m.rotation.x = opts.rotX;
  if (opts.rotY) m.rotation.y = opts.rotY;
  return m;
}

const checker = (a: string, b: string) => (g: CanvasRenderingContext2D) => { g.fillStyle = a; g.fillRect(0, 0, 128, 128); g.fillStyle = b; g.fillRect(0, 0, 64, 64); g.fillRect(64, 64, 64, 64); };

/** Burger-Bude: Karo-Boden, rote Theke mit Glasschutz, Küche mit Grill und Fritteuse, Menütafeln, Sitzecken, Hocker, Neon. */
function addFoodRoom(group: THREE.Group) {
  const { hx, hz } = ROOM;
  group.add(canvasPlane(hx * 2 - 0.1, hz * 2 - 0.1, 128, 128, checker('#f4f0e4', '#c8321f'), 0, 0.115, 0, { rotX: -Math.PI / 2, repeat: [hx * 1.6, hz * 1.1] }));
  group.add(box(5.4, 1.05, 0.9, 0xc8321f, 0, 0.55, CLERK_Z + 1.5), box(5.6, 0.1, 1.1, 0xf4f0e4, 0, 1.1, CLERK_Z + 1.5), box(5.4, 0.12, 0.05, 0xf2c200, 0, 0.75, CLERK_Z + 1.97));
  group.add(glassBox(5.0, 0.45, 0.04, 0, 1.4, CLERK_Z + 1.9));
  // Küche an der Rückwand
  group.add(box(1.4, 1.9, 0.8, 0xc9ced3, -3.6, 1.0, -hz + 0.5)); group.add(box(0.05, 1.6, 0.04, 0x6a7077, -3.6, 1.0, -hz + 0.9)); // Kühlschrank
  group.add(box(1.7, 0.95, 0.8, 0x2a2d31, -1.4, 0.55, -hz + 0.5)); group.add(box(1.5, 0.05, 0.6, 0xff6a2a, -1.4, 1.05, -hz + 0.5)); // Grillplatte
  group.add(box(1.0, 0.95, 0.8, 0xc9ced3, 0.8, 0.55, -hz + 0.5)); group.add(box(0.7, 0.05, 0.5, 0xe0a020, 0.8, 1.05, -hz + 0.5)); // Fritteuse
  group.add(box(3.2, 0.35, 1.1, 0xc9ced3, -0.7, 2.35, -hz + 0.7)); // Dunstabzug
  group.add(box(1.6, 0.08, 0.5, 0x8a6a3c, 2.9, 1.7, -hz + 0.35));
  for (let k = 0; k < 5; k++) group.add(box(0.26, 0.2, 0.26, 0xe0a458, 2.3 + k * 0.3, 1.84, -hz + 0.35)); // Brötchen im Regal
  // Menütafeln beiderseits des Schilds
  const menu = (lines: [string, string][], title: string) => (g: CanvasRenderingContext2D) => {
    g.fillStyle = '#23262b'; g.fillRect(0, 0, 256, 128); g.fillStyle = '#f2c200'; g.font = '800 22px sans-serif'; g.textAlign = 'center'; g.fillText(title, 128, 24);
    g.font = '700 17px sans-serif'; g.textAlign = 'left';
    lines.forEach(([n, pr], i) => { g.fillStyle = '#f4f0e4'; g.fillText(n, 14, 52 + i * 24); g.textAlign = 'right'; g.fillStyle = '#ffb347'; g.fillText(pr, 242, 52 + i * 24); g.textAlign = 'left'; });
  };
  group.add(canvasPlane(2.8, 1.4, 256, 128, menu([['Burger', '$9'], ['Doppelburger', '$14'], ['Pommes', '$5'], ['Cola', '$4']], 'MENÜ'), -5.1, 2.5, -hz + 0.06, { basic: true }));
  group.add(canvasPlane(2.8, 1.4, 256, 128, menu([['Wrap', '$8'], ['Milchshake', '$6'], ['Nuggets', '$7'], ['Eis', '$3']], 'ANGEBOT'), 5.1, 2.5, -hz + 0.06, { basic: true }));
  // Sitzecken (zwei je Seite): Tisch, Bänke
  for (const sx of [-1, 1]) for (const z of [0.4, 3.0]) {
    group.add(box(1.3, 0.08, 0.9, 0xf4f0e4, sx * 5.8, 0.82, z)); group.add(box(0.12, 0.7, 0.12, 0x6a7077, sx * 5.8, 0.45, z));
    for (const b of [-1, 1]) { group.add(box(0.5, 0.5, 1.3, 0xc8321f, sx * 5.8 + b * 1.0, 0.4, z)); group.add(box(0.12, 0.6, 1.3, 0xa82a1a, sx * 5.8 + b * 1.22, 0.9, z)); }
  }
  for (const x of [-1.8, -0.6, 0.6, 1.8]) { group.add(cyl(0.2, 0.08, 0xc8321f, x, 0.78, -0.4), cyl(0.04, 0.6, 0x9aa0a6, x, 0.45, -0.4)); } // Hocker an der Theke
  // Neon und Hängelampen
  group.add(glowBox(1.6, 0.28, 0.05, 0xff3b2b, 0, 2.15, hz - 0.12));
  for (const x of [-4.5, -1.5, 1.5, 4.5]) { group.add(box(0.03, 0.8, 0.03, 0x222222, x, 3.6, 3.2)); group.add(glowBox(0.7, 0.14, 0.7, 0xffe9a8, x, 3.2, 3.2)); } // über den Sitzecken, weiter hinten verdecken sie von der Tür aus die Menütafeln
}

/** Waffenladen: dunkle Täfelung, Waffenwand mit Pistolen und Gewehren, Glastheke, Munitionskisten, Zielscheiben, rotes Neon. */
function addGunRoom(group: THREE.Group) {
  const { hx, hz } = ROOM;
  group.add(canvasPlane(hx * 2 - 0.1, hz * 2 - 0.1, 128, 128, (g) => { g.fillStyle = '#4a4d54'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#3e4148'; g.fillRect(0, 0, 64, 64); g.fillRect(64, 64, 64, 64); }, 0, 0.115, 0, { rotX: -Math.PI / 2, repeat: [hx * 0.6, hz * 0.4] }));
  group.add(box(1.0, 0.02, 7.4, 0xc8483a, 0, 0.12, 1.4)); // roter Laufstreifen zur Theke
  // Theke mit Glasvitrine
  group.add(box(5.4, 1.05, 0.9, 0x23262b, 0, 0.55, CLERK_Z + 1.5), box(5.6, 0.1, 1.1, 0x15171a, 0, 1.1, CLERK_Z + 1.5));
  group.add(glassBox(5.4, 0.2, 0.9, 0, 0.98, CLERK_Z + 1.5, 0x9fd0e0, 0.25));
  for (let k = 0; k < 9; k++) group.add(box(0.36, 0.1, 0.12, k % 3 ? 0x222222 : 0x8a2b2b, -2.2 + k * 0.55, 0.88, CLERK_Z + 1.5)); // Pistolen in der Vitrine
  // Waffenwand an der Rückwand
  group.add(box(hx * 2 - 0.3, 2.0, 0.08, 0x59606a, 0, 1.5, -hz + 0.08));
  for (let r = 0; r < 2; r++) for (let k = 0; k < 6; k++) {
    const x = (k - 2.5) * 2.2 + (k > 2 ? 0 : 0), y = 0.95 + r * 1.0;
    if (Math.abs(x) < 1.6) continue; // Platz für das Schild
    if ((k + r) % 2) { // Gewehr
      group.add(box(1.3, 0.09, 0.06, 0x2a2a2a, x, y + 0.25, -hz + 0.2), box(0.5, 0.14, 0.06, 0x6a4a2a, x - 0.7, y + 0.25, -hz + 0.2), box(0.35, 0.02, 0.02, 0x999999, x + 0.6, y + 0.35, -hz + 0.2));
    } else { // Pistole
      group.add(box(0.42, 0.13, 0.06, 0x222222, x, y + 0.25, -hz + 0.2), box(0.12, 0.26, 0.06, 0x3a3a3a, x - 0.14, y + 0.08, -hz + 0.2));
    }
  }
  // Gewehrständer an der rechten Wand
  group.add(box(0.5, 2.0, 5.6, 0x3b3f46, hx - 0.4, 1.0, 0.2));
  for (let k = 0; k < 6; k++) { group.add(box(0.08, 1.3, 0.1, 0x2a2a2a, hx - 0.7, 1.35, -2.0 + k * 0.85), box(0.12, 0.4, 0.14, 0x6a4a2a, hx - 0.7, 0.85, -2.0 + k * 0.85)); }
  // Zielscheiben an der linken Wand
  const target = (g: CanvasRenderingContext2D) => { g.fillStyle = '#f4f0e4'; g.fillRect(0, 0, 128, 128); [60, 44, 28, 12].forEach((r, i) => { g.beginPath(); g.arc(64, 64, r, 0, Math.PI * 2); g.fillStyle = i % 2 ? '#f4f0e4' : '#c8483a'; g.fill(); }); g.strokeStyle = '#111'; g.lineWidth = 3; g.strokeRect(2, 2, 124, 124); };
  [-2.4, 0.4, 3.2].forEach((z, i) => { const t = canvasPlane(1.3, 1.3, 128, 128, target, -hx + 0.07, 2.0, z, { rotY: Math.PI / 2, basic: true }); t.name = `rangeTarget${i}`; group.add(t); }); // Schießstand (gameplay/shootingRange.ts)
  // Munitionskisten (zwei unten, eine oben)
  group.add(box(0.8, 0.5, 0.6, 0x4b5d3a, -6.4, 0.35, 4.3), box(0.8, 0.5, 0.6, 0x4b5d3a, -5.5, 0.35, 4.3), box(0.8, 0.5, 0.6, 0x55683f, -5.95, 0.85, 4.3));
  group.add(canvasPlane(2.2, 0.55, 256, 64, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, 256, 64); g.fillStyle = '#ff3b2b'; g.font = '800 42px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('WAFFEN', 128, 34); }, -4.8, 2.9, -hz + 0.07, { basic: true })); // Neonschrift
}

/** Werkstatt: Hebebühne mit Wagen, Werkzeugwand und Werkzeugwagen, Reifenregal, Ölfässer, Rolltor, Warnstreifen am Boden. */
function addGarageRoom(group: THREE.Group) {
  const { hx, hz } = ROOM;
  group.add(canvasPlane(hx * 2 - 0.1, hz * 2 - 0.1, 256, 256, (g) => {
    g.fillStyle = '#585d63'; g.fillRect(0, 0, 256, 256);
    g.strokeStyle = '#f2c200'; g.lineWidth = 8; g.setLineDash([22, 16]); g.strokeRect(10, 10, 236, 236);
  }, 0, 0.115, 0, { rotX: -Math.PI / 2, repeat: [1, 1] }));
  group.add(box(5.4, 1.05, 0.9, 0x1f5fbf, 0, 0.55, CLERK_Z + 1.5), box(5.6, 0.1, 1.1, 0xcfd3d8, 0, 1.1, CLERK_Z + 1.5));
  // Hebebühne rechts mit Limousine
  // Wagen liegt längs (x), die Säulen stehen daneben (z), die Tragarme darunter
  for (const dz of [-1.45, 1.45]) { group.add(box(0.35, 3.1, 0.35, 0x1f5fbf, 4.3, 1.6, 1.4 + dz), box(0.5, 0.15, 0.5, 0x2a2d31, 4.3, 0.18, 1.4 + dz)); }
  group.add(box(3.4, 0.2, 0.3, 0x6a7077, 4.3, 1.15, 0.85), box(3.4, 0.2, 0.3, 0x6a7077, 4.3, 1.15, 1.95));
  const car = new Vehicle({ ...VEHICLE_SPECS.sedan, color: 0xc9302c }, 0, 0, 0);
  car.group.position.set(4.3, 1.3, 1.4); car.group.rotation.y = Math.PI / 2;
  group.add(car.group);
  // Werkzeugwand (Lochwand) und Werkzeugwagen
  group.add(box(3.9, 1.8, 0.06, 0xb8bcc2, -3.85, 2.0, -hz + 0.07)); // links neben dem Namensschild
  const tools = [0xc9302c, 0xf2c200, 0x2f80c8, 0x222222, 0xdddddd];
  for (let k = 0; k < 8; k++) group.add(box(0.1, 0.5 + (k % 3) * 0.12, 0.05, tools[k % tools.length], -5.5 + k * 0.48, 2.0 + (k % 2) * 0.35, -hz + 0.12));
  group.add(box(1.6, 1.2, 0.7, 0xc8321f, -5.4, 0.7, -hz + 0.5));
  for (let k = 0; k < 4; k++) group.add(box(1.5, 0.02, 0.02, 0x2a2d31, -5.4, 0.35 + k * 0.28, -hz + 0.86));
  // Reifenregal links
  group.add(box(0.5, 2.0, 5.2, 0x3b3f46, -hx + 0.4, 1.0, 0.3));
  for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) group.add(box(0.4, 0.45, 0.5, 0x1b1b1d, -hx + 0.75, 0.55 + r * 0.6, -1.7 + k * 1.15), box(0.2, 0.2, 0.52, 0x8a8f95, -hx + 0.75, 0.55 + r * 0.6, -1.7 + k * 1.15));
  // Ölfässer und Rolltor an der rechten Wand
  for (const [x, z] of [[hx - 1.0, -4.6], [hx - 1.0, -3.8], [hx - 1.0, -3.0]]) group.add(cyl(0.32, 0.95, 0x1f5fbf, x, 0.58, z), cyl(0.33, 0.06, 0x14407f, x, 1.08, z));
  group.add(box(0.1, 2.8, 3.6, 0x8d9298, hx - 0.07, 1.5, 3.0));
  for (let y = 0.3; y < 2.8; y += 0.3) group.add(box(0.14, 0.04, 3.6, 0x6a7077, hx - 0.1, 0.2 + y, 3.0));
  group.add(canvasPlane(2.2, 0.55, 256, 64, (g) => { g.fillStyle = '#1f5fbf'; g.fillRect(0, 0, 256, 64); g.fillStyle = '#f2c200'; g.font = '800 30px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('SERVICE', 128, 34); }, -5.2, 3.2, -hz + 0.08, { basic: true })); // links neben dem Ladenschild
}

/** Autohaus-Zusätze: Schachbrettboden, Pflanzen, Deckenstrahler über den Fahrzeugen. */
/** Ein Mesh aus vielen kleinen Quadern mit Vertexfarben (Waren, Schmuck): ein Zeichenaufruf statt Dutzender. */
const vcMat = new THREE.MeshLambertMaterial({ vertexColors: true });
const vcMesh = (parts: THREE.BufferGeometry[]) => new THREE.Mesh(merge(parts), vcMat);
const PRODUCT_COLORS = [0xd8342a, 0x2a6fd8, 0xf2c200, 0x2fa84f, 0xf07a1a, 0x8a3ad0, 0xeeeeee, 0x1a1a1a];

/** Tankstellen-Kiosk: Regale mit Waren, Kühlschränke mit Leuchttüren, Kaffeeautomat, Zeitungsständer, Zigaretten hinter der Kasse. */
function addKioskRoom(group: THREE.Group) {
  const { hx, hz } = ROOM;
  group.add(canvasPlane(hx * 2 - 0.1, hz * 2 - 0.1, 128, 128, checker('#d9dcdf', '#b8bcc0'), 0, 0.115, 0, { rotX: -Math.PI / 2, repeat: [hx * 0.8, hz * 0.8] }));
  // Theke mit Kasse, Lottoständer
  group.add(box(5.4, 1.05, 0.9, 0xe07b1a, 0, 0.55, CLERK_Z + 1.5), box(5.6, 0.1, 1.1, 0xeeeeee, 0, 1.1, CLERK_Z + 1.5));
  group.add(box(0.5, 0.3, 0.4, 0x2a2d31, 1.2, 1.3, CLERK_Z + 1.4), box(0.4, 0.22, 0.04, 0x6ad0ff, 1.2, 1.5, CLERK_Z + 1.2));
  group.add(box(0.7, 0.5, 0.3, 0xd8342a, -1.6, 1.4, CLERK_Z + 1.6));
  const goods: THREE.BufferGeometry[] = [];
  let c = 0;
  const col = () => PRODUCT_COLORS[((c = (c + 1) | 0) * 5 + (c >> 2)) % PRODUCT_COLORS.length]; // alle Farben, ohne festes Muster
  // Zigarettenregal hinter dem Verkäufer
  goods.push(vbox(4.2, 1.2, 0.35, 0, 1.8, -hz + 0.2, 0x5a4632)); // unter dem Schild
  for (let r = 0; r < 4; r++) for (let k = 0; k < 14; k++) goods.push(vbox(0.22, 0.22, 0.1, -1.95 + k * 0.3, 1.35 + r * 0.3, -hz + 0.42, col()));
  // Zwei Regalgondeln links und rechts des Gangs zur Theke
  for (const sx of [-1, 1]) {
    const gx = sx * 4.2;
    goods.push(vbox(0.5, 1.5, 3.2, gx, 0.75, 2.0, 0x4a5a6a), vbox(0.92, 0.12, 3.22, gx, 0.08, 2.0, 0x2a3440), vbox(0.94, 0.08, 3.3, gx, 1.54, 2.0, 0xe07b1a));
    for (let lv = 0; lv < 3; lv++) goods.push(vbox(0.92, 0.04, 3.2, gx, 0.2 + lv * 0.45, 2.0, 0xb8bcc0)); // Fachböden
    for (const face of [-1, 1]) for (let lv = 0; lv < 3; lv++) for (let k = 0; k < 7; k++) {
      goods.push(vbox(0.18, 0.28 - (k % 3) * 0.04, 0.36, gx + face * 0.35, 0.36 + lv * 0.45 - (k % 3) * 0.02, 0.65 + k * 0.45, col()));
    }
  }
  // Kühlschränke an der linken Wand: Rahmen, Leuchtfläche, Flaschen
  goods.push(vbox(0.9, 0.25, 5.8, -hx + 0.45, 0.12, 1.75, 0xdfe3e6), vbox(0.9, 0.2, 5.8, -hx + 0.45, 2.2, 1.75, 0xdfe3e6)); // Sockel, Blende
  for (const z of [-1.15, 4.65]) goods.push(vbox(0.9, 2.3, 0.1, -hx + 0.45, 1.15, z, 0xdfe3e6)); // Seitenwände
  for (let lv = 0; lv < 4; lv++) {
    goods.push(vbox(0.6, 0.03, 5.7, -hx + 0.45, 0.3 + lv * 0.5, 1.75, 0x9aa0a6)); // Fachboden
    for (let k = 0; k < 15; k++) goods.push(vcylBottle(-hx + 0.5, 0.315 + lv * 0.5, -0.8 + k * 0.38, col())); // steht auf dem Fachboden
  }
  // Kaffeeautomat und Zeitungsständer rechts
  goods.push(vbox(1.0, 1.0, 2.6, hx - 0.5, 0.5, 1.4, 0x8a6a3c), vbox(0.6, 0.9, 0.6, hx - 0.5, 1.45, 0.8, 0x2a2d31), vbox(0.5, 0.5, 0.5, hx - 0.5, 1.25, 2.0, 0x9aa0a6));
  goods.push(vbox(0.5, 1.2, 1.4, hx - 0.4, 0.6, 4.1, 0x3a3f47));
  for (let k = 0; k < 4; k++) goods.push(vbox(0.06, 0.4, 0.3, hx - 0.68, 0.5 + k * 0.25, 3.7 + (k % 2) * 0.6, k % 2 ? 0xeeeeee : 0xf2e6c8));
  group.add(vcMesh(goods));
  group.add(glowBox(0.04, 1.85, 5.6, 0xd8f4ff, -hx + 0.12, 1.2, 1.75)); // beleuchtete Rückwand
  group.add(glassBox(0.04, 1.95, 5.7, -hx + 0.88, 1.2, 1.75, 0xcfe8f0, 0.25)); // Glastüren
  for (let k = 1; k < 4; k++) group.add(box(0.06, 1.95, 0.05, 0xc9ced3, -hx + 0.9, 1.2, -1.1 + k * 1.43));
  for (const x of [-4.2, 0, 4.2]) group.add(glowBox(2.4, 0.06, 0.5, 0xf4f8ff, x, 3.9, 1.5));
}

/** Flasche als kleiner Zylinder (Kühlschrank), y = Unterkante. */
const vcylBottle = (x: number, y: number, z: number, color: number) => vcyl(0.08, 0.08, 0.32, x, y, z, color, 6);

/** Schaufenster des Juweliers: Sockel, Glashaube und leuchtender Boden; Schmuck kommt in `items`. */
const VITRINES: [number, number][] = [[-5.2, -0.4], [-5.2, 1.7], [-5.2, 3.8], [5.2, -0.4], [5.2, 1.7], [5.2, 3.8]];

/** Juwelier: Vitrinen mit Ringen, Ketten und Steinen, Glastheke, Tresortür, Spiegel, Teppich und Kronleuchter. */
function addJewelryRoom(group: THREE.Group) {
  const { hx, hz } = ROOM;
  group.add(box(5.0, 0.02, hz * 2 - 2.0, 0x5a1e2a, 0, 0.11, 0.6)); // Läufer zur Theke
  const solid: THREE.BufferGeometry[] = [], items: THREE.BufferGeometry[] = [];
  const GOLD = 0xd4af37, SILVER = 0xd8dde2, GEMS = [0xe0204a, 0x2a6fd8, 0x2fc070, 0xf8f8ff];
  let c = 0;
  const gem = () => GEMS[(c = (c + 1) % GEMS.length)];
  /** Schmuckstücke auf einer Fläche (Mitte x/z, Breite w, Tiefe d, Höhe y). */
  const jewels = (x: number, y: number, z: number, w: number, d: number) => {
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
      const px = x - w / 2 + (i + 0.5) * (w / 4), pz = z - d / 2 + (j + 0.5) * (d / 2), kind = (i + j * 3) % 3;
      if (kind === 0) items.push(vcyl(0.07, 0.07, 0.03, px, y + 0.03, pz, (i + j) % 2 ? GOLD : SILVER, 8), vbox(0.04, 0.04, 0.04, px, y + 0.07, pz, gem())); // Ring mit Stein
      else if (kind === 1) items.push(vbox(0.06, 0.22, 0.02, px, y + 0.12, pz, 0x2a2a2a), vbox(0.16, 0.03, 0.03, px, y + 0.2, pz, GOLD), vbox(0.05, 0.05, 0.03, px, y + 0.08, pz, gem())); // Kette auf Büste
      else items.push(vbox(0.1, 0.06, 0.1, px, y + 0.04, pz, gem()));
    }
  };
  // Theke: Holzsockel, Glasaufsatz, Schmuck darin
  solid.push(vbox(5.4, 0.9, 0.9, 0, 0.45, CLERK_Z + 1.5, 0x3a2418), vbox(5.5, 0.06, 1.0, 0, 0.92, CLERK_Z + 1.5, 0xc9a227));
  jewels(-1.4, 0.95, CLERK_Z + 1.5, 2.2, 0.7); jewels(1.4, 0.95, CLERK_Z + 1.5, 2.2, 0.7);
  group.add(glassBox(5.3, 0.4, 0.85, 0, 1.15, CLERK_Z + 1.5, 0xcfe8f0, 0.22));
  for (const [x, z] of VITRINES) {
    solid.push(vbox(1.4, 0.9, 0.9, x, 0.45, z, 0x2a1a14), vbox(1.44, 0.05, 0.94, x, 0.92, z, GOLD));
    jewels(x, 0.95, z, 1.2, 0.7);
    group.add(glassBox(1.36, 0.45, 0.86, x, 1.18, z, 0xcfe8f0, 0.22));
  }
  // Tresortür hinten links, Spiegel an den Seitenwänden
  solid.push(vbox(1.6, 2.2, 0.12, -5.6, 1.2, -hz + 0.08, 0x7a8088), vbox(0.7, 0.7, 0.08, -5.6, 1.3, -hz + 0.18, 0x5a6068, Math.PI / 4)); // Tür, Drehscheibe
  for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; solid.push(rod(-5.6, 1.3, -hz + 0.24, -5.6 + Math.cos(a) * 0.45, 1.3 + Math.sin(a) * 0.45, -hz + 0.24, 0.025, 0xc9ced3)); }
  for (const sx of [-1, 1]) solid.push(vbox(0.04, 1.8, 1.6, sx * (hx - 0.09), 1.8, -1.6, 0xb8d4e0), vbox(0.06, 1.95, 1.75, sx * (hx - 0.04), 1.8, -1.6, GOLD)); // Spiegel vor dem Goldrahmen
  // Pflanzen an der Tür
  for (const sx of [-1, 1]) solid.push(vcyl(0.3, 0.25, 0.5, sx * (hx - 0.9), 0.1, hz - 1.0, 0x2a1a14, 10), vbox(0.6, 0.8, 0.6, sx * (hx - 0.9), 0.9, hz - 1.0, 0x2f7a3a));
  group.add(vcMesh(solid), vcMesh(items));
  // Kronleuchter
  for (const x of [-3.5, 3.5]) { group.add(box(0.03, 0.6, 0.03, GOLD, x, 3.7, 1.6)); for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; group.add(glowBox(0.1, 0.16, 0.1, 0xfff0c8, x + Math.cos(a) * 0.4, 3.35, 1.6 + Math.sin(a) * 0.4)); } }
}

function addDealerExtras(group: THREE.Group) {
  const { hx, hz } = ROOM;
  group.add(canvasPlane(hx * 2 - 0.1, hz * 2 - 0.1, 128, 128, checker('#3a3f47', '#6b727c'), 0, 0.115, 0, { rotX: -Math.PI / 2, repeat: [hx * 0.5, hz * 0.4] }));
  for (const [x, z] of [[-hx + 0.9, hz - 1.2], [hx - 0.9, hz - 1.2], [-hx + 0.9, -hz + 1.0], [hx - 0.9, -hz + 1.0]]) { group.add(cyl(0.3, 0.5, 0x5a3a24, x, 0.35, z)); group.add(box(0.7, 0.9, 0.7, 0x2f8f3a, x, 1.0, z)); }
  for (const z of [-3.9, -1.3, 1.3, 3.9]) for (const x of [-4.6, 4.6]) group.add(glowBox(1.6, 0.06, 0.4, 0xfff4d0, x, 3.85, z));
}

/** Bausteine für ausgelagerte Räume (fbiFloors.ts). */
const kit: RoomKit = { plane: canvasPlane, glow: glowBox, mat: vcMat };
const cupGeo = new THREE.CylinderGeometry(0.04, 0.032, 0.11, 8), cupMat = new THREE.MeshLambertMaterial({ color: 0xf4f0e6 });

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

  // Einrichtung je Geschäftsart (Zuhause: Wohnraum mit Bett, Schrank, Tresor und Garagenplatz)
  if (kind === 'house' || kind === 'office' || kind === 'school' || kind === 'kinder' || kind === 'church' || kind === 'library' || kind === 'cafe' || kind === 'gym') addPrivateRoom(group, kind);
  else if (kind === 'home') addHomeRoom(group);
  else if (kind === 'food') addFoodRoom(group);
  else if (kind === 'gun') addGunRoom(group);
  else if (kind === 'garage') addGarageRoom(group);
  else if (kind === 'hospital') addHospitalRoom(group);
  else if (kind === 'fbi') addFbiRoom(group);
  else if (kind === 'fbi2') addOpsFloor(group, kit);
  else if (kind === 'fbi3') addEvidenceRoom(group, kit);
  else if (kind === 'airport') addTerminalHall(group);
  else if (kind === 'tower') addTowerRoom(group);
  else if (kind === 'bank' || kind === 'prison' || kind === 'police' || kind === 'military' || kind === 'realtor' || kind === 'hangar' || kind === 'barracks' || kind === 'armory' || kind === 'infirmary' || kind === 'hotel' || kind === 'bounty') addServiceRoom(group, kind);
  else if (kind === 'fire') addFireRoom(group);
  else if (kind === 'rescue') addRescueRoom(group);
  else if (kind === 'station') addStationHall(group);
  else if (kind === 'kiosk') addKioskRoom(group);
  else if (kind === 'jewelry') addJewelryRoom(group);
  else { // Autohaus (und Ersatz für Arten ohne eigene Einrichtung)
    group.add(box(5.4, 1.05, 0.9, t.accent, 0, 0.55, CLERK_Z + 1.5));
    group.add(box(5.6, 0.1, 1.1, 0xdddddd, 0, 1.1, CLERK_Z + 1.5));
    addShowroom(group);
    addDealerExtras(group);
  }

  if (['kiosk', 'food', 'gun', 'garage', 'dealer', 'bank', 'jewelry', 'realtor'].includes(kind)) addShopExtras(group, kind);
  if (LIFTS[kind]) addLiftDoor(group, LIFTS[kind]!.floors.find((f) => f.kind === kind)!.label, kit);
  const details = detailGeometry(kind);
  if (details) group.add(new THREE.Mesh(details, vcMat));

  // Schild an der Rückwand und Tür
  const plate = nameplate(SHOPS[kind].name, t.accent);
  plate.position.set(0, 3.0, -hz + 0.06);
  group.add(plate);
  group.add(box(2.2, 2.6, 0.12, 0x2a1f16, 0, 1.3, hz - 0.06));
  const exit = box(2.2, 0.3, 0.14, 0x28e060, 0, 2.85, hz - 0.08);
  (exit.material as THREE.MeshLambertMaterial).emissive.setHex(0x28e060);
  group.add(exit);

  // Verkäufer
  const clerk = createHuman(kind === 'fbi2' ? { shirt: 0x2a3140, pants: 0x1c212b, skin: 0xc98f68, scale: 1.04, top: 2, female: true, hairStyle: 5, hair: 0x2a1a12, accent: 0xf2f2ee } : { shirt: kind === 'fbi' ? 0x111318 : t.accent, pants: kind === 'fbi' ? 0x111318 : 0x222833, skin: 0xe0b48c, scale: kind === 'fbi' ? 1.04 : 1.1, top: 2, accent: kind === 'fbi' ? 0xf2f2ee : 0xf2f2f2, glasses: kind === 'fbi' });
  clerk.group.position.set(0, 0.1, CLERK_Z + 0.4);
  clerk.group.rotation.y = 0; // blickt zur Tür (+z)
  clerk.group.visible = kind !== 'home' && kind !== 'house' && kind !== 'office' && kind !== 'school' && kind !== 'kinder' && kind !== 'church' && kind !== 'library' && kind !== 'gym';
  group.add(clerk.group);

  // Licht nur mit begrenzter Reichweite, damit die Stadt darüber nicht beeinflusst wird
  // tiefer und schwächer als zuvor: die Decke überstrahlte direkt über den Lampen
  const l1 = new THREE.PointLight(0xfff0d8, 14, 16, 1.2);
  l1.position.set(0, h - 1.1, -1.5);
  const l2 = new THREE.PointLight(0xfff0d8, 11, 16, 1.2);
  l2.position.set(0, h - 1.1, 2.5);
  group.add(l1, l2);
  let guard: Human | undefined;
  if (kind === 'bank' || kind === 'police') {
    guard = createHuman({ shirt: 0x1b2a44, pants: 0x1b2a44, skin: 0xe0b48c, scale: 1.12, top: 3, accent: 0xf2f2f2 });
    guard.group.position.set(kind === 'police' ? 1.2 : -3.2, 0.1, kind === 'police' ? 2.4 : 1.2); // in der Wache neben dem Tresen, nicht in der Zelle
    guard.group.rotation.y = 0; // blickt zur Tür
    group.add(guard.group);
  }
  /** Sitzende mit Becher (Imbiss, Café): Gelenke des rechten Arms für die Trinkbewegung. */
  const drinkers: { i: number; arm: THREE.Object3D; elbow: THREE.Object3D }[] = [];
  const guests = (GUESTS[kind] ?? []).map((p, i) => {
    const g = createHuman(randomLook());
    g.group.position.set(p.x, p.seat === undefined ? 0.1 : p.seat - 0.5, p.z); // Sitzpose senkt die Hüfte auf gut 0,5 m
    g.group.rotation.y = p.ry;
    g.sit(p.seat === undefined ? 0 : 1);
    g.animate(0, 0);
    if (p.seat !== undefined && (kind === 'food' || kind === 'cafe')) {
      g.hold(new THREE.Mesh(cupGeo, cupMat));
      drinkers.push({ i, arm: g.group.getObjectByName('armR')!, elbow: g.group.getObjectByName('elbowR')! });
    }
    group.add(g.group);
    return g;
  });
  let time = 0;
  const update = (dt: number, scared: boolean, clerkBusy: boolean) => {
    time += dt;
    for (const g of guests) { g.handsUp(scared ? 1 : 0); g.animate(0, dt); }
    if (!scared) for (const d of drinkers) { // nach animate: das setzt die Arme jedes Bild neu
      const k = guestSip(d.i, time);
      d.arm.rotation.x += (-0.55 - d.arm.rotation.x) * k; d.arm.rotation.z += (-0.35 - d.arm.rotation.z) * k;
      d.elbow.rotation.x += (-2.3 - d.elbow.rotation.x) * k;
    }
    if (!scared && !clerkBusy) clerk.animate(0, dt);
  };
  return { kind, group, clerk, guard, guests, update };
}
