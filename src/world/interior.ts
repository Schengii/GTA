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
  hotel: { wall: 0xf3ecdc, floor: 0x7d6a58, accent: 0xb57edc },
  house: { wall: 0xefe6d6, floor: 0x9a7a52, accent: 0xc9473a },
  office: { wall: 0xe4e8ee, floor: 0x5a6068, accent: 0x6f8fb0 },
  school: { wall: 0xeadfc9, floor: 0x8a6a48, accent: 0xb5523a },
  kinder: { wall: 0xfdf1d0, floor: 0x7fc8a9, accent: 0xf08a9c },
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

export interface Interior {
  kind: ShopKind;
  group: THREE.Group;
  clerk: Human;
  /** Wachmann (nur Bank): schießt bei einem Überfall. */
  guard?: Human;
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

/** Begehbare Gebäude ohne Verkäufer: Einrichtung je Art (Wohnhaus, Büro mit Schreibtischen, Klassenzimmer, Kindergarten). */
/** Geparktes Auto als Dekoration im Innenraum (Garage, Tiefgarage). */
function parkCar(group: THREE.Group, key: keyof typeof VEHICLE_SPECS, x: number, z: number, heading: number) {
  const v = new Vehicle(VEHICLE_SPECS[key], 0, 0, 0);
  v.group.position.set(x, 0.12, z);
  v.group.rotation.y = heading;
  group.add(v.group);
}

function addPrivateRoom(group: THREE.Group, kind: 'house' | 'office' | 'school' | 'kinder') {
  const { hx, hz } = ROOM;
  const acc = THEME[kind].accent;
  const plant = (x: number, z: number) => group.add(box(0.5, 0.9, 0.5, 0x2f6a3a, x, 0.5, z));
  if (kind === 'house') {
    group.add(box(2.6, 0.5, 1.0, 0x6a7a9a, -4.5, 0.3, -3.6), box(2.6, 0.55, 0.25, 0x6a7a9a, -4.5, 0.75, -4.0)); // Sofa
    group.add(box(1.2, 0.45, 0.8, 0x6a4a2a, -4.5, 0.25, -2.4)); // Couchtisch
    group.add(box(1.6, 0.9, 0.5, 0x1d1f24, -4.5, 1.1, -hz + 0.3)); // Fernseher
    group.add(box(2.4, 0.5, 2.0, 0xe6e0f0, 5.2, 0.3, -3.6), box(2.4, 0.6, 0.2, 0x8a5a3a, 5.2, 0.6, -4.7)); // Bett
    group.add(box(3.2, 0.95, 0.7, 0xdad6cc, 0.8, 0.5, -hz + 0.5)); // Küchenzeile
    group.add(box(1.8, 0.1, 1.0, 0x7a5a3a, 0.5, 0.78, -0.5)); // Esstisch
    for (const dx of [-0.6, 1.6]) group.add(box(0.45, 0.5, 0.45, 0x5a3a22, dx, 0.3, -0.5));
    parkCar(group, 'hatch', -5.6, 2.6, 0); // Familienwagen in der Einfahrt
    plant(hx - 0.9, 3.5);
  } else if (kind === 'office') {
    for (const x of [-5, -1.7, 1.7, 5]) for (const z of [-3.2, 0.2]) {
      group.add(box(2.0, 0.08, 0.9, 0x8a8e96, x, 0.8, z)); // Schreibtisch
      group.add(box(0.6, 0.4, 0.06, 0x14171c, x, 1.1, z - 0.25)); // Bildschirm
      group.add(box(0.5, 0.5, 0.5, 0x2a3440, x, 0.3, z + 0.7)); // Stuhl
    }
    group.add(box(3.6, 0.9, 0.5, acc, 0, 0.5, -hz + 0.3)); // Aktenregal
    group.add(box(1.2, 1.6, 0.8, 0x9aa0a8, hx - 1.0, 0.9, -hz + 0.6)); // Drucker/Schrank
    parkCar(group, 'sedan', -5.2, 4.5, Math.PI / 2); parkCar(group, 'sport', 5.2, 4.5, -Math.PI / 2); // Firmenwagen
  } else if (kind === 'school') {
    group.add(box(6, 1.6, 0.1, 0x1f3a2c, 0, 1.9, -hz + 0.1)); // Tafel
    group.add(box(2.0, 0.08, 1.0, 0x6a4a2a, -3.6, 0.8, -3.6)); // Lehrerpult
    for (const x of [-5.2, -2.6, 0, 2.6, 5.2]) for (const z of [-1.2, 1.0]) {
      group.add(box(1.2, 0.07, 0.7, 0xc9a56a, x, 0.72, z)); // Schülertisch
      group.add(box(0.4, 0.45, 0.4, acc, x, 0.25, z + 0.55)); // Stuhl
    }
    group.add(box(0.3, 0.9, 3.0, 0x7a8088, -hx + 0.3, 0.5, 2.0)); // Garderobe
    parkCar(group, 'hatch', 5.4, 3.6, -Math.PI / 2); // Wagen der Lehrerin
  } else {
    for (const [x, z, c] of [[-4.6, -3.2, 0xf2c14e], [-1.2, -3.2, 0x7fc8a9], [2.2, -3.2, 0xf08a9c], [5.4, -3.2, 0x8ab6f0]] as const) {
      group.add(box(1.5, 0.08, 1.1, c, x, 0.5, z)); // niedriger Tisch
      group.add(box(0.4, 0.3, 0.4, 0xc9473a, x - 0.5, 0.2, z + 0.9), box(0.4, 0.3, 0.4, 0x2f80c8, x + 0.5, 0.2, z + 0.9)); // Hocker
    }
    group.add(box(3.4, 0.14, 2.8, 0xf08a9c, -3.0, 0.1, 1.2)); // Spielteppich
    for (let k = 0; k < 5; k++) group.add(box(0.4, 0.4, 0.4, [0xc9473a, 0x2f80c8, 0xf2c200, 0x3fa34d, 0xb455e0][k], -4.0 + k * 0.7, 0.34, 1.2 + (k % 2) * 0.6)); // Bauklötze
    group.add(box(0.5, 1.2, 3.2, 0xd9c28c, hx - 0.4, 0.7, 1.5)); // Spielzeugregal
  }
}

/** Einrichtungen: Tresen mit Schalterkraft und Ausstattung je Art (Krankenbetten, Zellen, Kartentisch, Abflugtafel). */
function addServiceRoom(group: THREE.Group, kind: 'bank' | 'hospital' | 'prison' | 'police' | 'military' | 'airport' | 'realtor' | 'tower' | 'hangar' | 'barracks' | 'armory' | 'infirmary' | 'hotel') {
  const { hx, hz } = ROOM;
  const acc = THEME[kind].accent;
  group.add(box(5.4, 1.05, 0.9, acc, 0, 0.55, CLERK_Z + 1.5));
  group.add(box(5.6, 0.1, 1.1, 0xdddddd, 0, 1.1, CLERK_Z + 1.5));
  if (kind === 'hotel') {
    group.add(box(2.4, 0.5, 0.9, 0x8a5a7a, -5.5, 0.3, 3.0), box(2.4, 0.5, 0.25, 0x8a5a7a, -5.5, 0.7, 3.4)); // Sofa
    group.add(box(0.8, 0.5, 0.8, 0x5a4a3a, -5.5, 0.28, 1.7)); // Couchtisch
    for (let k = 0; k < 6; k++) group.add(box(0.14, 0.2, 0.05, 0xd9a8ff, -1.2 + k * 0.5, 2.2, -hz + 0.2)); // Schlüsselbrett
    group.add(box(0.5, 0.9, 0.5, 0x2f6a3a, hx - 0.9, 0.5, hz - 1.2)); // Pflanze
  } else if (kind === 'hospital') {
    for (const sx of [-1, 1]) for (const z of [1.0, 3.4]) {
      group.add(box(2.0, 0.5, 0.95, 0xf2f5f7, sx * 5.8, 0.4, z)); // Bett
      group.add(box(1.5, 0.12, 0.9, 0x5aa0d8, sx * 5.5, 0.7, z)); // Decke
      group.add(box(0.35, 0.1, 0.7, 0xffffff, sx * 6.65, 0.72, z)); // Kissen
      group.add(box(0.06, 1.7, 0.06, 0xc8ccd0, sx * 4.7, 0.95, z + 0.55)); // Infusionsständer
    }
    group.add(box(0.5, 1.6, 0.12, 0xd0202a, 4.8, 2.9, -hz + 0.2), box(1.6, 0.5, 0.12, 0xd0202a, 4.8, 2.9, -hz + 0.2)); // rotes Kreuz (neben dem Schild)
  } else if (kind === 'prison' || kind === 'police') {
    if (kind === 'police') for (let k = 0; k < 4; k++) group.add(box(0.8, 1.1, 0.04, k % 2 ? 0xf2e6c8 : 0xe8dcb0, 1.6 + k * 1.1, 2.2, -hz + 0.2), box(0.5, 0.5, 0.045, 0x6a5a48, 1.6 + k * 1.1, 2.4, -hz + 0.22)); // Fahndungsplakate
    for (const z of [1.2, 3.4]) { // Zellen: Gitterstäbe an der linken Seite
      for (let k = 0; k < 7; k++) group.add(box(0.06, 2.6, 0.06, 0x2a2c30, -4.0, 1.4, z - 1.0 + k * 0.33));
      group.add(box(0.12, 0.12, 2.2, 0x2a2c30, -4.0, 2.7, z + 0.1));
      group.add(box(1.6, 0.35, 0.7, 0x6a5a48, -6.6, 0.3, z)); // Pritsche
    }
    group.add(box(1.4, 0.8, 0.7, 0x4a4036, 4.8, 0.45, 2.0), box(1.4, 0.05, 0.9, 0x887a68, 4.8, 0.9, 2.0)); // Schreibtisch
    group.add(box(0.9, 0.9, 0.9, 0x5a5d62, 6.8, 0.5, 0.2)); // Aktenschrank
  } else if (kind === 'military') {
    group.add(box(3.6, 0.15, 1.9, 0x4a5a3a, -5.2, 0.95, 0.4)); // Kartentisch
    for (const sx of [-1, 1]) group.add(box(0.15, 0.9, 0.15, 0x333333, -5.2 + sx * 1.6, 0.5, 0.4));
    group.add(canvasPlane(3.2, 1.5, 128, 64, (g) => { g.fillStyle = '#3d5a2c'; g.fillRect(0, 0, 128, 64); g.strokeStyle = '#d9d0a0'; g.lineWidth = 2; g.strokeRect(10, 8, 108, 48); g.fillStyle = '#c9302c'; g.fillRect(70, 22, 8, 8); }, -5.2, 1.04, 0.4, { rotX: -Math.PI / 2 }));
    for (let k = 0; k < 4; k++) group.add(box(0.12, 1.2, 0.5, 0x222426, ROOM.hx - 0.3, 1.5, -2.6 + k * 0.7)); // Gewehrständer
    for (const [x, z] of [[5.2, 3.6], [6.2, 3.6], [5.7, 3.6]] as const) group.add(box(0.9, 0.7, 0.9, 0x5a6444, x, 0.45, z)); // Kisten
    group.add(box(0.1, 2.6, 0.1, 0xcfd2d6, -hx + 0.5, 1.4, -hz + 0.5), box(1.5, 0.9, 0.04, 0x3a5a2a, -hx + 1.3, 2.4, -hz + 0.5)); // Flagge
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
    for (let k = 0; k < 3; k++) group.add(glowBox(1.5, 1.0, 0.05, [0xe8c64a, 0xf2f2f2, 0xd8c8a0][k], -3.6 + k * 1.9, 2.4, -hz + 0.25)); // Aushänge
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
  for (const x of [-4.5, -1.5, 1.5, 4.5]) { group.add(box(0.03, 0.8, 0.03, 0x222222, x, 3.6, 1.0)); group.add(glowBox(0.7, 0.14, 0.7, 0xffe9a8, x, 3.2, 1.0)); }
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
  for (const z of [-2.4, 0.4, 3.2]) group.add(canvasPlane(1.3, 1.3, 128, 128, target, -hx + 0.07, 2.0, z, { rotY: Math.PI / 2, basic: true }));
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
  for (const dx of [-1.3, 1.3]) { group.add(box(0.35, 3.1, 0.35, 0x1f5fbf, 4.3 + dx, 1.6, 1.4), box(0.5, 0.15, 0.5, 0x2a2d31, 4.3 + dx, 0.18, 1.4)); }
  group.add(box(0.35, 0.2, 3.0, 0x6a7077, 3.0, 1.15, 1.4), box(0.35, 0.2, 3.0, 0x6a7077, 5.6, 1.15, 1.4));
  const car = new Vehicle({ ...VEHICLE_SPECS.sedan, color: 0xc9302c }, 0, 0, 0);
  car.group.position.set(4.3, 1.3, 1.4); car.group.rotation.y = Math.PI / 2;
  group.add(car.group);
  // Werkzeugwand (Lochwand) und Werkzeugwagen
  group.add(box(7.0, 1.8, 0.06, 0xb8bcc2, -2.2, 2.0, -hz + 0.07));
  const tools = [0xc9302c, 0xf2c200, 0x2f80c8, 0x222222, 0xdddddd];
  for (let k = 0; k < 14; k++) group.add(box(0.1, 0.5 + (k % 3) * 0.12, 0.05, tools[k % tools.length], -5.4 + k * 0.5, 2.0 + (k % 2) * 0.35, -hz + 0.12));
  group.add(box(1.6, 1.2, 0.7, 0xc8321f, -5.4, 0.7, -hz + 0.5));
  for (let k = 0; k < 4; k++) group.add(box(1.5, 0.02, 0.02, 0x2a2d31, -5.4, 0.35 + k * 0.28, -hz + 0.86));
  // Reifenregal links
  group.add(box(0.5, 2.0, 5.2, 0x3b3f46, -hx + 0.4, 1.0, 0.3));
  for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) group.add(box(0.4, 0.45, 0.5, 0x1b1b1d, -hx + 0.75, 0.55 + r * 0.6, -1.7 + k * 1.15), box(0.2, 0.2, 0.52, 0x8a8f95, -hx + 0.75, 0.55 + r * 0.6, -1.7 + k * 1.15));
  // Ölfässer und Rolltor an der rechten Wand
  for (const [x, z] of [[hx - 1.0, -4.6], [hx - 1.0, -3.8], [hx - 1.0, -3.0]]) group.add(cyl(0.32, 0.95, 0x1f5fbf, x, 0.58, z), cyl(0.33, 0.06, 0x14407f, x, 1.08, z));
  group.add(box(0.1, 2.8, 3.6, 0x8d9298, hx - 0.07, 1.5, 3.0));
  for (let y = 0.3; y < 2.8; y += 0.3) group.add(box(0.14, 0.04, 3.6, 0x6a7077, hx - 0.1, 0.2 + y, 3.0));
  group.add(canvasPlane(2.2, 0.55, 256, 64, (g) => { g.fillStyle = '#1f5fbf'; g.fillRect(0, 0, 256, 64); g.fillStyle = '#f2c200'; g.font = '800 30px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('SERVICE', 128, 34); }, -2.2, 3.3, -hz + 0.08, { basic: true }));
}

/** Autohaus-Zusätze: Schachbrettboden, Pflanzen, Deckenstrahler über den Fahrzeugen. */
function addDealerExtras(group: THREE.Group) {
  const { hx, hz } = ROOM;
  group.add(canvasPlane(hx * 2 - 0.1, hz * 2 - 0.1, 128, 128, checker('#3a3f47', '#6b727c'), 0, 0.115, 0, { rotX: -Math.PI / 2, repeat: [hx * 0.5, hz * 0.4] }));
  for (const [x, z] of [[-hx + 0.9, hz - 1.2], [hx - 0.9, hz - 1.2], [-hx + 0.9, -hz + 1.0], [hx - 0.9, -hz + 1.0]]) { group.add(cyl(0.3, 0.5, 0x5a3a24, x, 0.35, z)); group.add(box(0.7, 0.9, 0.7, 0x2f8f3a, x, 1.0, z)); }
  for (const z of [-3.9, -1.3, 1.3, 3.9]) for (const x of [-4.6, 4.6]) group.add(glowBox(1.6, 0.06, 0.4, 0xfff4d0, x, 3.85, z));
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

  // Einrichtung je Geschäftsart (Zuhause: Wohnraum mit Bett, Schrank, Tresor und Garagenplatz)
  if (kind === 'house' || kind === 'office' || kind === 'school' || kind === 'kinder') addPrivateRoom(group, kind);
  else if (kind === 'home') addHomeRoom(group);
  else if (kind === 'food') addFoodRoom(group);
  else if (kind === 'gun') addGunRoom(group);
  else if (kind === 'garage') addGarageRoom(group);
  else if (kind === 'bank' || kind === 'hospital' || kind === 'prison' || kind === 'police' || kind === 'military' || kind === 'airport' || kind === 'realtor' || kind === 'tower' || kind === 'hangar' || kind === 'barracks' || kind === 'armory' || kind === 'infirmary' || kind === 'hotel') addServiceRoom(group, kind);
  else {
    group.add(box(5.4, 1.05, 0.9, t.accent, 0, 0.55, CLERK_Z + 1.5));
    group.add(box(5.6, 0.1, 1.1, 0xdddddd, 0, 1.1, CLERK_Z + 1.5));
    addShowroom(group);
    addDealerExtras(group);
  }

  // Schild an der Rückwand und Tür
  const plate = nameplate(SHOPS[kind].name, t.accent);
  plate.position.set(0, 3.0, -hz + 0.06);
  group.add(plate);
  group.add(box(2.2, 2.6, 0.12, 0x2a1f16, 0, 1.3, hz - 0.06));
  const exit = box(2.2, 0.3, 0.14, 0x28e060, 0, 2.85, hz - 0.08);
  (exit.material as THREE.MeshLambertMaterial).emissive.setHex(0x28e060);
  group.add(exit);

  // Verkäufer
  const clerk = createHuman({ shirt: t.accent, pants: 0x222833, skin: 0xe0b48c, scale: 1.1, top: 2, accent: 0xf2f2f2 });
  clerk.group.position.set(0, 0.1, CLERK_Z + 0.4);
  clerk.group.rotation.y = 0; // blickt zur Tür (+z)
  clerk.group.visible = kind !== 'home' && kind !== 'house' && kind !== 'office' && kind !== 'school' && kind !== 'kinder';
  group.add(clerk.group);

  // Licht nur mit begrenzter Reichweite, damit die Stadt darüber nicht beeinflusst wird
  // tiefer und schwächer als zuvor: die Decke überstrahlte direkt über den Lampen
  const l1 = new THREE.PointLight(0xfff0d8, 32, 16, 1.2);
  l1.position.set(0, h - 1.1, -1.5);
  const l2 = new THREE.PointLight(0xfff0d8, 25, 16, 1.2);
  l2.position.set(0, h - 1.1, 2.5);
  group.add(l1, l2);
  let guard: Human | undefined;
  if (kind === 'bank' || kind === 'police') {
    guard = createHuman({ shirt: 0x1b2a44, pants: 0x1b2a44, skin: 0xe0b48c, scale: 1.12, top: 3, accent: 0xf2f2f2 });
    guard.group.position.set(kind === 'police' ? 1.2 : -3.2, 0.1, kind === 'police' ? 2.4 : 1.2); // in der Wache neben dem Tresen, nicht in der Zelle
    guard.group.rotation.y = 0; // blickt zur Tür
    group.add(guard.group);
  }
  return { kind, group, clerk, guard };
}

/** Hält eine Weltposition innerhalb des Raums (Mittelpunkt cx,cz). */
export function clampToRoom(x: number, z: number, cx: number, cz: number, margin = 0.6) {
  return {
    x: Math.max(cx - ROOM.hx + margin, Math.min(cx + ROOM.hx - margin, x)),
    z: Math.max(cz - ROOM.hz + margin, Math.min(cz + ROOM.hz - margin, z)),
  };
}

/** Achsenparallele Möbelkörper (lokal zum Raummittelpunkt): Mitte x, z und halbe Ausdehnung. */
export interface InteriorBox { x: number; z: number; hx: number; hz: number }

/** Begehbare Möbel je Geschäftsart (nur der Bereich vor dem Tresen, hinter dem Tresen kommt man ohnehin nicht). */
export function interiorBoxes(kind: ShopKind): InteriorBox[] {
  const b = (x: number, z: number, hx: number, hz: number): InteriorBox => ({ x, z, hx, hz });
  const out: InteriorBox[] = [];
  if (kind === 'food') {
    for (const sx of [-1, 1]) for (const z of [0.4, 3.0]) out.push(b(sx * 5.8, z, 1.25, 0.65)); // Sitzecken
    for (const x of [-1.8, -0.6, 0.6, 1.8]) out.push(b(x, -0.4, 0.25, 0.25)); // Hocker
  } else if (kind === 'gun') {
    out.push(b(ROOM.hx - 0.4, 0.2, 0.3, 2.8)); // Gewehrständer
    out.push(b(-5.95, 4.3, 0.9, 0.3)); // Munitionskisten
  } else if (kind === 'garage') {
    out.push(b(4.3, 1.4, 1.6, 1.6)); // Hebebühne mit Wagen
    out.push(b(-ROOM.hx + 0.4, 0.3, 0.3, 2.6)); // Reifenregal
  } else if (kind === 'dealer') {
    const show: [keyof typeof VEHICLE_SPECS, number, number][] = [
      ['sport', -4.6, -3.9], ['taxi', -4.6, -1.3], ['suv', -4.6, 1.3], ['hatch', -4.6, 3.9],
      ['sedan', 4.6, -3.9], ['bike', 4.6, -1.3], ['pickup', 4.6, 1.3], ['scooter', 4.6, 3.9],
    ];
    for (const [key, x, z] of show) out.push(b(x, z, (VEHICLE_SPECS[key].length + 0.8) / 2, 1.2));
    for (const [x, z] of [[-ROOM.hx + 0.9, ROOM.hz - 1.2], [ROOM.hx - 0.9, ROOM.hz - 1.2]]) out.push(b(x, z, 0.4, 0.4)); // Pflanzen
  } else if (kind === 'hotel') {
    out.push(b(-5.5, 3.1, 1.3, 0.55), b(-5.5, 1.7, 0.45, 0.45));
  } else if (kind === 'home') {
    out.push(b(-1.5, 2.75, 1.3, 0.6), b(-1.5, 1.4, 0.6, 0.35)); // Sofa, Couchtisch
  } else if (kind === 'hospital') {
    for (const sx of [-1, 1]) for (const z of [1.0, 3.4]) out.push(b(sx * 5.8, z, 1.1, 0.55)); // Betten
  } else if (kind === 'prison' || kind === 'police') {
    out.push(b(-4.0, 2.3, 0.2, 1.5), b(4.8, 2.0, 0.8, 0.45), b(6.8, 0.2, 0.5, 0.5));
  } else if (kind === 'military') {
    out.push(b(-5.2, 0.4, 1.9, 1.0), b(5.7, 3.6, 1.0, 0.5));
  } else if (kind === 'airport') {
    for (const sx of [-1, 1]) for (let r = 0; r < 2; r++) out.push(b(sx * 5.4, 1.2 + r * 2.6, 0.4, 1.3));
  } else if (kind === 'tower') {
    out.push(b(0, -5.5, 5.5, 0.7), b(-5.2, 3.4, 0.5, 0.5), b(5.2, 3.4, 0.5, 0.5));
  } else if (kind === 'armory') {
    out.push(b(-5.7, 3.4, 1.0, 0.5), b(6.4, 3.6, 0.9, 0.5), b(5.6, 0.4, 1.3, 0.5), b(-2.4, -5.5, 4.4, 0.4));
  } else if (kind === 'infirmary') {
    for (const sx of [-1, 1]) for (const z of [0.8, 3.4]) out.push(b(sx * 5.8, z, 1.1, 0.55));
  } else if (kind === 'barracks') {
    for (const sx of [-1, 1]) for (const z of [0.6, 3.4]) out.push(b(sx * 5.8, z, 1.1, 0.55));
    out.push(b(0, 4.2, 1.3, 0.55), b(-4.5, -5.5, 2.0, 0.4));
  } else if (kind === 'hangar') {
    out.push(b(-5.2, -5.5, 1.9, 0.6), b(5.8, -5.5, 0.4, 0.4), b(-5.2, 3.9, 1.5, 0.3), b(5.0, 2.4, 0.9, 1.9));
  } else if (kind === 'bank') {
    out.push(b(-6.4, -5.2, 0.7, 0.6), b(-5.0, 0.8, 1.0, 0.75)); // Automat, Beratungstisch samt Stuhl
    for (const sx of [-1, 1]) out.push(b(sx * 7.2, 4.8, 0.45, 0.45)); // Pflanzen
  } else if (kind === 'realtor') {
    out.push(b(-5.2, 0.4, 1.9, 0.9), b(-5.8, 3.8, 0.6, 0.3), b(5.8, 3.8, 0.6, 0.3));
  }
  return out;
}

/** Schiebt einen Kreis (Spieler, Radius r) aus den Möbeln des Ladens heraus; (cx, cz) = Raummittelpunkt in der Welt. */
export function pushOutOfBoxes(x: number, z: number, cx: number, cz: number, kind: ShopKind, r = 0.4) {
  const boxes = interiorBoxes(kind);
  let px = x - cx, pz = z - cz;
  for (let pass = 0; pass < 2; pass++) {
    for (const o of boxes) {
      const nx = Math.max(o.x - o.hx, Math.min(o.x + o.hx, px)), nz = Math.max(o.z - o.hz, Math.min(o.z + o.hz, pz));
      const dx = px - nx, dz = pz - nz, d = Math.hypot(dx, dz);
      if (d >= r) continue;
      if (d > 1e-6) { px = nx + (dx / d) * r; pz = nz + (dz / d) * r; }
      else { // Mittelpunkt liegt im Möbel: auf dem kürzesten Weg hinaus
        const ex = o.hx - Math.abs(px - o.x), ez = o.hz - Math.abs(pz - o.z);
        if (ex < ez) px = o.x + Math.sign(px - o.x || 1) * (o.hx + r); else pz = o.z + Math.sign(pz - o.z || 1) * (o.hz + r);
      }
    }
  }
  return { x: cx + px, z: cz + pz };
}
