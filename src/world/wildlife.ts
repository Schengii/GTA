import * as THREE from 'three';
import { ownGeometry } from '../render/autoDispose';
import { CHUNK_SIZE, groundHeight } from './city';
import { SEA_LEVEL, biomeWeights, isCityChunk, terrainHeight } from './terrain';
import { createHuman, randomLook, type Human } from '../npc/human';

export type AnimalKind = 'deer' | 'coyote' | 'gull' | 'hiker';

/** Welche Tierart passt an eine Stelle der Wildnis (null = keine). */
export function animalFor(x: number, z: number, r = Math.random()): AnimalKind | null {
  const w = biomeWeights(x, z), h = terrainHeight(x, z);
  if (h < SEA_LEVEL + 0.5 && w.sea <= 0.5) return null;
  if (w.sea > 0.5) return h < 4 ? 'gull' : null;
  if (w.hills > 0.5) return 'deer';
  if (w.desert > 0.5) return r < 0.8 ? 'coyote' : null;
  return null;
}

const mat = new Map<number, THREE.MeshLambertMaterial>();
const box = (g: THREE.Group, w: number, h: number, d: number, x: number, y: number, z: number, color: number) => {
  let m = mat.get(color);
  if (!m) { m = new THREE.MeshLambertMaterial({ color }); mat.set(color, m); }
  const mesh = ownGeometry(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m));
  mesh.position.set(x, y, z);
  g.add(mesh);
  return mesh;
};

function buildModel(kind: AnimalKind): { group: THREE.Group; wings?: THREE.Mesh[]; legs: THREE.Mesh[]; human?: Human } {
  const g = new THREE.Group(), legs: THREE.Mesh[] = [];
  if (kind === 'hiker') { const human = createHuman(randomLook()); return { group: human.group, legs, human }; }
  if (kind === 'gull') {
    box(g, 0.22, 0.2, 0.55, 0, 0, 0, 0xf2f2ee); box(g, 0.12, 0.12, 0.15, 0, 0.08, 0.3, 0xf2f2ee); box(g, 0.05, 0.04, 0.12, 0, 0.07, 0.42, 0xe8a020);
    const wings = [-1, 1].map((sg) => { const w = box(g, 0.8, 0.04, 0.3, sg * 0.4, 0.05, 0, 0xe4e4e0); w.geometry.translate(sg * 0.4, 0, 0); w.position.x = 0; return w; });
    return { group: g, wings, legs };
  }
  const deer = kind === 'deer', body = deer ? 0x9a6a3c : 0xb59c72, s = deer ? 1 : 0.62;
  const bh = 0.95 * s;
  box(g, 0.5 * s, 0.5 * s, 1.15 * s, 0, bh, 0, body);
  box(g, 0.2 * s, 0.55 * s, 0.22 * s, 0, bh + 0.35 * s, 0.55 * s, body); // Hals
  box(g, 0.24 * s, 0.24 * s, deer ? 0.4 * s : 0.5 * s, 0, bh + 0.62 * s, 0.75 * s, deer ? 0x8a5a30 : 0xa08a60); // Kopf
  box(g, 0.08, 0.14, 0.08, 0.1 * s, bh + 0.82 * s, 0.62 * s, 0x3a2a1a); box(g, 0.08, 0.14, 0.08, -0.1 * s, bh + 0.82 * s, 0.62 * s, 0x3a2a1a); // Ohren
  if (deer) for (const sg of [-1, 1]) { box(g, 0.05, 0.4, 0.05, sg * 0.1, bh + 1.1, 0.6, 0xd8c8a0); box(g, 0.05, 0.05, 0.3, sg * 0.1, bh + 1.35, 0.52, 0xd8c8a0); }
  box(g, 0.1 * s, 0.1 * s, 0.4 * s, 0, bh + 0.1 * s, -0.7 * s, deer ? 0xf0e8d8 : 0x8a7a58); // Schwanz
  for (const [lx, lz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
    const leg = box(g, 0.1 * s, bh, 0.1 * s, lx * 0.17 * s, bh / 2, lz * 0.4 * s, deer ? 0x6a4a2a : 0x8a7a58);
    leg.geometry.translate(0, -bh / 2, 0); leg.position.y = bh; // Drehpunkt oben
    legs.push(leg);
  }
  return { group: g, legs };
}

interface Animal { kind: AnimalKind; group: THREE.Group; shadow: THREE.Mesh; x: number; z: number; y: number; heading: number; speed: number; turnT: number; fleeT: number; phase: number; wings?: THREE.Mesh[]; legs: THREE.Mesh[]; human?: Human; cx?: number; cz?: number; rad?: number; alt?: number }
const shadowGeo = new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2);
const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
export interface Threat { x: number; z: number; speed: number }

/** Wildtiere in der Wildnis: Rehe (Hügel), Kojoten (Wüste), Möwen (Strand). Fliehen vor Spieler und schnellen Fahrzeugen. */
export class Wildlife {
  private animals: Animal[] = [];
  private spawnT = 0;
  constructor(private scene: THREE.Scene, private max = 9) {}
  get count() { return this.animals.length; }
  get list() { return this.animals; }

  private kill(a: Animal) { this.scene.remove(a.group, a.shadow); this.animals.splice(this.animals.indexOf(a), 1); }

  /** Schattenfleck auf dem Boden unter dem Tier (bei Möwen kleiner und blasser mit der Flughöhe). */
  private placeShadow(a: Animal) {
    const gy = groundHeight(a.x, a.z, a.y + 3) + 0.05, up = Math.max(0, a.group.position.y - gy);
    const s = a.kind === 'gull' ? 0.45 / (1 + up * 0.08) : a.kind === 'deer' ? 0.95 : a.kind === 'hiker' ? 0.5 : 0.6;
    a.shadow.position.set(a.x, gy, a.z);
    a.shadow.scale.set(s * (a.kind === 'gull' ? 1 : 0.8), 1, s * (a.kind === 'gull' ? 1 : 1.5));
    a.shadow.rotation.y = a.group.rotation.y;
  }

  private spawn(px: number, pz: number) {
    for (let t = 0; t < 8; t++) {
      const ang = Math.random() * Math.PI * 2, dist = 50 + Math.random() * 90;
      const x = px + Math.cos(ang) * dist, z = pz + Math.sin(ang) * dist;
      if (isCityChunk(Math.floor(x / CHUNK_SIZE), Math.floor(z / CHUNK_SIZE))) continue;
      let kind = animalFor(x, z);
      if (!kind) continue;
      if ((kind === 'deer' || kind === 'coyote') && Math.random() < 0.22) kind = 'hiker'; // Wanderer in Hügeln und Wüste
      const m = buildModel(kind);
      const a: Animal = { kind, group: m.group, shadow: new THREE.Mesh(shadowGeo, shadowMat), x, z, y: 0, heading: Math.random() * Math.PI * 2, speed: 0, turnT: 0, fleeT: 0, phase: Math.random() * 6, wings: m.wings, legs: m.legs, human: m.human };
      if (kind === 'gull') { a.cx = x; a.cz = z; a.rad = 10 + Math.random() * 25; a.alt = 9 + Math.random() * 9; a.speed = 7; }
      a.y = kind === 'gull' ? a.alt! : groundHeight(x, z, 200);
      this.scene.add(m.group, a.shadow);
      this.placeShadow(a);
      this.animals.push(a);
      return;
    }
  }

  update(dt: number, px: number, pz: number, threats: Threat[]) {
    for (const a of [...this.animals]) {
      if (Math.hypot(a.x - px, a.z - pz) > 170) { this.kill(a); continue; }
      a.phase += dt;
      if (a.kind === 'gull') { this.flyGull(a, dt); this.placeShadow(a); continue; }
      let fx = 0, fz = 0;
      for (const t of threats) {
        const d = Math.hypot(a.x - t.x, a.z - t.z), reach = t.speed > 4 ? 28 : 14;
        if (d < reach) { fx += (a.x - t.x) / (d + 0.1); fz += (a.z - t.z) / (d + 0.1); if (t.speed > 8 && d < 1.9 && a.kind !== 'hiker') { this.kill(a); fx = 0; break; } }
      }
      if (!this.animals.includes(a)) continue;
      if (fx || fz) { a.fleeT = 2.5; a.heading = Math.atan2(fx, fz); }
      if (a.fleeT > 0) { a.fleeT -= dt; a.speed = a.kind === 'deer' ? 11 : a.kind === 'hiker' ? 4.5 : 9; }
      else {
        a.turnT -= dt;
        if (a.turnT <= 0) { a.turnT = 3 + Math.random() * 4; if (Math.random() < (a.kind === 'hiker' ? 0.2 : 0.5)) a.speed = 0; else { a.speed = a.kind === 'hiker' ? 1.5 : 1.3; a.heading += (Math.random() - 0.5) * 2.5; } }
      }
      const nx = a.x + Math.sin(a.heading) * a.speed * dt, nz = a.z + Math.cos(a.heading) * a.speed * dt;
      if (terrainHeight(nx, nz) < SEA_LEVEL + 0.4 || isCityChunk(Math.floor(nx / CHUNK_SIZE), Math.floor(nz / CHUNK_SIZE))) { a.heading += Math.PI * 0.75; a.fleeT = 0; }
      else { a.x = nx; a.z = nz; }
      a.y += (groundHeight(a.x, a.z, a.y + 2) - a.y) * Math.min(1, dt * 12);
      a.group.position.set(a.x, a.y, a.z);
      a.group.rotation.y = a.heading;
      const sw = Math.sin(a.phase * (a.speed > 5 ? 14 : 6)) * Math.min(0.9, a.speed * 0.18);
      a.legs.forEach((l, i) => { l.rotation.x = (i % 3 === 0 ? 1 : -1) * sw; });
      if (a.human) { a.human.setFar(Math.hypot(a.x - px, a.z - pz) > 40); a.human.animate(a.speed, dt); }
      this.placeShadow(a);
    }
    this.spawnT -= dt;
    if (this.spawnT <= 0 && this.animals.length < this.max && !isCityChunk(Math.floor(px / CHUNK_SIZE), Math.floor(pz / CHUNK_SIZE))) { this.spawn(px, pz); this.spawnT = 1.2; }
  }

  private flyGull(a: Animal, dt: number) {
    const w = a.speed / a.rad!; // Kreisbahn um (cx, cz)
    a.heading += w * dt;
    a.x = a.cx! + Math.cos(a.heading) * a.rad!;
    a.z = a.cz! + Math.sin(a.heading) * a.rad!;
    a.group.position.set(a.x, a.y + Math.sin(a.phase * 0.7) * 0.8, a.z);
    a.group.rotation.set(0, -a.heading, 0);
    a.group.rotation.y = Math.atan2(-Math.sin(a.heading), Math.cos(a.heading)) + 0; // Flugrichtung tangential
    a.group.rotation.z = -0.25;
    const f = Math.sin(a.phase * 9) * 0.6;
    if (a.wings) { a.wings[0].rotation.z = f; a.wings[1].rotation.z = -f; }
  }
}
