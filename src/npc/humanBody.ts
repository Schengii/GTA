import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { waterTime } from '../render/materials';

/**
 * Körper einer Figur als ein verformbares Mesh (Skelett statt starrer Quader): gezogener Rumpf mit Schulterübergang,
 * modellierter Kopf, Frisur als Schale über der Kopfform, Arme mit Händen, Beine mit Schuhen, Kragen, Kapuze, Mantel,
 * Rock und Taschen. Farben als Vertexfarben, das Gesicht zeichnet der Shader (aHead: Lage relativ zur Kopfmitte;
 * w ab 1 Kopfhaut mit Merkmalen und Eigenart, -1 Haar, -2 Locken, -3 Strick).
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

/** Oberteil: 0 schlicht, 1 gestreift, 2 Hemd (Knopfleiste, Brusttasche), 3 offene Jacke, 4 Kapuzenpulli, 5 kariert, 6 Warnkleidung (Reflexstreifen), 7 Mantel. */
export type TopStyle = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
/** Hose: 0 Jeans (Nähte, Taschen), 1 Stoffhose (Bügelfalte), 2 Rock bis zum Knie. */
export type LegStyle = 0 | 1 | 2;
/**
 * Frisur: 0 kahl, 1 kurz, 2 lang, 3 Schirmmütze, 4 Pferdeschwanz, 5 Dutt, 6 Locken, 7 Bob, 8 Seitenscheitel,
 * 9 Strickmütze, 10 Haarkranz, 11 Kopftuch.
 */
export type HairStyle = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11;
/** Tasche: 0 keine, 1 Rucksack, 2 Umhängetasche, 3 Tragetasche in der linken Hand. */
export type BagStyle = 0 | 1 | 2 | 3;

export interface BodyLook {
  shirt: number; pants: number; skin: number; hair: number; hairStyle: HairStyle; shoes: number;
  shortSleeves: boolean; shorts: boolean;
  top: TopStyle; legs: LegStyle;
  /** Zweitfarbe des Oberteils (Streifen, Knöpfe, Shirt unter der Jacke, Kordeln, Karo, Reflexstreifen). */
  accent: number;
  /** Schmalere Schultern und Kiefer, breitere Hüfte. */
  female?: boolean;
  /** Statur: -1 schmal bis 1 füllig. */
  girth?: number;
  old?: boolean; beard?: boolean; glasses?: boolean;
  bag?: BagStyle; bagColor?: number;
  /** Eigenart 0..1: Augenfarbe, Lidschlag, Blickrichtung, Bartlänge. */
  seed?: number;
}

/**
 * Muster je Punkt (aCloth.x), vom Shader in `bodyMat` gezeichnet: 1..7 Rumpf (TopStyle, 9 = schlicht), 10..17 Ärmel, 20/21 Hosenbeine,
 * 30/31 Becken (Jeans/Stoffhose), 40 Mantelschoß, 41 Rock. Haut und Schuhe 0.
 */
const CLOTH_TORSO = 0, CLOTH_SLEEVE = 10, CLOTH_LEG = 20, CLOTH_PELVIS = 30, CLOTH_COAT = 40, CLOTH_SKIRT = 41;

/** Knochen a, Knochen b, Gewicht von b; wahlweise dritter Knochen mit seinem Gewicht (geht von beiden ab). */
type Skin = (v: THREE.Vector3) => [number, number, number, number?, number?];

/**
 * Vorlagen-Modus: Farben oberhalb von ROLE_BASE sind keine Farben, sondern Rollen (Hemd, Hose, ...) mal Faktor
 * (Rest in Tausendsteln, `dark` rechnet ihn mit). `finish` zeichnet sie dann im Attribut aRole auf.
 */
const ROLE_BASE = 0x1000000;
const ROLE = { shirt: 1, pants: 2, skin: 3, hair: 4, shoes: 5, accent: 6, bag: 7, brow: 8 } as const;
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
function finish(g: THREE.BufferGeometry, color: number | ((v: THREE.Vector3) => number), skin: Skin, head = 0, cloth: (v: THREE.Vector3) => number = () => 0, accent = 0) {
  const n = g.index ? g.toNonIndexed() : g;
  if (n !== g) g.dispose();
  n.deleteAttribute('uv');
  const p = n.attributes.position as THREE.BufferAttribute, c = p.count;
  const colors = new Float32Array(c * 3), si = new Float32Array(c * 4), sw = new Float32Array(c * 4), hd = new Float32Array(c * 4), cl = new Float32Array(c * 4);
  const ac = new THREE.Color(accent >= ROLE_BASE ? 0 : accent);
  const rec = recording ? new Float32Array(c * 3) : null; // Vorlage: Farbrolle, Helligkeitsfaktor, Rolle der Zweitfarbe
  for (let i = 0; i < c; i++) {
    tmp.fromBufferAttribute(p, i);
    const hex = typeof color === 'number' ? color : color(tmp);
    if (rec) rec.set([hex >= ROLE_BASE ? Math.floor(hex / ROLE_BASE) : 0, hex >= ROLE_BASE ? (hex % ROLE_BASE) / 1000 : 0, Math.floor(accent / ROLE_BASE)], i * 3);
    col.setHex(hex >= ROLE_BASE ? 0 : hex);
    colors.set([col.r, col.g, col.b], i * 3);
    const [a, b, w, d = 0, wd = 0] = skin(tmp);
    si.set([a, b, d, 0], i * 4); sw.set([(1 - w) * (1 - wd), w * (1 - wd), wd, 0], i * 4);
    if (head) hd.set([tmp.x, tmp.y - BODY.headY, tmp.z, head], i * 4);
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

/** Querschnitt eines gezogenen Körpers: Höhe, halbe Breite, Tiefe nach vorn und nach hinten, Versatz der Mitte nach vorn. */
type Ring = [y: number, w: number, zf: number, zb: number, z?: number];

/** Geschlossene Haut über Querschnitte von unten nach oben (leicht kantige Ellipsen, glatte Normalen). */
function loft(rings: Ring[], seg: number) {
  const pos: number[] = [], idx: number[] = [], n = rings.length;
  for (const [y, w, zf, zb, z = 0] of rings) for (let k = 0; k < seg; k++) {
    const a = ((k + 0.5) / seg) * Math.PI * 2, c = Math.cos(a), q = Math.sin(a);
    pos.push(w * Math.sign(c) * Math.abs(c) ** 0.88, y, z + (q > 0 ? zf : zb) * Math.sign(q) * Math.abs(q) ** 0.88);
  }
  for (let r = 0; r < n - 1; r++) for (let k = 0; k < seg; k++) {
    const a = r * seg + k, b = r * seg + (k + 1) % seg;
    idx.push(a, a + seg, b, b, a + seg, b + seg);
  }
  const bottom = pos.length / 3; pos.push(0, rings[0][0], rings[0][4] ?? 0);
  const top = bottom + 1; pos.push(0, rings[n - 1][0], rings[n - 1][4] ?? 0);
  for (let k = 0; k < seg; k++) { const m = (k + 1) % seg, t = (n - 1) * seg; idx.push(bottom, k, m, top, t + m, t + k); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const { clamp, lerp, smoothstep } = THREE.MathUtils;
/** Farbe oder Farbrolle mal Faktor. */
const dark = (c: number, f: number) => (c >= ROLE_BASE ? Math.floor(c / ROLE_BASE) * ROLE_BASE + Math.round((c % ROLE_BASE) * f) : col.setHex(c).multiplyScalar(f).getHex());
/** Der Oberarm sitzt oben näher am Rumpf als sein Drehpunkt, sonst wirken die Schultern angesetzt. */
const armShift = (y: number) => 0.046 * smoothstep(y, BODY.shoulderY - BODY.upperArm, BODY.shoulderY);

/** Punkt der Kopfoberfläche in Richtung n (Einheitsvektor), um `t` nach außen versetzt: schmaler Kiefer, Kinn, Augenhöhlen. */
function headAt(n: THREE.Vector3, t: number, out: THREE.Vector3) {
  const R = BODY.headR, down = Math.max(0, -n.y), ax = Math.abs(n.x);
  let z = n.z * (n.z > 0 ? R * (0.99 - 0.06 * down) : R * 1.06 * (1 - 0.3 * down));
  if (n.z > 0.4) z += 0.009 * smoothstep(down, 0.55, 0.8) * (1 - smoothstep(ax, 0.1, 0.45)) - 0.006 * (1 - smoothstep(Math.hypot(ax - 0.36, n.y - 0.12), 0.05, 0.3));
  return out.set(n.x * (R * 0.87 * (1 - 0.3 * down ** 1.5) + t), n.y * (R * 1.13 + t), z + n.z * t);
}

/** Haaransatz: Höhe (Sinus) über dem Azimut az (0 = Stirn, π = Nacken). */
const HAIRLINE: [number, number][] = [[0, 0.6], [0.6, 0.58], [1.0, 0.2], [1.25, -0.16], [1.5, -0.1], [1.85, -0.5], [Math.PI, -0.62]];
function hairline(az: number) {
  let i = 0; while (i < HAIRLINE.length - 2 && az > HAIRLINE[i + 1][0]) i++;
  const [a, b] = [HAIRLINE[i], HAIRLINE[i + 1]];
  return lerp(a[1], b[1], clamp((az - a[0]) / (b[0] - a[0]), 0, 1));
}
/** Dicke der Frisur über der Kopfhaut in Richtung n (≤ 0: keine Haare). */
function hairThickness(style: HairStyle, n: THREE.Vector3): number {
  const az = Math.atan2(Math.abs(n.x), n.z), top = smoothstep(n.y, 0.3, 1);
  const up = (limit: number, t: number, soft = 0.22) => t * smoothstep(n.y - limit, -0.04, soft) - 0.005;
  switch (style) {
    case 2: return up(hairline(az), 0.021 + 0.008 * top);
    case 3: return up(az < 1.5 ? 0.34 : 0.12, 0.016 + 0.012 * top, 0.1);
    case 4: case 5: return up(hairline(az), 0.013 + 0.004 * top);
    case 6: return up(hairline(az) + 0.03, 0.042 + 0.014 * top, 0.3);
    case 7: return up(hairline(az) - (az > 0.9 ? 0.1 : 0.12), 0.026 + 0.006 * top);
    case 8: return up(hairline(az), 0.013 + 0.02 * top * (0.6 + 0.6 * smoothstep(n.z, -0.6, 0.6)) * (n.x > -0.3 ? 1 : 0.45));
    case 9: return up(az < 1.2 ? 0.36 : 0.02, 0.02 + 0.014 * top, 0.08);
    case 10: return Math.min(up(hairline(az), 0.013), 0.013 * smoothstep(0.62 - n.y, 0, 0.2) - 0.005);
    case 11: return 0.019 * smoothstep(Math.acos(clamp(n.z * 0.995 - n.y * 0.1, -1, 1)), 0.82, 1.05) - 0.005;
    default: return up(hairline(az), 0.013 + 0.008 * top);
  }
}

/** Kopfform als Kugelnetz; mit `thick` nur die Schale, wo Haare oder Stoff sitzen. */
function skull(far: boolean, thick?: (n: THREE.Vector3) => number) {
  const g = new THREE.SphereGeometry(1, far ? 8 : 16, far ? 6 : 12), p = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3(), o = new THREE.Vector3(), t: number[] = [];
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); t.push(thick ? thick(v) : 0); headAt(v, t[i], o); p.setXYZ(i, o.x, o.y, o.z); }
  if (thick) { const ix = g.index!.array, keep: number[] = []; for (let i = 0; i < ix.length; i += 3) if (Math.max(t[ix[i]], t[ix[i + 1]], t[ix[i + 2]]) > 0) keep.push(ix[i], ix[i + 1], ix[i + 2]); g.setIndex(keep); }
  g.computeVertexNormals();
  return g.translate(0, BODY.headY, 0.004);
}

/** Schoß von Mantel oder Rock: hängt am Becken und folgt nach unten den Oberschenkeln. */
function flare(y1: number, y0: number, w1: number, w0: number, far: boolean) {
  const rings: Ring[] = [];
  for (let k = 0, n = far ? 2 : 5; k <= n; k++) { const u = k / n; rings.push([lerp(y0, y1, u), lerp(w0, w1, u), lerp(w0, w1, u) * 0.76, lerp(w0, w1, u) * 0.78]); }
  return loft(rings, far ? 6 : 14);
}
const flareSkin: Skin = (v) => {
  const u = 0.92 * smoothstep(0.88 - v.y, 0, 0.22), s = smoothstep(v.x, -0.1, 0.1), l = u * (1 - s);
  return [BONE.root, BONE.legR, (u * s) / (1 - l), BONE.legL, l];
};

/** Schnitt des Oberteils: 0 fällt über die Hose, 1 eingesteckt (Gürtel sichtbar, Kragen), 2 Jacke, 3 Kapuzenpulli, 4 Mantel. */
const cutOf = (top: TopStyle) => (top === 2 || top === 6 ? 1 : top === 3 ? 2 : top === 4 ? 3 : top === 7 ? 4 : 0);

/** `far`: grobe Fassung für die Ferne (gleiches Skelett, weniger Segmente, ohne Finger, Gesichtsteile und Kleinteile). */
function bodyParts(l: BodyLook, far: boolean): THREE.BufferGeometry[] {
  const B = BODY, parts: THREE.BufferGeometry[] = [];
  const round = far ? 6 : 14, limb = far ? 4 : 8, cut = cutOf(l.top);
  const spine = fixed(BONE.spine), torsoSkin = joint(BONE.root, BONE.spine, 0.95, 1.12);
  const top = () => CLOTH_TORSO + (l.top || 9); // 9 = schlicht (nur Falten)

  // Rumpf: Taille, Brustkorb, Schultern mit Trapezmuskel zum Hals; Jacke und Pulli sitzen weiter als das eingesteckte Hemd
  const e = cut === 1 ? 0 : cut === 0 ? 0.004 : 0.01, hem = cut === 1 ? 0.89 : 0.855;
  const rings: Ring[] = [
    [hem, cut === 1 ? 0.15 : 0.17 + e * 0.4, cut === 1 ? 0.1 : 0.117, cut === 1 ? 0.098 : 0.122], [0.95, 0.15 + e * 1.4, 0.101 + e, 0.092 + e], [1.03, 0.148 + e, 0.101 + e, 0.09 + e], [1.12, 0.163 + e, 0.108 + e, 0.1 + e],
    [1.21, 0.181 + e, 0.117 + e, 0.112 + e], [1.285, 0.196 + e, 0.106 + e, 0.114 + e], [1.33, 0.194 + e, 0.082 + e, 0.102 + e], [1.358, 0.18 + e, 0.068 + e, 0.09 + e], [1.384, 0.128 + e, 0.06 + e, 0.078 + e], [1.4, 0.096 + e, 0.058 + e, 0.074 + e], [1.415, 0.06, 0.05, 0.056],
  ];
  parts.push(finish(loft(far ? rings.filter((_, i) => [0, 2, 4, 6, 10].includes(i)) : rings, round), (v) => (v.y > 1.39 ? dark(l.shirt, 0.8) : l.shirt), torsoSkin, 0, top, l.accent));
  // Becken und Gürtel (Hosenfarbe), Gürtelschnalle
  const pelvis: Ring[] = [[0.73, 0.12, 0.07, 0.08], [0.765, 0.166, 0.1, 0.112], [0.82, 0.168, 0.108, 0.12], [0.872, 0.16, 0.106, 0.11], [0.878, 0.162, 0.109, 0.111], [0.907, 0.16, 0.108, 0.108]];
  parts.push(finish(loft(far ? pelvis.filter((_, i) => i !== 1 && i !== 3) : pelvis, round), (v) => (v.y > 0.874 ? 0x1c1a18 : l.pants), (v) => (v.y < 0.77 ? [BONE.root, v.x < 0 ? BONE.legL : BONE.legR, 0.5] : [BONE.root, BONE.root, 0]), 0, (v) => (v.y > 0.874 ? 0 : CLOTH_PELVIS + Math.min(l.legs, 1))));
  if (!far && cut === 1) parts.push(finish(new THREE.BoxGeometry(0.046, 0.03, 0.012).translate(0, 0.892, 0.109), 0xb8a46a, fixed(BONE.root)));
  if (l.legs === 2) parts.push(finish(flare(0.9, 0.47, 0.168, 0.205, far), l.pants, flareSkin, 0, () => CLOTH_SKIRT));
  if (cut === 4) parts.push(finish(flare(0.94, 0.5, 0.174, 0.216, far), l.shirt, flareSkin, 0, () => CLOTH_COAT, l.accent));
  // Kragen (Hemd, Jacke, Mantel), Kapuze im Nacken
  if (!far && cut && cut !== 3) {
    const t = cut === 1 ? 0 : 0.008;
    parts.push(finish(lathe([[0.062 + t, 1.385], [0.07 + t, 1.4], [0.064 + t, 1.43 + t], [0.054 + t, 1.43 + t], [0.052, 1.4]], 10, 1.05, 1).translate(0, 0, 0.002), dark(l.shirt, cut === 1 ? 1.08 : 0.82), spine));
  }
  if (cut === 3) parts.push(finish(new THREE.SphereGeometry(1, far ? 5 : 10, far ? 3 : 6).scale(0.105, 0.05, 0.07).rotateX(0.35).translate(0, 1.378, -0.072), dark(l.shirt, 0.9), spine));
  // Hals mit Ansatz auf den Schultern
  parts.push(finish(loft([[1.375, 0.062, 0.05, 0.062], [1.41, 0.053, 0.048, 0.056, -0.002], [1.48, 0.051, 0.05, 0.056, 0]], far ? 5 : 10), l.skin, joint(BONE.spine, BONE.head, 1.43, 1.47)));

  // Kopf; Nase mit Rücken und Flügeln, Ohren
  parts.push(finish(skull(far), l.skin, fixed(BONE.head), 1, () => 0, recording ? roleHex(ROLE.brow) : browColor(l)));
  if (!far) {
    const nose = new THREE.BufferGeometry(), P = [[0, 0.016, 0.104], [0, -0.02, 0.13], [0.009, 0.004, 0.102], [-0.009, 0.004, 0.102], [0.0155, -0.028, 0.106], [-0.0155, -0.028, 0.106], [0, -0.032, 0.11]];
    nose.setAttribute('position', new THREE.Float32BufferAttribute(P.flat(), 3));
    nose.setIndex([0, 1, 2, 0, 3, 1, 2, 1, 4, 3, 5, 1, 4, 1, 6, 5, 6, 1]);
    nose.computeVertexNormals();
    parts.push(finish(nose.translate(0, B.headY, 0), l.skin, fixed(BONE.head)));
    for (const sx of [-1, 1]) parts.push(finish(new THREE.SphereGeometry(0.024, 6, 5).scale(0.42, 1.05, 0.72).rotateY(sx * 0.35).translate(sx * 0.097, B.headY - 0.004, -0.008), dark(l.skin, 0.9), fixed(BONE.head)));
  }

  // Arme: Oberarm, Ellbogen, Unterarm, Hand mit Daumen; Ärmel kurz oder lang
  for (const sx of [-1, 1]) {
    const a = sx < 0 ? BONE.armL : BONE.armR, e = sx < 0 ? BONE.elbowL : BONE.elbowR;
    const sy = B.shoulderY, el = sy - B.upperArm, wr = el - B.foreArm, x = sx * B.shoulderX;
    const se = l.shortSleeves ? el + 0.12 : wr + 0.015;
    const arm = lathe(([[0.0, wr], [0.03, wr], [0.036, wr + 0.08], [0.04, el - 0.02], [0.042, el + 0.03], [0.05, el + 0.15], [0.056, sy - 0.05], [0.053, sy - 0.015], [0.04, sy + 0.012], [0.02, sy + 0.026], [0.0, sy + 0.03], [0.0, se - 0.004], [0.0, se + 0.004]] as [number, number][]).map(([r, y]): [number, number] => [r, y]).sort((p, q) => p[1] - q[1]).map(([r, y], i, all) => [r || (i === 0 || i === all.length - 1 ? 0 : radiusAt(all, y)), y]), limb, 1, 1.05);
    { const p = arm.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + x - sx * armShift(p.getY(i))); }
    const sleeveEnd = l.shortSleeves ? el + 0.12 : wr + 0.015;
    parts.push(finish(arm, (v) => (v.y > sleeveEnd ? l.shirt : v.y > sleeveEnd - 0.012 && !l.shortSleeves ? dark(l.shirt, 0.75) : l.skin), joint(a, e, el + 0.03, el - 0.04), 0, (v) => (v.y > sleeveEnd ? CLOTH_SLEEVE + l.top : 0), l.accent));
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
    const leg = lathe(([[0.0, ankle], [0.04, ankle], [0.045, ankle + 0.1], [0.058, knee - 0.12], [0.052, knee - 0.02], [0.055, knee + 0.04], [0.073, knee + 0.2], [0.078, hip - 0.06], [0.0, hip + 0.02], [0.0, ce - 0.004], [0.0, ce + 0.004]] as [number, number][]).sort((p, q) => p[1] - q[1]).map(([r, y], i, all) => [r || (i === 0 || i === all.length - 1 ? 0 : radiusAt(all, y)), y]), limb, 1, 1.05);
    { const p = leg.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) + x); p.setZ(i, p.getZ(i) - 0.012 * Math.exp(-(((y - 0.28) / 0.09) ** 2)) + 0.006 * Math.exp(-(((y - 0.62) / 0.12) ** 2))); } } // Wade hinten, Oberschenkel vorn
    const shortEnd = knee + 0.06;
    parts.push(finish(leg, (v) => (l.shorts && v.y < shortEnd ? l.skin : v.y < ankle + 0.05 ? dark(l.pants, 0.85) : l.pants), joint(a, k, knee + 0.04, knee - 0.04), 0, (v) => (l.shorts && v.y < shortEnd ? 0 : CLOTH_LEG + Math.min(l.legs, 1))));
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

  return parts;
}

/** Frisur oder Kopfbedeckung. */
function hairParts(l: BodyLook, far: boolean): THREE.BufferGeometry[] {
  const st = l.hairStyle, B = BODY, parts: THREE.BufferGeometry[] = [], h = fixed(BONE.head), mark = st === 6 ? -2 : st === 9 ? -3 : st === 3 || st === 11 ? 0 : -1;
  if (!st) return parts;
  parts.push(finish(skull(far, (n) => hairThickness(st, n)), l.hair, h, mark));
  const ball = (x: number, y: number, z: number, rx: number, ry: number, rz: number) => new THREE.SphereGeometry(1, far ? 5 : 9, far ? 4 : 7).scale(rx, ry, rz).translate(x, B.headY + y, z);
  const falls = joint(BONE.head, BONE.spine, B.headY - 0.07, B.headY - 0.2);
  if (st === 2) parts.push(finish(loft([[B.headY - 0.235, 0.07, 0.02, 0.026, -0.082], [B.headY - 0.2, 0.104, 0.036, 0.04, -0.072], [B.headY - 0.1, 0.108, 0.05, 0.062, -0.05], [B.headY + 0.02, 0.112, 0.055, 0.08, -0.04], [B.headY + 0.07, 0.08, 0.04, 0.06, -0.04]], far ? 6 : 12), l.hair, falls, mark));
  if (st === 7) parts.push(finish(loft([[B.headY - 0.125, 0.1, 0.06, 0.07, -0.03], [B.headY - 0.1, 0.115, 0.068, 0.085, -0.03], [B.headY + 0.02, 0.118, 0.062, 0.09, -0.034], [B.headY + 0.07, 0.09, 0.04, 0.07, -0.034]], far ? 6 : 12), l.hair, h, mark));
  if (st === 4) parts.push(finish(loft([[B.headY - 0.17, 0.008, 0.008, 0.008, -0.15], [B.headY - 0.1, 0.026, 0.02, 0.022, -0.162], [B.headY - 0.02, 0.032, 0.026, 0.028, -0.158], [B.headY + 0.04, 0.024, 0.02, 0.024, -0.136], [B.headY + 0.065, 0.012, 0.014, 0.01, -0.118]], far ? 4 : 8), l.hair, h, mark));
  if (st === 5) parts.push(finish(ball(0, 0.072, -0.1, 0.044, 0.04, 0.04), l.hair, h, mark));
  if (st === 3) parts.push(finish(new THREE.CylinderGeometry(0.083, 0.09, 0.01, far ? 6 : 12, 1, false, -Math.PI / 2, Math.PI).scale(1, 1, 1.05).rotateX(0.1).translate(0, B.headY + 0.046, 0.072), dark(l.hair, 0.8), h));
  if (st === 9) parts.push(finish(ball(0, 0.158, -0.012, 0.026, 0.024, 0.026), dark(l.hair, 1.15), h, mark));
  if (st === 11) parts.push(finish(loft([[B.headY - 0.23, 0.135, 0.1, 0.115, -0.01], [B.headY - 0.18, 0.12, 0.092, 0.1, -0.008], [B.headY - 0.13, 0.085, 0.085, 0.085, 0.004], [B.headY - 0.1, 0.08, 0.06, 0.09, 0]], far ? 6 : 12), dark(l.hair, 0.93), joint(BONE.head, BONE.spine, B.headY - 0.1, B.headY - 0.19)));
  return parts;
}

/** Tasche mit Riemen (Farbe `bagColor`). */
function bagParts(l: BodyLook, far: boolean): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [], c = l.bagColor ?? 0x3a3f48, spine = fixed(BONE.spine);
  const add = (g: THREE.BufferGeometry, f: number, s: Skin) => parts.push(finish(g, dark(c, f), s));
  const r = far ? 5 : 8;
  if (l.bag === 1) {
    add(loft([[1.0, 0.1, 0.04, 0.05, -0.15], [1.03, 0.125, 0.045, 0.075, -0.15], [1.2, 0.125, 0.045, 0.07, -0.15], [1.31, 0.1, 0.04, 0.045, -0.145], [1.34, 0.05, 0.02, 0.02, -0.14]], far ? 6 : 12), 1, spine);
    if (!far) add(loft([[1.04, 0.07, 0.01, 0.02, -0.215], [1.07, 0.085, 0.01, 0.03, -0.215], [1.15, 0.08, 0.01, 0.022, -0.215]], 8), 0.8, spine); // Vorfach
    for (const sx of [-1, 1]) { // Träger: vorn herunter, oben über die Schulter
      add(new THREE.BoxGeometry(0.034, 0.24, 0.012).rotateX(-0.12).translate(sx * 0.105, 1.2, 0.118), 0.7, spine);
      add(new THREE.BoxGeometry(0.034, 0.014, 0.2).rotateX(0.05).rotateZ(-sx * 0.5).translate(sx * 0.108, 1.352, 0.0), 0.7, spine);
    }
  } else if (l.bag === 2) {
    add(loft([[0.74, 0.03, 0.1, 0.1], [0.76, 0.04, 0.115, 0.115], [0.9, 0.036, 0.115, 0.115], [0.93, 0.02, 0.1, 0.1]], r).translate(0.2, 0, -0.07), 1, fixed(BONE.root));
    if (!far) add(new THREE.BoxGeometry(0.012, 0.09, 0.2).translate(0.242, 0.87, -0.07), 0.82, fixed(BONE.root)); // Überschlag
    const strap = new THREE.TorusGeometry(1, 0.02, 4, far ? 8 : 20).scale(1, 1, 0.9), p = strap.attributes.position as THREE.BufferAttribute;
    // Riemen quer über Brust und Rücken: Ring um den Rumpf, schräg von der Schulter zur Hüfte
    for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getY(i), p.getX(i)), k = Math.hypot(p.getX(i), p.getY(i)) - 1, u = (1 - Math.cos(a)) / 2; p.setXYZ(i, lerp(0.19, -0.085, u) , lerp(0.9, 1.368, u) + p.getZ(i), Math.sin(a) * lerp(0.145, 0.128, u) * (1 + k * 0.35) - 0.004); }
    strap.computeVertexNormals();
    add(strap, 0.7, joint(BONE.root, BONE.spine, 0.95, 1.12));
  } else if (l.bag === 3) {
    const x = -BODY.shoulderX - 0.004, e = fixed(BONE.elbowL);
    add(loft([[0.4, 0.05, 0.13, 0.13], [0.42, 0.055, 0.14, 0.14], [0.64, 0.045, 0.15, 0.15], [0.645, 0.03, 0.14, 0.14]], r).translate(x, 0, 0.01), 1, e);
    if (!far) for (const sz of [-1, 1]) add(new THREE.BoxGeometry(0.01, 0.125, 0.012).rotateX(-sz * 0.5).translate(x, 0.695, 0.01 + sz * 0.034), 0.65, e);
  }
  return parts;
}

/** Brauen und Bart: natürliche Haarfarbe, unter Mützen und Tüchern dunkelbraun. */
const browColor = (l: BodyLook) => (l.hairStyle === 3 || l.hairStyle === 9 || l.hairStyle === 11 ? 0x2a1c12 : l.hair);

/**
 * Statur und Kopfmerkmale auf die fertige Form anwenden: Breite je Höhe, Bauch, Brust, Arm- und Beinstärke. Die Vorlagen
 * kommen dadurch mit einer Form je Kleidungsschnitt aus.
 */
function shapeBody(g: THREE.BufferGeometry, l: BodyLook) {
  const pos = g.getAttribute('position').array as Float32Array, si = g.getAttribute('skinIndex').array as Uint16Array, hd = g.getAttribute('aHead').array as Float32Array;
  const f = l.female ? 1 : 0, gi = l.girth ?? 0, fat = Math.max(0, gi);
  const mark = 1 + f + (l.old ? 2 : 0) + (l.beard ? 4 : 0) + (l.glasses ? 8 : 0) + (l.seed ?? 0.3) * 0.97;
  const bump = (y: number, c: number, r: number) => Math.exp(-(((y - c) / r) ** 2));
  for (let i = 0; i < pos.length / 3; i++) {
    const o = i * 3, x = pos[o], y = pos[o + 1], z = pos[o + 2], b = si[i * 4], sx = x < 0 ? -1 : 1;
    if (hd[i * 4 + 3] > 0) { hd[i * 4 + 3] = mark; if (f && y < BODY.headY) pos[o] = x * (1 - 0.09 * clamp((BODY.headY - y) / 0.1, 0, 1)); continue; }
    if (b === BONE.head || b === BONE.footL || b === BONE.footR) continue;
    if (b >= BONE.armL && b <= BONE.elbowR) { // Arm um seine Achse stärker oder schmaler, Schulter rückt mit
      const ax = sx * (BODY.shoulderX - armShift(y)), k = 1 + 0.13 * gi - 0.13 * f;
      pos[o] = ax + (x - ax) * k + sx * (0.02 * fat - 0.016 * f); pos[o + 2] = z * k;
    } else if (b >= BONE.legL && b <= BONE.kneeR) {
      const ax = sx * BODY.hipX, k = 1 + 0.12 * gi - 0.05 * f * smoothstep(0.6 - y, 0, 0.3);
      pos[o] = ax + (x - ax) * k; pos[o + 2] = z * k;
    } else {
      const shoulder = smoothstep(y, 1.12, 1.3), hip = 1 - smoothstep(y, 0.86, 1.02), neck = smoothstep(y, 1.34, 1.4);
      const k = 1 + (0.11 * gi - f * (0.09 * shoulder + 0.1 * (1 - shoulder) * (1 - hip) - 0.05 * hip)) * (1 - neck) - 0.12 * f * neck;
      pos[o] = x * k;
      pos[o + 2] = z * (1 + (0.1 * gi - 0.04 * f) * (1 - neck) - 0.12 * f * neck) + (z > 0.03 ? 0.06 * fat * bump(y, 1.0, 0.11) + 0.02 * f * bump(y, 1.2, 0.05) * bump(Math.abs(x), 0.075, 0.05) : 0);
    }
  }
}

/** Direkter Aufbau ohne Vorlagen. */
export function buildBodyGeometry(l: BodyLook, far = false): THREE.BufferGeometry {
  const parts = [...bodyParts(l, far), ...hairParts(l, far), ...bagParts(l, far)];
  const g = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  shapeBody(g, l);
  return g;
}

const ATTRS = ['position', 'normal', 'color', 'skinIndex', 'skinWeight', 'aHead', 'aCloth', 'aRole'] as const;
type Template = Record<(typeof ATTRS)[number], Float32Array | Uint16Array>;
const templates = new Map<string, Template | null>();

/** Vorlage eines Bausteins (Körper, Frisur, Tasche): je Form einmal gebaut, Farben je Rolle aufgezeichnet. */
function template(kind: string, build: (l: BodyLook, far: boolean) => THREE.BufferGeometry[], l: BodyLook, far: boolean): Template | null {
  const key = `${kind}|${far ? 1 : 0}`;
  let t = templates.get(key);
  if (t !== undefined) return t;
  recording = true;
  try {
    const parts = build({
      ...l, shirt: roleHex(ROLE.shirt), pants: roleHex(ROLE.pants), skin: roleHex(ROLE.skin), hair: roleHex(ROLE.hair), shoes: roleHex(ROLE.shoes), accent: roleHex(ROLE.accent), bagColor: roleHex(ROLE.bag),
    }, far);
    const g = parts.length ? mergeGeometries(parts)! : null;
    parts.forEach((p) => p.dispose());
    t = g && Object.fromEntries(ATTRS.map((n) => [n, g.getAttribute(n).array])) as Template;
  } finally { recording = false; }
  templates.set(key, t);
  return t;
}

/**
 * Wie `buildBodyGeometry`, aber aus Vorlagen zusammengesetzt, umgefärbt und auf die Statur gebracht (Passanten und Verkehr
 * erzeugen Figuren laufend). Ergebnis gehört dem Aufrufer (eigene Puffer, darf entsorgt werden).
 */
export function bodyGeometryFor(l: BodyLook, far = false): THREE.BufferGeometry {
  const ts = [
    template(`k${cutOf(l.top)}|${l.shortSleeves ? 1 : 0}|${l.shorts ? 1 : 0}|${l.legs === 2 ? 1 : 0}`, bodyParts, l, far),
    template(`h${l.hairStyle}`, hairParts, l, far), template(`t${l.bag ?? 0}`, bagParts, l, far),
  ].filter((t): t is Template => !!t);
  const g = new THREE.BufferGeometry(), n = ts.reduce((a, t) => a + t.position.length / 3, 0);
  for (const name of ATTRS) {
    if (name === 'aRole') continue;
    const size = name === 'position' || name === 'normal' || name === 'color' ? 3 : 4;
    const a = name === 'skinIndex' ? new Uint16Array(n * 4) : new Float32Array(n * size);
    let at = 0; for (const t of ts) { a.set(t[name], at); at += t[name].length; }
    g.setAttribute(name, new THREE.BufferAttribute(a, size));
  }
  const colors = g.getAttribute('color').array as Float32Array, cl = g.getAttribute('aCloth').array as Float32Array;
  const pal = [0, l.shirt, l.pants, l.skin, l.hair, l.shoes, l.accent, l.bagColor ?? 0x3a3f48, browColor(l)].map((c) => new THREE.Color(c));
  let i = 0;
  for (const t of ts) for (let k = 0; k < t.aRole.length; k += 3, i++) {
    const c = pal[t.aRole[k]], f = t.aRole[k + 1];
    if (t.aRole[k] > 0) { colors[i * 3] = c.r * f; colors[i * 3 + 1] = c.g * f; colors[i * 3 + 2] = c.b * f; }
    const x = cl[i * 4]; // Muster: Art des Teils (Zehner) aus der Vorlage, Stil aus dem Look
    cl[i * 4] = x < 10 ? (x > 0 ? l.top || 9 : 0) : x < 20 ? CLOTH_SLEEVE + l.top : x < 30 ? CLOTH_LEG + Math.min(l.legs, 1) : x < 40 ? CLOTH_PELVIS + Math.min(l.legs, 1) : x;
    const a = pal[t.aRole[k + 2]], on = t.aRole[k + 2] > 0 ? 1 : 0;
    cl[i * 4 + 1] = a.r * on; cl[i * 4 + 2] = a.g * on; cl[i * 4 + 3] = a.b * on;
  }
  shapeBody(g, l);
  return g;
}

/** Gemeinsames Material aller Figuren: Vertexfarben, Gesicht (Augen, Brauen, Mund) aus aHead im Shader. */
export const bodyMat = (() => {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = waterTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aHead;\nattribute vec4 aCloth;\nvarying vec4 vHead;\nvarying vec4 vCloth;\nvarying vec3 vObj;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHead = aHead;\nvCloth = aCloth;\nvObj = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nvarying vec4 vHead;\nvarying vec4 vCloth;\nvarying vec3 vObj;')
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        {
          // Kleidung: Muster in Ruhelage-Koordinaten (vObj), bewegt sich mit der Haut
          int pc = int(vCloth.x + 0.5);
          vec3 acc = vCloth.yzw, p = vObj;
          bool front = p.z > 0.0;
          int t = pc < 10 ? pc : pc < 20 ? pc - 10 : -1;
          if (t == 1 && fract(p.y * 14.0) < 0.4) diffuseColor.rgb = acc; // Streifen
          if (t == 5) { float a = step(fract(p.x * 12.0 + 0.5), 0.3), b = step(fract(p.y * 12.0), 0.3); diffuseColor.rgb = mix(diffuseColor.rgb, acc, 0.45 * max(a, b) + 0.25 * a * b); } // Karo
          if (pc == 2) { // Hemd: Knopfleiste mit Knöpfen, Brusttasche
            if (front && abs(p.x) < 0.014) { diffuseColor.rgb *= 0.88; if (abs(p.x) < 0.007 && fract((p.y - 0.9) * 11.0) < 0.2) diffuseColor.rgb = acc; }
            if (front && p.x > 0.045 && p.x < 0.11 && p.y > 1.16 && p.y < 1.25 && (min(min(p.x - 0.045, 0.11 - p.x), p.y - 1.16) < 0.005 || abs(p.y - 1.235) < 0.003)) diffuseColor.rgb *= 0.78;
            
          }
          if (pc == 3 || pc == 7) { // offene Jacke, Mantel: Shirt darunter, dunkle Kanten, Taschenschlitze
            float w = 0.028 + max(p.y - 0.95, 0.0) * 0.14;
            if (front && p.y > 0.93 && abs(p.x) < w) diffuseColor.rgb = acc;
            else if (front && p.y > 0.93 && abs(p.x) < w + 0.01) diffuseColor.rgb *= 0.68;
            if (front && abs(abs(p.x) - 0.1) < 0.032 && abs(p.y - 1.01) < 0.004) diffuseColor.rgb *= 0.55;
            if (pc == 3 && p.y < 0.885) diffuseColor.rgb *= 0.78; // Bund
          }
          if (pc == 40 && front && abs(p.x) < 0.02) diffuseColor.rgb *= 0.5; // Mantelschlitz
          if (pc == 4) { // Kapuzenpulli: Kängurutasche, Kordeln, Bündchen, Kapuze im Nacken
            if (front && abs(p.x) < 0.09 && p.y > 0.9 && p.y < 1.05 && min(0.09 - abs(p.x), min(p.y - 0.9, 1.05 - p.y)) < 0.006) diffuseColor.rgb *= 0.72;
            if (front && abs(abs(p.x) - 0.035) < 0.004 && p.y > 1.2 && p.y < 1.37) diffuseColor.rgb = acc;
            if (p.y < 0.905) diffuseColor.rgb *= 0.82;
            if (p.y > 1.32 && !front) diffuseColor.rgb *= 0.8;
          }
          if (pc == 6 && (abs(p.y - 1.0) < 0.022 || abs(p.y - 1.13) < 0.022)) diffuseColor.rgb = acc; // Reflexstreifen
          if ((pc == 12 || pc == 13 || pc == 14 || pc == 17) && p.y < 0.86) diffuseColor.rgb *= 0.78; // Bündchen am Handgelenk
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
          if (pc > 0) { // Falten: an Ellbogen, Taille, Knien und Saum, dazu senkrechter Fall bei Mantel und Rock
            #define BUMP(c, r) exp(-pow((p.y - c) / r, 2.0))
            float m = pc < 10 ? 0.35 + 0.8 * BUMP(0.98, 0.07) + 0.5 * BUMP(1.27, 0.05) : pc < 20 ? 0.2 + BUMP(1.06, 0.06) + 0.8 * BUMP(0.86, 0.05) + 0.6 * BUMP(1.27, 0.05) : pc < 40 ? 0.2 + BUMP(0.44, 0.07) + 1.1 * BUMP(0.12, 0.05) + 0.9 * BUMP(0.78, 0.05) : 0.0;
            float f = sin(p.y * 95.0 + 2.6 * sin(p.x * 27.0 + p.z * 21.0) + p.x * 30.0) * (0.55 + 0.45 * sin(p.x * 19.0 - p.z * 33.0 + p.y * 14.0));
            float fall = pc >= 40 ? sin(atan(p.x, p.z) * 15.0 + 1.5 * sin(p.y * 9.0)) * smoothstep(0.9, 0.62, p.y) : 0.0;
            diffuseColor.rgb *= 1.0 + 0.15 * m * f + 0.13 * fall;
          }
        }
        if (vHead.w < -0.5) { // Haar: Strähnen und Glanzband, Locken, Strickrippen
          vec3 h = vHead.xyz; float a = atan(h.x, h.z);
          if (vHead.w > -1.5) diffuseColor.rgb *= 0.86 + 0.13 * sin(a * 46.0 + h.y * 60.0 + 2.0 * sin(h.y * 40.0 + a * 5.0)) + 0.1 * sin(a * 19.0 - h.y * 25.0) + 0.3 * exp(-pow((h.y - 0.075) / 0.018, 2.0));
          else if (vHead.w > -2.5) diffuseColor.rgb *= 0.85 + 0.3 * sin(h.x * 190.0 + 2.0 * sin(h.y * 130.0)) * sin(h.y * 170.0 + 2.0 * sin(h.z * 150.0)) * sin(h.z * 180.0 + 1.0);
          else diffuseColor.rgb *= h.y < 0.07 ? 0.82 + 0.1 * sin(a * 60.0) : 0.95 + 0.1 * sin(a * 44.0);
        }
        if (vHead.w > 0.5 && vHead.z > -0.02) {
          int fl = int(vHead.w) - 1;
          bool fem = (fl & 1) > 0, old = (fl & 2) > 0;
          float sd = fract(vHead.w);
          vec2 q = vHead.xy;
          vec3 skin = diffuseColor.rgb, hairC = vCloth.yzw;
          float ax = abs(q.x), ex = ax - 0.035, ey = q.y - 0.012;
          // Haut: Augenhöhlen, Wangen, Schatten unter Nase und Unterlippe
          skin *= 1.0 - 0.2 * smoothstep(0.03, 0.006, length(vec2(ex, (ey - 0.002) * 1.3)));
          skin *= mix(vec3(1.0), vec3(1.05, 0.9, 0.88), 0.7 * smoothstep(0.032, 0.0, length(vec2(ax - 0.05, q.y + 0.026))));
          skin *= 1.0 - 0.2 * smoothstep(0.014, 0.0, length(vec2(q.x * 0.7, q.y + 0.037))) - 0.16 * smoothstep(0.016, 0.0, length(vec2(q.x * 0.6, (q.y + 0.067) * 1.6)));
          if (old && vHead.z > 0.04) { // Falten: Stirn, Mundwinkel, Augenwinkel
            if (ax < 0.042 && abs(fract((q.y - 0.05) * 95.0 + 12.0 * q.x * q.x) - 0.5) < 0.1 && q.y > 0.05 && q.y < 0.078) skin *= 0.84;
            if (q.y < -0.026 && q.y > -0.062 && abs(ax - 0.019 - (-0.026 - q.y) * 0.45) < 0.0016) skin *= 0.76;
            if (ex > 0.02 && ex < 0.034 && abs(abs(ey) - (ex - 0.02) * 0.4) < 0.0011) skin *= 0.82;
          }
          float lw = fem ? 0.021 : 0.024, lx = q.x / lw, lu = 1.0 - lx * lx, my = q.y + 0.053 - 0.0022 * lx * lx;
          bool lips = lu > 0.0 && my < 0.0062 * lu && my > -0.0078 * lu && vHead.z > 0.05;
          // Bart: Stoppeln oder Vollbart, an den Wangen hoch bis zu den Koteletten
          if ((fl & 4) > 0 && !lips) {
            float edge = -0.04 + max(ax - 0.028, 0.0) * 0.85;
            float k = smoothstep(edge + 0.006, edge - 0.004, q.y) * (sd > 0.45 ? 0.86 : 0.3);
            skin = mix(skin, hairC * (0.88 + 0.07 * sin(q.x * 900.0 + 300.0 * q.y)), k);
          }
          if (lips) {
            skin = mix(skin, skin * vec3(0.98, 0.6, 0.58), fem ? 0.9 : 0.5);
            if (my < -0.001) skin *= 1.08;
            if (abs(my) < 0.0011) skin *= 0.5;
          }
          if (vHead.z > 0.045) {
            // Brauen in Haarfarbe
            float by = q.y - (fem ? 0.0355 : 0.033) + ex * ex * 9.0 + ex * 0.06;
            if (abs(ex) < 0.0195 && abs(by) < (fem ? 0.0021 : 0.0034) * (1.0 - 0.5 * smoothstep(0.0, 0.02, ex))) skin = mix(skin, hairC * 0.75, 0.82);
            // Augen: mandelförmig, Iris unter dem Oberlid, Lidschlag, wandernder Blick
            float bt = fract(uTime / (3.0 + 2.5 * sd) + sd * 7.0), open = smoothstep(0.006, 0.02, abs(bt - 0.5));
            float eu = 1.0 - pow(ex / 0.0165, 2.0), up = (fem ? 0.0082 : 0.0072) * eu * open, lo = -0.0052 * eu;
            up = mix(lo * 0.6, up, open);
            if (eu > 0.0 && ey < up && ey > lo) {
              float gz = 0.0042 * sin(floor(uTime * 0.35 + sd * 9.0) * 2.4 + sd * 20.0);
              vec2 e = vec2(q.x - sign(q.x) * 0.035 - gz, ey - 0.0012);
              float r = length(e);
              vec3 iris = sd < 0.55 ? vec3(0.17, 0.09, 0.04) : sd < 0.75 ? vec3(0.2, 0.36, 0.5) : sd < 0.88 ? vec3(0.2, 0.32, 0.18) : vec3(0.3, 0.33, 0.35);
              skin = vec3(0.8, 0.77, 0.73) * (1.0 - 0.25 * smoothstep(0.008, 0.016, abs(ex)));
              if (r < 0.0066) skin = iris * (r > 0.0054 ? 0.5 : 1.0);
              if (r < 0.0028) skin = vec3(0.02);
              if (length(e - vec2(0.002, 0.0026)) < 0.0013) skin = vec3(0.95);
              skin *= 1.0 - 0.45 * smoothstep(up - 0.0035, up, ey);
            }
            if (eu > -0.2 && abs(ey - max(up, lo)) < (fem ? 0.0015 : 0.001)) skin *= fem ? 0.2 : 0.42; // Lidkante
            if ((fl & 8) > 0) { // Brille
              float rim = abs(length(vec2(ex, ey * 1.18)) - 0.0215);
              if (rim < 0.0016 || (ax < 0.0145 && abs(ey - 0.004) < 0.0014)) skin = vec3(0.03);
            }
          } else if ((fl & 8) > 0 && abs(ey - 0.004) < 0.0015) skin = vec3(0.03); // Brillenbügel
          diffuseColor.rgb = skin;
        }`);
  };
  m.customProgramCacheKey = () => 'human-body-4';
  return m;
})();
