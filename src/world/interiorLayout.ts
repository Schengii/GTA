/**
 * Maße, Kollision und Typ der Innenräume (klein, gehört zum Hauptbundle). Die Räume selbst baut `interior.ts`, das erst
 * nachgeladen wird (siehe `loadInterior` in main.ts).
 */
import type * as THREE from 'three';
import type { Human } from '../npc/human';
import type { ShopKind } from '../gameplay/shops';
import { VEHICLE_SPECS } from '../vehicles/vehicle';
import { BONN_GUESTS, bonnBoxes } from './bonnShopLayout';
import { isBonnKind } from '../gameplay/bonnShops';
import { prisonBoxes, WING_EDGE } from './prisonLayout';
import type { PrisonRig } from './prisonRoom';

/**
 * Begehbare Läden: Der Innenraum steht 300 m unter der Stadt direkt unter dem Eingang.
 * So bleiben Chunk-Streaming, Spieler-x/z und Kollisionen unverändert, die Stadt darüber ist durch die Decke verdeckt.
 */
export const INTERIOR_Y = -300;
export const ROOM = { hx: 8, hz: 5.6, h: 4 };
/** Grenzen eines Raums oder des Kamerabereichs (lokal zur Raummitte). */
export interface RoomView { x0: number; x1: number; z0: number; z1: number; h: number }
export const ROOM_VIEW: RoomView = { x0: -ROOM.hx, x1: ROOM.hx, z0: -ROOM.hz, z1: ROOM.hz, h: ROOM.h };
const PRISON_VIEW: RoomView = { ...ROOM_VIEW, x0: -30, h: 6.7 };
/** Begehbarer Bereich je Art: nur das Gefängnis ist größer (Aufnahme und Zellentrakt). */
export const roomOf = (kind: ShopKind) => (kind === 'prison' ? PRISON_VIEW : ROOM_VIEW);
/** Weiter hinten als hier kommt man nicht (Tresen); im Zellentrakt gibt es keinen. */
export const backLimit = (kind: ShopKind, lx: number) => (kind === 'prison' && lx < WING_EDGE ? -ROOM.hz + 0.3 : CLERK_Z + 2.4);
/** Lokale Position des Verkäufers (hinter dem Tresen) und der Tür. */
export const CLERK_Z = -3.4;
export const DOOR_Z = ROOM.hz - 0.4;

export interface Interior {
  kind: ShopKind;
  group: THREE.Group;
  clerk: Human;
  /** Wachmann (nur Bank): schießt bei einem Überfall. */
  guard?: Human;
  /** Schrift des Ladenschilds ändern (Bonn: Name von der Ladenfront). */
  rename(name: string): void;
  /** Kundschaft (`GUESTS`): hebt bei Überfall und Alarm die Hände. */
  guests: Human[];
  /** Leben im Raum, je Bild: Kundschaft atmet, schaut sich um und trinkt; `scared` = Hände hoch, `clerkBusy` = Verkäufer wird von Überfall oder Haft gesteuert. */
  update(dt: number, scared: boolean, clerkBusy: boolean): void;
  /** Raumlichter (Decke hinten, vorn). Unsichtbar, also von Three.js nicht mitgezählt: `sceneSetup.ts` überträgt sie je Bild auf die Scheinwerferlichter. */
  lamps: readonly THREE.PointLight[];
  /** Nur Gefängnis: Zellentür, Schleuse, Insassen (`prisonRoom.ts`). */
  prison?: PrisonRig;
}

/** Kundin oder Kunde: Platz (lokal), Blickrichtung und bei Sitzenden die Höhe der Sitzfläche. */
export interface Guest { x: number; z: number; ry: number; seat?: number }
const R = Math.PI / 2;
/** Friseur: Frisierplätze an der linken Wand (z), Stühle davor (x), Waschplätze rechts (z). */
export const SALON = { places: [-2.4, -0.2, 2.0, 4.2], chair: -6.25, wash: [-1.9, -0.45, 1.0] } as const;
export const GUESTS: Partial<Record<ShopKind, readonly Guest[]>> = {
  ...BONN_GUESTS,
  food: [{ x: -6.75, z: 0.4, ry: R, seat: 0.65 }, { x: -4.85, z: 3.0, ry: -R, seat: 0.65 }, { x: 6.75, z: 3.0, ry: -R, seat: 0.65 }, { x: -1.8, z: -0.4, ry: Math.PI, seat: 0.82 }],
  barber: [{ x: SALON.chair, z: 2.0, ry: -R, seat: 0.65 }, { x: SALON.chair + 0.62, z: 1.98, ry: -R }, { x: 6.86, z: 3.35, ry: -R, seat: 0.55 }, { x: 4.0, z: 4.95, ry: Math.PI, seat: 0.5 }], // unter dem Umhang, dahinter die Friseurin, unter der Trockenhaube, wartend
  cafe: [{ x: -5.25, z: 0.2, ry: R, seat: 0.48 }, { x: -3.75, z: 0.2, ry: -R, seat: 0.48 }, { x: 2.25, z: 3.2, ry: -R, seat: 0.48 }, { x: 3.75, z: 0.2, ry: R, seat: 0.48 }],
  bank: [{ x: 4.4, z: -0.2, ry: Math.PI, seat: 0.5 }, { x: 5.2, z: 1.4, ry: Math.PI, seat: 0.5 }],
  kiosk: [{ x: -3.3, z: 1.6, ry: -R }],
  airport: [{ x: -5.9, z: 2.8, ry: Math.PI, seat: 0.5 }, { x: -4.8, z: 4.0, ry: Math.PI, seat: 0.5 }, { x: 4.4, z: -1.0, ry: R }, { x: 1.0, z: 0.4, ry: Math.PI }],
  hospital: [{ x: -5.9, z: 3.4, ry: Math.PI, seat: 0.5 }, { x: -4.5, z: 1.2, ry: Math.PI, seat: 0.5 }],
  station: [{ x: -3.2, z: 3.0, ry: Math.PI, seat: 0.45 }, { x: 3.6, z: 3.0, ry: Math.PI, seat: 0.45 }, { x: -6.3, z: 2.6, ry: -R }, { x: 1.4, z: -0.4, ry: Math.PI }],
  fbi: [{ x: -5.7, z: 2.2, ry: Math.PI, seat: 0.5 }, { x: 5.7, z: 2.2, ry: Math.PI, seat: 0.5 }],
  fbi2: [{ x: -5.6, z: -0.05, ry: 0, seat: 0.5 }, { x: -2.9, z: 3.45, ry: Math.PI, seat: 0.5 }, { x: 4.6, z: 4.75, ry: Math.PI, seat: 0.5 }, { x: -6.9, z: 4.2, ry: R }],
};

/** Trinken der sitzenden Gäste: 0 = Hände im Schoß, 1 = Becher am Mund. Jeder Platz hat seinen eigenen Takt. */
export function guestSip(i: number, t: number) {
  const period = 9 + (i % 4) * 2.3, u = (t + i * 3.7) % period;
  const k = Math.max(0, Math.min(1, u / 0.7, (2.4 - u) / 0.7));
  return k * k * (3 - 2 * k);
}

/** Hält eine Weltposition innerhalb des Raums (Mittelpunkt cx,cz). */
export function clampToRoom(x: number, z: number, cx: number, cz: number, margin = 0.6, room = ROOM_VIEW) {
  return {
    x: Math.max(cx + room.x0 + margin, Math.min(cx + room.x1 - margin, x)),
    z: Math.max(cz + room.z0 + margin, Math.min(cz + room.z1 - margin, z)),
  };
}

/** Achsenparallele Möbelkörper (lokal zum Raummittelpunkt): Mitte x, z und halbe Ausdehnung. */
export interface InteriorBox { x: number; z: number; hx: number; hz: number }

/** Begehbare Möbel je Geschäftsart (nur der Bereich vor dem Tresen, hinter dem Tresen kommt man ohnehin nicht). */
export function interiorBoxes(kind: ShopKind): InteriorBox[] {
  const b = (x: number, z: number, hx: number, hz: number): InteriorBox => ({ x, z, hx, hz });
  const out: InteriorBox[] = [];
  if (isBonnKind(kind)) out.push(...bonnBoxes(kind));
  else if (kind === 'food') {
    for (const sx of [-1, 1]) for (const z of [0.4, 3.0]) out.push(b(sx * 5.8, z, 1.25, 0.65)); // Sitzecken
    for (const x of [-1.8, -0.6, 0.6, 1.8]) out.push(b(x, -0.4, 0.25, 0.25)); // Hocker
    out.push(b(-3.4, -0.6, 0.3, 0.25), b(3.4, -0.6, 0.3, 0.25), b(-ROOM.hx + 0.42, 4.7, 0.4, 0.45), b(ROOM.hx - 0.36, 4.95, 0.35, 0.45)); // Bestellterminals, Müllstation, Jukebox
  } else if (kind === 'barber') {
    out.push(b(-ROOM.hx + 0.24, 1.6, 0.24, 3.45)); // Frisierplätze
    for (const z of SALON.places.slice(1)) out.push(b(SALON.chair, z, 0.55, 0.36));
    for (const z of SALON.wash) out.push(b(ROOM.hx - 0.75, z, 0.7, 0.36));
    out.push(b(7.0, 3.35, 0.5, 0.35), b(3.7, 5.05, 1.15, 0.32), b(3.7, 3.75, 0.45, 0.28), b(-5.3, 0.95, 0.22, 0.24), b(-5.3, 3.2, 0.22, 0.24), b(ROOM.hx - 0.6, 4.9, 0.3, 0.3)); // Trockenhaube, Wartebank, Tisch, Wagen, Pflanze
  } else if (kind === 'gun') {
    out.push(b(ROOM.hx - 0.4, 0.2, 0.3, 2.8)); // Gewehrständer
    out.push(b(-5.95, 4.3, 1.0, 0.35)); // Munitionskisten
    out.push(b(-3.6, 1.8, 0.95, 0.4), b(6.4, 4.5, 0.3, 0.3), b(5.2, 4.8, 0.3, 0.3)); // Schaukasten, Westenbüsten
  } else if (kind === 'garage') {
    out.push(b(4.3, 1.4, 2.3, 1.65)); // Hebebühne: Wagen längs (x), Säulen daneben (z)
    out.push(b(-ROOM.hx + 0.4, 0.3, 0.3, 2.6)); // Reifenregal
    out.push(b(-3.2, 3.4, 0.55, 0.55), b(-3.2, 1.2, 0.55, 0.5), b(-ROOM.hx + 1.3, 4.6, 0.45, 0.45), b(-1.2, 3.0, 0.35, 0.3), b(4.6, -5.25, 2.0, 0.35), b(-4.65, 4.85, 1.2, 0.4)); // Reifenmontage, Wuchtmaschine, Kompressor, Diagnosewagen, Teileregal, Wartebereich
  } else if (kind === 'kiosk') {
    for (const sx of [-1, 1]) out.push(b(sx * 4.2, 2.0, 0.5, 1.65)); // Regalgondeln
    out.push(b(-ROOM.hx + 0.45, 1.75, 0.45, 2.95)); // Kühlschränke
    out.push(b(ROOM.hx - 0.5, 2.25, 0.5, 2.55)); // Kaffeeautomat, Zeitungsständer
  } else if (kind === 'jewelry') {
    for (const sx of [-1, 1]) for (const z of [-0.4, 1.7, 3.8]) out.push(b(sx * 5.2, z, 0.75, 0.5)); // Vitrinen
    for (const sx of [-1, 1]) out.push(b(sx * (ROOM.hx - 0.9), ROOM.hz - 1.0, 0.35, 0.35)); // Pflanzen
  } else if (kind === 'dealer') {
    const show: [keyof typeof VEHICLE_SPECS, number, number][] = [
      ['sport', -4.6, -3.9], ['taxi', -4.6, -1.3], ['suv', -4.6, 1.3], ['hatch', -4.6, 3.9],
      ['sedan', 4.6, -3.9], ['bike', 4.6, -1.3], ['pickup', 4.6, 1.3], ['scooter', 4.6, 3.9],
    ];
    for (const [key, x, z] of show) out.push(b(x, z, (VEHICLE_SPECS[key].length + 0.8) / 2, 1.2));
    out.push(b(-1.7, 4.9, 0.3, 0.25), b(1.7, 4.9, 0.3, 0.2)); // Konfigurator, Prospektständer
    for (const [x, z] of [[-ROOM.hx + 0.9, ROOM.hz - 1.2], [ROOM.hx - 0.9, ROOM.hz - 1.2]]) out.push(b(x, z, 0.4, 0.4)); // Pflanzen
  } else if (kind === 'hotel') {
    out.push(b(-5.5, 3.1, 1.3, 0.55), b(-5.5, 1.7, 0.45, 0.45));
    for (const sx of [-1, 1]) out.push(b(sx * 2.8, 0.4, 0.3, 0.3)); // Säulen
    out.push(b(5.65, 2.6, 0.6, 1.4), b(-3.9, -0.6, 0.6, 0.35)); // Sitzgruppe, Gepäckwagen
  } else if (kind === 'home') {
    out.push(b(-1.5, 2.75, 1.3, 0.6), b(-1.5, 1.4, 0.6, 0.35), b(-ROOM.hx + 0.4, 3.35, 0.4, 1.35), b(-5.1, 3.4, 0.4, 0.4), b(2.7, ROOM.hz - 0.2, 0.5, 0.2)); // Sofa, Couchtisch, Kochecke, Frühstückstisch, Bücherregal
  } else if (kind === 'hospital') {
    out.push(b(-5.2, 1.2, 1.3, 0.35), b(-5.2, 3.4, 1.3, 0.35), b(6.2, 1.1, 1.05, 0.5), b(6.2, 3.7, 1.05, 0.5), b(6.4, 2.4, 1.3, 0.1), b(-5.5, -5.2, 2.1, 0.35), b(4.4, -5.4, 0.6, 0.2), b(5.8, -5.4, 0.6, 0.2), b(-ROOM.hx + 0.45, -0.5, 0.35, 0.45), b(-1.6, 4.5, 0.45, 0.45), b(-ROOM.hx + 0.8, ROOM.hz - 0.8, 0.3, 0.3), b(ROOM.hx - 0.9, ROOM.hz - 1.2, 0.3, 0.3)); // Stuhlreihen, Betten, Vorhang, Medikamentenschrank, Schaukästen, Automat, Rollstuhl, Pflanzen
  } else if (kind === 'bounty') {
    out.push(b(-5.4, 2.6, 1.3, 0.55), b(5.2, 1.8, 1.0, 0.55), b(ROOM.hx - 0.7, -2.85, 0.4, 1.1)); // Bank, Kartentisch, Schränke
  } else if (kind === 'police') {
    out.push(b(-4.0, 2.4, 0.2, 2.25), b(-6.0, 0.2, 2.0, 0.12), b(-6.0, 2.4, 2.0, 0.12), b(-6.0, 4.6, 2.0, 0.12)); // Zellen
    out.push(b(4.9, 0.46, 1.0, 0.75), b(4.9, 2.85, 1.0, 0.78), b(ROOM.hx - 0.3, -3.4, 0.3, 1.75), b(5.2, -5.1, 0.95, 0.42), b(-6.0, -5.2, 1.35, 0.4), b(-5.6, -2.4, 1.15, 0.3), b(-7.4, -2.4, 0.3, 0.3), b(-3.4, -1.0, 0.2, 0.2), b(ROOM.hx - 0.9, ROOM.hz - 1.2, 0.3, 0.3)); // Dienstplätze, Spinde, Erfassung, Waffenschrank, Bank, Spender, Nummernautomat, Pflanze
  } else if (kind === 'fire') {
    out.push(b(-5.7, -5.2, 2.05, 0.35), b(5.5, -5.3, 2.2, 0.35), b(ROOM.hx - 0.3, -0.2, 0.3, 1.0), b(6.3, 4.2, 0.35, 0.35), b(-5.0, 2.9, 1.05, 1.0), b(-ROOM.hx + 0.42, 4.6, 0.38, 0.92), b(-ROOM.hx + 0.38, 3.35, 0.36, 0.35), b(ROOM.hx - 0.9, ROOM.hz - 1.2, 0.3, 0.3)); // Spinde, Atemschutz und Haspel, Schlauchregal, Rutschstange, Tisch, Küche, Kühlschrank, Pflanze
  } else if (kind === 'station') {
    out.push(b(-ROOM.hx + 0.5, 2.6, 0.4, 1.9), b(ROOM.hx - 0.45, -0.8, 0.4, 2.3), b(-3.2, 3.0, 1.4, 0.4), b(3.6, 3.0, 1.4, 0.4), b(-5.4, -4.9, 2.1, 0.6), b(5.6, -5.2, 1.4, 0.4), b(ROOM.hx - 0.9, ROOM.hz - 1.2, 0.3, 0.3)); // Automaten, Schließfächer, Bänke, Bäckertheke, Infosäule, Pflanze
  } else if (kind === 'rescue') {
    out.push(b(-5.7, -5.2, 2.05, 0.35), b(4.2, -5.3, 1.1, 0.35), b(6.6, -5.3, 1.15, 0.3), b(ROOM.hx - 0.3, -0.2, 0.3, 0.95), b(-ROOM.hx + 0.7, 1.2, 0.5, 1.05), b(-ROOM.hx + 0.4, 3.9, 0.35, 0.5), b(5.0, 2.6, 1.1, 0.4), b(5.3, 3.35, 0.3, 0.22), b(-3.6, 3.4, 0.85, 0.95), b(ROOM.hx - 0.9, ROOM.hz - 1.2, 0.3, 0.3)); // Spinde, Sauerstoff, Materialregal, Medikamentenschrank, Liege, Waschbecken, Fahrtrage, Tisch, Pflanze
  } else if (kind === 'prison') {
    out.push(...prisonBoxes());
  } else if (kind === 'military') {
    out.push(b(-5.2, 0.4, 1.9, 1.0), b(5.7, 3.6, 1.0, 0.5));
  } else if (kind === 'airport') {
    out.push(b(-5.8, -4.3, 1.3, 0.45), b(5.8, -4.3, 1.3, 0.45), b(6.5, 2.9, 0.6, 1.55), b(4.55, 4.9, 0.08, 0.22), b(5.85, 4.9, 0.08, 0.22), b(-ROOM.hx + 0.4, -0.2, 0.4, 1.1), b(-5.5, 1.6, 1.3, 0.3), b(-5.5, 2.8, 1.3, 0.3), b(-5.5, 4.0, 1.3, 0.3), b(3.2, 3.6, 0.36, 0.25), b(-2.6, 4.7, 0.65, 0.42), b(ROOM.hx - 0.9, ROOM.hz - 1.2, 0.3, 0.3)); // Check-in-Tresen, Röntgenband, Metalldetektor, Duty-Free, Wartereihen, Infosäule, Gepäckwagen, Pflanze
  } else if (kind === 'tower') {
    out.push(b(-4.6, 2.2, 1.3, 0.65), b(-4.6, 3.3, 0.3, 0.3), b(3.2, 3.6, 0.3, 0.3), b(ROOM.hx - 0.7, 1.0, 0.3, 0.3), b(-4.2, -5.0, 0.95, 0.45), b(0, -5.0, 0.95, 0.45), b(4.2, -5.0, 0.95, 0.45), b(-6.9, -5.2, 0.5, 0.3), b(6.9, -5.2, 0.5, 0.3), b(ROOM.hx - 0.9, ROOM.hz - 1.2, 0.3, 0.3)); // Kartentisch, Stühle, Konsolen, Funkgestelle, Pflanze
  } else if (kind === 'fbi') {
    out.push(b(-5.7, 2.2, 1.2, 0.4), b(5.7, 2.2, 1.2, 0.4), b(-5.8, -4.5, 1.4, 0.55), b(5.8, -4.5, 1.4, 0.55), b(-ROOM.hx + 0.65, -0.9, 0.57, 0.57), b(ROOM.hx - 0.65, -0.9, 0.57, 0.57), b(-4.8, 0.7, 1.56, 0.72), b(ROOM.hx - 0.9, ROOM.hz - 1.2, 0.3, 0.3)); // Wartesitze, Aktenschränke, Sicherheitsleser, Pflanze
  } else if (kind === 'fbi2') {
    out.push(b(-5.6, 0.95, 0.95, 0.5), b(-2.9, 2.45, 0.95, 0.5), b(-5.6, 2.45, 0.95, 0.5), b(3.6, 3.7, 1.7, 0.6), b(-ROOM.hx + 0.35, -0.6, 0.3, 0.5)); // Schreibtische, Besprechungstisch, Drucker
  } else if (kind === 'fbi3') {
    out.push(b(-5.2, 0.2, 1.7, 0.4), b(-5.2, 2.2, 1.7, 0.4), b(-5.2, 4.2, 1.7, 0.4), b(2.7, 3.2, 0.95, 0.6), b(5.0, 4.6, 1.0, 0.45), b(ROOM.hx - 0.35, 3.0, 0.3, 0.7)); // Regale, Palette, Kisten, Waffenständer
  } else if (kind === 'armory') {
    out.push(b(-5.7, 3.4, 1.0, 0.5), b(6.4, 3.6, 0.9, 0.5), b(5.6, 0.4, 1.3, 0.5), b(-2.4, -5.5, 4.4, 0.4));
  } else if (kind === 'infirmary') {
    for (const sx of [-1, 1]) for (const z of [0.8, 3.4]) out.push(b(sx * 5.8, z, 1.1, 0.55));
  } else if (kind === 'barracks') {
    for (const sx of [-1, 1]) for (const z of [0.6, 3.4]) out.push(b(sx * 5.4, z, 1.5, 0.55)); // Bett mit Fußkiste
    out.push(b(0, 4.2, 1.3, 0.55), b(-4.5, -5.5, 2.0, 0.4));
  } else if (kind === 'hangar') {
    out.push(b(-5.2, -5.5, 1.9, 0.6), b(5.8, -5.5, 0.4, 0.4), b(-5.35, 4.2, 0.85, 0.42), b(-5.0, 1.8, 0.92, 0.6), b(-ROOM.hx + 0.26, -0.4, 0.26, 1.5), b(5.05, 2.4, 0.7, 1.85));
  } else if (kind === 'bank') {
    out.push(b(-6.4, -5.2, 0.7, 0.6), b(-5.0, 0.8, 1.0, 0.75)); // Automat, Beratungstisch samt Stuhl
    for (const sx of [-1, 1]) out.push(b(sx * 7.2, 4.8, 0.45, 0.45)); // Pflanzen
  } else if (kind === 'realtor') out.push(b(-5.2, 0.4, 1.9, 0.9), b(4.6, 0.4, 1.0, 0.75), b(2.6, ROOM.hz - 0.3, 0.27, 0.22), b(-5.8, 3.8, 0.75, 0.35), b(5.8, 3.8, 0.75, 0.35));
  // Wohn- und Nutzräume: nur Möbel im begehbaren Teil (weiter hinten als z = -1 kommt man nicht)
  else if (kind === 'house') out.push(b(0.5, -0.5, 0.9, 0.95), b(-ROOM.hx + 0.2, 1.6, 0.2, 1.32), b(ROOM.hx - 0.9, 3.5, 0.3, 0.3), b(-ROOM.hx + 0.7, 4.8, 0.3, 0.3), b(-5.7, 3.7, 0.5, 0.5), b(-4.4, 4.3, 0.35, 0.3), b(3.6, 5.2, 1.0, 0.35), b(5.8, 4.8, 0.7, 0.7)); // Esstisch, Regale, Pflanzen, Leseecke, Garderobe, Arbeitsplatz
  else if (kind === 'office') {
    for (const x of [-5, -1.7, 1.7, 5]) out.push(b(x, 0.35, 0.8, 0.7)); // Schreibtische samt Stuhl
    out.push(b(-4.6, 3.6, 1.5, 1.2), b(ROOM.hx - 0.35, 4.2, 0.25, 0.25), b(ROOM.hx - 0.9, 3.0, 0.3, 0.3)); // Besprechung, Wasserspender, Pflanze
  } else if (kind === 'school') {
    for (const x of [-5.2, -2.6, 0, 2.6, 5.2]) for (const z of [-1.2, 1.0]) out.push(b(x, z + 0.25, 0.6, 0.5)); // Schulbänke
    out.push(b(-ROOM.hx + 0.3, 1.3, 0.25, 0.45), b(-ROOM.hx + 0.3, 4.2, 0.25, 0.45), b(ROOM.hx - 0.2, 3.0, 0.2, 1.32)); // Spinde, Regale
  } else if (kind === 'cafe') {
    for (const x of [-4.5, -1.5, 1.5, 4.5]) for (const z of [0.2, 3.2]) out.push(b(x, z, 0.95, 0.35)); // Tische mit Stühlen
  } else if (kind === 'gym') out.push(b(3.1, 2.2, 0.6, 0.7), b(5.6, 2.4, 0.6, 0.6), b(-5.4, 0.6, 0.25, 0.6), b(-3.9, 0.6, 0.25, 0.6), b(-2.3, 0.75, 0.3, 1.1), b(ROOM.hx - 0.5, 0.6, 0.3, 0.86), b(-ROOM.hx + 0.35, -1.4, 0.25, 0.25), b(ROOM.hx - 0.8, 4.6, 0.3, 0.3)); // Kraftstation, Boxsack, Ergometer, Rudergerät, Hanteln, Wasserspender, Pflanze
  else if (kind === 'library') {
    for (const x of [-5.4, -2.7, 0, 2.7, 5.4]) out.push(b(x, -2.2, 0.27, 2.62)); // Regalreihen
    out.push(b(-4.1, 3.7, 3.1, 0.95), b(ROOM.hx - 1.8, ROOM.hz - 1.6, 1.4, 0.5)); // Lesetische, Ausleihe
  } else if (kind === 'church') {
    for (const z of [-1.4, 0.4, 2.2, 4.0]) for (const sx of [-1, 1]) out.push(b(sx * 3.1, z, 1.6, 0.3)); // Kirchenbänke
  } else if (kind === 'kinder') out.push(b(ROOM.hx - 0.2, 1.4, 0.2, 1.6), b(-ROOM.hx + 0.8, 4.6, 0.3, 0.3), b(4.4, 3.4, 0.85, 0.75), b(2.0, 0.8, 0.4, 0.4), b(-6.7, 3.3, 0.5, 0.3), b(-3.6, ROOM.hz - 0.2, 0.8, 0.2)); // Regale, Pflanze, Spielhaus, Schaukelpferde, Spielzeugregal
  for (const g of GUESTS[kind] ?? []) out.push(b(g.x, g.z, 0.3, 0.3));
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
