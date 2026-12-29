import * as THREE from 'three';
import { Vehicle, type VehicleSpec } from '../vehicles/vehicle';
import { hier } from '../vehicles/ortsSpec';
import { CHUNK_SIZE } from '../world/dims';
import { isCityChunk } from '../world/terrain';
import { isWild, wildSpawnSpot } from './wildAccess';
import { groundHeight } from '../world/city';
import { DIRS, ROAD_CENTER, intersectionCenter, laneTo } from './trafficAI';
import { approachOpen } from '../world/network';
import { CELL, BLOCK } from '../world/city';

/*
 * Gemeinsame Teile der Einsatzdienste (Notruf, Rettungsdienst, Bautrupp, Wrack-Einsatz): Einsatzwagen auf die
 * Straße setzen und gelbe Warnleuchten. Eigene Datei, damit der Wrack-Einsatz (`rescue.ts`) nachgeladen werden kann.
 */

/** Verdeckt vor dem Spieler (gesetzt von `StationRuns`)? Neue Wagen erscheinen möglichst an solchen Stellen. */
export const spawnView: { hidden: ((x: number, z: number) => boolean) | null } = { hidden: null };

export interface Responder { /** Heimfahrt ohne Blaulicht. */ quiet?: boolean; /** Ziel der Rückfahrt von der Autobahn ist geprüft. */ abfahrt?: boolean;  v: Vehicle; origin: { x: number; z: number }; side: number; stuckT: number; reverseT: number; leaving: boolean; age: number; /** Erfolglose Rückwärtsgänge in Folge (von driveTo gezählt). */ jams?: number; /** Einsatzort beim Abrücken (langsam davon weg). */ from?: { x: number; z: number }; /** Gelbe Warnleuchten (nur Abschleppwagen). */ amber?: { a: THREE.MeshBasicMaterial; b: THREE.MeshBasicMaterial; blue?: boolean } }

const amberGeo = new THREE.BoxGeometry(0.34, 0.15, 0.26);
/** Gelbes Rundumlicht auf dem Dach des Abschleppwagens (blinkt abwechselnd, im Dunkeln gut sichtbar). */
export function addAmber(v: Vehicle, blue = false) {
  const a = new THREE.MeshBasicMaterial({ color: blue ? 0x400000 : 0x4a3000 }), b = new THREE.MeshBasicMaterial({ color: blue ? 0x000a40 : 0x4a3000 });
  const y = 0.35 + v.spec.bodyH + v.spec.cabinH + 0.1, z = v.spec.length * v.spec.cabinZ;
  for (const [m, x] of [[a, -0.38], [b, 0.38]] as const) { const mesh = new THREE.Mesh(amberGeo, m); mesh.position.set(x, y, z); v.group.add(mesh); }
  return { a, b, blue };
}
/** Einsatzfahrzeug auf einer Straße in 70 bis 100 m Abstand zum Ziel (ax, az) absetzen (nur Stadt, nicht in Spielernähe). */
export type StationLot = { i: number; j: number };
/** Nächste Wache im Umkreis (Mitte des Grundstücks) oder null. */
export function nearestStation(stations: StationLot[] | undefined, ax: number, az: number, reach = 500): StationLot | null {
  let best: StationLot | null = null, bd = reach;
  for (const s of stations ?? []) {
    const d = Math.hypot(s.i * CELL + BLOCK / 2 - ax, s.j * CELL + BLOCK / 2 - az);
    if (d < bd) { best = s; bd = d; }
  }
  return best;
}
/** Einsatzfahrzeug fährt an der Kreuzung neben der Wache los (20 m vor der Kreuzung, in Fahrtrichtung der Spur). */
export function spawnAtStation(scene: THREE.Scene, vehicles: Vehicle[], spec: VehicleSpec, st: StationLot, px: number, pz: number): Responder | null {
  const c = intersectionCenter(st.i, st.j);
  for (let k = 0; k < (spawnView.hidden ? 8 : 4); k++) { // erst nur Zufahrten, die der Spieler nicht sieht
    const d = DIRS[(Math.floor(Math.random() * 4) + k) % 4], o = laneTo(c, d);
    const x = c.x - d.dx * 20 + o.x, z = c.z - d.dz * 20 + o.z;
    if (k < 4 && spawnView.hidden && !spawnView.hidden(x, z)) continue;
    if (Math.hypot(x - px, z - pz) < 40 || vehicles.some((w) => Math.hypot(w.x - x, w.z - z) < 12)) continue;
    const v = new Vehicle(hier(spec, x, z), x, z, Math.atan2(d.dx, d.dz));
    v.aiControlled = true;
    v.disposable = false;
    v.careful = true;
    scene.add(v.group);
    vehicles.push(v);
    return { v, origin: { x, z }, side: 0, stuckT: 0, reverseT: 0, leaving: false, age: 0 };
  }
  return null;
}

export function spawnOnRoad(scene: THREE.Scene, vehicles: Vehicle[], spec: VehicleSpec, ax: number, az: number, px: number, pz: number, stations?: StationLot[], range: [number, number] = [70, 100]): Responder | null {
  const st = nearestStation(stations, ax, az, 170); // weiter entfernte Wachen brauchen länger als ein Start 70 bis 100 m vom Einsatzort
  if (st) { const r = spawnAtStation(scene, vehicles, spec, st, px, pz); if (r) return r; }
  if (isWild(ax, az)) { // Umland: Anfahrt über die Landstraße
    const s = wildSpawnSpot(ax, az, range, (x, z) => Math.hypot(x - px, z - pz) >= 25 && !vehicles.some((w) => Math.hypot(w.x - x, w.z - z) < 12));
    if (!s) return null;
    const v = new Vehicle(hier(spec, s.x, s.z), s.x, s.z, s.heading);
    v.group.position.y = groundHeight(s.x, s.z, s.y); v.sync();
    v.aiControlled = true; v.disposable = false; v.careful = true;
    scene.add(v.group); vehicles.push(v);
    return { v, origin: { x: s.x, z: s.z }, side: 0, stuckT: 0, reverseT: 0, leaving: false, age: 0 };
  }
  let open: { x: number; z: number; d: (typeof DIRS)[number] } | null = null; // im Blick des Spielers: nur, wenn sich nichts Verdecktes findet
  const put = ({ x, z, d }: { x: number; z: number; d: (typeof DIRS)[number] }): Responder => {
    const v = new Vehicle(hier(spec, x, z), x, z, Math.atan2(d.dx, d.dz));
    v.aiControlled = true;
    v.disposable = false;
    v.careful = true;
    scene.add(v.group);
    vehicles.push(v);
    return { v, origin: { x, z }, side: 0, stuckT: 0, reverseT: 0, leaving: false, age: 0 };
  };
  for (let tries = 0; tries < 30; tries++) {
    const ang = Math.random() * Math.PI * 2, dist = range[0] + Math.random() * (range[1] - range[0]);
    const gx = ax + Math.cos(ang) * dist, gz = az + Math.sin(ang) * dist;
    if (!isCityChunk(Math.floor(gx / CHUNK_SIZE), Math.floor(gz / CHUNK_SIZE))) continue;
    const ci = Math.round((gx - ROAD_CENTER) / CELL), cj = Math.round((gz - ROAD_CENTER) / CELL), c = intersectionCenter(ci, cj);
    // Je Fahrtrichtung liegt der Startpunkt 40 m vor der Kreuzung. Gültige Punkte (Abstand, frei) sammeln und den nehmen, bei dem der
    // Einsatzort voraus liegt: sonst fährt ein Wagen oft erst von der Stelle weg (Wenden, 20 bis 40 m Umweg).
    let best: { x: number; z: number; d: (typeof DIRS)[number]; score: number } | null = null;
    for (const d of DIRS) {
      if (!approachOpen(ci, cj, d.dx, d.dz)) continue; // nie in einer Sackgasse oder hinter einer Sperre starten: der Wagen stünde vor der Schranke
      const o = laneTo(c, d), x = c.x - d.dx * 40 + o.x, z = c.z - d.dz * 40 + o.z;
      if (Math.hypot(x - ax, z - az) > range[1] + 25 || Math.hypot(x - px, z - pz) < Math.min(60, range[0] - 10) || vehicles.some((w) => Math.hypot(w.x - x, w.z - z) < 12)) continue;
      const score = (ax - x) * d.dx + (az - z) * d.dz + Math.random() * 0.01; // Zufall nur zum Auflösen von Gleichständen
      if (!best || score > best.score) best = { x, z, d, score };
    }
    if (!best) continue;
    if (spawnView.hidden && !spawnView.hidden(best.x, best.z)) { if (!open || Math.hypot(best.x - px, best.z - pz) > Math.hypot(open.x - px, open.z - pz)) open = best; continue; }
    return put(best);
  }
  return open ? put(open) : null;
}

