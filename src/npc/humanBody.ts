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
  /** Drehpunkt der Wirbelsäule (Oberkörper gegen Becken). */
  spineY: 0.98,
} as const;

/** Knochen-Reihenfolge des Skeletts. */
export const BONE = { root: 0, head: 1, legL: 2, kneeL: 3, legR: 4, kneeR: 5, armL: 6, elbowL: 7, armR: 8, elbowR: 9, spine: 10, footL: 11, footR: 12 } as const;

/** Oberteil: 0 schlicht, 1 gestreift, 2 Hemd (Knopfleiste, Brusttasche), 3 offene Jacke, 4 Kapuzenpulli, 5 kariert, 6 Warnkleidung (Reflexstreifen). */
export type TopStyle = 0 | 1 | 2 | 3 | 4 | 5 | 6;
/** Hose: 0 Jeans (Nähte, Taschen), 1 Stoffhose (Bügelfalte). */
export type LegStyle = 0 | 1;

export interface BodyLook {
  shirt: number; pants: number; skin: number; hair: number; hairStyle: 0 | 1 | 2 | 3; shoes: number;
  shortSleeves: boolean; shorts: boolean;
  top: TopStyle; legs: LegStyle;
  /** Zweitfarbe des Oberteils (Streifen, Knöpfe, Shirt unter der Jacke, Kordeln, Karo, Reflexstreifen). */
  accent: number;
}

/**
 * Muster je Punkt (aCloth.x), vom Shader in `bodyMat` gezeichnet: 1..6 Rumpf (TopStyle), 11..16 Ärmel, 20/21 Hosenbeine,
 * 30/31 Becken (Jeans/Stoffhose). Haut und Schuhe 0. Keine zusätzlichen Dreiecke.
 */
const CLOTH_TORSO = 0, CLOTH_SLEEVE = 10, CLOTH_LEG = 20, CLOTH_PELVIS = 30;

type Skin = (v: THREE.Vector3) => [number, number, number]; // Knochen a, Knochen b, Gewicht von b

/**
 * Vorlagen-Modus: Farben oberhalb von ROLE_BASE sind keine Farben, sondern Rollen (Hemd, Hose, ...) mal Faktor
 * (Rest in Tausendsteln, `dark` rechnet ihn mit). `finish` zeichnet sie dann im Attribut aRole auf.
 */
const ROLE_BASE = 0x1000000;
const ROLE = { shirt: 1, pants: 2, skin: 3, hair: 4, shoes: 5, accent: 6 } as const;
const roleHex = (r: number) => r * ROLE_BASE + 1000;
let recording = false;

/** Profil um die y-Achse drehen; pts von unten nach oben (r, y). sx/sz verformen den Querschnitt zur Ellipse. */
function lathe(pts: [number, number][], seg: number, sx = 1, sz = 1) {
  const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
  g.scale(sx, 1, sz);
  return g;
}

const tmp = new THREE.Vector3();
const col = new THREE.Color();

/** Teil mit Farbe (fest oder je Punkt), Knochenzuordnung und Kopfmarke anhängen. */
function finish(g: THREE.BufferGeometry, color: number | ((v: THREE.Vector3) => number), skin: Skin, head = false, cloth: (v: THREE.Vector3) => number = () => 0, accent = 0) {
  const n = g.index ? g.toNonIndexed() : g;
  if (n !== g) g.dispose();
  n.deleteAttribute('uv');
  const p = n.attributes.position as THREE.BufferAttribute, c = p.count;
  const colors = new Float32Array(c * 3), si = new Float32Array(c * 4), sw = new Float32Array(c * 4), hd = new Float32Array(c * 4), cl = new Float32Array(c * 4);
  const ac = new THREE.Color(accent);
  const rec = recording ? new Float32Array(c * 3) : null; // Vorlage: Farbrolle, Helligkeitsfaktor, Zweitfarbe ja/nein
  for (let i = 0; i < c; i++) {
    tmp.fromBufferAttribute(p, i);
    const hex = typeof color === 'number' ? color : color(tmp);
    if (rec) rec.set([hex >= ROLE_BASE ? Math.floor(hex / ROLE_BASE) : 0, hex >= ROLE_BASE ? (hex % ROLE_BASE) / 1000 : 0, accent >= ROLE_BASE ? 1 : 0], i * 3);
    col.setHex(hex >= ROLE_BASE ? 0 : hex);
    colors.set([col.r, col.g, col.b], i * 3);
    const [a, b, w] = skin(tmp);
    si.set([a, b, 0, 0], i * 4); sw.set([1 - w, w, 0, 0], i * 4);
    if (head) hd.set([tmp.x, tmp.y - BODY.headY, tmp.z, 1], i * 4);
    cl.set([cloth(tmp), ac.r, ac.g, ac.b], i * 4);
  }
  n.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  n.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(si), 4));
  n.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  n.setAttribute('aHead', new THREE.BufferAttribute(hd, 4));
  n.setAttribute('aCloth', new THREE.BufferAttribute(cl, 4));
  if (rec) n.setAttribute('aRole', new THREE.BufferAttribute(rec, 3));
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

/** Finger je Hand: Versatz zur Handmitte nach innen (Zeigefinger zuerst) und Länge (m). */
const FINGERS: [number, number][] = [[0.018, 0.042], [0.006, 0.047], [-0.006, 0.045], [-0.018, 0.036]];

/** `far`: grobe Fassung für die Ferne (gleiches Skelett, weniger Segmente, ohne Finger, Gesichtsteile und Kleinteile). */
export function buildBodyGeometry(l: BodyLook, far = false): THREE.BufferGeometry {
  const B = BODY, parts: THREE.BufferGeometry[] = [];
  const round = far ? 6 : 10, limb = far ? 4 : 8;
  const dark = (c: number, f: number) => (c >= ROLE_BASE ? Math.floor(c / ROLE_BASE) * ROLE_BASE + Math.round((c % ROLE_BASE) * f) : col.setHex(c).multiplyScalar(f).getHex());

  // Rumpf: Taille schmal, Brust und Schultern breit, flacher Querschnitt; Kragen etwas dunkler
  const torso = lathe([[0.0, 0.86], [0.135, 0.86], [0.14, 0.95], [0.15, 1.08], [0.165, 1.2], [0.17, 1.28], [0.15, 1.35], [0.1, 1.4], [0.0, 1.42]], round, 1.22, 0.7);
  const top = l.top ? () => CLOTH_TORSO + l.top : () => 0;
  parts.push(finish(torso, (v) => (v.y > 1.38 ? dark(l.shirt, 0.8) : l.shirt), joint(BONE.root, BONE.spine, 0.95, 1.12), false, top, l.accent));
  // Becken und Gürtel (Hosenfarbe), Gürtelschnalle
  const pelvis = lathe([[0.0, 0.74], [0.12, 0.74], [0.145, 0.8], [0.145, 0.9], [0.0, 0.905]], round, 1.12, 0.78);
  parts.push(finish(pelvis, (v) => (v.y > 0.875 ? 0x1c1a18 : l.pants), (v) => (v.y < 0.8 ? [BONE.root, v.x < 0 ? BONE.legL : BONE.legR, 0.5] : [BONE.root, BONE.root, 0]), false, (v) => (v.y > 0.875 ? 0 : CLOTH_PELVIS + l.legs)));
  if (!far) parts.push(finish(new THREE.BoxGeometry(0.05, 0.03, 0.02).translate(0, 0.89, 0.11), 0xb8a46a, fixed(BONE.root)));
  // Hals
  parts.push(finish(lathe([[0.05, 1.38], [0.048, 1.47], [0.0, 1.48]], far ? 4 : 8), l.skin, joint(BONE.spine, BONE.head, 1.43, 1.47)));

  // Kopf: leicht hochoval, Kinn schmaler; Nase, Ohren
  const head = new THREE.SphereGeometry(B.headR, far ? 7 : 12, far ? 5 : 9);
  { const p = head.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { let y = p.getY(i); const k = y < 0 ? 1 - 0.18 * (-y / B.headR) : 1; p.setXYZ(i, p.getX(i) * 0.9 * k, y * 1.1, p.getZ(i) * (y < 0 ? 0.95 : 1) * k); } }
  head.computeVertexNormals();
  head.translate(0, B.headY, 0.005);
  parts.push(finish(head, l.skin, fixed(BONE.head), true));
  if (!far) parts.push(finish(new THREE.ConeGeometry(0.018, 0.045, 5).rotateX(Math.PI / 2 + 0.35).translate(0, B.headY - 0.012, 0.112), dark(l.skin, 0.95), fixed(BONE.head)));
  if (!far) for (const sx of [-1, 1]) parts.push(finish(new THREE.SphereGeometry(0.024, 6, 4).scale(0.45, 1, 0.8).translate(sx * 0.1, B.headY + 0.002, -0.005), dark(l.skin, 0.92), fixed(BONE.head)));

  // Frisur: 1 kurz (Kappe über Oberkopf und Hinterkopf), 2 lang (bis auf die Schultern), 3 Mütze mit Schirm
  if (l.hairStyle > 0) {
    const hr = B.headR * (far ? 1.14 : 1.08); // grob: etwas größer, sonst scheint der Kopf durch
    const cap = new THREE.SphereGeometry(hr, far ? 7 : 12, far ? 3 : 5, 0, Math.PI * 2, 0, l.hairStyle === 3 ? Math.PI * 0.4 : Math.PI * 0.42);
    cap.rotateX(-0.32).scale(0.93, l.hairStyle === 3 ? 0.95 : 1.06, 1.02).translate(0, B.headY + (l.hairStyle === 3 ? 0.02 : 0.006), -0.008); // nach hinten gekippt: Stirn frei, Hinterkopf bedeckt
    parts.push(finish(cap, l.hair, fixed(BONE.head)));
    if (l.hairStyle !== 3) { // Hinterkopf
      const back = new THREE.SphereGeometry(hr * 0.98, far ? 5 : 10, far ? 3 : 6, Math.PI * 1.1, Math.PI * 0.8, Math.PI * 0.3, Math.PI * 0.42).scale(0.92, 1.05, 1.0).translate(0, B.headY, -0.01);
      parts.push(finish(back, l.hair, fixed(BONE.head)));
    }
    if (l.hairStyle === 2) {
      const fall = new THREE.CylinderGeometry(0.1, 0.115, 0.22, far ? 5 : 10, 1, true, Math.PI * 0.55, Math.PI * 0.9).scale(1, 1, 0.75).translate(0, B.headY - 0.1, -0.02);
      parts.push(finish(fall, l.hair, joint(BONE.head, BONE.spine, B.headY - 0.04, B.headY - 0.18)));
    }
    if (l.hairStyle === 3) parts.push(finish(new THREE.CylinderGeometry(0.085, 0.09, 0.012, 10, 1, false, -Math.PI / 2, Math.PI).scale(1, 1, 1.1).translate(0, B.headY + 0.045, 0.07), dark(l.hair, 0.8), fixed(BONE.head)));
  }

  // Arme: Oberarm, Ellbogen, Unterarm, Hand mit Daumen; Ärmel kurz oder lang
  for (const sx of [-1, 1]) {
    const a = sx < 0 ? BONE.armL : BONE.armR, e = sx < 0 ? BONE.elbowL : BONE.elbowR;
    const sy = B.shoulderY, el = sy - B.upperArm, wr = el - B.foreArm, x = sx * B.shoulderX;
    const se = l.shortSleeves ? el + 0.12 : wr + 0.015;
    const arm = lathe(([[0.0, wr], [0.03, wr], [0.036, wr + 0.08], [0.04, el - 0.02], [0.042, el + 0.03], [0.05, el + 0.15], [0.056, sy - 0.02], [0.04, sy + 0.04], [0.0, sy + 0.05], [0.0, se - 0.004], [0.0, se + 0.004]] as [number, number][]).map(([r, y]): [number, number] => [r, y]).sort((p, q) => p[1] - q[1]).map(([r, y], i, all) => [r || (i === 0 || i === all.length - 1 ? 0 : radiusAt(all, y)), y]), limb, 1, 1.05);
    arm.translate(x, 0, 0);
    const sleeveEnd = l.shortSleeves ? el + 0.12 : wr + 0.015;
    parts.push(finish(arm, (v) => (v.y > sleeveEnd ? l.shirt : v.y > sleeveEnd - 0.012 && !l.shortSleeves ? dark(l.shirt, 0.75) : l.skin), joint(a, e, el + 0.03, el - 0.04), false, (v) => (l.top && v.y > sleeveEnd ? CLOTH_SLEEVE + l.top : 0), l.accent));
    // Hand: Handfläche, vier Finger (Zeigefinger innen, kleiner Finger außen, leicht zur Handfläche gekrümmt), Daumen nach vorn innen
    const hx = x + sx * 0.004;
    parts.push(finish(new THREE.BoxGeometry(0.05, 0.052, 0.028).translate(hx, wr - 0.028, 0.004), l.skin, fixed(e)));
    if (far) continue;
    FINGERS.forEach(([off, len], k) => {
      const fg = new THREE.BoxGeometry(0.0105, len, 0.014).translate(0, -len / 2, 0).rotateX(0.28 + k * 0.05).translate(hx - sx * off, wr - 0.052, 0.003);
      parts.push(finish(fg, l.skin, fixed(e)));
    });
    parts.push(finish(new THREE.BoxGeometry(0.014, 0.042, 0.015).translate(0, -0.021, 0).rotateZ(sx * 0.2).rotateX(-0.4).translate(x - sx * 0.02, wr - 0.018, 0.016), l.skin, fixed(e)));
  }

  // Beine: Oberschenkel, Knie, Wade, Knöchel; Schuh mit Sohle und Kappe
  for (const sx of [-1, 1]) {
    const a = sx < 0 ? BONE.legL : BONE.legR, k = sx < 0 ? BONE.kneeL : BONE.kneeR;
    const hip = B.hipY, knee = hip - B.thigh, ankle = knee - B.shin + 0.06, x = sx * B.hipX;
    const ce = l.shorts ? knee + 0.06 : ankle + 0.05;
    const leg = lathe(([[0.0, ankle], [0.04, ankle], [0.045, ankle + 0.1], [0.058, knee - 0.12], [0.052, knee - 0.02], [0.055, knee + 0.04], [0.075, knee + 0.2], [0.085, hip - 0.04], [0.0, hip + 0.02], [0.0, ce - 0.004], [0.0, ce + 0.004]] as [number, number][]).sort((p, q) => p[1] - q[1]).map(([r, y], i, all) => [r || (i === 0 || i === all.length - 1 ? 0 : radiusAt(all, y)), y]), limb, 1, 1.05);
    leg.translate(x, 0, 0);
    const shortEnd = knee + 0.06;
    parts.push(finish(leg, (v) => (l.shorts && v.y < shortEnd ? l.skin : v.y < ankle + 0.05 ? dark(l.pants, 0.85) : l.pants), joint(a, k, knee + 0.04, knee - 0.04), false, (v) => (l.shorts && v.y < shortEnd ? 0 : CLOTH_LEG + l.legs)));
    const foot = sx < 0 ? BONE.footL : BONE.footR;
    // Schuh: Seitenprofil (z nach vorn, y nach oben) mit Kappe, Spann, Schaft und Ferse, nach vorn schmaler und abgerundet; Sohle abgesetzt
    const side = (pts: [number, number][], w: number, bevel: number) => {
      const sh = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y)));
      const g = new THREE.ExtrudeGeometry(sh, { depth: w - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: far ? 1 : 2, curveSegments: 4 });
      g.translate(0, 0, -(w - 2 * bevel) / 2).rotateY(-Math.PI / 2);
      const p = g.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) { const t = THREE.MathUtils.clamp((p.getZ(i) - 0.0) / 0.19, 0, 1); p.setX(i, p.getX(i) * (1 - 0.34 * t * t)); } // Spitze schmaler
      g.translate(x, 0, 0);
      return g;
    };
    if (far) { parts.push(finish(new THREE.BoxGeometry(0.095, 0.075, 0.24).translate(x, 0.045, 0.04), l.shoes, fixed(foot))); continue; }
    const upper = side([[-0.078, 0.02], [-0.082, 0.05], [-0.07, 0.092], [-0.045, 0.128], [0.012, 0.126], [0.03, 0.098], [0.085, 0.078], [0.14, 0.066], [0.178, 0.05], [0.19, 0.03], [0.186, 0.018]], 0.094, 0.006);
    parts.push(finish(upper, l.shoes, fixed(foot)));
    parts.push(finish(side([[-0.082, 0], [0.19, 0], [0.196, 0.01], [0.19, 0.022], [-0.082, 0.026]], 0.098, 0.004), dark(l.shoes, 0.45), fixed(foot))); // Sohle
    if (!far) {
      parts.push(finish(new THREE.BoxGeometry(0.036, 0.006, 0.075).rotateX(0.36).translate(x, 0.095, 0.058), dark(l.shoes, 1.35), fixed(foot))); // Schnürung
      parts.push(finish(new THREE.BoxGeometry(0.07, 0.022, 0.012).translate(x, 0.115, -0.07), dark(l.shoes, 0.8), fixed(foot))); // Fersenkappe
    }
  }

  const g = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  g.computeBoundingSphere();
  return g;
}

interface BodyTemplate { geo: THREE.BufferGeometry; role: Float32Array }
const templates = new Map<string, BodyTemplate>();

/** Form einer Figur hängt nur an Frisur, Ärmel- und Hosenlänge; je Form einmal gebaut, Farben je Rolle aufgezeichnet. */
function bodyTemplate(l: BodyLook, far: boolean): BodyTemplate {
  const key = `${l.hairStyle}|${l.shortSleeves ? 1 : 0}|${l.shorts ? 1 : 0}|${far ? 1 : 0}`;
  let t = templates.get(key);
  if (t) return t;
  recording = true;
  try {
    // top = 1, legs = 0: Musterwerte 1 (Rumpf), 11 (Ärmel), 20 (Bein), 30 (Becken) lassen sich je Look umrechnen
    const geo = buildBodyGeometry({
      shirt: roleHex(ROLE.shirt), pants: roleHex(ROLE.pants), skin: roleHex(ROLE.skin), hair: roleHex(ROLE.hair), shoes: roleHex(ROLE.shoes), accent: roleHex(ROLE.accent),
      hairStyle: l.hairStyle, shortSleeves: l.shortSleeves, shorts: l.shorts, top: 1, legs: 0,
    }, far);
    const role = (geo.getAttribute('aRole') as THREE.BufferAttribute).array as Float32Array;
    geo.deleteAttribute('aRole');
    t = { geo, role };
  } finally { recording = false; }
  templates.set(key, t);
  return t;
}

/**
 * Wie `buildBodyGeometry`, aber aus der Vorlage der Form kopiert und nur umgefärbt (rund 0,3 statt 6 ms je Figur;
 * Passanten und Verkehr erzeugen Figuren laufend). Ergebnis gehört dem Aufrufer (eigene Puffer, darf entsorgt werden).
 */
export function bodyGeometryFor(l: BodyLook, far = false): THREE.BufferGeometry {
  const t = bodyTemplate(l, far);
  const g = t.geo.clone();
  const colors = (g.getAttribute('color') as THREE.BufferAttribute).array as Float32Array;
  const cl = (g.getAttribute('aCloth') as THREE.BufferAttribute).array as Float32Array;
  const pal = [0, l.shirt, l.pants, l.skin, l.hair, l.shoes, l.accent];
  const ac = new THREE.Color(l.accent);
  const n = colors.length / 3;
  for (let i = 0; i < n; i++) {
    const r = t.role[i * 3], f = t.role[i * 3 + 1];
    if (r > 0) { col.setHex(pal[r]).multiplyScalar(f); colors[i * 3] = col.r; colors[i * 3 + 1] = col.g; colors[i * 3 + 2] = col.b; }
    const x = cl[i * 4];
    cl[i * 4] = x === 1 ? CLOTH_TORSO + l.top : x === 11 ? (l.top ? CLOTH_SLEEVE + l.top : 0) : x === 20 ? CLOTH_LEG + l.legs : x === 30 ? CLOTH_PELVIS + l.legs : x;
    const useAcc = t.role[i * 3 + 2] > 0;
    cl[i * 4 + 1] = useAcc ? ac.r : 0; cl[i * 4 + 2] = useAcc ? ac.g : 0; cl[i * 4 + 3] = useAcc ? ac.b : 0;
  }
  return g;
}

/** Gemeinsames Material aller Figuren: Vertexfarben, Gesicht (Augen, Brauen, Mund) aus aHead im Shader. */
export const bodyMat = (() => {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aHead;\nattribute vec4 aCloth;\nvarying vec4 vHead;\nvarying vec4 vCloth;\nvarying vec3 vObj;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHead = aHead;\nvCloth = aCloth;\nvObj = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vHead;\nvarying vec4 vCloth;\nvarying vec3 vObj;')
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        {
          // Kleidung: Muster in Ruhelage-Koordinaten (vObj), bewegt sich mit der Haut
          int pc = int(vCloth.x + 0.5);
          vec3 acc = vCloth.yzw, p = vObj;
          bool front = p.z > 0.0;
          int t = pc < 10 ? pc : pc < 20 ? pc - 10 : -1;
          if (t == 1 && fract(p.y * 14.0) < 0.4) diffuseColor.rgb = acc; // Streifen
          if (t == 5) { float a = step(fract(p.x * 12.0 + 0.5), 0.3), b = step(fract(p.y * 12.0), 0.3); diffuseColor.rgb = mix(diffuseColor.rgb, acc, 0.45 * max(a, b) + 0.25 * a * b); } // Karo
          if (pc == 2) { // Hemd: Knopfleiste mit Knöpfen, Brusttasche, heller Kragen
            if (front && abs(p.x) < 0.014) { diffuseColor.rgb *= 0.88; if (abs(p.x) < 0.007 && fract((p.y - 0.9) * 11.0) < 0.2) diffuseColor.rgb = acc; }
            if (front && p.x > 0.045 && p.x < 0.11 && p.y > 1.16 && p.y < 1.25 && (min(min(p.x - 0.045, 0.11 - p.x), p.y - 1.16) < 0.005 || abs(p.y - 1.235) < 0.003)) diffuseColor.rgb *= 0.78;
            if (p.y > 1.36) diffuseColor.rgb = mix(diffuseColor.rgb, acc, 0.55);
          }
          if (pc == 3) { // offene Jacke: Shirt darunter, dunkle Kanten, Taschenschlitze, Bund
            float w = 0.028 + max(p.y - 0.95, 0.0) * 0.14;
            if (front && p.y > 0.93 && abs(p.x) < w) diffuseColor.rgb = acc;
            else if (front && p.y > 0.93 && abs(p.x) < w + 0.01) diffuseColor.rgb *= 0.68;
            if (front && abs(abs(p.x) - 0.1) < 0.032 && abs(p.y - 1.01) < 0.004) diffuseColor.rgb *= 0.55;
            if (p.y < 0.905) diffuseColor.rgb *= 0.78;
          }
          if (pc == 4) { // Kapuzenpulli: Kängurutasche, Kordeln, Bündchen, Kapuze im Nacken
            if (front && abs(p.x) < 0.09 && p.y > 0.9 && p.y < 1.05 && min(0.09 - abs(p.x), min(p.y - 0.9, 1.05 - p.y)) < 0.006) diffuseColor.rgb *= 0.72;
            if (front && abs(abs(p.x) - 0.035) < 0.004 && p.y > 1.2 && p.y < 1.37) diffuseColor.rgb = acc;
            if (p.y < 0.905) diffuseColor.rgb *= 0.82;
            if (p.y > 1.32 && !front) diffuseColor.rgb *= 0.8;
          }
          if (pc == 6 && (abs(p.y - 1.0) < 0.022 || abs(p.y - 1.13) < 0.022)) diffuseColor.rgb = acc; // Reflexstreifen
          if ((pc == 12 || pc == 13 || pc == 14) && p.y < 0.86) diffuseColor.rgb *= 0.78; // Bündchen am Handgelenk
          if (pc == 16 && abs(p.y - 1.16) < 0.022) diffuseColor.rgb = acc; // Reflexstreifen am Oberarm
          float lx = abs(p.x) - 0.095;
          if (pc == 20) { // Jeans: helle Außennaht, dunkle Innennaht
            if (lx > 0.0 && abs(p.z) < 0.005) diffuseColor.rgb = min(diffuseColor.rgb * 1.35 + 0.03, vec3(1.0));
            if (lx < 0.0 && abs(p.z) < 0.004) diffuseColor.rgb *= 0.82;
          }
          if (pc == 21 && front && abs(lx) < 0.003) diffuseColor.rgb = min(diffuseColor.rgb * 1.15, vec3(1.0)); // Bügelfalte
          if (pc == 30) { // Jeans: Vordertaschen, Hosenschlitz, Gesäßtaschen
            float ax = abs(p.x);
            if (front && ax > 0.05 && ax < 0.13 && abs(p.y - 0.865 + (ax - 0.05) * 0.9) < 0.004) diffuseColor.rgb = min(diffuseColor.rgb * 1.35 + 0.03, vec3(1.0));
            if (front && ax < 0.004 && p.y > 0.77) diffuseColor.rgb *= 0.75;
            if (!front && abs(ax - 0.07) < 0.035 && p.y > 0.77 && p.y < 0.85 && min(0.035 - abs(ax - 0.07), min(p.y - 0.77, 0.85 - p.y)) < 0.005) diffuseColor.rgb = min(diffuseColor.rgb * 1.3 + 0.03, vec3(1.0));
          }
        }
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
  m.customProgramCacheKey = () => 'human-body-3';
  return m;
})();
