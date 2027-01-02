/** Innenräume der Läden und Wohnungen bauen (wird nachgeladen; Maße und Kollision in `interiorLayout.ts`). */
import * as THREE from 'three';
export { bonnShopsReady, loadBonnShops } from './furnishing';
import { createHuman, type Human, type HumanOpts, randomLook } from '../npc/human';
import { SHOPS, type ShopKind } from '../gameplay/shops';
import { VEHICLE_SPECS, Vehicle } from '../vehicles/vehicle';
import { CLERK_Z, ROOM, type Interior, roomOf } from './interiorLayout';
import { GUESTS, SALON, guestSip } from './interiorPlan';
import { armsRack } from './armsRack';
import { furnish } from './furnishing';
import { extrudeZ, type Geo, merge, rod, vbox, vcyl } from '../render/vcGeo';
import { isBonnKind } from '../gameplay/bonnShops';
import { addBonnRoom } from './bonnRooms';
import { detailGeometry } from './interiorDetails';
import { box, canvasPlane, glassBox, glowBox, rug } from './interiorKit';
import { buildShell, floorShadow, lightOf } from './roomShell';
import { buildPrison, WARDEN, type PrisonRig } from './prisonRoom';
import { LIFTS } from '../gameplay/floors';
import { addEvidenceRoom, addLiftDoor, addOpsFloor, type RoomKit } from './fbiFloors';
export * from './interiorLayout';
export * from './interiorPlan';

/** Akzentfarbe je Art: Tresen, Kleidung des Verkäufers. */
const ACCENT: Record<ShopKind, number> = {
  bakery: 0xf2efe6, clothes: 0x2a2a2e, shoes: 0x8a3a2c, optician: 0x2f5a6a, pharmacy: 0xf0f0ec, newsstand: 0xd8a020, grocery: 0x2f7a44, books: 0x4a5a42, flowers: 0x4f7a52, bikes: 0x2a5f8a, tech: 0x2f7ac8, doctor: 0xeef2f2, gifts: 0x8a4a5a, tavern: 0xe9e4d8,
  hotel: 0xb57edc,
  house: 0xc9473a,
  office: 0x6f8fb0,
  school: 0xb5523a,
  kinder: 0xf08a9c,
  church: 0xd8b23a,
  library: 0x8a3a34,
  cafe: 0xc4281c,
  gym: 0x2a9ac8,
  jewelry: 0xc9a227,
  barber: 0x2c4a7c,
  food: 0xf0a020,
  gun: 0xc8483a,
  garage: 0x2f80e0,
  dealer: 0x20b2aa,
  home: 0x3ddc84,
  hospital: 0xd0202a,
  prison: 0xe0a21f,
  market: 0x3fa34d,
  police: 0x2a6bff,
  fire: 0xc8281c,
  station: 0x1f4e8c,
  fbi: 0xd4ad35,
  fbi2: 0x24527a,
  fbi3: 0x7a6a3a,
  rescue: 0xe8453c,
  bounty: 0x7a1f1a,
  military: 0x6b8e3a,
  airport: 0x2f80e0,
  tower: 0x2f80e0,
  armory: 0x6b8e3a,
  infirmary: 0xd0202a,
  barracks: 0x6b8e3a,
  hangar: 0xe0a21f,
  realtor: 0xe8c64a,
  bank: 0x2e9e5b,
  kiosk: 0xe07b1a,
};


/** Begehbare Gebäude ohne Verkäufer: Einrichtung je Art (Wohnhaus, Büro mit Schreibtischen, Klassenzimmer, Kindergarten). */
/** Geparktes Auto als Dekoration im Innenraum (Garage, Tiefgarage). */
function addPrivateRoom(group: THREE.Group, kind: 'house' | 'office' | 'school' | 'kinder' | 'church' | 'library' | 'cafe' | 'gym') {
  const { hx, hz } = ROOM;
  const acc = ACCENT[kind];
  const f = furnish(), R = Math.PI / 2, plant = (x: number, z: number) => f.put('Pflanze', x, z, x, 0xb8a88c);
  if (kind === 'house') {
    f.put('Sofa', -4.5, -2.9, Math.PI, 0x5f7396).put('Sessel', -6.4, -2.2, Math.PI * 0.86, 0x8a6a4a).put('Couchtisch', -4.5, -4.0).put('Fernseher', -4.5, -hz + 0.36); // Blick zum Fernseher
    f.put('Bett', 5.2, -hz + 1.35, 0, 0x7d86b4).put('Nachttisch', 3.9, -hz + 0.4).put('Nachttisch', 6.5, -hz + 0.4);
    f.put('Kueche', 0.8, -hz + 0.55, 0, 0x9ab0a4);
    f.put('Esstisch', 0.5, -0.5);
    for (const x of [0.05, 0.95]) f.put('Stuhl', x, -1.2, 0, 0xc8b48c).put('Stuhl', x, 0.2, Math.PI, 0xc8b48c);
    group.add(rug(3.4, 2.4, -4.5, -3.5, 0x7a2f2a, 0xd8b27a), rug(2.6, 3.0, 0.5, -0.5, 0x33506a, 0xd8cba8), rug(1.5, 0.9, 0, 4.7, 0x5a5348, 0xb8a988, true)); // vor dem Sofa, unter dem Esstisch, an der Tür
    f.put('Sessel', -5.7, 3.7, 2.3, 0x4f7a5e).put('Couchtisch', -4.4, 4.3, 0.2, 0, [0.55, 1, 0.7]).put('Stehlampe', -6.7, 4.4); // Leseecke
    f.put('Kleiderschrank', 3.6, hz - 0.36, Math.PI).put('Schreibtisch', 5.8, 5.05, Math.PI, 0x8a5a3a, [0.85, 1, 0.9]).put('Stuhl', 5.8, 4.25, 0, 0xc8b48c); // Garderobe und Arbeitsplatz an der Vorderwand
    for (const z of [0.95, 2.26]) f.put('Buecherregal', -hx + 0.2, z, R);
    f.put('Stehlampe', -7.2, -3.4);
    plant(hx - 0.9, 3.5); plant(-hx + 0.7, 4.8);
  } else if (kind === 'office') {
    for (const x of [-5, -1.7, 1.7, 5]) for (const z of [-3.2, 0.2]) f.put('Schreibtisch', x, z, 0, [0x3a7ac8, 0xc0503a, 0x3a8a5a, 0xd8b23a][Math.round(x + z + 9) % 4]).put('Buerostuhl', x + 0.1, z + 0.75, Math.PI + 0.25 * Math.sin(x * 3 + z), 0x2f3f52);
    for (let k = 0; k < 5; k++) f.put('Aktenschrank', (k - 2) * 0.62, -hz + 0.36, 0, 0x9aa2aa);
    f.put('Buecherregal', hx - 1.2, -hz + 0.25);
    f.put('Konferenztisch', -4.6, 3.6); // Besprechung
    for (const x of [-5.6, -4.6, -3.6]) f.put('Buerostuhl', x, 2.6, 0, 0x2f3f52).put('Buerostuhl', x, 4.6, Math.PI, 0x2f3f52);
    f.put('Wasserspender', hx - 0.35, 4.2, -R);
    plant(hx - 0.9, 3.0); plant(-hx + 0.9, 0.9);
  } else if (kind === 'school') {
    group.add(box(6, 1.6, 0.1, 0x1f3a2c, 0, 1.9, -hz + 0.1)); // Tafel
    f.put('Schreibtisch', -3.6, -3.6, Math.PI, 0xc0503a).put('Buerostuhl', -3.6, -4.5, 0, 0x3a4048); // Lehrerpult, Blick zur Klasse
    for (const x of [-5.2, -2.6, 0, 2.6, 5.2]) for (const z of [-1.2, 1.0]) for (const s of [-1, 1]) {
      if (s < 0) f.put('Schultisch', x, z);
      f.put('Schalenstuhl', x + s * 0.28, z + 0.52, Math.PI, acc);
    }
    for (const z of [1.3, 4.2]) f.put('Spind', -hx + 0.3, z, R, 0x5a86a8);
    for (const z of [2.35, 3.66]) f.put('Buecherregal', hx - 0.2, z, -R);
    plant(hx - 0.8, -4.6);
  } else if (kind === 'cafe') {
    f.put('Tresen', 0, -2.2, 0, 0x7a5230, [1.28, 1, 1]); // Theke (der Verkäufer steht dahinter)
    f.put('Kaffeemaschine', -1.7, -2.3, Math.PI, 0xb03028, 1, 1.06).put('Kuchenplatte', 0.75, -2.1, 0, 0, 1, 1.06);
    for (const x of [-4.5, -1.5, 1.5, 4.5]) for (const z of [0.2, 3.2]) f.put('Cafetisch', x, z).put('Schalenstuhl', x - 0.75, z, R, 0xb8402c).put('Schalenstuhl', x + 0.75, z, -R, 0xb8402c);
    for (let k = 0; k < 12; k++) f.put('Wandbord', -5.5 + k, -hz, 0, 0x7a5230, 1, 1.24);
    for (const x of [-4.6, -2.5, 0.8, 4.2]) f.put('Pflanze', x, -hz + 0.17, x, 0xe0dcd0, 0.42, 1.24); // auf dem Wandbord
    plant(-hx + 0.8, -4.4); plant(hx - 0.8, -4.4);
  } else if (kind === 'gym') {
    for (const x of [-5.4, -3.2, -1.0]) f.put('Laufband', x, -3.5, 0, acc);
    group.add(box(5.4, 0.1, 2.2, 0x2a2d31, 5.0, 0.07, -3.2)); // Matte unter den Hantelbänken
    for (const x of [3.8, 6.4]) f.put('Hantelbank', x, -3.1, 0, 0x23272d, 1, 0.02);
    f.put('Kurzhanteln', hx - 0.5, 0.6, -R, 0xc4442c);
    for (let k = 0; k < 3; k++) group.add(box(0.75, 0.05, 1.9, [0x2f7f9a, 0x6a4a86, 0x3a7a58][k], -6.6 + k * 1.05, 0.13, 3.9)); // Yogamatten
    f.put('Wasserspender', -hx + 0.35, -1.4, R); plant(hx - 0.8, 4.6);
    group.add(box(5.4, 0.1, 3.0, 0x25282c, 4.6, 0.07, 2.6)); // Matte unter den Geräten
    f.put('Kraftstation', 3.1, 2.2, Math.PI, acc).put('Boxsack', 5.6, 2.4, -2.3, 0x8a2a20); // Kraftbereich rechts
    for (const x of [-5.4, -3.9]) f.put('Ergometer', x, 0.6, 0, acc);
    f.put('Rudergeraet', -2.3, 0.7, 0, acc);
    group.add(vcMesh([vbox(3.3, 1.5, 0.03, 0, 1.55, -hz + 0.09, 0xb9cbd6), ...[-1, 1].map((s) => vbox(0.05, 1.6, 0.06, s * 1.67, 1.55, -hz + 0.09, 0x2a2f36)), ...[-1, 1].map((s) => vbox(3.4, 0.05, 0.06, 0, 1.55 + s * 0.78, -hz + 0.09, 0x2a2f36)), vbox(0.02, 1.5, 0.04, -0.55, 1.55, -hz + 0.09, 0x8fa2ae), vbox(0.02, 1.5, 0.04, 0.55, 1.55, -hz + 0.09, 0x8fa2ae)])); // Spiegelwand
  } else if (kind === 'library') {
    for (const x of [-5.4, -2.7, 0, 2.7, 5.4]) for (const dz of [-1.95, -0.65, 0.65, 1.95]) f.put('Buecherwand', x, -2.2 + dz, dz > 0 ? R : -R); // Regalreihen, von beiden Seiten gefüllt
    for (const x of [-5.7, -2.5]) { // die Mitte vor der Tür bleibt frei
      f.put('Konferenztisch', x, 3.7, 0, 0, [1, 1, 0.85]); // Lesetische
      for (const dx of [-1, 0, 1]) f.put('Stuhl', x + dx, 4.5, Math.PI, 0x8a3a34);
      f.put('Stuhl', x - 0.6, 2.9, 0, 0x8a3a34);
    }
    f.put('Tresenkurz', hx - 1.8, hz - 1.6, Math.PI, 0x6a4628); // Ausleihe
  } else if (kind === 'church') {
    group.add(rug(1.6, hz * 1.6, 0, 0.9, 0x86232a, 0xd6b25a, true)); // Mittelgang, roter Läufer
    for (const z of [-1.4, 0.4, 2.2, 4.0]) for (const sx of [-1, 1]) f.put('Kirchenbank', sx * 3.1, z, Math.PI);
    f.put('Altar', 0, -hz + 1.1);
    group.add(vcMesh([vbox(0.16, 1.9, 0.1, 0, 2.5, -hz + 0.08, 0x5a3a20), vbox(1.1, 0.16, 0.1, 0, 2.85, -hz + 0.08, 0x5a3a20), vbox(0.08, 1.82, 0.03, 0, 2.5, -hz + 0.14, 0xd8b23a), vbox(1.02, 0.08, 0.03, 0, 2.85, -hz + 0.14, 0xd8b23a)])); // Holzkreuz mit Goldauflage
  } else {
    for (const [x, z, c] of [[-4.6, -3.2, 0xf2c14e], [-1.2, -3.2, 0x7fc8a9], [2.2, -3.2, 0xf08a9c], [5.4, -3.2, 0x8ab6f0]] as const) {
      f.put('Kindertisch', x, z, 0, c);
      f.put('Schalenstuhl', x - 0.4, z + 0.75, Math.PI, 0xc9473a, 0.72).put('Schalenstuhl', x + 0.4, z + 0.75, Math.PI, 0x2f80c8, 0.72).put('Schalenstuhl', x, z - 0.75, 0, 0x3fa34d, 0.72);
    }
    group.add(canvasPlane(3.6, 2.7, 512, 384, (g) => { // Straßenteppich
      g.fillStyle = '#7cb56a'; g.fillRect(0, 0, 512, 384); g.fillStyle = '#6aa65a'; for (let k = 0; k < 60; k++) { g.beginPath(); g.arc((k * 97) % 512, (k * 61) % 384, 9 + (k * 7) % 12, 0, 7); g.fill(); }
      const road = (w: number, c: string, dash: number[]) => { g.strokeStyle = c; g.lineWidth = w; g.setLineDash(dash); g.lineJoin = 'round'; g.beginPath(); g.roundRect(56, 52, 400, 280, 60); g.moveTo(256, 52); g.lineTo(256, 332); g.moveTo(56, 192); g.lineTo(456, 192); g.stroke(); };
      road(50, '#e8e4d8', []); road(44, '#565a60', []); road(3, '#f4f1e6', [14, 11]); g.setLineDash([]);
      for (const [x, y, c, r] of [[118, 96, '#d9503e', '#7a2a20'], [330, 96, '#4a86c4', '#28507c'], [118, 236, '#e8b84a', '#9a6a1c'], [330, 236, '#e8dcc8', '#a84a3a']] as const) { g.fillStyle = c; g.fillRect(x, y + 14, 76, 44); g.fillStyle = r; g.beginPath(); g.moveTo(x - 8, y + 16); g.lineTo(x + 38, y - 12); g.lineTo(x + 84, y + 16); g.fill(); g.fillStyle = '#fff'; g.fillRect(x + 10, y + 26, 16, 16); g.fillRect(x + 50, y + 26, 16, 16); g.fillStyle = '#5a3a22'; g.fillRect(x + 31, y + 30, 14, 28); }
      g.strokeStyle = '#d9503e'; g.lineWidth = 10; g.strokeRect(5, 5, 502, 374);
    }, -4.0, 0.128, 1.6, { rotX: -Math.PI / 2 }));
    for (let k = 0; k < 5; k++) { const c = box(0.3, 0.3, 0.3, [0xc9473a, 0x2f80c8, 0xf2c200, 0x3fa34d, 0xb455e0][k], [-4.9, -4.52, -4.72, -3.1, -2.9][k], [0.26, 0.26, 0.56, 0.26, 0.26][k], [1.0, 1.06, 1.02, 2.3, 1.9][k]); c.rotation.y = [0.1, -0.15, 0.3, 0.6, 0.2][k]; group.add(c); } // Bauklötze
    f.put('Spielhaus', 4.4, 3.4, Math.PI + 0.35, 0xf2d68a).put('Schaukelpferd', 2.0, 0.8, -0.7, 0xc89058).put('Schaukelpferd', -6.7, 3.3, 1.2, 0xf0e8dc).put('Spielzeugregal', -3.6, hz, Math.PI);
    for (let k = 0; k < 4; k++) f.put('Buecherregal', hx - 0.16, 0.2 + k * 0.8, -R, 0, 0.6);
    plant(-hx + 0.8, 4.6);
  }
  f.into(group);
  dressPrivateRoom(group, kind);
}

/** Hotel-Lobby: Läufer, Aufzugtüren rechts hinten, Gepäckwagen, Sitzgruppe rechts, Säulen, Kronleuchter, Bilder. */
function addHotelLobby(group: THREE.Group) {
  const { hx, hz } = ROOM;
  group.add(rug(3.2, hz * 2 - 2.4, 0, 0.8, 0x5a2348, 0xd0a94a, true)); // Läufer zur Rezeption
  // Aufzüge an der rechten Seitenwand, Säulen beiderseits des Läufers, Schlüsselfächer hinter der Rezeption
  const f = furnish(), R = Math.PI / 2;
  for (const z of [-3.6, -1.4]) f.put('Aufzugtuer', hx - 0.02, z, -R);
  for (const sx of [-1, 1]) f.put('Hotelsaeule', sx * 2.8, 0.4, 0, undefined, [1, (ROOM.h - 0.1) / 3.9, 1]);
  f.put('Schluesselfaecher', 0, -hz + 0.05, 0, 0x8a3a9a, 1, 1.15);
  // Sitzgruppe rechts vorne: zwei Sessel, Tisch, Stehlampe
  f.put('Sessel', 5.7, 1.7, -Math.PI / 2, 0x8a5a7a).put('Sessel', 5.7, 3.5, -Math.PI / 2, 0x8a5a7a).put('Couchtisch', 4.6, 2.6, Math.PI / 2, 0, [0.7, 1, 0.8])
    .put('Stehlampe', 7.3, 2.6).put('Gepaeckwagen', -3.9, -0.6).put('Pflanze', 7.3, 0.2, 1, 0xe0dcd0).into(group);
  // Kronleuchter und Bilder an der linken Wand
  furnish().put('Kronleuchter', 0, -1.4, 0, undefined, 0.85, ROOM.h - 0.24).into(group); // hoch, verdeckt das Schild nicht
  const art = (a: string, b: string) => (g: CanvasRenderingContext2D) => { g.fillStyle = GOLD_CSS; g.fillRect(0, 0, 64, 48); g.fillStyle = a; g.fillRect(4, 4, 56, 40); g.fillStyle = b; g.beginPath(); g.arc(32, 30, 12, 0, 7); g.fill(); };
  group.add(canvasPlane(1.4, 1.0, 64, 48, art('#2a3a5a', '#e8a040'), -hx + 0.06, 2.3, -0.8, { rotY: Math.PI / 2 }), canvasPlane(1.4, 1.0, 64, 48, art('#5a7a4a', '#f2e6c8'), -hx + 0.06, 2.3, 1.6, { rotY: Math.PI / 2 }));
}
const GOLD_CSS = '#c9a227';

/** Wandschmuck der begehbaren Privaträume (Boden, Fenster und Lampen gehören zur Hülle). */
function dressPrivateRoom(group: THREE.Group, kind: 'house' | 'office' | 'school' | 'kinder' | 'church' | 'library' | 'cafe' | 'gym') {
  const { hz } = ROOM;
  if (kind === 'house') {
    // Bilder über dem Fernseher und neben dem Bett
    const pic = (sky: string, land: string) => (g: CanvasRenderingContext2D) => { g.fillStyle = '#5a3a22'; g.fillRect(0, 0, 64, 48); g.fillStyle = sky; g.fillRect(4, 4, 56, 26); g.fillStyle = land; g.fillRect(4, 30, 56, 14); g.fillStyle = '#f2d060'; g.beginPath(); g.arc(44, 14, 5, 0, 7); g.fill(); };
    group.add(canvasPlane(1.4, 1.0, 64, 48, pic('#8ec5e8', '#5a9a4a'), -4.5, 2.4, -hz + 0.06), canvasPlane(1.0, 0.75, 64, 48, pic('#f0a060', '#3a6a8a'), 3.2, 2.2, -hz + 0.06));
  } else if (kind === 'office') {
    // Whiteboard mit Diagramm
    group.add(canvasPlane(2.4, 1.2, 128, 64, (g) => { g.fillStyle = '#f8f8f8'; g.fillRect(0, 0, 128, 64); g.strokeStyle = '#2a6fd8'; g.lineWidth = 3; g.beginPath(); g.moveTo(10, 52); g.lineTo(40, 36); g.lineTo(70, 42); g.lineTo(115, 12); g.stroke(); g.fillStyle = '#d8342a'; g.font = '700 12px sans-serif'; g.fillText('Q4 +12 %', 12, 16); }, -4.6, 2.2, -hz + 0.06, { basic: true }));
  } else if (kind === 'school') {
    // Kreideschrift auf der Tafel, Weltkarte, Uhr
    group.add(canvasPlane(5.8, 1.5, 256, 64, (g) => { g.fillStyle = '#1f3a2c'; g.fillRect(0, 0, 256, 64); g.fillStyle = '#eef2e8'; g.font = '700 14px sans-serif'; g.fillText('Mathe: 3 + 4 = 7', 12, 24); g.fillText('12 × 3 = 36', 12, 48); g.fillText('Hausaufgaben:', 146, 24); g.fillText('Seite 42', 146, 48); }, 0, 1.9, -hz + 0.16, { basic: true }));
    group.add(canvasPlane(2.0, 1.2, 128, 64, (g) => { g.fillStyle = '#7ab8e0'; g.fillRect(0, 0, 128, 64); g.fillStyle = '#6aa85a'; for (const [x, y, w, h] of [[14, 10, 30, 22], [24, 34, 16, 24], [56, 8, 26, 18], [60, 28, 18, 22], [88, 10, 34, 26], [100, 44, 18, 12]]) g.fillRect(x, y, w, h); }, 5.3, 2.0, -hz + 0.06, { basic: true })); // Weltkarte rechts neben der Tafel
    const clock = cyl(0.3, 0.05, 0xf8f8f8, 4.2, 3.2, -hz + 0.05);
    clock.rotation.x = Math.PI / 2; // Zifferblatt zur Raummitte
    group.add(clock, box(0.02, 0.22, 0.02, 0x1a1a1a, 4.2, 3.27, -hz + 0.09), box(0.15, 0.02, 0.02, 0x1a1a1a, 4.26, 3.2, -hz + 0.09));
  } else if (kind === 'kinder') {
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
  }
}

/** Polizeiwache: Empfangstresen hinter Glas, Fahndungstafel, Waffenschrank, Beweisspinde, Erfassungstisch, zwei geschlossene Zellen, Dienstplätze, Wartebank. */
function addPoliceRoom(group: THREE.Group) {
  const { hx, hz, h } = ROOM;
  const blue = 0x1b3d7a, navy = 0x14284e, steel = 0x2a2c30, conc = 0x7d8288, white = 0xf2f4f6;
  const p: Geo[] = [], f = furnish(), R = Math.PI / 2;
  // Blauer Läufer von der Tür zum Tresen, Fußmatte
  p.push(vbox(2.0, 0.012, 6.6, 0, 0.125, 1.75, blue), vbox(0.07, 0.014, 6.6, -1.05, 0.126, 1.75, white), vbox(0.07, 0.014, 6.6, 1.05, 0.126, 1.75, white), vbox(1.8, 0.015, 1.0, 0, 0.127, 4.9, 0x2a2c30));
  // Kuppelkameras
  for (const [x, z] of [[-hx + 0.4, -hz + 0.4], [hx - 0.4, hz - 0.4]] as const) { p.push(vcyl(0.14, 0.14, 0.1, x, h - 0.4, z, steel, 10)); group.add(glowBox(0.05, 0.05, 0.05, 0xff2a1a, x, h - 0.43, z + 0.1)); }
  // Tresen: Sicherheitsglas, Rahmen, Sprechgitter; Bildschirm, Klingel, Formulare; Nummernautomat
  group.add(glassBox(5.4, 0.8, 0.04, 0, 1.55, CLERK_Z + 1.8, 0x9fc0cc, 0.3));
  p.push(vbox(5.5, 0.05, 0.08, 0, 1.15, CLERK_Z + 1.8, steel), vbox(5.5, 0.05, 0.08, 0, 1.97, CLERK_Z + 1.8, steel), ...[-2.7, 0, 2.7].map((x) => vbox(0.06, 0.85, 0.06, x, 1.55, CLERK_Z + 1.8, steel)));
  for (let k = 0; k < 6; k++) p.push(vbox(0.03, 0.16, 0.02, -0.15 + k * 0.06, 1.35, CLERK_Z + 1.83, steel));
  p.push(vbox(0.5, 0.34, 0.04, 1.3, 1.36, CLERK_Z + 0.75, 0x14171c), vbox(0.1, 0.1, 0.1, 1.3, 1.22, CLERK_Z + 0.8, steel), vcyl(0.06, 0.07, 0.05, -1.4, 1.15, CLERK_Z + 1.35, 0xd8b23a, 10), vbox(0.4, 0.04, 0.3, -0.5, 1.17, CLERK_Z + 1.3, 0xe8e4d4));
  group.add(glowBox(0.44, 0.27, 0.01, 0x5a8aa8, 1.3, 1.36, CLERK_Z + 0.78));
  f.put('Nummernautomat', -3.4, -1.0, 0, navy);
  // Rückwand links: Wappen, Waffenschrank mit Gewehren hinter Glas, Flaggen
  group.add(canvasPlane(1.4, 1.4, 256, 256, (g) => {
    g.fillStyle = '#d8b23a'; g.beginPath(); g.arc(128, 128, 120, 0, 7); g.fill();
    g.fillStyle = '#1b3d7a'; g.beginPath(); g.arc(128, 128, 98, 0, 7); g.fill();
    g.fillStyle = '#f2f4f6'; g.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 5, r = k % 2 ? 36 : 82; g.lineTo(128 + Math.cos(a) * r, 120 + Math.sin(a) * r); } g.closePath(); g.fill();
    g.fillStyle = '#fff'; g.font = '700 28px sans-serif'; g.textAlign = 'center'; g.fillText('POLIZEI', 128, 222);
  }, -5.5, 3.05, -hz + 0.06, { basic: true }));
  p.push(vbox(2.6, 2.2, 0.24, -6.0, 1.2, -hz + 0.22, 0x2f3338), vbox(2.6, 0.12, 0.5, -6.0, 0.2, -hz + 0.35, 0x2f3338), ...[-7.25, -4.75].map((x) => vbox(0.1, 2.2, 0.5, x, 1.2, -hz + 0.35, 0x2f3338)), vbox(2.7, 0.08, 0.55, -6.0, 2.34, -hz + 0.35, steel));
  group.add(glassBox(2.3, 1.9, 0.04, -6.0, 1.25, -hz + 0.64, 0x9fc0cc, 0.28), glowBox(0.1, 0.1, 0.03, 0xff3a2a, -4.85, 1.25, -hz + 0.67));
  const locker = armsRack();
  for (let k = 0; k < 5; k++) locker.hang(k % 2 ? 'rifle' : 'shotgun', -6.9 + k * 0.45, 0.95, -hz + 0.48, [0, 1, 0], [1, 0, 0]);
  locker.into(group);
  f.put('Fahne-DE', -3.3, -hz + 0.4).put('Fahne-Stadt', -4.3, -hz + 0.4, 0, 0x1b3d7a); // an Standfuß
  // Rückwand rechts: Fahndungstafel, Erfassungstisch mit Fingerabdruckleser, Größenskala
  group.add(canvasPlane(4.2, 1.7, 420, 170, (g) => {
    g.fillStyle = '#1b2f55'; g.fillRect(0, 0, 420, 170); g.fillStyle = '#c8281c'; g.fillRect(0, 0, 420, 28);
    g.fillStyle = '#fff'; g.font = '700 22px sans-serif'; g.textAlign = 'center'; g.fillText('GESUCHT', 210, 22);
    for (let k = 0; k < 5; k++) {
      const x = 12 + k * 80;
      g.fillStyle = k % 2 ? '#f2e6c8' : '#e8dcb0'; g.fillRect(x, 40, 70, 112);
      g.fillStyle = '#6a5a48'; g.beginPath(); g.arc(x + 35, 76, 17, 0, 7); g.fill(); g.fillRect(x + 12, 94, 46, 28);
      g.fillStyle = '#7a1f1a'; g.font = '700 12px sans-serif'; g.fillText(['5.000 €', '12.000 €', '2.500 €', '20.000 €', '8.000 €'][k], x + 35, 142, 64);
    }
  }, 5.4, 2.4, -hz + 0.06, { basic: true }));
  f.put('Erfassungstisch', 5.2, -hz + 0.5);
  group.add(canvasPlane(0.8, 2.0, 64, 160, (g) => { g.fillStyle = '#e8e4d4'; g.fillRect(0, 0, 64, 160); g.fillStyle = '#2a2c30'; g.font = '600 9px sans-serif'; for (let k = 0; k < 9; k++) { g.fillRect(0, 8 + k * 17, k % 2 ? 16 : 28, 2); if (!(k % 2)) g.fillText(String(200 - k * 10), 32, 16 + k * 17); } }, 2.85, 1.35, -hz + 0.06, { basic: true }));
  // Beweisspinde an der rechten Wand
  for (let k = 0; k < 4; k++) f.put('Spind', hx - 0.3, -4.7 + k * 0.87, -R, 0x4a5a6a);
  // Dienstplätze: zwei Schreibtische mit Bildschirm, Stuhl, Telefon, Akten und Becher
  for (const z of [0.8, 3.2]) {
    furnish().put('Schreibtisch', 4.9, z, Math.PI, 0x2a5f9c).put('Buerostuhl', 4.9, z - 0.85, 0.2, 0x2a3440).into(group);
  }
  // Zellen: geschlossene Räume mit Gitterfront, Pritsche, Toilette, Waschbecken, Fenster, Nummernschild
  for (const z of [0.2, 2.4, 4.6]) p.push(vbox(4.0, 2.7, 0.18, -6.0, 1.45, z, conc));
  for (const [zc, n] of [[1.3, 1], [3.5, 2]] as const) {
    f.put('Zellengitter', -4.0, zc, R, 0x3a4a6a).put('Zellenpritsche', -7.5, zc, R, 0x5a6a8a).put('Zellensanitaer', -5.6, zc - 1.0);
    group.add(glowBox(0.04, 0.4, 0.7, 0xbfdcec, -hx + 0.1, 2.4, zc), glowBox(0.5, 0.04, 0.2, 0xfff0d8, -6.0, 2.62, zc));
    group.add(canvasPlane(0.5, 0.22, 128, 56, (g) => { g.fillStyle = '#e8e8e0'; g.fillRect(0, 0, 128, 56); g.fillStyle = '#2a2c30'; g.font = '700 34px sans-serif'; g.textAlign = 'center'; g.fillText(`ZELLE ${n}`, 64, 40, 120); }, -3.9, 2.45, zc - 0.7, { rotY: Math.PI / 2 }));
  }
  // Wartebank, Wasserspender, Anschlagtafel, Dienstplan, Pflanze
  f.put('Holzbank', -5.6, -2.45, 0, 0x7a6248, [0.85, 1, 1]).put('Wasserspender', -7.4, -2.4, R);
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
  f.put('Pflanze', hx - 0.75, hz - 0.85, 2, 0xb8a88c, 0.8).into(group);
  group.add(new THREE.Mesh(merge(p), vcMat));
}

/** FBI-Empfang mit kontrolliertem Zugang, Lagekarte und Besprechungsplätzen. */
function addFbiRoom(group: THREE.Group) {
  const { hx, hz } = ROOM, gold = 0xd4ad35;
  group.add(canvasPlane(3.3, 1.7, 290, 150, (g) => {
    g.fillStyle = '#101a25'; g.fillRect(0, 0, 290, 150);
    g.strokeStyle = '#33485a'; g.lineWidth = 1;
    for (let x = 20; x < 290; x += 24) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 150); g.stroke(); }
    for (let y = 16; y < 150; y += 22) { g.beginPath(); g.moveTo(0, y); g.lineTo(290, y); g.stroke(); }
    g.strokeStyle = '#e0b83f'; g.lineWidth = 4; g.beginPath(); g.moveTo(20, 118); g.lineTo(78, 91); g.lineTo(116, 105); g.lineTo(168, 50); g.lineTo(228, 66); g.lineTo(264, 28); g.stroke();
    g.fillStyle = '#f2f2eb'; g.font = '700 17px sans-serif'; g.fillText('EINSATZLAGE · STADT', 14, 22);
    g.fillStyle = '#e84c3d'; for (const [x, y] of [[78, 91], [168, 50], [228, 66]]) { g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); }
  }, 0, 1.85, -hz + 0.09, { basic: true }));
  const f = furnish().put('Tresen', 0, -1.75, 0, 0x2a3038, [1.08, 0.95, 0.95]);
  group.add(box(5.7, 0.06, 0.02, gold, 0, 0.98, -1.25));
  group.add(glassBox(5.9, 0.75, 0.05, 0, 1.5, -1.65, 0x92a6b0, 0.24));
  f.put('Planungstisch', -4.8, 0.7, 0, 0x5a626c, [1.3, 1, 1.2]);
  group.add(canvasPlane(1.7, 1.15, 170, 115, (g) => {
    g.fillStyle = '#d6d3c8'; g.fillRect(0, 0, 170, 115); g.fillStyle = '#233b54'; g.fillRect(10, 12, 150, 12);
    g.fillStyle = '#536b79'; g.fillRect(15, 42, 62, 6); g.fillRect(15, 56, 90, 6); g.fillRect(15, 70, 50, 6);
    g.fillStyle = '#c23b30'; g.fillRect(124, 42, 26, 34); g.fillStyle = '#2c333b'; g.font = '700 12px sans-serif'; g.fillText('AKTE · 04', 16, 23);
  }, -4.8, 0.998, 0.7, { rotX: -Math.PI / 2 }));
  for (let k = 0; k < 4; k++) f.put('Aktenschrank', 4.87 + k * 0.62, -5.2, 0, 0x4b5158);
  for (const x of [-5.7, 5.7]) f.put('Wartebank', x, 2.25, Math.PI, 0x23303c);
  for (const sx of [-1, 1]) f.put('Zugangsschleuse', sx * (hx - 0.65), -0.9); // zum Bereich hinter dem Tresen
  for (let k = 0; k < 3; k++) f.put('Serverschrank', -6.9 + k * 0.95, -hz + 0.4);
  f.put('Fahne-DE', -3.85, -hz + 0.42).put('Fahne-Stadt', 3.25, -hz + 0.42, 0, 0x1b3d7a);
  f.put('Pflanze', 7.1, 4.4, 0, 0x4b5158, 0.8).into(group);
}

/** Feuerwache: Tresen mit Spendenbox, Spinde mit Einsatzkleidung, Atemschutz und Schlauchhaspel, Schlauchregal, Rutschstange, Aufenthaltstisch, Einsatzplan. */
function addFireRoom(group: THREE.Group) {
  const { hx, hz, h } = ROOM;
  const red = 0xc8281c, dark = 0x2a2c30, steel = 0x8a9096, yel = 0xe6b21a, white = 0xf2f4f6;
  const p: Geo[] = [], f = furnish(), R = Math.PI / 2;
  // Tresen mit Rotband
  furnish().put('Tresen', 0, CLERK_Z + 1.5, 0, red).into(group);
  // Sicherheitslinie quer vor dem Tresen (gelb-schwarz)
  for (let k = 0; k < 38; k++) p.push(vbox(0.4, 0.012, 0.28, -7.4 + k * 0.4, 0.125, -0.8, k % 2 ? 0x1a1a1a : yel));
  // Alarmlampe und Hupe über der Tür
  p.push(vbox(0.3, 0.22, 0.2, 1.7, 3.3, hz - 0.15, dark), vcyl(0.12, 0.12, 0.1, 2.2, 3.28, hz - 0.15, steel, 10));
  group.add(glowBox(0.22, 0.16, 0.06, 0xff3a2a, 1.7, 3.3, hz - 0.27));
  // Spinde mit Einsatzkleidung: gelbe Jacke mit Reflexstreifen, roter Helm, Stiefel
  for (let k = 0; k < 5; k++) f.put('Einsatzspind', -7.3 + k * 0.8, -hz + 0.4);
  // Rückwand rechts: Atemschutzgeräte, Schlauchhaspel, Werkzeugbrett, Feuerlöscher
  f.put('Atemschutzwand', 5.9, -hz + 0.05).put('Schlauchhaspel', 3.9, -hz + 0.05, 0, undefined, 1.1).put('Geraetewand', 5.9, -hz + 0.04, 0, undefined, 1, 2.2).put('Wandloescher', 7.4, -hz + 0.05, 0, undefined, 1, 0.75);
  // Rechte Wand: Schlauchregal mit gerollten Schläuchen, Rutschstange mit Bodenscheibe, Plakat
  f.put('Schlauchregal', hx - 0.32, -0.2, -R).put('Rutschstange', 6.3, 4.2, 0, undefined, [0.85, (h - 0.12) / 3.98, 0.85]);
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
  f.put('Esstisch', -5.0, 2.9);
  for (const dx of [-0.45, 0.45]) f.put('Schalenstuhl', -5.0 + dx, 2.15, 0, red).put('Schalenstuhl', -5.0 + dx, 3.65, Math.PI, red);
  f.put('Kueche', -hx + 0.42, 4.6, R, 0xdad6cc, [0.55, 1, 0.95]).put('Kuehlschrank', -hx + 0.38, 3.35, R);
  // Tresen: Modellauto, Spendenbox, Prospekte
  p.push(vbox(0.55, 0.14, 0.22, -1.7, 1.22, CLERK_Z + 1.5, red), vbox(0.18, 0.12, 0.22, -1.52, 1.34, CLERK_Z + 1.5, red), vbox(0.4, 0.02, 0.07, -1.78, 1.31, CLERK_Z + 1.5, 0xe8e4d4));
  for (const dx of [-0.2, 0.2]) for (const dz of [-0.1, 0.1]) p.push(vcyl(0.04, 0.04, 0.03, -1.7 + dx, 1.15, CLERK_Z + 1.5 + dz, dark, 8));
  p.push(vbox(0.32, 0.4, 0.3, 1.9, 1.35, CLERK_Z + 1.5, red), vbox(0.2, 0.02, 0.02, 1.9, 1.56, CLERK_Z + 1.65, dark), vbox(0.22, 0.2, 0.02, 1.9, 1.3, CLERK_Z + 1.66, white), vbox(0.3, 0.04, 0.22, 0.8, 1.17, CLERK_Z + 1.3, 0xe8e4d4));
  p.push(vbox(0.5, 0.34, 0.04, 0.9, 1.4, CLERK_Z + 0.75, 0x14171c));
  group.add(glowBox(0.44, 0.27, 0.01, 0x5a8aa8, 0.9, 1.4, CLERK_Z + 0.78));
  // Fußmatte, Rauchmelder, Pflanze
  p.push(vbox(1.8, 0.015, 1.0, 0, 0.127, 4.9, 0x2a2c30), vcyl(0.1, 0.1, 0.04, -3.2, h - 0.04, 1.0, white, 12));
  f.put('Pflanze', hx - 0.75, hz - 0.85, 2, 0xb8a88c, 0.8).into(group);
  group.add(new THREE.Mesh(merge(p), vcMat));
}

/**
 * Rettungswache: Tresen mit Tablet und Spendenbox, Behandlungsliege mit Infusionsständer und Waschbecken, Fahrtrage mit Decke,
 * Spinde mit Warnjacken und Notfallrucksäcken, Sauerstoffflaschen und Materialregal, Medikamentenschrank, Defibrillator,
 * Aufenthaltstisch mit Kaffeemaschine, Einsatz- und Dienstplan. Alles an Wänden oder in `interiorBoxes('rescue')` erfasst.
 */
function addRescueRoom(group: THREE.Group) {
  const { hx, hz, h } = ROOM;
  const red = 0xe8453c, dark = 0x2a2c30, white = 0xf4f6f8, blue = 0x2f6fd0, orange = 0xf08a1c;
  const p: Geo[] = [], f = furnish(), R = Math.PI / 2;
  // Tresen weiß mit Rotband, Tablet, Telefon, Spendenbox
  furnish().put('Tresen', 0, CLERK_Z + 1.5, 0, white).into(group);
  p.push(vbox(0.5, 0.34, 0.04, 0.9, 1.4, CLERK_Z + 0.75, 0x14171c), vbox(0.3, 0.1, 0.22, -1.2, 1.2, CLERK_Z + 1.5, dark), vbox(0.3, 0.4, 0.3, 2.0, 1.35, CLERK_Z + 1.5, red), vbox(0.2, 0.02, 0.02, 2.0, 1.56, CLERK_Z + 1.65, dark), vbox(0.22, 0.04, 0.02, 2.0, 1.32, CLERK_Z + 1.66, white));
  group.add(glowBox(0.44, 0.27, 0.01, 0x5a8aa8, 0.9, 1.4, CLERK_Z + 0.78));
  // Rundumlicht über der Tür
  p.push(vbox(0.3, 0.2, 0.2, 1.7, 3.3, hz - 0.15, dark));
  group.add(glowBox(0.22, 0.16, 0.06, 0x5aa8ff, 1.7, 3.3, hz - 0.27));
  // Spinde (links hinten): orange Türen, Warnjacken, Helme, Notfallrucksäcke darunter auf der Bank
  for (let k = 0; k < 5; k++) f.put('Spind', -7.3 + k * 0.8, -hz + 0.36, 0, k % 2 ? orange : 0xd8761a, [0.92, 1.12, 1.05]);
  p.push(vbox(4.0, 0.06, 0.4, -5.7, 0.4, -hz + 0.86, 0x5a5e66), ...[-7.5, -5.7, -3.9].map((x) => vbox(0.06, 0.3, 0.34, x, 0.24, -hz + 0.86, dark))); // Bank davor
  for (let k = 0; k < 3; k++) f.put('Notfallrucksack', -6.9 + k * 1.2, -hz + 0.84, 0.2 - k * 0.2, k === 1 ? orange : red, 1, 0.33);
  // Rückwand rechts: Sauerstoffflaschen im Gestell, Materialregal mit Verbandsmaterial
  f.put('Sauerstoffgestell', 4.2, -hz + 0.3, 0, blue).put('Materialregal', 6.6, -hz + 0.3);
  // Rechte Wand: Medikamentenschrank mit Glastür, Defibrillator, Erste-Hilfe-Kasten
  f.put('Medikamentenschrank', hx - 0.3, -0.2, -R, undefined, [0.95, 1, 1]).put('Defibrillator', hx - 0.02, 2.2, -R, undefined, 1, 1.6).put('Verbandkasten', hx - 0.02, 3.3, -R, undefined, 1, 1.5);
  group.add(glassBox(0.02, 1.0, 1.84, hx - 0.52, 1.57, -0.2, 0xcfe8f0, 0.25));
  // Linke Wand: Behandlungsliege mit Infusionsständer, Waschbecken, Spender
  f.put('Behandlungsliege', -hx + 0.7, 1.2, -R, 0x6aa0c8).put('Infusionsstaender', -hx + 1.3, 2.4, 0.4).put('Waschplatz', -hx + 0.06, 3.9, R);
  // Fahrtrage im Raum: Rahmen, Matratze, rote Decke, Gurte, Räder, Kopfteil
  f.put('Trage-Liege', 5.0, 2.6, R, red, 1, 0.75).put('Trage-Beine', 5.0, 2.6, R, undefined, [1, 0.65, 1], 0.425).put('Trage-Rollen', 5.0, 2.6, R).put('Notfallrucksack', 5.3, 3.35, 2.6, red);
  // Aufenthalt: Tisch mit Stühlen, Kaffeemaschine, Tassen
  f.put('Esstisch', -3.6, 3.4);
  for (const dx of [-0.45, 0.45]) f.put('Schalenstuhl', -3.6 + dx, 2.65, 0, red).put('Schalenstuhl', -3.6 + dx, 4.15, Math.PI, red);
  // Pflanze, Fußmatte, Rauchmelder
  p.push(vbox(1.8, 0.015, 1.0, 0, 0.127, 4.9, 0x2a2c30), vcyl(0.1, 0.1, 0.04, -3.2, h - 0.04, 1.0, white, 12));
  f.put('Pflanze', hx - 0.75, hz - 0.85, 2, 0xb8a88c, 0.8).into(group);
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
    g.fillStyle = '#e8453c'; g.fillRect(64, 173, 22, 7); g.fillRect(71.5, 165.5, 7, 22);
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
  const p: Geo[] = [], f = furnish(), R = Math.PI / 2;
  // Reisezentrum: Tresen blau mit weißer Platte, Glasscheibe mit Durchreiche, Bildschirm, Stempel, Prospektständer
  furnish().put('Tresen', 0, CLERK_Z + 1.5, 0, blue).into(group);
  group.add(glassBox(5.4, 0.9, 0.04, 0, 1.65, CLERK_Z + 1.2, 0xbfe4f0, 0.24));
  p.push(vbox(5.5, 0.06, 0.06, 0, 2.12, CLERK_Z + 1.2, steel), vbox(5.5, 0.06, 0.06, 0, 1.2, CLERK_Z + 1.2, steel), vbox(1.0, 0.3, 0.06, 0, 1.3, CLERK_Z + 1.2, 0x6a7078));
  p.push(vbox(0.5, 0.34, 0.04, 1.6, 1.4, CLERK_Z + 0.75, 0x14171c), vbox(0.3, 0.06, 0.24, -1.6, 1.17, CLERK_Z + 1.4, dark), vbox(0.2, 0.16, 0.1, 2.1, 1.2, CLERK_Z + 1.5, 0xd0202a));
  group.add(glowBox(0.44, 0.27, 0.01, 0x5a8aa8, 1.6, 1.4, CLERK_Z + 0.78));
  // Blindenleitstreifen vom Eingang zum Schalter
  for (let k = 0; k < 15; k++) p.push(vbox(0.34, 0.012, 0.3, 0, 0.123, 5.0 - k * 0.45, yel));
  // Fahrkartenautomaten an der linken Wand (drei Stück: Gehäuse, Bildschirm, Kartenleser, Ausgabeschacht)
  for (let k = 0; k < 3; k++) f.put('Kartenautomat', -hx + 0.4, 1.3 + k * 1.3, R, 0x3a4a60);
  // Große Abfahrtstafel an der linken Wand
  group.add(canvasPlane(4.2, 1.5, 420, 150, (g) => {
    g.fillStyle = '#0c1830'; g.fillRect(0, 0, 420, 150); g.fillStyle = '#ffd23a'; g.font = '700 17px monospace'; g.textAlign = 'left';
    g.fillText('ABFAHRT   ZIEL            GLEIS', 14, 22);
    g.fillStyle = '#e8edf2'; g.font = '600 17px monospace';
    [['06:12', 'Ostbahnhof', '1'], ['06:27', 'Westend', '2'], ['06:41', 'Ostbahnhof', '1'], ['06:58', 'Westend', '3'], ['07:12', 'Ostbahnhof', '1']].forEach(([t, z, gl], i) => { g.fillText(t, 14, 52 + i * 24); g.fillText(z, 100, 52 + i * 24); g.fillText(gl, 340, 52 + i * 24); });
  }, -hx + 0.07, 3.0, 2.6, { rotY: Math.PI / 2 }));
  // Schließfächer an der rechten Wand: drei Reihen, bunte Türen mit Nummern
  f.put('Schliessfaecher', hx - 0.38, -0.8, -R, 0x2f80e0);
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
  f.put('Baeckertheke', -5.4, -4.9);
  group.add(glassBox(4.0, 0.48, 0.02, -5.4, 1.19, -4.47, 0xcfe8f0, 0.22));
  group.add(canvasPlane(3.0, 0.6, 300, 60, (g) => { g.fillStyle = '#7a4a22'; g.fillRect(0, 0, 300, 60); g.fillStyle = '#ffe9b8'; g.font = '700 32px serif'; g.textAlign = 'center'; g.fillText('BÄCKEREI & CAFÉ', 150, 42); }, -5.4, 2.9, -hz + 0.07, {}));
  // Wartebänke mit Rückenlehne (Blick zum Schalter) und Papierkorb
  for (const bx of [-3.2, 3.6]) f.put('Holzbank', bx, 3.0, Math.PI, wood);
  p.push(vbox(0.4, 0.7, 0.3, -hx + 0.3, 0.5, hz - 0.3, 0x3a7a4a), vbox(0.42, 0.06, 0.32, -hx + 0.3, 0.88, hz - 0.3, dark));
  // Wanduhr über der Eingangswand, Pflanze, Rauchmelder
  group.add(canvasPlane(0.7, 0.7, 120, 120, (g) => {
    g.fillStyle = '#f4f6f8'; g.beginPath(); g.arc(60, 60, 56, 0, 7); g.fill(); g.strokeStyle = '#2a2c30'; g.lineWidth = 6; g.stroke();
    for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; g.beginPath(); g.moveTo(60 + Math.sin(a) * 46, 60 - Math.cos(a) * 46); g.lineTo(60 + Math.sin(a) * 52, 60 - Math.cos(a) * 52); g.lineWidth = 3; g.stroke(); }
    g.lineWidth = 5; g.beginPath(); g.moveTo(60, 60); g.lineTo(60, 28); g.moveTo(60, 60); g.lineTo(84, 70); g.stroke();
  }, -3.6, 3.1, hz - 0.07, { rotY: Math.PI }));
  p.push(vcyl(0.1, 0.1, 0.04, 3.2, h - 0.04, 1.0, white, 12));
  f.put('Pflanze', hx - 0.75, hz - 0.85, 2, 0xb8a88c, 0.8).into(group);
  group.add(new THREE.Mesh(merge(p), vcMat));
}

/**
 * Krankenhaus-Empfang: Anmeldung mit Glasscheibe, Wartebereich mit Stuhlreihen, zwei Patientenbetten mit Vorhang, Monitor und Infusion,
 * Schaukasten mit Röntgenbildern, Wegweiser mit Farblinien am Boden, Medikamentenschrank, Rollstuhl, Wasser- und Kaffeeautomat,
 * Defibrillator, Desinfektionsspender, Besuchszeiten-Tafel.
 */
function addHospitalRoom(group: THREE.Group) {
  const { hx, hz, h } = ROOM;
  const red = 0xd0202a, white = 0xf4f6f8, steel = 0x9aa0a6, teal = 0x7ab8b0, blue = 0x2f6fd0, green = 0x2e9e5b;
  const p: Geo[] = [];
  // Anmeldung: weißer Tresen mit rotem Band, Glasscheibe, Bildschirm, Klingel, Formulare
  const f = furnish().put('Tresen', 0, CLERK_Z + 1.5, 0, white), R = Math.PI / 2;
  group.add(glassBox(5.4, 0.8, 0.04, 0, 1.6, CLERK_Z + 1.2, 0xbfe4f0, 0.24));
  p.push(vbox(5.5, 0.06, 0.06, 0, 2.0, CLERK_Z + 1.2, steel), vbox(5.5, 0.06, 0.06, 0, 1.2, CLERK_Z + 1.2, steel));
  // Leitlinien am Boden: rot zur Notaufnahme, blau zum Röntgen, grün zur Station (vom Eingang nach hinten rechts und links)
  for (let k = 0; k < 12; k++) p.push(vbox(0.14, 0.012, 0.4, 0.55, 0.123, 5.1 - k * 0.5, red), vbox(0.14, 0.012, 0.4, 0.85, 0.123, 5.1 - k * 0.5, blue));
  for (let k = 0; k < 6; k++) p.push(vbox(0.4, 0.012, 0.14, 1.2 + k * 0.5, 0.123, 0.0, green));
  // Wartebereich links: zwei Stuhlreihen, Zeitschriftentisch, Pflanze
  for (const z of [1.2, 3.4]) f.put('Wartebank', -5.2, z, Math.PI, teal, [1.6, 1, 1]);
  f.put('Pflanze', -hx + 0.8, hz - 0.8, 0, white);
  // Rechts: zwei Betten mit Vorhang, Monitor und Infusionsständer
  for (const z of [1.1, 3.7]) {
    f.put('Krankenbett', 6.2, z, 0, 0x5aa0d8);
    f.put('Vitalmonitor', hx - 0.02, z - 0.55, -R, undefined, 1, 1.55);
  }
  f.put('Trennvorhang', 6.4, 2.4, 0, 0xa8cfc8);
  // Rückwand links: Medikamentenschrank, Desinfektionsspender; rechts: Röntgenschaukasten
  for (const x of [-6.55, -4.5]) {
    f.put('Medikamentenschrank', x, -hz + 0.3);
    group.add(glassBox(1.94, 1.0, 0.02, x, 1.57, -hz + 0.52, 0xcfe8f0, 0.25));
  }
  p.push(vbox(0.16, 0.3, 0.12, -3.1, 1.5, -hz + 0.1, white), vbox(0.04, 0.08, 0.08, -3.1, 1.58, -hz + 0.18, blue));
  for (const [x, lit] of [[4.4, 0], [5.8, 1]] as const) { p.push(vbox(1.2, 1.0, 0.08, x, 1.8, -hz + 0.1, 0x2a2e33)); group.add(glowBox(1.05, 0.85, 0.02, lit ? 0xd8f0ff : 0xe8f4ff, x, 1.8, -hz + 0.16)); }
  group.add(canvasPlane(1.0, 0.8, 100, 80, (g) => { g.fillStyle = '#10202c'; g.fillRect(0, 0, 100, 80); g.strokeStyle = '#d8e8f0'; g.lineWidth = 3; g.beginPath(); g.arc(50, 24, 12, 0, 7); g.moveTo(50, 36); g.lineTo(50, 66); for (let k = 0; k < 4; k++) { g.moveTo(50, 40 + k * 7); g.quadraticCurveTo(28, 42 + k * 7, 26, 54 + k * 5); g.moveTo(50, 40 + k * 7); g.quadraticCurveTo(72, 42 + k * 7, 74, 54 + k * 5); } g.stroke(); }, 4.4, 1.8, -hz + 0.19, {}));
  // Automaten links an der Wand, Rollstuhl am Eingang
  f.put('Snackautomat', -hx + 0.42, -0.5, R, 0x2f5fb0).put('Rollstuhl', -1.6, 4.5, 2.6, 0x2a3a5a);
  // Defibrillator und Erste-Hilfe-Kasten an der rechten Wand vorn
  f.put('Defibrillator', hx - 0.02, 4.7, -R, undefined, 1, 1.6).put('Infusionsstaender', 4.75, 0.55, 0.3);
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
  p.push(vbox(1.8, 0.015, 1.0, 0, 0.127, 5.0, 0x2a2c30), vcyl(0.1, 0.1, 0.04, 3.2, h - 0.04, 1.0, white, 12));
  f.put('Pflanze', hx - 0.7, hz - 0.6, 2, white, 0.8).into(group);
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
  const f = furnish();
  const fz = hz - 0.07; // Vorderwand (Blick nach innen)
  const board = (w: number, hh: number, x: number, y: number, title: string, lines: string[], head: string, bg = '#f4f1e6', ink = '#2a2c30') =>
    group.add(canvasPlane(w, hh, 200, Math.round(200 * hh / w), (g) => {
      g.fillStyle = bg; g.fillRect(0, 0, 200, 400); g.fillStyle = head; g.fillRect(0, 0, 200, 30);
      g.fillStyle = '#fff'; g.font = '700 17px sans-serif'; g.textAlign = 'center'; g.fillText(title, 100, 21, 190);
      g.fillStyle = ink; g.font = '600 14px sans-serif'; lines.forEach((t, i) => g.fillText(t, 100, 54 + i * 22, 188));
    }, x, y, fz, { rotY: Math.PI }));
  // Gemeinsam: Öffnungszeiten, Feuerlöscher, Kamera, Rauchmelder
  board(0.9, 0.7, 2.6, 2.0, 'ÖFFNUNGSZEITEN', ['Mo – Sa  08 – 20 Uhr', 'So  geschlossen'], '#2a4a6a');
  f.put('Wandloescher', -2.6, hz - 0.03, Math.PI, undefined, 1, 0.72);
  p.push(vcyl(0.16, 0.2, 0.14, hx - 0.7, h - 0.3, hz - 0.7, dark, 12), vcyl(0.05, 0.05, 0.1, hx - 0.7, h - 0.36, hz - 0.7, 0x111418, 8), vcyl(0.1, 0.1, 0.04, -hx + 1.0, h - 0.04, 1.0, white, 12));
  group.add(glowBox(0.05, 0.05, 0.05, 0xff2a1a, hx - 0.7, h - 0.2, hz - 0.84));
  if (kind === 'kiosk') {
    board(1.0, 1.0, -4.4, 2.1, 'LOTTO · RUBBELLOSE', ['Heute: 12 Mio. Jackpot', 'Rubbellose ab 2 €', 'Spielen ab 18 Jahren', 'Spielsucht kann süchtig machen'], '#c8281c');
    board(1.0, 0.8, 4.6, 2.1, 'PREPAID · TICKETS', ['Handy-Guthaben 10/20/50', 'Busfahrkarten', 'Briefmarken'], '#2f6fd0');
  } else if (kind === 'food') {
    board(1.0, 1.0, -4.4, 2.1, 'FRÜHSTÜCK', ['Kaffee + Croissant 4 €', 'Rührei-Brötchen 5 €', 'Saft frisch 3 €', 'bis 11 Uhr'], '#c8321f');
    group.add(canvasPlane(1.1, 0.5, 110, 50, (g) => { g.fillStyle = '#10141a'; g.fillRect(0, 0, 110, 50); g.strokeStyle = '#ff3a6a'; g.lineWidth = 4; g.strokeRect(6, 6, 98, 38); g.fillStyle = '#ff5a8a'; g.font = '700 28px sans-serif'; g.textAlign = 'center'; g.fillText('OPEN', 55, 36); }, 4.6, 2.3, fz, { rotY: Math.PI }));
    group.add(glowBox(1.0, 0.03, 0.03, 0xff3a6a, 4.6, 2.03, fz - 0.03));
    for (const sx of [-1, 1]) for (const z of [0.4, 3.0]) f.put('Pendelleuchte', sx * 5.8, z, 0, red, 1, h - 0.1);
    for (const x of [-1.8, 1.8]) f.put('Pendelleuchte', x, 3.2, 0, red, 1, h - 0.1);
    // Burger-Bude vertieft: Bestellnummern-Anzeige, zwei Bestellterminals, Tablett- und Mülltrennstation, Jukebox, Burger-Poster, Spender auf dem Tresen
    group.add(canvasPlane(0.75, 0.25, 150, 50, (g) => { g.fillStyle = '#0a0c10'; g.fillRect(0, 0, 150, 50); g.fillStyle = '#ff4a2a'; g.font = '700 30px monospace'; g.textAlign = 'center'; g.fillText('NR. 47', 75, 36); }, -2.75, 1.5, CLERK_Z + 1.32, { rotY: 0 }));
    p.push(vbox(0.8, 0.3, 0.08, -2.75, 1.5, CLERK_Z + 1.27, dark), vbox(0.05, 0.32, 0.05, -2.75, 1.22, CLERK_Z + 1.27, steel)); // steht auf dem Tresen, nicht vor dem Ladenschild
    for (const x of [-3.4, 3.4]) f.put('Bestellterminal', x, -0.6, 0, red);
    f.put('Tablettstation', -hx + 0.42, 4.7, Math.PI / 2).put('Musikbox', hx - 0.36, 4.95, -Math.PI / 2);
    for (const [z, k] of [[0.4, 0], [3.0, 1]] as const) for (const sx of [-1, 1]) group.add(canvasPlane(1.0, 0.8, 100, 80, (g) => { g.fillStyle = '#2a1a10'; g.fillRect(0, 0, 100, 80); for (const [y, c, hh] of [[14, '#e8b068', 12], [28, '#4fa03a', 7], [37, '#5a2e1a', 10], [49, '#f2c200', 5], [56, '#e8b068', 14]] as const) { g.fillStyle = c; g.fillRect(14 + k * 4, y + 4, 72 - k * 8, hh); } g.fillStyle = '#fff'; g.font = '700 11px sans-serif'; g.textAlign = 'center'; g.fillText(k ? 'DOPPELT GUT' : 'SAFTIG', 50, 76); }, sx * (hx - 0.07), 2.4, z, { rotY: -sx * Math.PI / 2 }));
    for (const x of [-2.4, -1.6]) p.push(vcyl(0.05, 0.05, 0.2, x, 1.15, CLERK_Z + 1.5, 0xc8321f, 8), vcyl(0.045, 0.045, 0.2, x + 0.18, 1.15, CLERK_Z + 1.5, 0xf2c200, 8));
    p.push(vbox(0.22, 0.14, 0.14, 1.2, 1.17, CLERK_Z + 1.5, 0xe8e2d0), vbox(0.4, 0.03, 0.3, 2.3, 1.16, CLERK_Z + 1.5, 0x9a6a3a), vbox(0.4, 0.03, 0.3, 2.3, 1.19, CLERK_Z + 1.5, 0x9a6a3a));
  } else if (kind === 'gun') {
    board(1.0, 1.0, -4.4, 2.1, 'ALTERSNACHWEIS', ['Waffenschein vorlegen', 'Verkauf ab 21 Jahren', 'Keine Rückgabe', 'Munition nur gegen Ausweis'], '#7a1f1a');
    board(1.0, 0.8, 4.6, 2.1, 'VIDEOÜBERWACHUNG', ['Dieser Laden wird', 'rund um die Uhr', 'überwacht'], '#2a2c30');
    group.add(glowBox(0.2, 0.14, 0.2, 0xff2a1a, -hx + 0.6, h - 0.3, -hz + 0.6)); group.add(glowBox(0.2, 0.14, 0.2, 0xff2a1a, hx - 0.6, h - 0.3, -hz + 0.6));
    group.add(canvasPlane(0.9, 1.1, 90, 110, (g) => { g.fillStyle = '#f2ecd8'; g.fillRect(0, 0, 90, 110); g.strokeStyle = '#2a2c30'; g.lineWidth = 3; for (const r of [14, 26, 38]) { g.beginPath(); g.arc(45, 55, r, 0, 7); g.stroke(); } g.fillStyle = '#c8281c'; g.beginPath(); g.arc(45, 55, 6, 0, 7); g.fill(); g.fillStyle = '#2a2c30'; g.beginPath(); g.arc(58, 44, 3, 0, 7); g.fill(); }, -hx + 0.07, 2.0, 3.8, { rotY: Math.PI / 2 }));
    // Waffenladen vertieft: Panzerglas-Schaukasten, zwei Schutzwesten-Büsten, Messervitrine, Fingerabdruckleser, Sicherheitshinweis
    p.push(vbox(1.8, 0.85, 0.7, -3.6, 0.5, 1.8, 0x23262b), vbox(1.9, 0.05, 0.8, -3.6, 0.95, 1.8, 0x15171a));
    group.add(glassBox(1.76, 0.3, 0.66, -3.6, 1.12, 1.8, 0x9fd0e0, 0.25));
    const show = armsRack();
    (['revolver', 'pistol', 'smg', 'pistol'] as const).forEach((id, k) => show.hang(id, -4.3 + k * 0.42, 1.01, 1.86, [1, 0, 0], [0, 0, -1]));
    show.into(group);
    f.put('Westenpuppe', 6.4, 4.5, Math.PI + 0.5, 0x4b5d3a).put('Westenpuppe', 5.2, 4.8, Math.PI + 0.2, 0x2f3338);
    p.push(vbox(0.12, 0.9, 1.4, -hx + 0.1, 1.7, -4.3, 0x1a1c1f));
    group.add(glassBox(0.06, 0.8, 1.3, -hx + 0.17, 1.7, -4.3, 0x9fd0e0, 0.25));
    for (let k = 0; k < 4; k++) p.push(vbox(0.03, 0.12, 0.34 + (k % 2) * 0.1, -hx + 0.16, 1.45 + k * 0.2, -4.3, 0xc8ccd2), vbox(0.03, 0.12, 0.14, -hx + 0.16, 1.45 + k * 0.2, -3.9 - (k % 2) * 0.05, 0x3a2a1a));
    p.push(vbox(0.2, 0.22, 0.16, 2.2, 1.2, CLERK_Z + 1.5, dark), vbox(0.12, 0.02, 0.1, 2.2, 1.32, CLERK_Z + 1.46, 0x3aff7a));
    group.add(glowBox(0.1, 0.1, 0.01, 0x3aff7a, 2.2, 1.28, CLERK_Z + 1.4));
  } else if (kind === 'garage') {
    board(1.0, 1.0, -4.4, 2.1, 'PREISE', ['Ölwechsel ab 49 €', 'Reifenwechsel 39 €', 'Bremsen prüfen 29 €', 'Inspektion 149 €'], '#1f5fbf');
    board(1.0, 0.8, 4.6, 2.1, 'SICHERHEIT', ['Schutzbrille tragen', 'Kein Zutritt im', 'Arbeitsbereich'], '#e0a21f', '#f4f1e6', '#2a2c30');
    p.push(vcyl(0.3, 0.3, 0.14, hx - 1.6, h - 0.34, -1.0, 0x2f6fd0, 14), vcyl(0.12, 0.12, 0.04, hx - 1.6, h - 0.38, -1.0, dark, 10), vbox(0.02, 0.6, 0.02, hx - 1.6, h - 0.95, -1.0, 0x1a1a1a)); // Schlauchaufroller
    for (const [x, z] of [[-4.0, -4.6], [2.6, -4.7], [-1.0, 2.4]] as const) group.add(canvasPlane(1.1, 0.7, 64, 40, (g) => { g.fillStyle = '#1a1c1f'; g.beginPath(); g.ellipse(32, 20, 28, 14, 0.3, 0, 7); g.fill(); g.fillStyle = '#2a2c30'; g.beginPath(); g.ellipse(24, 16, 12, 6, 0.2, 0, 7); g.fill(); }, x, 0.125, z, { rotX: -Math.PI / 2 })); // Ölflecken
    // Werkstatt vertieft: Reifenmontier- und Wuchtmaschine, Kompressor, Diagnosewagen, Ersatzteilregal, Wartebereich, Abgasschlauch
    f.put('Reifenmontage', -3.2, 3.4, Math.PI / 2, 0xc8321f).put('Wuchtmaschine', -3.2, 1.2, Math.PI / 2, 0xc8321f).put('Kompressor', -hx + 1.3, 4.6, 2.2, 0x1f5fbf);
    f.put('Diagnosewagen', -1.2, 3.0, 0.5, 0x2f6fd0).put('Teileregal', 4.6, -hz + 0.27);
    f.put('Couchtisch', -4.6, 4.75, 0, 0x8a6a48, [0.7, 1, 0.7]).put('Stuhl', -5.6, 4.85, Math.PI / 2, 0x1f5fbf).put('Stuhl', -3.7, 4.95, Math.PI, 0x1f5fbf);
    p.push(vcyl(0.07, 0.07, 1.3, 2.4, h - 1.3, 0.9, 0x2a2d31, 8), vcyl(0.1, 0.1, 0.06, 2.4, h - 0.06, 0.9, steel, 8));
  } else if (kind === 'dealer') {
    board(1.0, 1.0, -4.4, 2.1, 'FINANZIERUNG', ['ab 0,9 % effektiv', 'Inzahlungnahme', 'Probefahrt sofort', '5 Jahre Garantie'], '#20b2aa');
    board(1.0, 0.8, 4.6, 2.1, 'NEU · GEBRAUCHT', ['Sportwagen · Limousinen', 'Lieferwagen · Taxis', 'Wir kaufen Ihr Auto!'], '#c9302c');
    group.add(canvasPlane(5.0, 0.6, 20, 20, (g) => { g.fillStyle = '#3a3f47'; g.fillRect(0, 0, 20, 20); }, 0, 0.125, 1.9, { rotX: -Math.PI / 2 })); // Läufer zum Ausstellungsbereich
    // Autohaus vertieft: Preisständer an jedem Fahrzeug, Konfigurator-Säule, Prospektständer, Schlüsselkasten, Felgenwand
    const show = furnish();
    for (const z of [-3.9, -1.3, 1.3, 3.9]) for (const sx of [-1, 1]) show.put('Preisstaender', sx * 1.68, z, -sx * Math.PI / 2, 0x20b2aa);
    show.put('Infosaeule', -1.7, 4.9, Math.PI, 0x20b2aa, 0.9).put('Prospektstaender', 1.7, 4.9, Math.PI, 0x20b2aa).put('Schluesselschrank', -3.4, -hz + 0.04, 0, undefined, 0.85, 1.8).put('Felgenwand', 5.6, -hz + 0.04, 0, 0x20b2aa, 0.95, 2.1).into(group);
  } else if (kind === 'bank') {
    board(1.0, 1.0, -4.4, 2.1, 'ZINSEN & KONDITIONEN', ['Tagesgeld 2,1 %', 'Sparbuch 0,8 %', 'Kredit ab 4,9 %', 'Konto kostenlos'], '#2e9e5b');
    board(1.0, 0.8, 4.6, 2.1, 'KONTO ERÖFFNEN', ['Ausweis mitbringen', 'Beratung am Tisch', 'Fragen? Fragen Sie uns'], '#1f4e8c');
    group.add(canvasPlane(1.2, 0.7, 60, 36, (g) => { g.fillStyle = '#10141a'; g.fillRect(0, 0, 60, 36); g.fillStyle = '#3aff7a'; g.font = '700 22px monospace'; g.textAlign = 'center'; g.fillText('24 h', 30, 26); }, 7.9, 2.4, -3.9, { rotY: -Math.PI / 2 }));
  } else if (kind === 'jewelry') {
    board(1.0, 1.0, -4.4, 2.1, 'ZERTIFIKATE', ['Alle Steine geprüft', 'Gold 585 / 750', 'Gravur kostenlos', 'Trauringe auf Wunsch'], '#8a6a1a');
    board(1.0, 0.8, 4.6, 2.1, 'ANKAUF', ['Gold · Silber · Uhren', 'Faire Schätzung', 'Bargeld sofort'], '#2a1a14');
  } else if (kind === 'barber') {
    board(1.0, 1.0, -4.4, 2.1, 'PREISE', ['Waschen + Schneiden 35 €', 'Rasur 15 €', 'Färben ab 60 €', 'Bart formen 35 €'], '#1b2a44');
    board(1.0, 0.8, 4.6, 2.1, 'OHNE TERMIN', ['Einfach hereinkommen', 'Kinderschnitt 18 €', 'Heute: Haarkur gratis'], '#a8324a');
  } else if (kind === 'realtor') {
    board(1.0, 1.0, -4.4, 2.1, 'ANGEBOTE', ['Loft · 2 Zi · 280.000 €', 'Penthouse · 4 Zi', 'Villa mit Garten', 'Besichtigung täglich'], '#e8c64a', '#f4f1e6', '#2a2c30');
    board(1.0, 0.8, 4.6, 2.1, 'ENERGIEAUSWEIS', ['Klasse A bis C', 'Alle Daten im Exposé'], '#2e9e5b');
  }
  group.add(new THREE.Mesh(merge(p.filter(Boolean)), vcMat));
  f.into(group);
}

/**
 * Flughafen-Terminal: Abfertigung mit Schalter und zwei Check-in-Tresen mit Gepäckband, Abflug- und Ankunftstafel, Sicherheitskontrolle
 * (Röntgenband, Metalldetektor, Wannen), Duty-Free-Regal, Wartereihen am Gate, Panoramafenster, Gepäckwagen, Infosäule.
 */
function addTerminalHall(group: THREE.Group) {
  const { hx, hz, h } = ROOM;
  const blue = 0x1f5fbf, dark = 0x2a2c30, steel = 0x9aa0a6, white = 0xf4f6f8;
  const p: Geo[] = [], R = Math.PI / 2;
  // Hauptschalter: blau mit weißer Platte, Waage, Bildschirm, Boardingkarten-Drucker
  const f = furnish().put('Tresen', 0, CLERK_Z + 1.5, 0, blue);
  p.push(vbox(0.6, 0.05, 0.5, -0.4, 1.18, CLERK_Z + 1.5, steel)); // Gepäckwaage
  // Zwei Check-in-Tresen mit Gepäckband, Bildschirmen und Hängeschild (A links, B rechts)
  for (const [sx, name] of [[-1, 'A'], [1, 'B']] as const) {
    const x = sx * 5.8, z = -4.3;
    f.put('Checkin', x, z, 0, blue);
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
  f.put('Roentgenband', 6.5, 2.9, 0, blue).put('Metalldetektor', 5.2, 4.9, 0, undefined, [0.65, 0.95, 0.8]);
  for (const z of [1.5, 3.2, 4.9]) f.put('Absperrpfosten', 4.2, z);
  for (const z of [2.35, 4.05]) f.put('Kordel', 4.2, z, R, 0x1f5fbf, [1.07, 1, 1]);
  group.add(canvasPlane(1.3, 0.45, 130, 45, (g) => { g.fillStyle = '#ffd23a'; g.fillRect(0, 0, 130, 45); g.fillStyle = '#1a1a1c'; g.font = '700 22px sans-serif'; g.textAlign = 'center'; g.fillText('SICHERHEIT', 65, 31); }, 5.2, 3.3, 4.9, { rotY: 0 }));
  // Duty-Free-Regal an der linken Wand mit Flaschen und Parfümschachteln, Beleuchtung
  f.put('DutyFree', -hx + 0.36, -0.2, R);
  group.add(canvasPlane(1.8, 0.45, 180, 45, (g) => { g.fillStyle = '#1a1a1c'; g.fillRect(0, 0, 180, 45); g.fillStyle = '#e8c64a'; g.font = '700 24px serif'; g.textAlign = 'center'; g.fillText('DUTY FREE', 90, 32); }, -hx + 0.07, 2.55, -0.2, { rotY: Math.PI / 2 }));
  // Wartereihen am Gate (drei Reihen, vorn links) und Infosäule, Gepäckwagen am Eingang
  for (const z of [1.6, 2.8, 4.0]) f.put('Wartebank', -5.5, z, Math.PI, 0x3a5a7a, [1.6, 1, 1]);
  f.put('Infosaeule', 3.2, 3.6, 0.3, 0x2a3a5a).put('Gepaeckwagen', -2.6, 4.7, 0.25);
  // Panoramafenster an der rechten Wand hinten und Pflanzen
  group.add(canvasPlane(3.0, 1.6, 300, 160, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, 160); gr.addColorStop(0, '#7ab8e8'); gr.addColorStop(0.7, '#cfe6f6'); gr.addColorStop(0.7, '#8a8d92'); gr.addColorStop(1, '#6a6d72'); g.fillStyle = gr; g.fillRect(0, 0, 300, 160);
    g.fillStyle = '#e8ecef'; g.fillRect(70, 92, 150, 14); g.beginPath(); g.moveTo(140, 92); g.lineTo(200, 60); g.lineTo(210, 60); g.lineTo(190, 92); g.fill(); g.fillStyle = '#2f6fb5'; g.fillRect(70, 98, 150, 3); g.fillRect(210, 70, 10, 24);
    g.strokeStyle = '#4a4d52'; g.lineWidth = 6; g.strokeRect(0, 0, 300, 160); g.beginPath(); g.moveTo(100, 0); g.lineTo(100, 160); g.moveTo(200, 0); g.lineTo(200, 160); g.stroke();
  }, hx - 0.07, 2.3, -3.8, { rotY: -Math.PI / 2 }));
  p.push(vbox(1.8, 0.015, 1.0, 0, 0.127, 5.0, 0x2a2c30));
  f.put('Pflanze', hx - 0.7, hz - 0.6, 1, white, 0.8).put('Pflanze', -hx + 0.8, hz - 0.8, 2, white).into(group);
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
  const p: Geo[] = [], f = furnish(), R = Math.PI / 2;
  // Lotsentresen mit Mikrofon, Tasten, Bildschirmen
  f.put('Tresen', 0, CLERK_Z + 1.5, 0, blue);
  p.push(vbox(0.03, 0.5, 0.03, -1.2, 1.4, CLERK_Z + 1.4, steel), vbox(0.12, 0.08, 0.12, -1.2, 1.67, CLERK_Z + 1.4, dark), vbox(0.5, 0.34, 0.04, 1.4, 1.4, CLERK_Z + 0.75, 0x14171c), vbox(0.4, 0.04, 0.3, 0.2, 1.16, CLERK_Z + 1.5, dark));
  for (let k = 0; k < 6; k++) p.push(vbox(0.1, 0.03, 0.1, -0.4 + k * 0.18, 1.17, CLERK_Z + 1.55, [0x3aff7a, 0xff3a2a, 0xf2c200][k % 3]));
  group.add(glowBox(0.44, 0.27, 0.01, 0x2a8a4a, 1.4, 1.4, CLERK_Z + 0.78));
  // Rundum-Fensterband: Seitenwände und Vorderwand mit Himmel und Blick auf Vorfeld
  const view = (g: CanvasRenderingContext2D, w: number, hh: number) => { const gr = g.createLinearGradient(0, 0, 0, hh); gr.addColorStop(0, '#6aa8e0'); gr.addColorStop(0.62, '#d6ecfa'); gr.addColorStop(0.62, '#9a9da2'); gr.addColorStop(1, '#7a7d82'); g.fillStyle = gr; g.fillRect(0, 0, w, hh); g.fillStyle = '#e8ecef'; g.fillRect(w * 0.25, hh * 0.62, w * 0.4, hh * 0.08); g.fillStyle = '#2f6fb5'; g.fillRect(w * 0.55, hh * 0.5, w * 0.05, hh * 0.15); g.strokeStyle = '#3a3d42'; g.lineWidth = 5; g.strokeRect(0, 0, w, hh); for (let k = 1; k < 3; k++) { g.beginPath(); g.moveTo((w * k) / 3, 0); g.lineTo((w * k) / 3, hh); g.stroke(); } };
  for (const sx of [-1, 1]) group.add(canvasPlane(7.2, 1.5, 360, 75, (g) => view(g, 360, 75), sx * (hx - 0.05), 2.5, 0, { rotY: -sx * Math.PI / 2 }));
  group.add(canvasPlane(4.8, 1.4, 240, 70, (g) => view(g, 240, 70), 5.2, 2.6, hz - 0.07, { rotY: Math.PI }));
  group.add(canvasPlane(4.8, 1.4, 240, 70, (g) => view(g, 240, 70), -5.2, 2.6, hz - 0.07, { rotY: Math.PI }));
  // Konsolen hinter dem Lotsen: drei Radar- und Wetterschirme, Funkgestell, Flugstreifen-Regal
  for (let k = 0; k < 3; k++) f.put('Lotsenpult', -4.2 + k * 4.2, -hz + 0.85, 0, 0x4a5560);
  for (const sx of [-1, 1]) f.put('Serverschrank', sx * 6.9, -hz + 0.4);
  f.put('Flugstreifen', -hx + 0.03, -4.5, R, undefined, 1, 1.8);
  // Karten- und Planungstisch links mit Flughafenplan, zwei Drehstühle
  f.put('Planungstisch', -4.6, 2.2, 0, 0x8a6a42);
  group.add(canvasPlane(2.2, 1.0, 220, 100, (g) => { g.fillStyle = '#e8e4d0'; g.fillRect(0, 0, 220, 100); g.fillStyle = '#4a4d52'; g.fillRect(20, 40, 180, 12); g.fillRect(40, 62, 140, 8); g.fillStyle = '#8a8d92'; g.fillRect(70, 76, 90, 14); g.fillStyle = '#c8281c'; g.fillRect(150, 22, 8, 8); g.fillStyle = '#2a2c30'; g.font = '700 11px sans-serif'; g.fillText('09', 8, 50); g.fillText('27', 196, 50); }, -4.6, 0.995, 2.2, { rotX: -Math.PI / 2 }));
  f.put('Buerostuhl', -4.6, 3.3, Math.PI, 0x2a3440).put('Buerostuhl', 3.2, 3.6, Math.PI, 0x2a3440);
  // Windsack-Anzeige (Windrichtung und -stärke) und Wetterstation an der rechten Wand, Fernglas am Fenster
  group.add(canvasPlane(1.2, 1.2, 120, 120, (g) => { g.fillStyle = '#10202c'; g.fillRect(0, 0, 120, 120); g.strokeStyle = '#6fe0a0'; g.lineWidth = 3; g.beginPath(); g.arc(60, 60, 44, 0, 7); g.stroke(); g.fillStyle = '#6fe0a0'; g.font = '700 14px sans-serif'; g.textAlign = 'center'; g.fillText('N', 60, 24); g.fillText('S', 60, 106); g.beginPath(); g.moveTo(60, 60); g.lineTo(88, 36); g.stroke(); g.font = '700 16px sans-serif'; g.fillText('12 kt', 60, 74); }, hx - 0.07, 1.7, 2.9, { rotY: -Math.PI / 2 }));
  f.put('Fernglas', hx - 0.7, 1.0, R, undefined, 1.15);
  p.push(vcyl(0.1, 0.1, 0.04, 3.2, h - 0.04, 1.0, white, 12));
  f.put('Pflanze', hx - 0.75, hz - 0.85, 2, 0xb8a88c, 0.8).into(group);
  group.add(canvasPlane(2.0, 0.5, 200, 50, (g) => { g.fillStyle = '#0c1830'; g.fillRect(0, 0, 200, 50); g.fillStyle = '#ffd23a'; g.font = '700 22px monospace'; g.textAlign = 'center'; g.fillText('TOWER  118.3', 100, 34); }, 0, 3.55, -hz + 0.07, {}));
  group.add(new THREE.Mesh(merge(p), vcMat));
}

/** Einrichtungen: Tresen mit Schalterkraft und Ausstattung je Art (Krankenbetten, Zellen, Kartentisch, Abflugtafel). */
function addServiceRoom(group: THREE.Group, kind: 'bank' | 'police' | 'military' | 'realtor' | 'hangar' | 'barracks' | 'armory' | 'infirmary' | 'hotel' | 'bounty') {
  const { hx, hz } = ROOM;
  const acc = ACCENT[kind];
  const f = furnish(), R = Math.PI / 2;
  f.put('Tresen', 0, CLERK_Z + 1.5, 0, acc);
  if (kind === 'hotel') {
    f.put('Sofa', -5.5, 3.1, Math.PI, 0x8a5a7a).put('Couchtisch', -5.5, 1.7);
    f.put('Pflanze', hx - 0.9, hz - 0.9, 0, 0xe0dcd0);
    addHotelLobby(group);
  } else if (kind === 'bounty') {
    const poster = (k: number) => (g: CanvasRenderingContext2D) => {
      g.fillStyle = k % 3 ? '#e8dcb0' : '#d9c38f'; g.fillRect(0, 0, 102, 138); g.fillStyle = '#7a1f1a'; g.font = '700 20px serif'; g.textAlign = 'center'; g.fillText('GESUCHT', 51, 21);
      g.fillStyle = '#b8a884'; g.fillRect(18, 28, 66, 66); g.fillStyle = '#4a3a2c'; // Brustbild, jeder zweite mit Hut
      g.beginPath(); g.arc(51, 57, 15, 0, 7); g.fill(); g.fillRect(45, 66, 12, 12); g.beginPath(); g.ellipse(51, 94, 27, 20, 0, Math.PI, 0); g.fill();
      if (k % 2) { g.fillRect(28, 45, 46, 5); g.fillRect(37, 32, 28, 14); }
      g.fillStyle = '#2a241c'; g.font = '700 15px serif'; g.fillText(`$ ${[2500, 800, 5000, 1200, 3500, 900, 7500, 1800][k]}`, 51, 113); g.font = '10px serif'; g.fillText('tot oder lebendig', 51, 128);
    };
    for (let k = 0; k < 8; k++) { // Fahndungswand: Steckbriefe in zwei Reihen neben dem Schild
      const x = (k < 4 ? -6.4 + k * 1.15 : 2.95 + (k - 4) * 1.15), y = k % 2 ? 1.95 : 2.25;
      group.add(canvasPlane(0.85, 1.15, 102, 138, poster(k), x, y, -hz + 0.2, { basic: true }), box(0.89, 1.19, 0.03, 0x4a3426, x, y, -hz + 0.18));
    }
    for (const x of [-6.2, -4.6]) f.put('Wartebank', x, 2.5, Math.PI, 0x5a3d22);
    f.put('Schreibtisch', 5.2, 1.8, 0, 0x2f6a3a).put('Buerostuhl', 5.2, 2.6, Math.PI, 0x4a2a1a);
    for (let k = 0; k < 3; k++) f.put('Aktenschrank', hx - 0.4, -3.6 + k * 0.75, -R, 0x74787e);
  } else if (kind === 'police') {
    addPoliceRoom(group);
  } else if (kind === 'military') {
    f.put('Kartentisch', -5.2, 0.4);
    const rack = armsRack(); // Gewehrständer
    for (let k = 0; k < 5; k++) rack.hang(k === 2 ? 'dmr' : 'rifle', hx - 0.2, 1.35, -2.7 + k * 0.6, [0, 1, 0], [0, 0, 1]);
    rack.into(group);
    group.add(box(0.06, 1.5, 3.2, 0x3a3226, hx - 0.05, 1.5, -1.5), box(0.22, 0.06, 3.2, 0x5a4632, hx - 0.14, 1.0, -1.5));
    for (let k = 0; k < 3; k++) f.put('Serverschrank', 4.2 + k * 0.95, -hz + 0.4);
    f.put('Kiste', 5.2, 3.6, 0, 0x5a6444).put('Kiste', 6.2, 3.6, 0.1, 0x5a6444).put('Kiste', 5.7, 3.6, 0.3, 0x4a5238, 0.8, 0.66);
    f.put('Fahne-Stadt', -hx + 0.5, -hz + 0.42, 0, 0x3a5a2a).put('Lagerregal', -hx + 0.26, 3.3, R, 0x5a6444, [0.87, 1, 1]);
    for (let k = 0; k < 3; k++) group.add(box(0.08, 0.95, 1.3, 0x1a1c20, hx - 0.06, 2.2, 1.9 + k * 1.45), glowBox(0.04, 0.8, 1.15, [0x2a8a4a, 0x2a6a9a, 0x8a6a1a][k], hx - 0.11, 2.2, 1.9 + k * 1.45)); // Bildschirmwand
  } else if (kind === 'armory') {
    const rack = armsRack(); // Gewehrständer an der Rückwand, Waffenwand links
    (['rifle', 'shotgun', 'dmr', 'rifle', 'lmg'] as const).forEach((id, k) => rack.hang(id, -6.4 + k * 1.0, 1.25, -hz + 0.42, [0, 1, 0], [1, 0, 0]));
    group.add(box(5.0, 0.1, 0.4, 0x5a4632, -4.4, 0.85, -hz + 0.35), box(5.0, 0.06, 0.1, 0x5a5d62, -4.4, 1.75, -hz + 0.3));
    for (const z of [-1.0, 0.6, 2.2]) for (const [y, id] of [[1.2, 'shotgun'], [1.75, 'rifle'], [2.3, 'sniper']] as const) rack.hang(id, -hx + 0.17, y, z + 0.2, [0, 0, -1], [0, 1, 0]);
    rack.into(group);
    for (const [x, z, c, y] of [[-6.2, 3.4, 0x5a6444, 0], [-5.2, 3.4, 0x4a5238, 0], [-5.7, 3.4, 0x5a6444, 0.66], [6.0, 3.6, 0x4a5238, 0], [6.95, 3.6, 0x5a6444, 0]] as const) f.put('Kiste', x, z, x * 0.3, c, 0.98, y); // Munitionskisten
    f.put('Werkbank', 5.6, 0.4, 0, 0x4a5238);
  } else if (kind === 'infirmary') {
    for (const sx of [-1, 1]) for (const z of [0.8, 3.4]) {
      f.put('Krankenbett', sx * 5.8, z, sx > 0 ? 0 : Math.PI, 0x7aa05a);
    }
    group.add(box(0.5, 1.6, 0.12, 0xd0202a, 4.8, 2.9, -hz + 0.2), box(1.6, 0.5, 0.12, 0xd0202a, 4.8, 2.9, -hz + 0.2)); // rotes Kreuz (neben dem Schild)
    for (const x of [-4.2, 4.2]) {
      f.put('Medikamentenschrank', x, -hz + 0.3, 0, undefined, [0.65, 0.9, 1]);
      group.add(glassBox(1.24, 0.9, 0.02, x, 1.42, -hz + 0.52, 0xcfe8f0, 0.25));
    }
    for (const sx of [-1, 1]) {
      for (const z of [0.8, 3.4]) f.put('Vitalmonitor', sx * (hx - 0.02), z - 0.4, -sx * R, undefined, 1, 1.75);
      f.put('Trennvorhang', sx * 6.2, 2.1, 0, 0x9ec5d6);
    }
    f.put('Sauerstoffgestell', -6.7, -hz + 0.3, 0, 0x2a5a9a).put('Verbandkasten', 6.0, -hz + 0.02, 0, undefined, 1, 1.4).put('Defibrillator', 6.8, -hz + 0.02, 0, undefined, 1, 1.4);
    group.add(glowBox(1.1, 0.75, 0.04, 0xcfe8ff, -6.4, 2.1, -hz + 0.12)); // Leuchtkasten mit Röntgenbild
  } else if (kind === 'barracks') {
    for (const sx of [-1, 1]) for (const z of [0.6, 3.4]) f.put('Stockbett', sx * 5.8, z, sx > 0 ? 0 : Math.PI, 0x5a6444);
    for (let k = 0; k < 4; k++) f.put('Spind', -6.0 + k * 0.9, -hz + 0.35, 0, 0x4a5238);
    f.put('Konferenztisch', 0, 4.2, 0, 0, [0.8, 1, 0.8]);
    f.put('Fahne-DE', 3.7, -hz + 0.42).put('Fahne-Stadt', 5.0, -hz + 0.42, 0, 0x3a5a2a);
    for (const sx of [-1, 1]) for (const z of [0.6, 3.4]) f.put('Fusskiste', sx * 4.4, z, -sx * R, 0x5a6038);
    for (const z of [-3.95, -2.85]) f.put('Waschplatz', hx - 0.05, z, -R);
  } else if (kind === 'hangar') {
    f.put('Werkbank', -6.0, -hz + 0.55, 0, 0x3f5f7a).put('Werkbank', -3.55, -hz + 0.55, 0, 0x3f5f7a);
    f.put('Werkstattwagen', 5.9, -hz + 0.6, 0, 0xc9302c).put('Wandpropeller', 4.3, -hz + 0.05, 0, undefined, 1, 2.35).put('Werkzeugwand', hx - 0.03, -1.0, -R, undefined, 1, 1.95);
    for (let k = 0; k < 3; k++) f.put('Oelfass', 2.4 + k * 0.66, -hz + 0.5, k, k === 1 ? 0xc9302c : 0x2a5a9a);
    f.put('Flugzeugraeder', -5.4, 4.2, 0.2).put('Triebwerk', -5.0, 1.8, 0.25).put('Lagerregal', -hx + 0.26, -0.4, R, 0xc9302c);
    f.put('Tragflaeche', 5.0, 2.4, 0, 0xe9e9ee);
  } else if (kind === 'bank') {
    // Tresortür an der Rückwand, Panzerglas über dem Tresen, Geldautomat und Wartebänke
    // Tresor niedriger als bisher, damit das Schild „Bank“ darüber frei bleibt
    f.put('Banktresor', 0, -hz + 0.02);
    group.add(glassBox(5.6, 0.9, 0.04, 0, 1.7, CLERK_Z + 1.9, 0xbfe4f0, 0.22), box(5.7, 0.06, 0.08, 0x8a9096, 0, 2.18, CLERK_Z + 1.9), ...[-2.8, -0.9, 0.9, 2.8].map((x) => box(0.05, 1.0, 0.07, 0x8a9096, x, 1.68, CLERK_Z + 1.9)));
    f.put('Geldautomat', -6.4, -hz + 0.45, 0, 0x2e9e5b);
    for (const sx of [-1, 1]) f.put('Wartebank', sx * 5.8, 3.9, Math.PI, 0x3a4a5a);
    group.add(rug(3.2, 3.2, 4.8, 0.7, 0x24553c, 0xd2c08a)); // Teppich im Wartebereich
    for (const z of [-0.2, 1.4]) f.put('Wartebank', 4.8, z, Math.PI, 0x2f6a4a);
    // Beratungstisch mit Stuhl und Bildschirm, Absperrpfosten vor dem Schalter, Pflanzen und Bilder
    f.put('Schreibtisch', -5.0, 1.0, Math.PI, 0x2e9e5b).put('Buerostuhl', -5.0, 0.15, 0, 0x2a2f36);
    for (const dx of [-0.45, 0.45]) f.put('Stuhl', -5.0 + dx, 1.85, Math.PI, 0x2f6a4a);
    for (const x of [-2.4, -0.8, 0.8, 2.4]) f.put('Absperrpfosten', x, -0.4);
    for (const x of [-1.6, 0, 1.6]) f.put('Kordel', x, -0.4, 0, 0x8a1a2a);
    for (const sx of [-1, 1]) f.put('Pflanze', sx * 7.2, 4.8, sx, 0x6a4a3a, 1.15);
    for (const sx of [-1, 1]) group.add(box(0.05, 1.1, 1.6, 0xf2efe6, sx * (hx - 0.04), 2.2, -1.2), box(0.06, 0.9, 1.4, sx < 0 ? 0x3a7a9a : 0x9a6a3a, sx * (hx - 0.07), 2.2, -1.2));
  } else if (kind === 'realtor') {
    // Modelltisch mit drei Häusern (Loft, Penthouse, Villa) und Aushänge an der Rückwand
    f.put('Viertelmodell', -5.2, 0.4).put('Schreibtisch', 4.6, 0.6, Math.PI, 0xb8860b).put('Buerostuhl', 4.6, -0.25, 0, 0x2a2f36).put('Prospektstaender', 2.6, hz - 0.3, Math.PI, 0xe8c64a);
    for (const dx of [-0.45, 0.45]) f.put('Stuhl', 4.6 + dx, 1.45, Math.PI, 0x8a7a4a);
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
    for (const sx of [-1, 1]) f.put('Wartebank', sx * 5.8, 3.8, Math.PI, 0x8a7a4a);
    f.put('Pflanze', hx - 0.8, 1.4, 0, 0xe0dcd0);
  }
  f.into(group);
}

/** Ausstellungsraum: acht Fahrzeuge längs an den Seitenwänden auf Sockeln. */
function addShowroom(group: THREE.Group) {
  const show: [keyof typeof VEHICLE_SPECS, number, number, number][] = [
    ['sport', -4.6, -3.9, Math.PI / 2], ['taxi', -4.6, -1.3, Math.PI / 2], ['suv', -4.6, 1.3, Math.PI / 2], ['hatch', -4.6, 3.9, Math.PI / 2],
    ['sedan', 4.6, -3.9, -Math.PI / 2], ['bike', 4.6, -1.3, -Math.PI / 2], ['pickup', 4.6, 1.3, -Math.PI / 2], ['scooter', 4.6, 3.9, -Math.PI / 2],
  ];
  const f = furnish();
  for (const [key, x, z, heading] of show) {
    const spec = VEHICLE_SPECS[key];
    f.put('Podest', x, z, 0, 0x20b2aa, [spec.length + 0.8, 0.6, 2.4]);
    const v = new Vehicle(spec, 0, 0, 0);
    v.group.position.set(x, 0.213, z);
    v.group.rotation.y = heading;
    group.add(v.group);
  }
  f.into(group);
}

/** Wohnraum: Bett links hinten, Kleiderschrank rechts, Tresor und Waffenschrank an der Rückwand, Sofa, Teppich. */
function addHomeRoom(group: THREE.Group) {
  const { hx, hz } = ROOM;
  group.add(rug(4.4, 3.2, -1.5, 1.6, 0x5c2f33, 0xcdb27c)); // Teppich vor dem Sofa
  const R = Math.PI / 2;
  furnish().put('Bett', -hx + 1.8, -hz + 1.35, 0, 0xa8382c).put('Nachttisch', -hx + 0.42, -hz + 0.4).put('Nachttisch', -hx + 3.15, -hz + 0.4)
    .put('Kleiderschrank', hx - 0.42, -hz + 2.0, -R).put('Tresor', 0.4, -hz + 0.75).put('Waffenschrank', 3.0, -hz + 0.5)
    .put('Sofa', -1.5, 2.75, Math.PI, 0x3a5a7a).put('Couchtisch', -1.5, 1.4)
    // Kochecke mit Frühstückstisch an der linken Wand, Bücherregal und Pflanze neben der Tür
    .put('Kueche', -hx + 0.55, 3.35, R, 0x8a9a92, [0.78, 1, 1]).put('Cafetisch', -5.1, 3.4)
    .put('Stuhl', -5.1, 2.6, 0, 0xc8a878).put('Stuhl', -5.1, 4.2, Math.PI, 0xc8a878)
    .put('Buecherregal', 2.7, hz - 0.2, Math.PI).put('Pflanze', -1.9, hz - 0.85, 0.7, 0xb8a88c).into(group);
  group.add(rug(1.5, 0.9, 0, 4.7, 0x5a5348, 0xb8a988, true), rug(1.4, 2.4, -hx + 3.4, -hz + 2.6, 0x3f4a5c, 0xcdb27c)); // Fußmatte, Läufer am Bett
  // Garagenplatz: ein Bodenfeld mit Schild an der linken Wand
  group.add(box(2.6, 0.03, 4.6, 0x3a3d42, hx - 2.2, 0.12, 2.6)); group.add(box(0.12, 0.04, 4.4, 0xe0d8a0, hx - 3.4, 0.14, 2.6));
}


/**
 * Wohnlicher Schmuck je Einrichtungsstufe (Aufwertung „Einrichtung“ in home.ts): Stufe 1 Bild, Stehlampe und Lesesessel, 2 dazu Fernseher,
 * Bilder und Pflanzen, 3 dazu Kronleuchter, Bar und goldene Leiste. Liefert eine eigene Gruppe, die beim Betreten an den Wohnraum gehängt wird.
 */
export function homeDecor(level: number): THREE.Group {
  const g = new THREE.Group(), { hx, hz, h } = ROOM, f = furnish();
  /** Gerahmtes Landschaftsbild an der Rückwand. */
  const picture = (x: number, y: number, w: number, sky: number, land: number) => g.add(box(w + 0.16, w * 0.62 + 0.16, 0.05, 0x5a3a22, x, y, -hz + 0.08), box(w, w * 0.62, 0.02, 0xf2eee2, x, y, -hz + 0.11),
    box(w - 0.16, w * 0.3, 0.02, sky, x, y + w * 0.11, -hz + 0.125), box(w - 0.16, w * 0.17, 0.02, land, x, y - w * 0.13, -hz + 0.125));
  if (level >= 1) {
    picture(-1.75, 2.45, 1.6, 0x7fb4d4, 0x4a7a4a);
    f.put('Stehlampe', 0.35, 2.9).put('Sessel', 0.7, 1.35, -Math.PI / 2 - 0.35, 0x8a6a4a);
  }
  if (level >= 2) {
    f.put('Fernseher', -1.75, -hz + 0.36).put('Pflanze', hx - 0.95, 0.3, 0, 0x8a4a2a, 1.1).put('Pflanze', -hx + 0.75, 0.6, 1.2, 0x8a4a2a, 0.9);
    picture(5.0, 2.4, 1.0, 0xe8a868, 0x3a5a7a); picture(6.3, 2.4, 1.0, 0x9a8ac8, 0x5a4a3a);
  }
  if (level >= 3) {
    f.put('Kronleuchter', 0, 0.6, 0, undefined, 1.1, h - 0.1).put('Tresenkurz', 5.4, -hz + 1.35, 0, 0x4a2c1c).put('Wandbord', 5.25, -hz + 0.02, 0, 0x4a2c1c, 1, 1.55);
    for (const x of [4.6, 5.4, 6.2]) f.put('Barhocker', x, -hz + 2.25, 0, 0x8a2a24); // Hausbar
    [0x6fd0a0, 0xc88a3a, 0x8a2a2a, 0xd8d2b0, 0x4a7ac0].forEach((c, k) => g.add(cyl(0.045, 0.28, c, 4.75 + k * 0.26, 1.78, -hz + 0.16)));
    g.add(box(hx * 2 - 0.1, 0.12, 0.06, 0xc9a24a, 0, 3.05, -hz + 0.08)); // goldene Leiste
  }
  return f.into(g), g;
}

function cyl(r: number, h: number, color: number, x: number, y: number, z: number) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 14), new THREE.MeshLambertMaterial({ color }));
  m.position.set(x, y, z);
  return m;
}

/** Burger-Bude: Karo-Boden, rote Theke mit Glasschutz, Küche mit Grill und Fritteuse, Menütafeln, Sitzecken, Hocker, Neon. */
function addFoodRoom(group: THREE.Group) {
  const { hz } = ROOM;
  const f = furnish();
  f.put('Tresen', 0, CLERK_Z + 1.5, 0, 0xc8321f);
  group.add(glassBox(5.0, 0.45, 0.04, 0, 1.4, CLERK_Z + 1.9));
  f.put('Imbisskueche', -1.4, -hz + 0.45).put('Broetchenregal', 2.9, -hz + 0.27, 0, undefined, 1, 1.55); // Küche an der Rückwand
  // Menütafeln beiderseits des Schilds
  const menu = (lines: [string, string][], title: string) => (g: CanvasRenderingContext2D) => {
    g.fillStyle = '#23262b'; g.fillRect(0, 0, 256, 128); g.fillStyle = '#f2c200'; g.font = '800 22px sans-serif'; g.textAlign = 'center'; g.fillText(title, 128, 24);
    g.font = '700 17px sans-serif'; g.textAlign = 'left';
    lines.forEach(([n, pr], i) => { g.fillStyle = '#f4f0e4'; g.fillText(n, 14, 52 + i * 24); g.textAlign = 'right'; g.fillStyle = '#ffb347'; g.fillText(pr, 242, 52 + i * 24); g.textAlign = 'left'; });
  };
  group.add(canvasPlane(2.8, 1.4, 256, 128, menu([['Burger', '9 €'], ['Doppelburger', '14 €'], ['Pommes', '5 €'], ['Cola', '4 €']], 'MENÜ'), -5.1, 2.8, -hz + 0.06, { basic: true }));
  group.add(canvasPlane(2.8, 1.4, 256, 128, menu([['Wrap', '8 €'], ['Milchshake', '6 €'], ['Nuggets', '7 €'], ['Eis', '3 €']], 'ANGEBOT'), 5.1, 2.8, -hz + 0.06, { basic: true }));
  // Sitzecken (zwei je Seite): Tisch, Bänke
  for (const sx of [-1, 1]) for (const z of [0.4, 3.0]) {
    f.put('Dinertisch', sx * 5.8, z);
    for (const b of [-1, 1]) f.put('Sitzbank', sx * 5.8 + b * 0.98, z, -b * Math.PI / 2, 0xc8321f);
  }
  for (const x of [-1.8, -0.6, 0.6, 1.8]) f.put('Barhocker', x, -0.4, 0, 0xc8321f); // Hocker an der Theke
  f.into(group);
  // Neon
  group.add(glowBox(1.6, 0.28, 0.05, 0xff3b2b, 0, 2.15, hz - 0.12));
}

/** Waffenladen: dunkle Täfelung, Waffenwand mit Pistolen und Gewehren, Glastheke, Munitionskisten, Zielscheiben, rotes Neon. */
function addGunRoom(group: THREE.Group) {
  const { hx, hz } = ROOM;
  group.add(rug(1.5, 5.6, 0, 1.9, 0x3a3d40, 0x9a2a20, true)); // Läufer zur Theke
  // Theke mit Glasvitrine
  furnish().put('Waffentheke', 0, CLERK_Z + 1.5).into(group);
  group.add(glassBox(5.3, 0.3, 0.86, 0, 1.04, CLERK_Z + 1.5, 0x9fd0e0, 0.18));
  const arms = armsRack(), right = [1, 0, 0] as const, up = [0, 1, 0] as const;
  for (let k = 0; k < 8; k++) arms.hang((['pistol', 'revolver', 'pistol', 'smg'] as const)[k % 4], -2.35 + k * 0.62, 1.03, CLERK_Z + 1.72, right, up);
  // Waffenwand an der Rückwand: je Seite zwei Spalten Langwaffen, dazwischen Kurzwaffen
  const LONG = [['rifle', 'shotgun', 'sniper'], ['dmr', 'autoshot', 'rifle'], ['lmg', 'rifle', 'shotgun'], ['sniper', 'dmr', 'rpg']] as const;
  [-6.5, -4.3, 3.9, 6.1].forEach((x, c) => LONG[c].forEach((id, r) => {
    const y = 2.12 - r * 0.46;
    arms.hang(id, x, y, -hz + 0.2, right, up, 1.35); // etwas größer als in der Hand, sonst verlieren sie sich an der Wand
    group.add(box(0.03, 0.03, 0.1, 0xc9ced3, x + 0.25, y - 0.02, -hz + 0.15), box(0.12, 0.06, 0.01, 0xf4f0e4, x + 0.1, y - 0.27, -hz + 0.13)); // Haken, Preisschild
  }));
  for (const x of [-2.6, 2.3]) (['pistol', 'smg', 'revolver'] as const).forEach((id, r) => arms.hang(id, x, 2.12 - r * 0.46, -hz + 0.2, right, up, 1.5));
  // Gewehrständer an der rechten Wand
  group.add(box(0.12, 2.0, 5.6, 0x3b3f46, hx - 0.1, 1.1, 0.2), box(0.45, 0.45, 5.6, 0x2c3036, hx - 0.3, 0.33, 0.2), box(0.3, 0.06, 5.6, 0x5a4632, hx - 0.25, 1.3, 0.2), box(0.45, 0.08, 5.6, 0x2c3036, hx - 0.3, 2.1, 0.2));
  (['rifle', 'shotgun', 'dmr', 'sniper', 'autoshot', 'lmg', 'rifle', 'shotgun'] as const).forEach((id, k) => arms.hang(id, hx - 0.42, 0.92, -2.3 + k * 0.7, [0, 1, 0], [0, 0, 1]));
  arms.into(group);
  // Zielscheiben an der linken Wand
  const target = (g: CanvasRenderingContext2D) => { g.fillStyle = '#f4f0e4'; g.fillRect(0, 0, 128, 128); [60, 44, 28, 12].forEach((r, i) => { g.beginPath(); g.arc(64, 64, r, 0, Math.PI * 2); g.fillStyle = i % 2 ? '#f4f0e4' : '#c8483a'; g.fill(); }); g.strokeStyle = '#111'; g.lineWidth = 3; g.strokeRect(2, 2, 124, 124); };
  [-2.4, 0.4, 3.2].forEach((z, i) => { const t = canvasPlane(1.3, 1.3, 128, 128, target, -hx + 0.07, 2.0, z, { rotY: Math.PI / 2, basic: true }); t.name = `rangeTarget${i}`; group.add(t); }); // Schießstand (gameplay/shootingRange.ts)
  // Munitionskisten (zwei unten, eine oben)
  furnish().put('Kiste', -6.45, 4.3, 0, 0x4b5d3a, 0.9).put('Kiste', -5.45, 4.3, 0.05, 0x4b5d3a, 0.9).put('Kiste', -5.95, 4.3, -0.08, 0x55683f, 0.9, 0.6).into(group);
  group.add(canvasPlane(2.2, 0.55, 256, 64, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, 256, 64); g.fillStyle = '#ff3b2b'; g.font = '800 42px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('WAFFEN', 128, 34); }, -4.8, 2.9, -hz + 0.07, { basic: true })); // Neonschrift
}

/** Werkstatt: Hebebühne mit Wagen, Werkzeugwand und Werkzeugwagen, Reifenregal, Ölfässer, Rolltor, Warnstreifen am Boden. */
function addGarageRoom(group: THREE.Group) {
  const { hx, hz } = ROOM;
  const f = furnish();
  f.put('Tresen', 0, CLERK_Z + 1.5, 0, 0x1f5fbf);
  // Hebebühne rechts mit Limousine
  // Wagen liegt längs (x), die Säulen stehen daneben (z), die Tragarme darunter
  f.put('Hebesaeule', 4.3, -0.05, 0, 0x1f5fbf).put('Hebesaeule', 4.3, 2.85, Math.PI, 0x1f5fbf);
  const car = new Vehicle({ ...VEHICLE_SPECS.sedan, color: 0xc9302c }, 0, 0, 0);
  car.group.position.set(4.3, 1.06, 1.4); car.group.rotation.y = Math.PI / 2;
  group.add(car.group);
  // Werkzeugwand (Lochwand) und Werkzeugwagen
  f.put('Werkzeugwand', -3.85, -hz + 0.02, 0, undefined, 1, 1.95).put('Werkstattwagen', -5.4, -hz + 0.5, 0, 0xc8321f); // links neben dem Namensschild
  f.put('Reifenregal', -hx + 0.35, 0.3, Math.PI / 2);
  for (const z of [-4.6, -3.8, -3.0]) f.put('Oelfass', hx - 1.0, z, -Math.PI / 2, z === -3.8 ? 0x2f7a4a : 0x1f5fbf);
  f.put('Rolltor', hx - 0.01, 3.0, -Math.PI / 2);
  f.into(group);
  group.add(canvasPlane(2.2, 0.55, 256, 64, (g) => { g.fillStyle = '#1f5fbf'; g.fillRect(0, 0, 256, 64); g.fillStyle = '#f2c200'; g.font = '800 30px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('SERVICE', 128, 34); }, -5.2, 3.2, -hz + 0.08, { basic: true })); // links neben dem Ladenschild
}

/** Autohaus-Zusätze: Schachbrettboden, Pflanzen, Deckenstrahler über den Fahrzeugen. */
/** Ein Mesh aus vielen kleinen Quadern mit Vertexfarben (Waren, Schmuck): ein Zeichenaufruf statt Dutzender. */
const vcMat = new THREE.MeshLambertMaterial({ vertexColors: true });
const vcMesh = (parts: THREE.BufferGeometry[]) => new THREE.Mesh(merge(parts), vcMat);

/** Tankstellen-Kiosk: Regale mit Waren, Kühlschränke mit Leuchttüren, Kaffeeautomat, Zeitungsständer, Zigaretten hinter der Kasse. */
function addKioskRoom(group: THREE.Group) {
  const { hx, hz } = ROOM;
  // Theke mit Kasse, Lottoständer
  const f = furnish(), R = Math.PI / 2;
  f.put('Tresen', 0, CLERK_Z + 1.5, 0, 0xe07b1a).put('Tabakregal', 0, -hz + 0.02, 0, undefined, 1, 1.12);
  for (const sx of [-1, 1]) f.put('Warenregal', sx * 4.2, 2.0, sx * R, 0xe07b1a); // Regale links und rechts des Gangs zur Theke
  f.put('Getraenkewand', -hx + 0.46, 1.75, R, 0x1f5fbf).put('Kaffeestation', hx - 0.52, 1.4, -R).put('Zeitungsstaender', hx - 0.3, 4.1, -R);
  f.into(group);
  group.add(box(0.5, 0.3, 0.4, 0x2a2d31, 1.2, 1.3, CLERK_Z + 1.4), box(0.4, 0.22, 0.04, 0x6ad0ff, 1.2, 1.5, CLERK_Z + 1.2));
  group.add(box(0.7, 0.5, 0.3, 0xd8342a, -1.6, 1.4, CLERK_Z + 1.6));
  group.add(glowBox(0.04, 1.85, 5.6, 0xd8f4ff, -hx + 0.12, 1.2, 1.75)); // beleuchtete Rückwand
  group.add(glassBox(0.04, 1.95, 5.7, -hx + 0.88, 1.2, 1.75, 0xcfe8f0, 0.25)); // Glastüren
}

/** Schaufenster des Juweliers: Sockel, Glashaube und leuchtender Boden; Schmuck kommt in `items`. */
const VITRINES: [number, number][] = [[-5.2, -0.4], [-5.2, 1.7], [-5.2, 3.8], [5.2, -0.4], [5.2, 1.7], [5.2, 3.8]];

/** Juwelier: Vitrinen mit Ringen, Ketten und Steinen, Glastheke, Tresortür, Spiegel, Teppich und Kronleuchter. */
function addJewelryRoom(group: THREE.Group) {
  const { hx, hz, h } = ROOM;
  group.add(rug(4.4, hz * 2 - 2.6, 0, 0.9, 0x571b28, 0xcfa95a, true)); // Läufer zur Theke
  const f = furnish(), GOLD = 0xd4af37;
  f.put('Schmucktheke', 0, CLERK_Z + 1.5);
  group.add(glassBox(5.3, 0.4, 0.85, 0, 1.23, CLERK_Z + 1.5, 0xcfe8f0, 0.2));
  for (const [x, z] of VITRINES) {
    f.put('Schmuckvitrine', x, z);
    group.add(glassBox(1.35, 0.46, 0.85, x, 1.27, z, 0xcfe8f0, 0.2));
  }
  f.put('Tresortuer', -5.6, -hz + 0.02);
  for (const x of [-3.5, 3.5]) f.put('Kronleuchter', x, 1.6, 0, undefined, 1.3, h - 0.1);
  for (const sx of [-1, 1]) f.put('Pflanze', sx * (hx - 0.9), hz - 1.0, sx, 0x2a1a14); // an der Tür
  f.into(group);
  group.add(vcMesh([-1, 1].flatMap((sx) => [vbox(0.04, 1.8, 1.6, sx * (hx - 0.09), 1.8, -1.6, 0xb8d4e0), vbox(0.06, 1.95, 1.75, sx * (hx - 0.04), 1.8, -1.6, GOLD)]))); // Spiegel vor dem Goldrahmen
}

/** Friseur: Frisierplätze mit Spiegeln links, Waschplätze und Trockenhaube rechts, Wartebank an der Tür, Pflegeprodukte hinter dem Tresen. */
function addBarberRoom(group: THREE.Group) {
  const { hx, hz } = ROOM, R = Math.PI / 2, f = furnish(), leather = 0x8c2a22;
  f.put('Tresenkurz', 0, CLERK_Z + 1.5, 0, 0x5a3626);
  for (const z of SALON.places) f.put('Frisierplatz', -hx + 0.02, z, R).put('Frisierstuhl', SALON.chair, z, -R, leather);
  for (const z of [0.95, 3.2]) f.put('Friseurwagen', -5.3, z, R + 0.2 * z, 0x2c4a7c);
  f.put('Haarreste', SALON.chair, 2.0, 0.4).put('Haarreste', SALON.chair, -0.2, 2.1);
  f.put('Friseurumhang', SALON.chair, 2.0, -R, 0x22304c, 1, 0.05);
  for (const z of SALON.wash) f.put('Waschsessel', hx - 0.72, z, -R, 0x2b2d33);
  f.put('Schalenstuhl', 6.86, 3.35, -R, leather).put('Trockenhaube', 7.1, 3.35, -R, 0xd8d2c2).put('Wartebank', 3.7, 5.05, Math.PI, leather, [1.5, 1, 1]);
  f.put('Couchtisch', 3.7, 3.75, 0, 0x5a3626, [0.7, 1, 0.7]).put('Pflanze', hx - 0.6, 4.9, 1, 0x1b2a44);
  for (const x of [-5.6, -3.7, 3.7, 5.6]) f.put('Produktregal', x, -hz + 0.02, 0, undefined, 1, 0.45);
  for (const x of [-2.35, 2.35]) f.put('Barbiersaeule', x, -hz + 0.02, 0, undefined, 1.25, 1.5);
  f.into(group);
}

function addDealerExtras(group: THREE.Group) {
  const { hx, hz } = ROOM;
  const f = furnish();
  for (const [x, z] of [[-hx + 0.9, hz - 1.2], [hx - 0.9, hz - 1.2], [-hx + 0.9, -hz + 1.0], [hx - 0.9, -hz + 1.0]]) f.put('Pflanze', x, z, x + z, 0xd8d4c8);
  f.into(group);
}

const STYLIST: HumanOpts = { shirt: 0x24272d, pants: 0x23262b, skin: 0xd9a577, hair: 0x4a1f14, hairStyle: 5, female: true, scale: 1.02, top: 0, shortSleeves: true, shoes: 0xe8e4d8, seed: 0.62, extras: { watch: true } };
/** Schere in der Hand (Griff bei y = 0, Klingen nach unten vorn). */
const scissors = () => merge([-1, 1].flatMap((s) => [rod(s * 0.012, 0.0, 0.0, -s * 0.004, -0.13, 0.05, 0.004, 0xd4d8dc, 4), rod(s * 0.016, 0.03, -0.012, s * 0.012, 0.0, 0, 0.007, 0x17181a, 5)]));
/** Bausteine für ausgelagerte Räume (fbiFloors.ts). */
const kit: RoomKit = { plane: canvasPlane, glow: glowBox, mat: vcMat };
const cupGeo = new THREE.CylinderGeometry(0.04, 0.032, 0.11, 8), cupMat = new THREE.MeshLambertMaterial({ color: 0xf4f0e6 });

export function buildInterior(kind: ShopKind): Interior {
  const accent = ACCENT[kind];
  const group = new THREE.Group();
  const shell = buildShell(group, kind, SHOPS[kind].name);
  const hull = new Set<THREE.Object3D>(group.children); // wirft keinen Schatten auf den Boden

  let prison: PrisonRig | undefined;
  // Einrichtung je Geschäftsart (Zuhause: Wohnraum mit Bett, Schrank, Tresor und Garagenplatz)
  if (kind === 'house' || kind === 'office' || kind === 'school' || kind === 'kinder' || kind === 'church' || kind === 'library' || kind === 'cafe' || kind === 'gym') addPrivateRoom(group, kind);
  else if (isBonnKind(kind)) addBonnRoom(group, kind);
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
  else if (kind === 'bank' || kind === 'police' || kind === 'military' || kind === 'realtor' || kind === 'hangar' || kind === 'barracks' || kind === 'armory' || kind === 'infirmary' || kind === 'hotel' || kind === 'bounty') addServiceRoom(group, kind);
  else if (kind === 'prison') prison = buildPrison(group);
  else if (kind === 'fire') addFireRoom(group);
  else if (kind === 'rescue') addRescueRoom(group);
  else if (kind === 'station') addStationHall(group);
  else if (kind === 'kiosk') addKioskRoom(group);
  else if (kind === 'jewelry') addJewelryRoom(group);
  else if (kind === 'barber') addBarberRoom(group);
  else { // Autohaus (und Ersatz für Arten ohne eigene Einrichtung)
    furnish().put('Tresen', 0, CLERK_Z + 1.5, 0, accent).into(group);
    addShowroom(group);
    addDealerExtras(group);
  }

  if (['kiosk', 'food', 'gun', 'garage', 'dealer', 'bank', 'jewelry', 'realtor', 'barber'].includes(kind)) addShopExtras(group, kind);
  if (LIFTS[kind]) addLiftDoor(group, LIFTS[kind]!.floors.find((f) => f.kind === kind)!.label, kit);
  const details = detailGeometry(kind);
  if (details) group.add(new THREE.Mesh(details, vcMat));

  group.add(floorShadow(group, roomOf(kind), hull)); // vor den Figuren: sie bewegen sich

  // Verkäufer
  const clerk = createHuman(kind === 'fbi2' ? { shirt: 0x2a3140, pants: 0x1c212b, skin: 0xc98f68, scale: 1.04, top: 2, female: true, hairStyle: 5, hair: 0x2a1a12, accent: 0xf2f2ee } : kind === 'prison' ? { ...WARDEN, skin: 0xf0c8a0, seed: 0.9 } : { shirt: kind === 'fbi' ? 0x111318 : accent, pants: kind === 'fbi' ? 0x111318 : 0x222833, skin: 0xe0b48c, scale: kind === 'fbi' ? 1.04 : 1.1, top: 2, accent: kind === 'fbi' ? 0xf2f2ee : 0xf2f2f2, glasses: kind === 'fbi', extras: kind === 'bank' || kind === 'jewelry' ? { neck: 1, color: 0x1f3358, watch: true } : { neck: 3, color: kind === 'fbi' ? 0x1f3358 : 0x2a2e36 } }); // Krawatte oder Ausweis am Band
  clerk.group.position.set(0, 0.1, CLERK_Z + 0.4);
  clerk.group.rotation.y = 0; // blickt zur Tür (+z)
  clerk.group.visible = kind !== 'home' && kind !== 'house' && kind !== 'office' && kind !== 'school' && kind !== 'kinder' && kind !== 'church' && kind !== 'library' && kind !== 'gym';
  group.add(clerk.group);

  // Licht nur mit begrenzter Reichweite, damit die Stadt darüber nicht beeinflusst wird. Knapp über der Decke: So brennt es
  // keinen hellen Fleck hinein (ihr Restlicht hat die Decke selbst, siehe roomShell.ts)
  const l1 = new THREE.PointLight(lightOf(kind), 14.5, 18, 1.1);
  l1.position.set(0, ROOM.h + 0.05, -1.6);
  const l2 = new THREE.PointLight(lightOf(kind), 12, 18, 1.1), full = l1.intensity;
  l2.position.set(0, ROOM.h + 0.05, 2.6);
  // Nur Vorgabe, nie selbst gezeichnet: Mehr Lichter in der Szene hieße, dass Three.js beim Betreten jeden Shader neu übersetzt
  // (mehrere Sekunden Standbild). Drinnen leuchten stattdessen die beiden Scheinwerferlichter (`aimHeadlight` in sceneSetup.ts).
  l1.visible = l2.visible = false;
  group.add(l1, l2);
  prison?.light(l1, l2);
  let guard: Human | undefined;
  if (kind === 'bank' || kind === 'police') {
    guard = createHuman({ shirt: 0x1b2a44, pants: 0x1b2a44, skin: 0xe0b48c, scale: 1.12, top: 3, accent: 0xf2f2f2, extras: { neck: 1, color: 0x14181f } });
    guard.group.position.set(kind === 'police' ? 1.2 : -3.2, 0.1, kind === 'police' ? 2.4 : 1.2); // in der Wache neben dem Tresen, nicht in der Zelle
    guard.group.rotation.y = 0; // blickt zur Tür
    group.add(guard.group);
  }
  /** Sitzende mit Becher (Imbiss, Café): Gelenke des rechten Arms für die Trinkbewegung. */
  const drinkers: { i: number; arm: THREE.Object3D; elbow: THREE.Object3D }[] = [];
  /** Friseurin am Stuhl: Oberarm, Unterarm, Seite (1 = rechts, mit Schere). */
  const cutting: { arm: THREE.Object3D; elbow: THREE.Object3D; s: 1 | -1 }[] = [];
  const guests = (GUESTS[kind] ?? []).map((p, i) => {
    const stylist = kind === 'barber' && i === 1;
    const look = randomLook();
    const g = createHuman(stylist ? STYLIST : kind === 'barber' ? { ...look, old: false, hairStyle: look.female ? 2 : 6 } : look); // im Salon hat jeder Haare
    if (stylist) {
      g.hold(new THREE.Mesh(scissors(), vcMat));
      for (const s of [1, -1] as const) cutting.push({ arm: g.group.getObjectByName(s > 0 ? 'armR' : 'armL')!, elbow: g.group.getObjectByName(s > 0 ? 'elbowR' : 'elbowL')!, s });
    }
    g.group.position.set(p.x, p.seat === undefined ? 0.1 : p.seat - 0.5, p.z); // Sitzpose senkt die Hüfte auf gut 0,5 m
    g.group.rotation.y = p.ry;
    g.sit(p.seat === undefined ? 0 : 1);
    g.animate(0, 0);
    if (p.seat !== undefined && (kind === 'food' || kind === 'cafe' || kind === 'bakery' || kind === 'tavern')) {
      g.hold(new THREE.Mesh(cupGeo, cupMat));
      drinkers.push({ i, arm: g.group.getObjectByName('armR')!, elbow: g.group.getObjectByName('elbowR')! });
    }
    group.add(g.group);
    return g;
  });
  let time = 0;
  const update = (dt: number, scared: boolean, clerkBusy: boolean) => {
    time += dt;
    shell.update(Math.min(1, l1.intensity / full)); // beim Einbruch ist das Licht aus
    guests.forEach((g, i) => { g.handsUp(scared && !(kind === 'barber' && i === 0) ? 1 : 0); g.animate(0, dt); }); // unter dem Umhang bleiben die Hände im Schoß
    if (!scared) for (const c of cutting) {
      const beat = Math.sin(time * 1.3) > -0.5 ? Math.sin(time * 9 + c.s) : 0; // schneidet, hält kurz inne und schaut
      c.arm.rotation.x = -1.02 + 0.05 * Math.sin(time * 0.9 + c.s); c.arm.rotation.z = c.s * (0.1 + 0.03 * Math.sin(time * 0.7));
      c.elbow.rotation.x = -0.75 - (c.s > 0 ? 0.07 * beat : 0);
    }
    if (!scared) for (const d of drinkers) { // nach animate: das setzt die Arme jedes Bild neu
      const k = guestSip(d.i, time);
      d.arm.rotation.x += (-0.55 - d.arm.rotation.x) * k; d.arm.rotation.z += (-0.35 - d.arm.rotation.z) * k;
      d.elbow.rotation.x += (-2.3 - d.elbow.rotation.x) * k;
    }
    if (!scared && !clerkBusy) clerk.animate(0, dt);
  };
  return { kind, group, clerk, guard, guests, update, rename: shell.rename, prison, lamps: [l1, l2] };
}
