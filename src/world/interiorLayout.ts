/**
 * Maße, Kollision und Typ der Innenräume (klein, gehört zum Hauptbundle). Die Räume selbst baut `interior.ts`, das erst
 * nachgeladen wird (siehe `loadInterior` in main.ts).
 */
import type * as THREE from 'three';
import type { Human } from '../npc/human';
import type { ShopKind } from '../gameplay/shops';
import { WING_EDGE } from './prisonLayout';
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


/** Hält eine Weltposition innerhalb des Raums (Mittelpunkt cx,cz). */
export function clampToRoom(x: number, z: number, cx: number, cz: number, margin = 0.6, room = ROOM_VIEW) {
  return {
    x: Math.max(cx + room.x0 + margin, Math.min(cx + room.x1 - margin, x)),
    z: Math.max(cz + room.z0 + margin, Math.min(cz + room.z1 - margin, z)),
  };
}

/** Achsenparallele Möbelkörper (lokal zum Raummittelpunkt): Mitte x, z und halbe Ausdehnung. */
export interface InteriorBox { x: number; z: number; hx: number; hz: number }
/** Möbel je Art; `interiorPlan.ts` trägt sie beim Laden der Innenräume ein, vorher betritt niemand einen Raum. */
let roomBoxes: (kind: ShopKind) => InteriorBox[] = () => [];
export const setRoomBoxes = (f: typeof roomBoxes) => { roomBoxes = f; };


/** Schiebt einen Kreis (Spieler, Radius r) aus den Möbeln des Ladens heraus; (cx, cz) = Raummittelpunkt in der Welt. */
export function pushOutOfBoxes(x: number, z: number, cx: number, cz: number, kind: ShopKind, r = 0.4) {
  const boxes = roomBoxes(kind);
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
