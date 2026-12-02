import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Körper einer Figur als ein verformbares Mesh (Skelett statt starrer Quader): Rumpf mit Schultern und Taille, Becken,
 * Hals, Kopf mit Nase und Ohren, Frisur, Arme mit Händen, Beine mit Schuhen. Farben als Vertexfarben, das Gesicht
 * zeichnet der Shader (aHead: Lage relativ zur Kopfmitte, w = 1 auf der Kopfhaut).
 * Alle Maße in Metern bei Größe 1 (Figur steht auf y = 0, Blick nach +z).
 */
export const BODY = {
  hipY: 0.84, hipX: 0.095, thigh: 0.4, shin: 0.4,
  shoulderY: 1.34, shoulderX: 0.235, upperArm: 0.28, foreArm: 0.25,
  neckY: 1.42, headY: 1.55, headR: 0.112,
} as const;

/** Knochen-Reihenfolge des Skeletts. */
export const BONE = { root: 0, head: 1, legL: 2, kneeL: 3, legR: 4, kneeR: 5, armL: 6, elbowL: 7, armR: 8, elbowR: 9 } as const;

export interface BodyLook {
  shirt: number; pants: number; skin: number; hair: number; hairStyle: 0 | 1 | 2 | 3; shoes: number;
  shortSleeves: boolean; shorts: boolean;
}

type Skin = (v: THREE.Vector3) => [number, number, number]; // Knochen a, Knochen b, Gewicht von b

/** Profil um die y-Achse drehen; pts von unten nach oben (r, y). sx/sz verformen den Querschnitt zur Ellipse. */
function lathe(pts: [number, number][], seg: number, sx = 1, sz = 1) {
  const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
  g.scale(sx, 1, sz);
  return g;
}

const tmp = new THREE.Vector3();
const col = new THREE.Color();

/** Teil mit Farbe (fest oder je Punkt), Knochenzuordnung und Kopfmarke anhängen. */
function finish(g: THREE.BufferGeometry, color: number | ((v: THREE.Vector3) => number), skin: Skin, head = false) {
  const n = g.index ? g.toNonIndexed() : g;
  if (n !== g) g.dispose();
  n.deleteAttribute('uv');
  const p = n.attributes.position as THREE.BufferAttribute, c = p.count;
  const colors = new Float32Array(c * 3), si = new Float32Array(c * 4), sw = new Float32Array(c * 4), hd = new Float32Array(c * 4);
  for (let i = 0; i < c; i++) {
    tmp.fromBufferAttribute(p, i);
    col.setHex(typeof color === 'number' ? color : color(tmp));
    colors.set([col.r, col.g, col.b], i * 3);
    const [a, b, w] = skin(tmp);
    si.set([a, b, 0, 0], i * 4); sw.set([1 - w, w, 0, 0], i * 4);
    if (head) hd.set([tmp.x, tmp.y - BODY.headY, tmp.z, 1], i * 4);
  }
  n.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  n.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(si), 4));
  n.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  n.setAttribute('aHead', new THREE.BufferAttribute(hd, 4));
  return n;
}

/** Radius eines Profils an der Höhe y (lineare Zwischenwerte der Punkte mit r > 0), für eingeschobene Farbgrenz-Ringe. */
function radiusAt(pts: [number, number][], y: number) {
  const q = pts.filter(([r]) => r > 0);
  for (let i = 0; i < q.length - 1; i++) if (y >= q[i][1] && y <= q[i + 1][1]) return q[i][0] + (q[i + 1][0] - q[i][0]) * (y - q[i][1]) / (q[i + 1][1] - q[i][1]);
  return q[0][0];
}
const fixed = (b: number): Skin => () => [b, b, 0];
/** Glied mit Gelenk: oberhalb von j0 ganz Knochen a, unterhalb j1 ganz b, dazwischen weich. */
const joint = (a: number, b: number, j0: number, j1: number): Skin => (v) => [a, b, THREE.MathUtils.clamp((j0 - v.y) / (j0 - j1), 0, 1)];

export function buildBodyGeometry(l: BodyLook): THREE.BufferGeometry {
  const B = BODY, parts: THREE.BufferGeometry[] = [];
  const dark = (c: number, f: number) => col.setHex(c).multiplyScalar(f).getHex();

  // Rumpf: Taille schmal, Brust und Schultern breit, flacher Querschnitt; Kragen etwas dunkler
  const torso = lathe([[0.0, 0.86], [0.135, 0.86], [0.14, 0.95], [0.15, 1.08], [0.165, 1.2], [0.17, 1.28], [0.15, 1.35], [0.1, 1.4], [0.0, 1.42]], 10, 1.22, 0.7);
  parts.push(finish(torso, (v) => (v.y > 1.38 ? dark(l.shirt, 0.8) : l.shirt), fixed(BONE.root)));
  // Becken und Gürtel (Hosenfarbe), Gürtelschnalle
  const pelvis = lathe([[0.0, 0.74], [0.12, 0.74], [0.145, 0.8], [0.145, 0.9], [0.0, 0.905]], 10, 1.12, 0.78);
  parts.push(finish(pelvis, (v) => (v.y > 0.875 ? 0x1c1a18 : l.pants), (v) => (v.y < 0.8 ? [BONE.root, v.x < 0 ? BONE.legL : BONE.legR, 0.5] : [BONE.root, BONE.root, 0])));
  parts.push(finish(new THREE.BoxGeometry(0.05, 0.03, 0.02).translate(0, 0.89, 0.11), 0xb8a46a, fixed(BONE.root)));
  // Hals
  parts.push(finish(lathe([[0.05, 1.38], [0.048, 1.47], [0.0, 1.48]], 8), l.skin, joint(BONE.root, BONE.head, 1.43, 1.47)));

  // Kopf: leicht hochoval, Kinn schmaler; Nase, Ohren
  const head = new THREE.SphereGeometry(B.headR, 12, 9);
  { const p = head.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { let y = p.getY(i); const k = y < 0 ? 1 - 0.18 * (-y / B.headR) : 1; p.setXYZ(i, p.getX(i) * 0.9 * k, y * 1.1, p.getZ(i) * (y < 0 ? 0.95 : 1) * k); } }
  head.computeVertexNormals();
  head.translate(0, B.headY, 0.005);
  parts.push(finish(head, l.skin, fixed(BONE.head), true));
  parts.push(finish(new THREE.ConeGeometry(0.018, 0.045, 5).rotateX(Math.PI / 2 + 0.35).translate(0, B.headY - 0.012, 0.112), dark(l.skin, 0.95), fixed(BONE.head)));
  for (const sx of [-1, 1]) parts.push(finish(new THREE.SphereGeometry(0.024, 6, 4).scale(0.45, 1, 0.8).translate(sx * 0.1, B.headY + 0.002, -0.005), dark(l.skin, 0.92), fixed(BONE.head)));

  // Frisur: 1 kurz (Kappe über Oberkopf und Hinterkopf), 2 lang (bis auf die Schultern), 3 Mütze mit Schirm
  if (l.hairStyle > 0) {
    const hr = B.headR * 1.08;
    const cap = new THREE.SphereGeometry(hr, 12, 5, 0, Math.PI * 2, 0, l.hairStyle === 3 ? Math.PI * 0.4 : Math.PI * 0.42);
    cap.rotateX(-0.32).scale(0.93, l.hairStyle === 3 ? 0.95 : 1.06, 1.02).translate(0, B.headY + (l.hairStyle === 3 ? 0.02 : 0.006), -0.008); // nach hinten gekippt: Stirn frei, Hinterkopf bedeckt
    parts.push(finish(cap, l.hair, fixed(BONE.head)));
    if (l.hairStyle !== 3) { // Hinterkopf
      const back = new THREE.SphereGeometry(hr * 0.98, 10, 6, Math.PI * 1.1, Math.PI * 0.8, Math.PI * 0.3, Math.PI * 0.42).scale(0.92, 1.05, 1.0).translate(0, B.headY, -0.01);
      parts.push(finish(back, l.hair, fixed(BONE.head)));
    }
    if (l.hairStyle === 2) {
      const fall = new THREE.CylinderGeometry(0.1, 0.115, 0.22, 10, 1, true, Math.PI * 0.55, Math.PI * 0.9).scale(1, 1, 0.75).translate(0, B.headY - 0.1, -0.02);
      parts.push(finish(fall, l.hair, joint(BONE.head, BONE.root, B.headY - 0.04, B.headY - 0.18)));
    }
    if (l.hairStyle === 3) parts.push(finish(new THREE.CylinderGeometry(0.085, 0.09, 0.012, 10, 1, false, -Math.PI / 2, Math.PI).scale(1, 1, 1.1).translate(0, B.headY + 0.045, 0.07), dark(l.hair, 0.8), fixed(BONE.head)));
  }

  // Arme: Oberarm, Ellbogen, Unterarm, Hand mit Daumen; Ärmel kurz oder lang
  for (const sx of [-1, 1]) {
    const a = sx < 0 ? BONE.armL : BONE.armR, e = sx < 0 ? BONE.elbowL : BONE.elbowR;
    const sy = B.shoulderY, el = sy - B.upperArm, wr = el - B.foreArm, x = sx * B.shoulderX;
    const se = l.shortSleeves ? el + 0.12 : wr + 0.015;
    const arm = lathe(([[0.0, wr], [0.03, wr], [0.036, wr + 0.08], [0.04, el - 0.02], [0.042, el + 0.03], [0.05, el + 0.15], [0.056, sy - 0.02], [0.04, sy + 0.04], [0.0, sy + 0.05], [0.0, se - 0.004], [0.0, se + 0.004]] as [number, number][]).map(([r, y]): [number, number] => [r, y]).sort((p, q) => p[1] - q[1]).map(([r, y], i, all) => [r || (i === 0 || i === all.length - 1 ? 0 : radiusAt(all, y)), y]), 8, 1, 1.05);
    arm.translate(x, 0, 0);
    const sleeveEnd = l.shortSleeves ? el + 0.12 : wr + 0.015;
    parts.push(finish(arm, (v) => (v.y > sleeveEnd ? l.shirt : v.y > sleeveEnd - 0.012 && !l.shortSleeves ? dark(l.shirt, 0.75) : l.skin), joint(a, e, el + 0.03, el - 0.04)));
    const hand = new THREE.BoxGeometry(0.05, 0.095, 0.03).translate(x + sx * 0.004, wr - 0.05, 0.004);
    parts.push(finish(hand, l.skin, fixed(e)));
    parts.push(finish(new THREE.BoxGeometry(0.02, 0.045, 0.02).rotateX(-0.4).translate(x - sx * 0.022, wr - 0.03, 0.02), l.skin, fixed(e)));
  }

  // Beine: Oberschenkel, Knie, Wade, Knöchel; Schuh mit Sohle und Kappe
  for (const sx of [-1, 1]) {
    const a = sx < 0 ? BONE.legL : BONE.legR, k = sx < 0 ? BONE.kneeL : BONE.kneeR;
    const hip = B.hipY, knee = hip - B.thigh, ankle = knee - B.shin + 0.06, x = sx * B.hipX;
    const ce = l.shorts ? knee + 0.06 : ankle + 0.05;
    const leg = lathe(([[0.0, ankle], [0.04, ankle], [0.045, ankle + 0.1], [0.058, knee - 0.12], [0.052, knee - 0.02], [0.055, knee + 0.04], [0.075, knee + 0.2], [0.085, hip - 0.04], [0.0, hip + 0.02], [0.0, ce - 0.004], [0.0, ce + 0.004]] as [number, number][]).sort((p, q) => p[1] - q[1]).map(([r, y], i, all) => [r || (i === 0 || i === all.length - 1 ? 0 : radiusAt(all, y)), y]), 8, 1, 1.05);
    leg.translate(x, 0, 0);
    const shortEnd = knee + 0.06;
    parts.push(finish(leg, (v) => (l.shorts && v.y < shortEnd ? l.skin : v.y < ankle + 0.05 ? dark(l.pants, 0.85) : l.pants), joint(a, k, knee + 0.04, knee - 0.04)));
    const shoe = new THREE.BoxGeometry(0.095, 0.075, 0.24).translate(x, 0.045, 0.04);
    { const p = shoe.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) if (p.getZ(i) > 0.1 && p.getY(i) > 0.06) p.setY(i, p.getY(i) - 0.03); } // Kappe flacher
    shoe.computeVertexNormals();
    parts.push(finish(shoe, l.shoes, fixed(k)));
    parts.push(finish(new THREE.BoxGeometry(0.1, 0.02, 0.25).translate(x, 0.01, 0.04), dark(l.shoes, 0.5), fixed(k))); // Sohle
  }

  const g = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  g.computeBoundingSphere();
  return g;
}

/** Gemeinsames Material aller Figuren: Vertexfarben, Gesicht (Augen, Brauen, Mund) aus aHead im Shader. */
export const bodyMat = (() => {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aHead;\nvarying vec4 vHead;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHead = aHead;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vHead;')
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        if (vHead.w > 0.5 && vHead.z > 0.05) {
          vec2 q = vHead.xy;
          float ex = abs(q.x) - 0.038;
          float eye = length(vec2(ex, (q.y - 0.012) * 1.5));
          if (eye < 0.017) diffuseColor.rgb = vec3(0.92, 0.9, 0.86); // Augapfel
          if (eye < 0.009) diffuseColor.rgb = vec3(0.16, 0.11, 0.07); // Iris
          if (abs(ex + 0.002) < 0.02 && abs(q.y - 0.037 + ex * ex * 4.0) < 0.005) diffuseColor.rgb *= 0.35; // Braue
          float mouth = abs(q.y + 0.052 - q.x * q.x * 6.0);
          if (abs(q.x) < 0.028 && mouth < 0.0055) diffuseColor.rgb = diffuseColor.rgb * 0.55 + vec3(0.16, 0.03, 0.03); // Lippen
          if (abs(q.x) < 0.03 && q.y < -0.075) diffuseColor.rgb *= 0.97; // Kinn
          diffuseColor.rgb *= 1.0 - 0.08 * smoothstep(0.02, 0.0, abs(length(vec2(ex, q.y + 0.01)) - 0.03)) * step(q.y, 0.0); // Wangen-Schattierung
        }`);
  };
  m.customProgramCacheKey = () => 'human-body-2';
  return m;
})();
