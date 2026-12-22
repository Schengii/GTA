/** Zu Fuß draußen: Kollisionen, Absperrungen, Fahrzeuge, Boden, Springen, Schwimmen (aus `main.ts` ausgelagert). */
import type * as THREE from 'three';
import type { ChunkManager } from '../world/chunkManager';
import type { Vehicle } from '../vehicles/vehicle';

/** Tempo (m/s), mit dem eine fertige Absperrung den Spieler hinausschiebt. */
const CORDON_PUSH = 2.5;
/** Ab dieser Wassertiefe (m) schwimmt man, sonst watet man. */
const TIEF = 0.55;

/** Bis zu diesem Tempo (m/s, rund 3 m Fallhöhe) landet man unverletzt; Schaden je m/s darüber in Prozent der vollen Gesundheit (20 m Höhe: tödlich). */
export const FALL_SAFE = 12.5, FALL_HURT = 9;
export const fallDamage = (v: number) => Math.max(0, v - FALL_SAFE) * FALL_HURT;

export interface FootWorldEnv {
  city: ChunkManager;
  player(): THREE.Object3D;
  vehicles: Vehicle[];
  /** Fertige oder im Bau befindliche Absperrungen. */
  cordons(): ({ done: boolean; pushOut(x: number, z: number, d: number): { x: number; z: number } | null } | undefined)[];
  keys: Set<string>;
  seaLevel: number;
  /** Wasserspiegel eines Teichs oder Schwimmbeckens an dieser Stelle, sonst null */
  pool?(x: number, z: number): number | null;
  /** Strömung (m/s) im Fluss, sonst null */
  current?(x: number, z: number): { x: number; z: number } | null;
  isCityChunk(cx: number, cz: number): boolean;
  chunkSize: number;
  groundHeight(x: number, z: number, hint?: number): number;
  isCrouched(): boolean;
  /** Fallgeschwindigkeit (gehört dem Hauptmodul, wird auch beim Teleportieren zurückgesetzt). */
  vy: { get(): number; set(v: number): void };
  swimming: { get(): boolean; set(v: boolean): void };
  /** Aufprall nach einem Sturz mit `v` m/s (über `FALL_SAFE`). */
  hardLanding(v: number): void;
  rescueFromWater(): void;
  banner(text: string): void;
}

export function createFootWorld(env: FootWorldEnv) {
  const { city, keys, vehicles } = env;
  let footFloor = 0, swimT = 0; // Höhe, auf der die Spielfigur zuletzt stand; Zeit im Wasser
  /** Draußen: Gebäude, Straßenmöbel und Fahrzeuge schieben den Spieler heraus; Boden, Springen, Schwimmen (nach 30 s ans Ufer gespült). */
  function update(dt: number) {
    const player = env.player(), pos = player.position;
    city.resolveCollisions(pos, 0.45);
    for (const b of env.cordons()) { // aufgebaute Absperrungen: Beamte schieben Schaulustige (auch den Spieler) sanft hinaus
      if (!b?.done) continue;
      const q = b.pushOut(pos.x, pos.z, CORDON_PUSH * dt);
      if (q) { pos.x = q.x; pos.z = q.z; }
    }
    for (const v of vehicles) { // Fahrzeuge sind solide
      const dx = pos.x - v.x, dz = pos.z - v.z;
      const s = Math.sin(v.heading), c = Math.cos(v.heading);
      const lx = dx * c - dz * s, lz = dx * s + dz * c; // lokal: x = rechts/links, z = vorwärts
      const hw = v.spec.width / 2 + 0.45, hl = v.spec.length / 2 + 0.45;
      if (Math.abs(pos.y - v.group.position.y) < 1.6 && Math.abs(lx) < hw && Math.abs(lz) < hl) {
        const ox = hw - Math.abs(lx), oz = hl - Math.abs(lz);
        let px = 0, pz = 0;
        if (ox < oz) px = Math.sign(lx || 1) * ox; else pz = Math.sign(lz || 1) * oz;
        pos.x += px * c + pz * s;
        pos.z += -px * s + pz * c;
      }
    }
    // Im Sprung hebt einen draußen nur an, was fast unter den Füßen liegt (sonst spränge man von unten durch ein Brückendeck)
    const leap = env.vy.get() > -9 && pos.y > footFloor + 0.3 && !env.isCityChunk(Math.floor(pos.x / env.chunkSize), Math.floor(pos.z / env.chunkSize));
    const terrain = env.groundHeight(pos.x, pos.z, pos.y - (leap ? 0.9 : 0));
    const pool = env.pool?.(pos.x, pos.z) ?? null, level = pool !== null && pos.y < pool + 0.6 ? pool : env.seaLevel, swimming = terrain < level - TIEF && pos.y < level + 0.6; // vom Sprungturm fällt man erst, bis das Wasser trägt
    env.swimming.set(swimming);
    // Im Wasser schwimmt man an der Oberfläche (langsamer, kein Springen); wer lange schwimmt, wird ans Ufer gespült
    const floor = swimming ? level - 0.7 : terrain;
    if (pos.y <= floor) {
      if (!swimming && env.vy.get() < -FALL_SAFE) env.hardLanding(-env.vy.get());
      pos.y = footFloor = floor; env.vy.set(0); if (keys.has('Space') && !swimming && !env.isCrouched()) env.vy.set(8);
    }
    const strom = swimming && pool === null ? env.current?.(pos.x, pos.z) : null; if (strom) { pos.x += strom.x * dt; pos.z += strom.z * dt; }
    swimT = swimming && pool === null ? swimT + dt : 0; // im Teich und im Freibad spült es niemanden an Land
    if (swimT > (strom ? 150 : 30)) { // durch den Rhein schafft man es ans andere Ufer
      swimT = 0; env.rescueFromWater(); env.banner('AN LAND GESPÜLT'); }
  }
  return { update };
}
