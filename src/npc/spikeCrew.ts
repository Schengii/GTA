import * as THREE from 'three';
import { carShape } from '../vehicles/carBody';
import type { Vehicle } from '../vehicles/vehicle';
import { SPIKE_LEN } from './spikeStrips';

/** Ablauf eines Nagelband-Einsatzes: (aus einer Querstraße anfahren,) anhalten, aussteigen, zum Kofferraum, öffnen, Band nehmen, schließen, bereithalten, werfen, zurück. */
export type SpikePhase = 'drive' | 'brake' | 'walk' | 'open' | 'take' | 'wait' | 'throw' | 'back';
export const SPIKE_TIMES = { driveMax: 16, brakeMax: 5, open: 0.9, take: 1.3, throw: 0.55, release: 0.28, waitMax: 22, /** höchstens so lange, wenn der Spieler (angeschlagener Wagen) noch näher kommt */ waitLong: 60, walk: 3.0 } as const;
/** Das Band kann höchstens so weit (m) quer zur Straße geworfen werden */
export const SPIKE_THROW_REACH = 11;

export interface SpikeJob { phase: SpikePhase; t: number; lid: TrunkLid | null; roll: THREE.Object3D | null; stepped?: boolean; /** Halteplatz auf der Straße des Spielers (Phase `drive`) */ to?: { x: number; z: number }; aim?: { x: number; z: number; dx: number; dz: number } }

/** Vorn/rechts-Achsen eines Fahrzeugs in der Welt (`fx, fz`: Fahrtrichtung, `rx, rz`: lokal +x). */
export function axes(heading: number) { const s = Math.sin(heading), c = Math.cos(heading); return { fx: s, fz: c, rx: c, rz: -s }; }

/** Wegpunkte des Beamten vom Fahrersitz (links, lokal −x) um die Heckecke zum Kofferraum. */
export function trunkWalk(v: { x: number; z: number; heading: number; spec: { length: number; width: number } }) {
  const a = axes(v.heading), L = v.spec.length, W = v.spec.width;
  const at = (side: number, back: number) => ({ x: v.x + a.rx * side - a.fx * back, z: v.z + a.rz * side - a.fz * back });
  return { door: at(-(W / 2 + 0.75), -0.2), corner: at(-(W / 2 + 0.75), L / 2 + 0.9), trunk: at(0, L / 2 + 1.0) };
}

/**
 * Wohin fliegt das Band? Auf die Fahrlinie des Spielers (`target` + Richtung `dir`) auf Höhe des Beamten, höchstens `SPIKE_THROW_REACH` weit.
 * `null`, wenn der Beamte schon hinter dem Spieler steht (Wurf sinnlos).
 */
export function throwLanding(from: { x: number; z: number }, target: { x: number; z: number }, dir: { x: number; z: number }) {
  const len = Math.hypot(dir.x, dir.z) || 1, dx = dir.x / len, dz = dir.z / len;
  const px = from.x - target.x, pz = from.z - target.z;
  const along = px * dx + pz * dz, lat = -px * dz + pz * dx; // lat > 0: Beamter links der Fahrlinie
  if (along < 4) return null;
  const k = Math.min(1, SPIKE_THROW_REACH / (Math.abs(lat) || 1));
  const x = from.x - (-dz * lat) * k, z = from.z - (dx * lat) * k; // zur Fahrlinie hin, höchstens Reichweite
  return { x, z, dx, dz, along, lat };
}

/**
 * Lohnt der Wurf? Nur, wenn der Spieler auf der Straße des Streifenwagens (Fahrtrichtung `heading`) fährt und seine Linie in Reichweite
 * liegt. Biegt er gerade ab, landete das Band sonst auf leerer Straße.
 */
export function throwWorth(lat: number, dir: { x: number; z: number }, heading: number) {
  const len = Math.hypot(dir.x, dir.z) || 1, onZ = Math.abs(Math.cos(heading)) >= Math.abs(Math.sin(heading)); // die Straße, nicht der oft schräg stehende Wagen
  return Math.abs(onZ ? dir.z : dir.x) / len > 0.85 && Math.abs(lat) < SPIKE_THROW_REACH + SPIKE_LEN / 2 - 1;
}

/** Zeitpunkt des Wurfs: wenn der Spieler (Tempo `speed`) noch etwa so weit entfernt ist, wie er während des Flugs fährt, plus Puffer. */
export function throwNow(along: number, speed: number, flight: number) { return along > 4 && along <= 12 + speed * (flight + 0.35); }

/** Kofferraumklappe: Ein Deckel am Heck, der um die Vorderkante aufklappt, darunter ein dunkler Raum. */
export class TrunkLid {
  readonly hinge = new THREE.Group();
  private readonly hole: THREE.Mesh;
  constructor(private v: Vehicle) {
    const sh = carShape(v.spec), L = v.spec.length, W = v.spec.width * 0.74, front = sh.zRearFoot, len = Math.max(0.5, front + L / 2 - 0.1);
    const body = new THREE.MeshLambertMaterial({ color: v.spec.color });
    const dark = new THREE.MeshLambertMaterial({ color: 0x0a0a0c });
    this.hole = new THREE.Mesh(new THREE.BoxGeometry(W - 0.1, 0.02, len - 0.1), dark);
    this.hole.position.set(0, sh.top + 0.005, front - len / 2);
    this.hole.visible = false;
    const lid = new THREE.Mesh(new THREE.BoxGeometry(W, 0.03, len), body);
    lid.position.set(0, 0.012, -len / 2); // Drehpunkt = Vorderkante
    this.hinge.position.set(0, sh.top + 0.015, front);
    this.hinge.add(lid);
    v.group.add(this.hole, this.hinge);
  }
  /** 0 = zu, 1 = ganz offen (gut 65°) */
  set(k: number) { this.hinge.rotation.x = k * 1.15; this.hole.visible = k > 0.02; }
  dispose() { this.v.group.remove(this.hinge, this.hole); this.hinge.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } }); this.hole.geometry.dispose(); (this.hole.material as THREE.Material).dispose(); }
}

const rollGeo = new THREE.CylinderGeometry(0.1, 0.1, 0.55, 10), rollMat = new THREE.MeshLambertMaterial({ color: 0x25282c }), bandMat = new THREE.MeshLambertMaterial({ color: 0xc4c9cf });
const bandGeo = new THREE.CylinderGeometry(0.104, 0.104, 0.05, 10);
/** Die zusammengerollte Sperre in der Hand des Beamten (Achse der Rolle entlang der Handachse). */
export function buildRoll(): THREE.Object3D {
  const g = new THREE.Group(), m = new THREE.Mesh(rollGeo, rollMat);
  g.add(m);
  for (const y of [-0.17, 0.17]) { const b = new THREE.Mesh(bandGeo, bandMat); b.position.y = y; g.add(b); }
  g.position.set(0, -0.08, 0.06);
  return g;
}

/** Länge der ausgelegten Sperre (für Anzeigen/Tests) */
export const STRIP_SPAN = SPIKE_LEN;
