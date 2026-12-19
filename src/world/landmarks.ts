/**
 * Fernsehturm, Riesenrad und Leuchtturm (nachgeladen). Sie sind weit über die Nebelgrenze hinaus zu sehen: Ab `REACH` werden
 * sie näher an die Kamera geholt und im selben Verhältnis verkleinert (gleiches Bild, aber innerhalb der Fernebene); den
 * Dunst rechnet das eigene Material nach dem wahren Abstand.
 */
import * as THREE from 'three';
import { merge, rod, vbox, vcyl, type Geo } from '../render/vcGeo';
import type { Collider } from './city';
import { FERRIS, LIGHTHOUSE, TV_TOWER } from './landmarkSpots';

const GONDOLAS = 16;
const CONCRETE = 0xb9b6ae, DARK = 0x3a3f46, WHITE = 0xe9e7e0, RED = 0xb8281e, STEEL = 0x9aa2aa;
const GONDOLA_COLORS = [0xc8402f, 0xe0a52a, 0x2f7fb8, 0x3c9a5f];

interface Part { root: THREE.Group; x: number; y: number; z: number; haze: { value: number } }
export interface LandmarkSky { night: number; rain: number; fog: THREE.Color; power: number; /** Faktor der Fernebene je Grafikstufe */ view: number }

/** Dunst nach wahrem Abstand: auch fern bleibt die Silhouette erkennbar, bei Regen verschwindet sie. */
export const hazeAt = (dist: number, rain: number) => THREE.MathUtils.lerp(0.6 * THREE.MathUtils.smoothstep(dist, 80, 1100), THREE.MathUtils.smoothstep(dist, 40, 420), rain);
/** Verkleinerung, damit das Bauwerk innerhalb von `reach` liegt. */
export const pullIn = (dist: number, reach: number) => (dist > reach ? reach / dist : 1);

function towerGeo(): Geo {
  const p: Geo[] = [];
  p.push(vcyl(5.2, 6.2, 0.5, 0, 0, 0, 0x8e8a80, 20), vcyl(3.2, 4.2, 14, 0, 0.5, 0, CONCRETE, 20), vcyl(1.9, 3.2, 122, 0, 14.5, 0, CONCRETE, 16));
  for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; p.push(rod(Math.cos(a) * 5.4, 0.4, Math.sin(a) * 5.4, Math.cos(a) * 3.1, 15, Math.sin(a) * 3.1, 0.45, 0xa5a29a, 6)); } // Strebpfeiler
  p.push(vbox(2.6, 2.6, 0.5, 0, 1.8, 4.1, DARK)); // Eingang
  p.push(vcyl(8.6, 2.6, 7, 0, 134, 0, STEEL, 24), vcyl(9.2, 9.2, 1, 0, 141, 0, WHITE, 24), vcyl(9.2, 9.2, 1, 0, 146, 0, WHITE, 24), vcyl(4, 8.8, 5, 0, 147, 0, STEEL, 24));
  p.push(vcyl(2.2, 3.2, 8, 0, 152, 0, CONCRETE, 14));
  for (let k = 0; k < 9; k++) { const y = 160 + k * 6, r = 1.25 - k * 0.12; p.push(vcyl(r - 0.1, r, 6, 0, y, 0, k % 2 ? WHITE : RED, 8)); }
  return merge(p);
}

function ferrisStand(): Geo {
  const { hub } = FERRIS, p: Geo[] = [vbox(22, 0.5, 9, 0, 0.1, 0, 0x8a7a62)];
  for (const s of [-1, 1]) {
    for (const x of [-9, 9]) p.push(rod(x, 0.2, s * 3.4, 0, hub, s * 1.7, 0.36, WHITE, 8));
    p.push(rod(-5, hub * 0.45, s * 2.6, 5, hub * 0.45, s * 2.6, 0.2, WHITE, 6));
  }
  p.push(rod(0, hub, -2.2, 0, hub, 2.2, 0.8, RED, 12));
  p.push(vbox(3, 2.5, 2.2, 8.6, 1.6, 5.9, 0xd9c9a0), vbox(3.5, 0.25, 2.8, 8.6, 2.95, 5.9, RED), vbox(1.7, 0.9, 0.06, 8.6, 1.9, 7.02, DARK)); // Kasse
  for (const x of [-6, -2, 2]) p.push(vbox(0.08, 1, 0.08, x, 0.85, 4.4, STEEL)); // Zugang mit Geländer
  p.push(vbox(8.2, 0.08, 0.08, -2, 1.35, 4.4, STEEL));
  return merge(p);
}

function ferrisWheel(): Geo {
  const { radius: R } = FERRIS, p: Geo[] = [], n = 32;
  for (const z of [-1.35, 1.35]) {
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2, b = ((k + 1) / n) * Math.PI * 2;
      p.push(rod(Math.cos(a) * R, Math.sin(a) * R, z, Math.cos(b) * R, Math.sin(b) * R, z, 0.16, WHITE, 4));
      if (k % 2 === 0) p.push(rod(0, 0, z, Math.cos(a) * R, Math.sin(a) * R, z, 0.07, STEEL, 4));
    }
  }
  for (let k = 0; k < GONDOLAS; k++) { const a = (k / GONDOLAS) * Math.PI * 2; p.push(rod(Math.cos(a) * R, Math.sin(a) * R, -1.35, Math.cos(a) * R, Math.sin(a) * R, 1.35, 0.1, STEEL, 4)); }
  return merge(p);
}

const gondolaGeo = (): Geo => merge([
  rod(0, 0, 0, 0, -0.7, 0, 0.06, STEEL, 4), vbox(1.9, 0.18, 1.7, 0, -0.75, 0, 0xffffff), vbox(1.7, 0.85, 1.5, 0, -2.15, 0, 0xffffff),
  ...[[-0.8, -0.7], [0.8, -0.7], [-0.8, 0.7], [0.8, 0.7]].map(([x, z]) => vbox(0.08, 1, 0.08, x, -1.25, z, 0xdddddd)),
]);

function ferrisBulbs(): Geo {
  const p: Geo[] = [], R = FERRIS.radius;
  for (let k = 0; k < 64; k++) { const a = (k / 64) * Math.PI * 2, c = [0xffd9a0, 0xff6a8a, 0x7ac8ff][k % 3]; p.push(vbox(0.3, 0.3, 3.2, Math.cos(a) * (R + 0.1), Math.sin(a) * (R + 0.1), 0, c, 0)); }
  for (let k = 0; k < 16; k++) for (let q = 1; q < 5; q++) { const a = (k / 16) * Math.PI * 2, r = (q / 5) * R; p.push(vbox(0.2, 0.2, 2.9, Math.cos(a) * r, Math.sin(a) * r, 0, 0xffd9a0)); }
  return merge(p);
}

function lighthouseGeo(): Geo {
  const { rock, deck, light } = LIGHTHOUSE, p: Geo[] = [], bands = 5, h = light - deck - 2.4;
  p.push(vcyl(rock * 0.72, rock, 5, 0, deck - 5, 0, 0x6f6a62, 9));
  for (let k = 0; k < 9; k++) { const a = k * 0.7, r = rock * 0.86; p.push(vbox(2.2, 1.6, 1.8, Math.cos(a) * r, -1.2, Math.sin(a) * r, k % 2 ? 0x7c766c : 0x5f5b54, a)); } // Wellenbrecher
  for (let k = 0; k < bands; k++) { const r0 = 2.7 - k * 0.24; p.push(vcyl(r0 - 0.24, r0, h / bands, 0, deck + (k * h) / bands, 0, k % 2 ? RED : WHITE, 18)); }
  p.push(vcyl(2.3, 2.1, 0.35, 0, light - 2.4, 0, DARK, 18), vcyl(1.5, 1.5, 0.3, 0, light + 1.1, 0, DARK, 12), vcyl(0.1, 1.6, 1.3, 0, light + 1.4, 0, RED, 12));
  for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2; p.push(vbox(0.07, 1, 0.07, Math.cos(a) * 2.15, light - 1.55, Math.sin(a) * 2.15, WHITE)); if (k % 2) p.push(vbox(0.1, 3.2, 0.1, Math.cos(a) * 1.4, light - 0.5, Math.sin(a) * 1.4, DARK)); }
  p.push(vbox(1.2, 2.2, 0.3, 0, deck + 1.1, 2.6, 0x3f5a6a));
  for (const y of [8, 15]) p.push(vbox(0.6, 1, 0.3, 0, deck + y, 2.62 - y * 0.055, DARK));
  return merge(p);
}

/** Lichtstrahl des Leuchtturms: zwei gegenüberliegende Kegel, nach außen auslaufend. */
function beamGeo() {
  const len = 130, cones = [0, Math.PI].map((ry) => {
    const g = new THREE.ConeGeometry(9, len, 14, 6, true).toNonIndexed(); g.deleteAttribute('uv'); g.translate(0, -len / 2, 0); g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position, col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) { const k = (1 - pos.getZ(i) / len) ** 2; col.set([k, k, k], i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g.rotateY(ry) as Geo;
  });
  return merge(cones);
}

export class Landmarks {
  private parts: Part[] = [];
  private fogColor = { value: new THREE.Color() };
  private wheel = new THREE.Group();
  private gondolas: THREE.InstancedMesh;
  private glass: THREE.MeshBasicMaterial;
  private bulbs: THREE.MeshBasicMaterial;
  private beacons: THREE.MeshBasicMaterial;
  private lamp: THREE.MeshBasicMaterial;
  private beam: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private turn = 0;
  private clock = 0;

  constructor(scene: THREE.Scene, colliders: Collider[]) {
    const part = (x: number, y: number, z: number) => { const p: Part = { root: new THREE.Group(), x, y, z, haze: { value: 0 } }; scene.add(p.root); this.parts.push(p); return p; };
    const tower = part(TV_TOWER.x, 0.25, TV_TOWER.z), ferris = part(FERRIS.x, FERRIS.ground, FERRIS.z), house = part(LIGHTHOUSE.x, 0, LIGHTHOUSE.z);
    const solid = (p: Part) => this.hazy(new THREE.MeshLambertMaterial({ vertexColors: true, fog: false }), p);
    const glow = (p: Part, color: number, vertexColors = false) => this.hazy(new THREE.MeshBasicMaterial({ color, vertexColors, fog: false }), p);

    tower.root.add(new THREE.Mesh(towerGeo(), solid(tower)));
    this.glass = glow(tower, 0xffffff);
    tower.root.add(new THREE.Mesh(vcyl(9, 9, 4, 0, 142, 0, 0xffffff, 24), this.glass));
    this.beacons = glow(tower, 0xff2a1a);
    tower.root.add(new THREE.Mesh(merge([vbox(1.3, 1.3, 1.3, 0, TV_TOWER.height, 0, 0xffffff), ...[0, 1, 2, 3].map((k) => vbox(0.9, 0.9, 0.9, Math.cos(k * 1.5708) * 9.3, 147.4, Math.sin(k * 1.5708) * 9.3, 0xffffff))]), this.beacons));

    const fm = solid(ferris);
    ferris.root.add(new THREE.Mesh(ferrisStand(), fm));
    this.wheel.position.y = FERRIS.hub;
    this.bulbs = glow(ferris, 0xffffff, true);
    this.wheel.add(new THREE.Mesh(ferrisWheel(), fm), new THREE.Mesh(ferrisBulbs(), this.bulbs));
    this.gondolas = new THREE.InstancedMesh(gondolaGeo(), fm, GONDOLAS);
    const c = new THREE.Color();
    for (let k = 0; k < GONDOLAS; k++) this.gondolas.setColorAt(k, c.setHex(GONDOLA_COLORS[k % GONDOLA_COLORS.length]));
    ferris.root.add(this.wheel, this.gondolas);

    house.root.add(new THREE.Mesh(lighthouseGeo(), solid(house)));
    this.lamp = glow(house, 0xffffff);
    house.root.add(new THREE.Mesh(vcyl(1.1, 1.1, 2.6, 0, LIGHTHOUSE.light - 1.6, 0, 0xffffff, 12), this.lamp));
    this.beam = new THREE.Mesh(beamGeo(), new THREE.MeshBasicMaterial({ color: 0xffedc0, vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    this.beam.position.y = LIGHTHOUSE.light - 0.3;
    house.root.add(this.beam);
    for (const x of [-9, 9]) for (const s of [-1, 1]) colliders.push({ x: FERRIS.x + x, z: FERRIS.z + s * 3.4, r: 0.6, h: 8, y: FERRIS.ground });
    colliders.push({ x: FERRIS.x + 8.6, z: FERRIS.z + 5.9, r: 1.5, h: 3, y: FERRIS.ground }, { x: LIGHTHOUSE.x, z: LIGHTHOUSE.z, r: LIGHTHOUSE.rock, h: 30, y: -4 });
    this.placeGondolas();
  }

  private hazy<M extends THREE.Material>(mat: M, p: Part): M {
    mat.onBeforeCompile = (s) => {
      s.uniforms.uHaze = p.haze; s.uniforms.uHazeColor = this.fogColor;
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uHaze;\nuniform vec3 uHazeColor;')
        .replace('#include <fog_fragment>', 'gl_FragColor.rgb = mix(gl_FragColor.rgb, uHazeColor, uHaze);');
    };
    mat.customProgramCacheKey = () => 'gta-landmark';
    return mat;
  }

  private placeGondolas() {
    const m = new THREE.Matrix4();
    for (let k = 0; k < GONDOLAS; k++) {
      const a = (k / GONDOLAS) * Math.PI * 2 + this.turn;
      this.gondolas.setMatrixAt(k, m.makeTranslation(Math.cos(a) * FERRIS.radius, FERRIS.hub + Math.sin(a) * FERRIS.radius, 0)); // hängen immer senkrecht
    }
    this.gondolas.instanceMatrix.needsUpdate = true;
  }

  /** Je Bild unmittelbar vor dem Zeichnen, mit der endgültigen Kameralage. */
  update(dt: number, cam: THREE.Vector3, sky: LandmarkSky, visible: boolean) {
    const reach = 330 * sky.view, dists: number[] = [];
    this.fogColor.value.copy(sky.fog);
    this.parts.forEach((p, i) => {
      const dx = p.x - cam.x, dy = p.y - cam.y, dz = p.z - cam.z, dist = dists[i] = Math.hypot(dx, dz);
      p.haze.value = hazeAt(dist, sky.rain);
      p.root.visible = visible && p.haze.value < 0.985;
      const k = pullIn(dist, reach);
      p.root.position.set(cam.x + dx * k, cam.y + dy * k, cam.z + dz * k);
      p.root.scale.setScalar(k);
    });
    if (!visible) return;
    this.clock += dt;
    const on = sky.night * sky.power, blink = this.clock % 2 < 1;
    this.glass.color.setRGB(0.16 + 1.25 * on, 0.24 + 0.9 * on, 0.32 + 0.45 * on);
    this.beacons.color.setRGB(blink ? 0.5 + 2 * sky.night : 0.25, 0.03, 0.02);
    this.bulbs.color.setScalar(0.35 + (1.1 + 0.4 * Math.sin(this.clock * 2)) * on);
    this.lamp.color.setRGB(0.5 + 2 * sky.night, 0.5 + 1.7 * sky.night, 0.45 + 1.1 * sky.night);
    this.beam.visible = sky.night > 0.15;
    this.beam.material.opacity = 0.2 * sky.night * (1 + 0.6 * sky.rain);
    this.beam.rotation.y = this.clock * 0.7;
    if (dists[1] < 1400 && sky.power > 0) { this.turn += dt * 0.05; this.wheel.rotation.z = this.turn; this.placeGondolas(); }
  }
}
