import * as THREE from 'three';
import { gearGeometry, gearMat } from '../traffic/gearModels';
import type { Vehicle } from '../vehicles/vehicle';

/** Ab so vielen Sternen werfen Streifenwagen Nagelbänder vor den Wagen des Spielers. */
export const SPIKE_MIN_STARS = 4;
/** Mindestabstand zwischen zwei Würfen (s), Lebensdauer eines Bands (s), Wurf- und Entfaltdauer (s). */
export const SPIKE_COOLDOWN = 20, SPIKE_LIFE = 28, SPIKE_FLIGHT = 0.7, SPIKE_UNROLL = 0.5;
/** Das Band landet so weit (m) vor dem Spieler; der Werfer darf höchstens SPIKE_REACH davon entfernt sein. */
export const SPIKE_AHEAD = 26, SPIKE_REACH = 20;
/** Länge (quer zur Fahrbahn) und Breite (in Fahrtrichtung) des Bands (m). */
export const SPIKE_LEN = 7.5, SPIKE_WIDTH = 0.5;
/** Nur Fahrten ab diesem Tempo (m/s) rechtfertigen einen Wurf (sonst steht der Wagen schon). */
export const SPIKE_MIN_SPEED = 8;

export interface Thrower { x: number; z: number; y?: number }
/** Streifenwagen, der ein Band vorbereiten soll, steht so weit (m) vor dem Spieler (entlang der Fahrtrichtung) und höchstens so weit seitlich. */
export const SPIKE_CREW_MIN = 55, SPIKE_CREW_MAX = 190, SPIKE_CREW_SIDE = 40;

/**
 * Welcher Streifenwagen hält an und legt ein Band aus? Nur ab 4 Sternen, nach Ablauf der Pause und bei zügiger Fahrt. Gesucht wird ein Wagen
 * ein gutes Stück vor dem Spieler (Anhalten, Aussteigen und Kofferraum brauchen Zeit), möglichst um 110 m voraus.
 */
export function planSpiker<T extends Thrower>(stars: number, cooldown: number, target: { x: number; z: number }, dir: { x: number; z: number } | null, speed: number, cops: readonly T[]): T | null {
  if (stars < SPIKE_MIN_STARS || cooldown > 0 || !dir || speed < SPIKE_MIN_SPEED) return null;
  const len = Math.hypot(dir.x, dir.z) || 1, dx = dir.x / len, dz = dir.z / len;
  let best: T | null = null, bd = Infinity;
  for (const c of cops) {
    const px = c.x - target.x, pz = c.z - target.z, along = px * dx + pz * dz, lat = Math.abs(-px * dz + pz * dx);
    if (along < SPIKE_CREW_MIN || along > SPIKE_CREW_MAX || lat > SPIKE_CREW_SIDE) continue;
    const d = Math.abs(along - 110) + lat;
    if (d < bd) { bd = d; best = c; }
  }
  return best;
}

/** Liegt ein Punkt auf dem Band? `dx, dz`: Fahrtrichtung beim Auslegen (Band liegt quer dazu). */
export function onStrip(s: { x: number; z: number; dx: number; dz: number }, x: number, z: number, len = SPIKE_LEN, width = SPIKE_WIDTH) {
  const rx = x - s.x, rz = z - s.z;
  return Math.abs(rx * s.dx + rz * s.dz) < width / 2 + 0.15 && Math.abs(-rx * s.dz + rz * s.dx) < len / 2;
}

export interface Strip { x: number; z: number; dx: number; dz: number; from: Thrower; t: number; group: THREE.Group; roll: THREE.Object3D }

const baseGeo = new THREE.BoxGeometry(1, 0.05, SPIKE_WIDTH), spikeGeo = new THREE.ConeGeometry(0.035, 0.16, 5);
const baseMat = new THREE.MeshLambertMaterial({ color: 0x25282c }), spikeMat = new THREE.MeshLambertMaterial({ color: 0xc4c9cf });
const SPIKES = 22;

function buildStrip(): { group: THREE.Group; roll: THREE.Object3D } {
  const group = new THREE.Group(), roll = new THREE.Group();
  const base = new THREE.Mesh(baseGeo, baseMat); base.scale.x = SPIKE_LEN; base.position.y = 0.03; base.castShadow = false;
  const spikes = new THREE.InstancedMesh(spikeGeo, spikeMat, SPIKES), m = new THREE.Matrix4();
  for (let i = 0; i < SPIKES; i++) { m.makeTranslation(((i + 0.5) / SPIKES - 0.5) * (SPIKE_LEN - 0.3), 0.14, (i % 2 ? 1 : -1) * 0.11); spikes.setMatrixAt(i, m); }
  spikes.castShadow = false;
  const fine = gearGeometry('Nagelsperre');
  if (fine) roll.add(new THREE.Mesh(fine, gearMat)); else roll.add(base, spikes);
  group.add(roll);
  return { group, roll };
}

/** Nagelbänder der Polizei: werfen (Flugbahn), entrollen, liegen lassen, einsammeln. */
export class SpikeStrips {
  readonly strips: Strip[] = [];
  private cooldown = SPIKE_COOLDOWN / 2;
  /** Ein Band wurde geworfen (`near`: landet nah beim Spieler) bzw. ein Fahrzeug fuhr hinein. */
  onThrow: Array<(s: Strip) => void> = [];
  onHit: Array<(v: Vehicle, wheels: number) => void> = [];
  constructor(private scene: THREE.Scene) {}

  /** Pause bis zum nächsten Einsatz läuft ab, solange keiner läuft (siehe `police.ts`). */
  get ready() { return this.cooldown <= 0 && this.strips.length < 2; }
  /** Je Bild. `vehicles`: alle Fahrzeuge (nur Nicht-Polizei werden getroffen). */
  update(dt: number, stars: number, vehicles: readonly Vehicle[], isCop: (v: Vehicle) => boolean) {
    this.cooldown -= dt;
    for (let i = this.strips.length - 1; i >= 0; i--) {
      const s = this.strips[i];
      s.t += dt;
      this.pose(s);
      if (s.t > SPIKE_LIFE || (stars < SPIKE_MIN_STARS && s.t > SPIKE_FLIGHT + 6)) { this.scene.remove(s.group); this.strips.splice(i, 1); continue; }
      if (s.t < SPIKE_FLIGHT + 0.2) continue; // noch in der Luft
      for (const v of vehicles) {
        if (v.wrecked || v.speed < 2 || Math.hypot(v.x - s.x, v.z - s.z) > SPIKE_LEN || isCop(v)) continue;
        const n = v.puncture((x, z) => onStrip(s, x, z));
        if (n) this.onHit.forEach((f) => f(v, n));
      }
    }
  }

  /** Beamter wirft das Band aus der Hand `from` auf `to` (Mitte, Fahrtrichtung des Spielers). */
  throwFrom(from: Thrower, to: { x: number; z: number; dx: number; dz: number }) {
    const { group, roll } = buildStrip();
    const s: Strip = { x: to.x, z: to.z, dx: to.dx, dz: to.dz, from: { x: from.x, z: from.z, y: from.y ?? 1.5 }, t: 0, group, roll };
    group.rotation.y = Math.atan2(-to.dx, -to.dz); // lange Achse (lokal x) quer zur Fahrtrichtung
    this.pose(s);
    this.scene.add(group);
    this.strips.push(s);
    this.cooldown = SPIKE_COOLDOWN;
    this.onThrow.forEach((f) => f(s));
  }

  /** Flug in hohem Bogen mit Drehung, Aufprall, dann Entrollen (Länge wächst, vorher liegt es als Rolle). */
  private pose(s: Strip) {
    const k = Math.min(1, s.t / SPIKE_FLIGHT);
    if (s.t < SPIKE_FLIGHT) {
      s.group.position.set(s.from.x + (s.x - s.from.x) * k, (s.from.y ?? 1.5) * (1 - k) + 3.2 * Math.sin(k * Math.PI), s.from.z + (s.z - s.from.z) * k);
      s.roll.rotation.set(k * 9, 0, 0);
      s.roll.scale.set(0.16, 1, 1); // zusammengerollt
    } else {
      const u = Math.min(1, (s.t - SPIKE_FLIGHT) / SPIKE_UNROLL), bounce = s.t < SPIKE_FLIGHT + 0.25 ? 0.18 * Math.sin(((s.t - SPIKE_FLIGHT) / 0.25) * Math.PI) : 0;
      s.group.position.set(s.x, bounce, s.z);
      s.roll.rotation.set(0, 0, 0);
      s.roll.scale.set(0.16 + 0.84 * u * u * (3 - 2 * u), 1, 1);
    }
  }

  /** Pause (s) bis zum nächsten Einsatz setzen, falls sie noch kürzer ist */
  rest(t: number) { this.cooldown = Math.max(this.cooldown, t); }

  clear() { for (const s of this.strips) this.scene.remove(s.group); this.strips.length = 0; this.cooldown = SPIKE_COOLDOWN / 2; }
}
