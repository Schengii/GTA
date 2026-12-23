import * as THREE from 'three';
import type { WeaponId } from './weapons';
import { weaponShape } from './weaponData';
import type { AimPose } from '../npc/human';

export type HeldId = WeaponId | 'bat';

/** Stahl und Kunststoff glänzen matt; Farbe, Kantenabrieb und Verdeckung stehen je Punkt im Modell. */
export const weaponMaterial = new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0x4a4e54, shininess: 38 });

/** Gemeinsame Geometrie je Waffe aus Blender (ein Zeichenaufruf); nie freigeben, sie wird geteilt. Hand-Lage: Ursprung = Hand, Mündung nach -y, +z zeigt nach oben. */
export const weaponGeometry = (id: HeldId): THREE.BufferGeometry => weaponShape(id);

/** Neues Mesh mit geteilter Geometrie, z. B. für Polizisten oder den Arm aus dem Autofenster. */
export function weaponMesh(id: HeldId): THREE.Mesh {
  const m = new THREE.Mesh(weaponGeometry(id), weaponMaterial);
  m.castShadow = true;
  return m;
}

const cache = new Map<HeldId, THREE.Group>();
/** Waffe für die rechte Hand der Spielfigur (je Waffe ein gecachtes Objekt). */
export function heldModel(id: HeldId): THREE.Group {
  let m = cache.get(id);
  if (!m) { m = new THREE.Group(); m.add(weaponMesh(id)); cache.set(id, m); }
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
