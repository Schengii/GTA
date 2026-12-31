import * as THREE from 'three';
import type { WeaponId } from './weapons';
import { weaponShape } from './weaponData';
import type { AimPose } from '../npc/human';
import type { ModId } from './mods';
import { merge, paint, vbox, type Geo } from '../render/vcGeo';

export type HeldId = WeaponId | 'bat';

/** Stahl und Kunststoff glänzen matt; Farbe, Kantenabrieb und Verdeckung stehen je Punkt im Modell. */
export const weaponMaterial = new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0x4a4e54, shininess: 38 });

/**
 * Ansatzpunkte der Aufsätze in der Hand-Lage, an den Blender-Modellen abgemessen: Visier und großes Magazin je als Stelle y
 * (die Höhe kommt aus den Punkten des Modells dort), Schalldämpfer sitzt an der Mündung.
 */
const MOUNT: Partial<Record<HeldId, { muzzle?: boolean; sight?: number; mag?: number; tube?: boolean }>> = {
  pistol: { muzzle: true, mag: -0.02 }, revolver: { sight: -0.04 }, smg: { muzzle: true, sight: -0.07, mag: -0.14 }, shotgun: { tube: true },
  rifle: { muzzle: true, sight: -0.22, mag: -0.16 }, sniper: { muzzle: true, mag: -0.09 }, autoshot: { sight: -0.1, tube: true },
  dmr: { muzzle: true, mag: -0.16 }, lmg: { sight: -0.02, mag: -0.08 },
};
const POLY = 0x26292d, DARK = 0x3a3f46, STEEL = 0x5b616a, LENS = 0x3f86c9, RED = 0xc0392b;

/** Rohr längs der Waffe von y0 (hinten) bis y1 (vorn, kleiner). */
function barrel(z: number, y0: number, y1: number, r: number, color: number): Geo {
  const g = new THREE.CylinderGeometry(r, r, y0 - y1, 10);
  g.translate(0, (y0 + y1) / 2, z);
  return paint(g, color);
}

function attachments(id: HeldId, base: THREE.BufferGeometry, mods: readonly ModId[]): Geo[] {
  const m = MOUNT[id], out: Geo[] = [];
  if (!m) return out;
  const p = base.getAttribute('position'), v = Array.from({ length: p.count }, (_, i) => ({ y: p.getY(i), z: p.getZ(i) }));
  const mid = (list: readonly { z: number }[]) => (Math.min(...list.map((q) => q.z)) + Math.max(...list.map((q) => q.z))) / 2;
  const near = (y: number) => v.filter((q) => Math.abs(q.y - y) < 0.04);
  const tipY = Math.min(...v.map((q) => q.y)), tipZ = mid(v.filter((q) => q.y < tipY + 0.004));
  if (mods.includes('silencer') && m.muzzle) {
    const end = tipY - (id === 'pistol' || id === 'smg' ? 0.15 : 0.2);
    out.push(barrel(tipZ, tipY, end, 0.018, POLY), barrel(tipZ, end, end - 0.004, 0.01, 0x0b0b0c), barrel(tipZ, tipY, tipY - 0.014, 0.0195, STEEL));
  }
  if (mods.includes('scope') && m.sight !== undefined) { // Rotpunktvisier mit Glas
    const y = m.sight, z = Math.max(...near(y).map((q) => q.z));
    out.push(vbox(0.028, 0.06, 0.014, 0, y, z + 0.004, POLY), barrel(z + 0.03, y + 0.035, y - 0.035, 0.021, POLY),
      barrel(z + 0.03, y - 0.035, y - 0.038, 0.017, LENS), barrel(z + 0.03, y + 0.038, y + 0.035, 0.017, LENS), vbox(0.005, 0.002, 0.005, 0, y + 0.0395, z + 0.03, RED));
  }
  if (mods.includes('mag')) {
    if (m.mag !== undefined) { // Verlängerung unten am Magazin
      const z = Math.min(...near(m.mag).map((q) => q.z));
      out.push(vbox(0.03, 0.045, 0.045, 0, m.mag, z - 0.02, DARK), vbox(0.034, 0.05, 0.01, 0, m.mag, z - 0.045, STEEL));
    }
    if (m.tube) out.push(barrel(tipZ - 0.032, tipY + 0.09, tipY + 0.02, 0.013, STEEL), vbox(0.03, 0.12, 0.03, 0.03, -0.06, 0.02, POLY)); // längeres Rohr und Patronenhalter
  }
  return out;
}

/** Blender-Geometrie in die Form der Baukasten-Teile bringen (nicht indiziert, Gleitkommazahlen), damit beides zusammenpasst. */
function plain(g: THREE.BufferGeometry): Geo {
  const n = g.toNonIndexed(), out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'color']) {
    const a = n.getAttribute(name), f = new Float32Array(a.count * 3);
    for (let i = 0; i < a.count; i++) f.set([a.getX(i), a.getY(i), a.getZ(i)], i * 3);
    out.setAttribute(name, new THREE.BufferAttribute(f, 3));
  }
  n.dispose();
  return out;
}

const modded = new Map<string, THREE.BufferGeometry>();
const keyOf = (id: HeldId, mods?: readonly ModId[]) => (mods?.length ? `${id}+${[...mods].sort().join('+')}` : id);

/** Gemeinsame Geometrie je Waffe aus Blender und Aufsätzen (ein Zeichenaufruf); nie freigeben, sie wird geteilt. Hand-Lage: Ursprung = Hand, Mündung nach -y, +z zeigt nach oben. */
export function weaponGeometry(id: HeldId, mods?: readonly ModId[]): THREE.BufferGeometry {
  if (!mods?.length) return weaponShape(id);
  const key = keyOf(id, mods);
  let g = modded.get(key);
  if (!g) {
    const base = weaponShape(id), extra = attachments(id, base, mods);
    g = extra.length ? merge([plain(base), ...extra]) : base;
    modded.set(key, g);
  }
  return g;
}

/** Neues Mesh mit geteilter Geometrie, z. B. für Polizisten oder den Arm aus dem Autofenster. */
export function weaponMesh(id: HeldId, mods?: readonly ModId[]): THREE.Mesh {
  const m = new THREE.Mesh(weaponGeometry(id, mods), weaponMaterial);
  m.castShadow = true;
  return m;
}

const cache = new Map<string, THREE.Group>();
/** Waffe für die rechte Hand der Spielfigur (je Waffe und Aufsätzen ein gecachtes Objekt). */
export function heldModel(id: HeldId, mods?: readonly ModId[]): THREE.Group {
  const key = keyOf(id, mods);
  let m = cache.get(key);
  if (!m) { m = new THREE.Group(); m.add(weaponMesh(id, mods)); cache.set(key, m); }
  return m;
}

/**
 * Beidhändiger Anschlag je Langwaffe (Schaft in der rechten Schultertasche, Lauf waagerecht nach vorn, linke Hand am
 * Vorderschaft). Berechnet mit einem Löser auf den Maßen aus `humanBody.ts` (Oberkörper 0,55 eingedreht); Pistole und
 * Granate bleiben einhändig.
 */
export const AIM_POSES: Partial<Record<HeldId, AimPose>> = {
  smg: { armR: [-0.865, 0.248, -1.219], elbowR: -1.868, wrist: [0.475, 0.878, 0.47], armL: [-0.808, 0.354, 0.038], elbowL: -1.132, spine: 0.55 },
  shotgun: { armR: [-0.871, -0.028, -0.978], elbowR: -1.511, wrist: [0.542, 0.674, 0.224], armL: [-1.323, 0.144, -0.028], elbowL: -0.25, spine: 0.55 },
  rifle: { armR: [-0.745, -0.052, -0.892], elbowR: -1.615, wrist: [0.599, 0.528, 0.208], armL: [-1.266, 0.175, 0.041], elbowL: -0.402, spine: 0.55 },
  // gleicher Griff wie das Sturmgewehr (Pistolengriff an gleicher Stelle, Vorderschaft ähnlich weit vorn)
  sniper: { armR: [-0.745, -0.052, -0.892], elbowR: -1.615, wrist: [0.599, 0.528, 0.208], armL: [-1.26, 0.161, 0.117], elbowL: -0.383, spine: 0.55 },
  // Neuere Langwaffen: gleiche Anschläge wie ihre Verwandten (Gewehr bzw. Schrotflinte)
  dmr: { armR: [-0.745, -0.052, -0.892], elbowR: -1.615, wrist: [0.599, 0.528, 0.208], armL: [-1.255, 0.198, -0.099], elbowL: -0.361, spine: 0.55 },
  lmg: { armR: [-0.745, -0.052, -0.892], elbowR: -1.615, wrist: [0.599, 0.528, 0.208], armL: [-1.264, 0.192, -0.052], elbowL: -0.362, spine: 0.55 },
  autoshot: { armR: [-0.871, -0.028, -0.978], elbowR: -1.511, wrist: [0.542, 0.674, 0.224], armL: [-1.316, 0.143, 0.056], elbowL: -0.25, spine: 0.55 },
  rpg: { armR: [-0.745, -0.052, -0.892], elbowR: -1.615, wrist: [0.599, 0.528, 0.208], armL: [-1.322, 0.18, 0.154], elbowL: -0.25, spine: 0.55 },
};
