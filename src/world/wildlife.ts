import * as THREE from 'three';
import { merge, paint } from '../render/vcGeo';
import { ownRandom } from '../ownRandom';
import { carModel } from '../vehicles/carData';
import { farGeometry } from '../vehicles/farGeo';
import { inBonn } from '../bonn/region';
import { CHUNK_SIZE, groundHeight } from './city';
import { SEA_LEVEL, biomeWeights, isCityChunk, terrainHeight } from './terrain';
import { createHuman, randomLook, type Human } from '../npc/human';

export type AnimalKind = 'deer' | 'coyote' | 'gull' | 'hiker';

/** Welche Tierart passt an eine Stelle der Wildnis (null = keine). */
export function animalFor(x: number, z: number, r = Math.random()): AnimalKind | null {
  if (inBonn(x, z)) return null; // Hauptstadt: keine Rehe auf dem Museumsplatz
  const w = biomeWeights(x, z), h = terrainHeight(x, z);
  if (h < SEA_LEVEL + 0.5 && w.sea <= 0.5) return null;
  if (w.sea > 0.5) return h < 4 ? 'gull' : null;
  if (w.hills > 0.5) return 'deer';
  if (w.desert > 0.5) return r < 0.8 ? 'coyote' : null;
  return null;
}

/**
 * Modelle: Alles Starre eines Tiers ist ein Mesh mit Vertexfarben (ein Zeichenaufruf), nur Beine und Flügel bewegen sich
 * einzeln. Die Geometrien sind je Art geteilt (nicht `ownGeometry`, bleiben beim Entfernen erhalten).
 */
const vcMat = new THREE.MeshLambertMaterial({ vertexColors: true });
const geoCache = new Map<string, THREE.BufferGeometry>();
const shared = (key: string, make: () => THREE.BufferGeometry) => { let g = geoCache.get(key); if (!g) { g = make(); geoCache.set(key, g); } return g; };
const part = (g: THREE.Group, geo: THREE.BufferGeometry, x: number, y: number, z: number) => {
  const mesh = new THREE.Mesh(geo, vcMat);
  mesh.position.set(x, y, z);
  g.add(mesh);
  return mesh;
};

/** Modell aus Blender (`scripts/blender/tiere.py`, `Tier-…`): Das Fell bringt Vertexfarben mit, bei den übrigen Teilen ist die Materialnummer die Farbe. */
const blender = (name: string) => shared(name, () => merge(carModel(`Tier-${name}`)!.parts.map((p) => {
  const g = p.g.clone();
  return g.getAttribute('color') ? g.deleteAttribute('uv') : paint(g, p.mat as unknown as number);
})));

export function buildModel(kind: AnimalKind): { group: THREE.Group; wings?: THREE.Mesh[]; legs: THREE.Mesh[]; human?: Human } {
  const g = new THREE.Group(), legs: THREE.Mesh[] = [];
  if (kind === 'hiker') { const human = createHuman(randomLook()); return { group: human.group, legs, human }; }
  if (kind === 'gull') {
    part(g, blender('gull'), 0, 0, 0);
    // Flügel mit Drehpunkt am Rumpf (Geometrie zur Seite verschoben)
    const wings = ['gull-links', 'gull-rechts'].map((n) => part(g, blender(n), 0, 0.05, 0));
    return { group: g, wings, legs };
  }
  const s = kind === 'deer' ? 1 : 0.62, bh = 0.95 * s;
  part(g, blender(kind), 0, 0, 0);
  for (const [lx, lz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) legs.push(part(g, blender(`${kind}-${lz > 0 ? 'vorn' : 'hinten'}`), lx * (kind === 'deer' ? 0.108 : 0.095) * s, bh, lz * 0.4 * s)); // Drehpunkt oben
  return { group: g, legs };
}

/** Ab dieser Entfernung grobe Fassung (`farGeo.ts`): ein Reh hat nah rund 5400 Dreiecke. */
const FAR = 35;
interface Animal { far?: boolean; kind: AnimalKind; group: THREE.Group; shadow: THREE.Mesh; x: number; z: number; y: number; heading: number; speed: number; turnT: number; fleeT: number; phase: number; wings?: THREE.Mesh[]; legs: THREE.Mesh[]; human?: Human; cx?: number; cz?: number; rad?: number; alt?: number }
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

  /** Rumpf, Beine und Flügel gegen die grobe Fassung tauschen und zurück. */
  private detail(a: Animal, far: boolean) {
    if (a.human || !!a.far === far) return;
    a.far = far;
    for (const o of a.group.children) {
      const m = o as THREE.Mesh;
      m.userData.near ??= m.geometry;
      m.geometry = far ? ownRandom(() => farGeometry(m.userData.near as THREE.BufferGeometry, 0, a.kind === 'deer' ? 0.07 : 0.05)) : m.userData.near as THREE.BufferGeometry;
    }
  }
  update(dt: number, px: number, pz: number, threats: Threat[]) {
    for (const a of [...this.animals]) {
      if (Math.hypot(a.x - px, a.z - pz) > 170) { this.kill(a); continue; }
      a.phase += dt;
      this.detail(a, Math.hypot(a.x - px, a.z - pz) > FAR);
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
      if (a.human) { a.human.animate(a.speed, dt); }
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
