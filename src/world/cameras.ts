/**
 * Überwachungskameras: an einem Teil der Kreuzungen (Mast an einer Blockecke, Blick auf die Kreuzung) und über Ladentüren
 * (Bank, Juwelier, Waffenladen, Wache immer, andere Läden zur Hälfte). Lage rein aus den Koordinaten (eigener Hash, kein
 * Zufallsstrom), deshalb ohne Chunk-Daten testbar und für die übrige Stadt folgenlos. Deckt bewusst nicht alles ab.
 */
import { BLOCK, CELL, CHUNK_SIZE } from './dims';
import { hashCoords } from './rng';
import { isCityChunk } from './terrain';
import { RAIL_J } from './rail';
import { RIVER_I, RIVER_J0, RIVER_J1 } from './river';

export interface SecCam {
  /** Eindeutig je Kamera (Kreuzung `x i,j` oder Laden `s x,z`). */
  id: string;
  x: number; y: number; z: number;
  /** Blickrichtung (Winkel wie `heading`: 0 = +z). */
  yaw: number;
  range: number;
  /** Öffnungswinkel (rad). */
  fov: number;
  /** Auf eigenem Mast (Kreuzung) oder an der Fassade (Laden). */
  pole: boolean;
}

/** Anteil der Kreuzungen mit Kamera. */
export const CAM_CHANCE = 0.32;
export const CAM_RANGE = 34, CAM_FOV = 2.1, CAM_HEIGHT = 5;
export const SHOP_CAM_RANGE = 24, SHOP_CAM_FOV = 2.2;
/** Läden, die immer eine Kamera haben. */
export const ALWAYS_CAM = ['bank', 'jewelry', 'gun', 'police', 'kiosk'] as const;
/** Mast: Abstand vom Bordstein (m) und von der Ecke die Straße entlang (m), damit er nicht mit Laterne, Ampel und Schild an der Ecke kollidiert. */
const CURB = 0.9, ALONG = 6;
const SALT = 0x5ec0;

const half = (CELL - BLOCK) / 2; // halbe Straßenbreite
/** Mitte der Kreuzung (i, j): zwischen den Blöcken i, i+1 und j, j+1. */
const cross = (i: number) => i * CELL + BLOCK + half;

function blockFree(i: number, j: number) {
  if (j === RAIL_J) return false;
  if (i === RIVER_I && j >= RIVER_J0 && j <= RIVER_J1) return false;
  return true;
}

/** Kamera an der Kreuzung (i, j) oder null. */
export function streetCam(i: number, j: number): SecCam | null {
  const cx = cross(i), cz = cross(j);
  if (!isCityChunk(Math.floor(cx / CHUNK_SIZE), Math.floor(cz / CHUNK_SIZE))) return null;
  const h = hashCoords(i, j, SALT);
  if ((h % 1000) / 1000 >= CAM_CHANCE) return null;
  // Ecke wählen (vier Blöcke um die Kreuzung), gesperrte Blöcke (Bahn, Fluss) auslassen
  for (let k = 0; k < 4; k++) {
    const c = ((h >>> 10) + k) % 4, sx = c & 1 ? 1 : -1, sz = c & 2 ? 1 : -1;
    const bi = sx > 0 ? i + 1 : i, bj = sz > 0 ? j + 1 : j;
    if (!blockFree(bi, bj)) continue;
    const alongX = ((h >>> 14) & 1) === 1; // an welcher der beiden Straßen der Ecke
    const x = cx + sx * (half + (alongX ? ALONG : CURB)), z = cz + sz * (half + (alongX ? CURB : ALONG));
    return { id: `x ${i},${j}`, x, y: CAM_HEIGHT, z, yaw: Math.atan2(cx - x, cz - z), range: CAM_RANGE, fov: CAM_FOV, pole: true };
  }
  return null;
}

interface ShopLike { /** Bonner Laden: ohne Kamera */ y?: number; x: number; z: number; nx: number; nz: number; kind: string }

/** Kamera über der Ladentür oder null. */
export function shopCam(s: ShopLike): SecCam | null {
  const always = (ALWAYS_CAM as readonly string[]).includes(s.kind);
  if (!always && hashCoords(Math.round(s.x), Math.round(s.z), SALT + 1) % 2 === 0) return null;
  // neben der Tür (nicht auf dem Ladenschild), leicht zur Tür hin gedreht
  const side = 1.9, tx = s.nz, tz = -s.nx;
  return { id: `s ${Math.round(s.x)},${Math.round(s.z)}`, x: s.x + s.nx * 0.4 + tx * side, y: 2.7, z: s.z + s.nz * 0.4 + tz * side, yaw: Math.atan2(s.nx, s.nz) - 0.3, range: SHOP_CAM_RANGE, fov: SHOP_CAM_FOV, pole: false };
}

/** Alle Kameras im Umkreis r: Kreuzungen aus den Koordinaten, Läden aus der übergebenen Liste (geladene Läden). */
export function camsNear(x: number, z: number, r: number, shops: readonly ShopLike[] = []): SecCam[] {
  const out: SecCam[] = [];
  const i0 = Math.floor((x - r - BLOCK - half) / CELL), i1 = Math.ceil((x + r) / CELL);
  const j0 = Math.floor((z - r - BLOCK - half) / CELL), j1 = Math.ceil((z + r) / CELL);
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
    const c = streetCam(i, j);
    if (c && Math.hypot(c.x - x, c.z - z) < r) out.push(c);
  }
  for (const s of shops) { if (s.y !== undefined) continue; const c = shopCam(s); if (c && Math.hypot(c.x - x, c.z - z) < r) out.push(c); }
  return out;
}

/** Sieht die Kamera den Punkt? Reichweite, Öffnungswinkel und freie Sicht (`los` vom Kamerafuß zum Punkt). */
export function camSees(c: SecCam, x: number, z: number, los: (ax: number, az: number, bx: number, bz: number) => boolean): boolean {
  const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz);
  if (d > c.range) return false;
  if (d > 1.5) {
    const a = Math.atan2(dx, dz) - c.yaw, w = Math.atan2(Math.sin(a), Math.cos(a));
    if (Math.abs(w) > c.fov / 2) return false;
  }
  return los(c.x, c.z, x, z);
}

/** Erste Kamera, die den Punkt sieht, oder null. `off`: ausgeschaltete (zerschossene) Kameras. */
export function cameraSeeing(cams: readonly SecCam[], x: number, z: number, los: (ax: number, az: number, bx: number, bz: number) => boolean, off?: { has(id: string): boolean }): SecCam | null {
  for (const c of cams) if (!off?.has(c.id) && camSees(c, x, z, los)) return c;
  return null;
}

/** Drehpunkt des Gehäuses (Ende des Auslegers bzw. Wandhalters) über Grund, im Bauraum der Kamera (z = Blickrichtung). */
export const PIVOT_POLE = { y: 4.9, z: 0.55 }, PIVOT_WALL = { y: 0, z: -0.12 };
/** Mitte des Gehäuses vor dem Drehpunkt (m). */
export const HEAD_OFFSET = 0.25;
/** Zerschossene Kamera hängt um diesen Winkel nach unten (rad). */
export const BROKEN_TILT = 1.0;
/** Sekunden, bis eine zerschossene Kamera ersetzt ist. */
export const CAM_REPAIR = 180;

/** Drehpunkt des Gehäuses in Weltkoordinaten (`ground`: Bodenhöhe am Fuß). */
export function camPivot(c: SecCam, ground: number) {
  const pv = c.pole ? PIVOT_POLE : PIVOT_WALL, s = Math.sin(c.yaw), co = Math.cos(c.yaw);
  return { x: c.x + s * pv.z, y: ground + (c.pole ? 0 : c.y) + pv.y, z: c.z + co * pv.z };
}

/** Mitte des Gehäuses in Weltkoordinaten (für Treffer), bei zerschossener Kamera nach unten geklappt. */
export function camHead(c: SecCam, ground: number, broken = false) {
  const p = camPivot(c, ground), tilt = broken ? BROKEN_TILT : 0;
  const fwd = Math.cos(tilt) * HEAD_OFFSET, down = Math.sin(tilt) * HEAD_OFFSET;
  return { x: p.x + Math.sin(c.yaw) * fwd, y: p.y - down, z: p.z + Math.cos(c.yaw) * fwd };
}
