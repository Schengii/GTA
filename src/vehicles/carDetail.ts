/**
 * Fahrer und Kennzeichen aller Wagen nahe der Kamera: je ein InstancedMesh für die ganze Stadt (zwei Zeichenaufrufe),
 * nachgeladen. Der Fahrer ist eine einfache Sitzfigur, deren Farben je Instanz kommen; das Kennzeichen setzt der Shader
 * aus acht Zeichen eines kleinen Schriftatlas zusammen. Die Auswahl (`occupants`, `plateText`) ist rein und getestet.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { LOOKS } from '../npc/driverLook';

/** Ausschnitt von `Vehicle`, den die Darstellung braucht. */
export interface DetailCar {
  tag: number; aiControlled: boolean; wrecked: boolean; anchored: boolean; crewOut: number;
  seat: { x: number; y: number; z: number; s: number } | null;
  plates: readonly { y: number; z: number; rear: boolean }[];
  x: number; z: number; steer: number;
  spec: { name: string; style?: string; kind?: string; hiddenBeacon?: boolean };
  group: THREE.Object3D;
}
export interface Look { shirt: number; skin: number; hair: number }

export const DRIVER_REACH = 60, PLATE_REACH = 34;
const MAX_PEOPLE = 48, MAX_PLATES = 48;
const SHIRTS = [0x3a5a8a, 0x8a2f2f, 0xd8d4c8, 0x2f6a4a, 0x2b2d33, 0xb58a3a, 0x6a4a7a, 0x5a6670, 0xc9763a, 0x1f3a55];
const SKINS = [0xf0c8a0, 0xe0b48c, 0xc68e62, 0x8d5a38, 0x5c3a26], HAIRS = [0x2a1c12, 0x0f0d0c, 0x6a4526, 0xb88a4a, 0x8a8a88, 0x7a2f1a];
const pick = (a: readonly number[], h: number) => a[Math.floor(h) % a.length];

/** Berufskleidung am Steuer (wie `driverLookFor`, wenn die Person aussteigt), sonst null. */
function workLook({ name, style, kind }: DetailCar['spec']): { shirt: number; hair: number } | null {
  if (style === 'police') return { shirt: LOOKS.police.shirt, hair: LOOKS.police.hair };
  if (style === 'fire') return { shirt: LOOKS.fire.shirt, hair: 0x2a1c12 };
  if (style === 'ambulance') return { shirt: LOOKS.ambulance.shirt, hair: 0x2a1c12 };
  if (style === 'garbage' || name === 'Baustellenwagen') return { shirt: LOOKS.works.shirt, hair: 0x2a1c12 };
  if (name === 'Abschleppwagen') return { shirt: LOOKS.tow.shirt, hair: 0x2a1c12 };
  if (/transporter$/.test(name)) return { shirt: LOOKS.guard.shirt, hair: 0x0f0d0c };
  if (style === 'armored' || name.startsWith('Militär')) return { shirt: LOOKS.army.shirt, hair: LOOKS.army.hair };
  return kind === 'bus' ? { shirt: 0x9fb8d8, hair: 0x2a1c12 } : null;
}

/** Wer sitzt im Wagen? Geparkte, leere und ausgebrannte Wagen niemand, Einsatzwagen am Ort auch nicht (die Besatzung ist draußen). */
export function occupants(c: DetailCar, driving: DetailCar | null, me: Look): (Look & { side: 1 | -1 })[] {
  if (!c.seat || c.wrecked) return [];
  if (c === driving) return [{ ...me, side: 1 }];
  if (!c.aiControlled || c.anchored) return [];
  const st = c.spec.style, t = c.tag;
  const work = workLook(c.spec);
  if (work && (st === 'police' || st === 'fire' || st === 'ambulance')) return [{ ...work, skin: pick(SKINS, t), side: 1 as const }, { ...work, skin: pick(SKINS, t / 5), side: -1 as const }].slice(0, Math.max(0, 2 - c.crewOut));
  const own = work ?? (c.spec.name === 'Taxi' ? { shirt: LOOKS.taxi.shirt, hair: LOOKS.taxi.hair } : null);
  const out: (Look & { side: 1 | -1 })[] = [{ shirt: own?.shirt ?? pick(SHIRTS, t), skin: pick(SKINS, t / 7), hair: own?.hair ?? pick(HAIRS, t / 11), side: 1 }];
  if (!own && t % 10 < 3) out.push({ shirt: pick(SHIRTS, t / 13), skin: pick(SKINS, t / 17), hair: pick(HAIRS, t / 19), side: -1 });
  return out;
}

/** Zeichen des Atlas; Stelle 0 ist leer. */
export const GLYPHS = ' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-';
/** Acht Zeichen: Ortskürzel, Strich, zwei Buchstaben, drei bis vier Ziffern (Behörden ohne Buchstaben). */
export function plateText(tag: number, style?: string): string {
  const L = 'ABCDEFGHJKLMNPRSTUVWXYZ', n = L.length, d = String(100 + (tag * 7919) % 900);
  if (style === 'police' || style === 'fire' || style === 'ambulance') return `S-${1 + tag % 9} ${d} `.slice(0, 8).padEnd(8);
  return `S-${L[tag % n]}${L[Math.floor(tag / n) % n]} ${d}`.slice(0, 8);
}

/** Sitzfigur, Ursprung an der Hüfte, Blick nach +z; `aPart`: 0 Oberteil, 1 Haut, 2 Haar, 3 Hose. Das Lenkrad liegt links vor ihr (bei +x sitzt der Fahrer mittig davor). */
function sitterGeometry() {
  const part = (g: THREE.BufferGeometry, p: number) => {
    const n = g.index ? g.toNonIndexed() : g; if (n !== g) g.dispose();
    n.deleteAttribute('uv');
    n.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(n.attributes.position.count).fill(p), 1));
    return n;
  };
  const limb = (a: [number, number, number], b: [number, number, number], r: number, p: number) => {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = d.length();
    return part(new THREE.CylinderGeometry(r * 0.85, r, len, 6, 1, true).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), p);
  };
  const torso = new THREE.LatheGeometry([[0.12, 0], [0.145, 0.1], [0.165, 0.3], [0.15, 0.43], [0.06, 0.5]].map(([x, y]) => new THREE.Vector2(x, y)), 8).scale(1.22, 1, 0.8).rotateX(-0.16);
  const z = -0.08;
  const parts = [
    part(torso, 0),
    part(new THREE.CylinderGeometry(0.05, 0.055, 0.12, 6, 1, true).translate(0, 0.53, z), 1),
    part(new THREE.SphereGeometry(0.105, 9, 7).scale(0.88, 1.18, 1).translate(0, 0.67, z + 0.015), 1),
    part(new THREE.SphereGeometry(0.115, 9, 5, 0, Math.PI * 2, 0, Math.PI * 0.52).rotateX(-0.42).scale(0.92, 1.18, 1.02).translate(0, 0.678, z - 0.002), 2),
  ];
  for (const s of [-1, 1]) {
    parts.push(limb([s * 0.2, 0.4, z + 0.01], [s * 0.23, 0.2, 0.14], 0.05, 0), limb([s * 0.23, 0.2, 0.14], [s * 0.14, 0.33, 0.4], 0.042, 0));
    parts.push(part(new THREE.SphereGeometry(0.045, 6, 4).translate(s * 0.14, 0.34, 0.42), 1));
    parts.push(limb([s * 0.1, 0.02, 0], [s * 0.12, 0.08, 0.4], 0.078, 3));
  }
  const g = mergeGeometries(parts)!;
  parts.forEach((q) => q.dispose());
  return g;
}

function glyphTexture(): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const n = GLYPHS.length, c = document.createElement('canvas');
  c.width = n * 24; c.height = 40;
  const x = c.getContext('2d')!;
  x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height);
  x.fillStyle = '#fff'; x.font = 'bold 37px "Arial Narrow", Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  for (let i = 1; i < n; i++) x.fillText(GLYPHS[i], i * 24 + 12, 22, 22);
  const t = new THREE.CanvasTexture(c);
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4;
  return t;
}

export class CarDetail {
  private people: THREE.InstancedMesh;
  private plates: THREE.InstancedMesh;
  private hair: THREE.InstancedBufferAttribute; private skin: THREE.InstancedBufferAttribute;
  private chars: THREE.InstancedBufferAttribute; private chars2: THREE.InstancedBufferAttribute;
  private texts = new WeakMap<DetailCar, number[]>();
  private m = new THREE.Matrix4(); private l = new THREE.Matrix4(); private c = new THREE.Color();
  private q = new THREE.Quaternion(); private e = new THREE.Euler(); private p = new THREE.Vector3(); private s = new THREE.Vector3();

  constructor(scene: THREE.Object3D) {
    const g = sitterGeometry(), mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    g.setAttribute('aHair', this.hair = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PEOPLE * 3), 3));
    g.setAttribute('aSkin', this.skin = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PEOPLE * 3), 3));
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aPart; attribute vec3 aHair, aSkin;')
        .replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb = aPart < 0.5 ? vColor.rgb : aPart < 1.5 ? aSkin : aPart < 2.5 ? aHair : vec3(0.02, 0.024, 0.035);');
    };
    mat.customProgramCacheKey = () => 'gta-carpeople';
    this.people = new THREE.InstancedMesh(g, mat, MAX_PEOPLE);
    const pg = new THREE.PlaneGeometry(0.5, 0.105), tex = glyphTexture();
    pg.setAttribute('aCharA', this.chars = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PLATES * 4), 4));
    pg.setAttribute('aCharB', this.chars2 = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PLATES * 4), 4));
    const pm = new THREE.MeshLambertMaterial({ color: 0xf1f1ea, map: tex });
    pm.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aCharA, aCharB; varying vec4 vCharA, vCharB; varying vec2 vPl;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCharA = aCharA; vCharB = aCharB; vPl = uv;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vCharA, vCharB; varying vec2 vPl;')
        .replace('#include <map_fragment>', `
          float px = (vPl.x - 0.1) / 0.88 * 8.0, ci = floor(px);
          vec2 gd = vec2(dFdx(vPl.x), dFdy(vPl.x)) / 0.88 * 8.0 / ${GLYPHS.length.toFixed(1)}, ge = vec2(dFdx(vPl.y), dFdy(vPl.y)) * 1.25;
          if (px > 0.0 && px < 8.0) {
            float ch = ci < 4.0 ? vCharA[int(ci)] : vCharB[int(ci) - 4];
            float ink = textureGrad(map, vec2((ch + fract(px)) / ${GLYPHS.length.toFixed(1)}, clamp((vPl.y - 0.1) * 1.25, 0.0, 1.0)), vec2(gd.x, ge.x), vec2(gd.y, ge.y)).r;
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.015), ink);
          }
          if (vPl.x < 0.085) diffuseColor.rgb = vec3(0.01, 0.06, 0.35); // blaues Feld
          vec2 rim = min(vPl, 1.0 - vPl) * vec2(0.5, 0.105);
          if (min(rim.x, rim.y) < 0.004) diffuseColor.rgb = vec3(0.03);`);
    };
    pm.customProgramCacheKey = () => 'gta-plates';
    this.plates = new THREE.InstancedMesh(pg, pm, MAX_PLATES);
    for (const m of [this.people, this.plates]) {
      m.count = 0; m.frustumCulled = false; m.castShadow = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); // höchstens 48 Instanzen nahe der Kamera
      m.visible = false;
      scene.add(m);
    }
    this.people.setColorAt(0, this.c); // legt die Farbtabelle an, bevor der Shader übersetzt wird
  }

  get counts() { return { people: this.people.count, plates: this.plates.count }; }

  private textOf(c: DetailCar) {
    let t = this.texts.get(c);
    if (!t) this.texts.set(c, t = [...plateText(c.tag, c.spec.style)].map((ch) => Math.max(0, GLYPHS.indexOf(ch))));
    return t;
  }

  /** Je Bild nach der Fahrphysik; `me` ist das Aussehen der Spielfigur. */
  update(cars: readonly DetailCar[], driving: DetailCar | null, cam: { x: number; z: number }, me: Look) {
    let n = 0, k = 0;
    for (const c of cars) {
      const d = Math.hypot(c.x - cam.x, c.z - cam.z);
      if (d > DRIVER_REACH || !c.group.visible) continue;
      if ((c.seat && n < MAX_PEOPLE) || d < PLATE_REACH) c.group.updateMatrixWorld();
      if (c.seat) for (const o of occupants(c, driving, me)) {
        if (n >= MAX_PEOPLE) break;
        const st = c.seat;
        this.l.compose(this.p.set(st.x * o.side, st.y, st.z - 0.06), this.q.setFromEuler(this.e.set(0, (c.steer ?? 0) * 0.25, 0)), this.s.setScalar(st.s));
        this.people.setMatrixAt(n, this.m.multiplyMatrices(c.group.matrixWorld, this.l));
        this.people.setColorAt(n, this.c.setHex(o.shirt));
        this.c.setHex(o.skin).toArray(this.skin.array, n * 3); this.c.setHex(o.hair).toArray(this.hair.array, n * 3);
        n++;
      }
      if (d < PLATE_REACH) for (const pl of c.plates) {
        if (k >= MAX_PLATES) break;
        this.l.compose(this.p.set(0, pl.y, pl.z), this.q.setFromEuler(this.e.set(0, pl.rear ? Math.PI : 0, 0)), this.s.setScalar(1));
        this.plates.setMatrixAt(k, this.m.multiplyMatrices(c.group.matrixWorld, this.l));
        const t = this.textOf(c);
        for (let i = 0; i < 4; i++) { this.chars.array[k * 4 + i] = t[i]; this.chars2.array[k * 4 + i] = t[i + 4]; }
        k++;
      }
    }
    this.people.count = n; this.people.visible = n > 0; this.plates.count = k; this.plates.visible = k > 0;
    if (n) { this.people.instanceMatrix.needsUpdate = this.people.instanceColor!.needsUpdate = this.skin.needsUpdate = this.hair.needsUpdate = true; }
    if (k) { this.plates.instanceMatrix.needsUpdate = this.chars.needsUpdate = this.chars2.needsUpdate = true; }
  }
}
