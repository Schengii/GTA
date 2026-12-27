import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { waterTime } from '../render/materials';
import { ownRandom } from '../ownRandom';
import { figurePart } from './figureData';

/**
 * Körper einer Figur als ein verformbares Mesh (Skelett statt starrer Quader). Rumpf, Kopf mit Gesichtsrelief, Frisuren,
 * Hände, Glieder, Schuhe, Kragen und Kapuze sind in Blender modelliert (`scripts/blender/figuren.py` → `figures.bin`),
 * Mantel, Rock und Taschen entstehen hier. Farben als Vertexfarben, das Gesicht zeichnet der Shader (aHead: Lage relativ zur Kopfmitte;
 * w ab 1 Kopfhaut mit Merkmalen und Eigenart, -1 Haarbüschel (xyz dann Strähne quer, Länge, Helligkeit), -2 Locken, -3 Strick, -4 Haar in der Ferne, -5 geschoren).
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
export const BONE = { root: 0, head: 1, legL: 2, kneeL: 3, legR: 4, kneeR: 5, armL: 6, elbowL: 7, armR: 8, elbowR: 9, spine: 10, footL: 11, footR: 12, handL: 13, fingersL: 14, handR: 15, fingersR: 16 } as const;

/** Oberteil: 0 schlicht, 1 gestreift, 2 Hemd (Knopfleiste, Brusttasche), 3 offene Jacke, 4 Kapuzenpulli, 5 kariert, 6 Warnkleidung (Reflexstreifen), 7 Mantel. */
export type TopStyle = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
/** Hose: 0 Jeans (Nähte, Taschen), 1 Stoffhose (Bügelfalte), 2 Rock bis zum Knie, 3 Warnhose (Reflexstreifen in der Zweitfarbe). */
export type LegStyle = 0 | 1 | 2 | 3;
/**
 * Frisur: 0 kahl, 1 kurz, 2 lang, 3 Schirmmütze, 4 Pferdeschwanz, 5 Dutt, 6 Locken, 7 Bob, 8 Seitenscheitel,
 * 9 Strickmütze, 10 Haarkranz, 11 Kopftuch, 12 lange Wellen, 13 geschoren, 14 Rastazöpfe.
 */
export type HairStyle = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14;
/** Tasche: 0 keine, 1 Rucksack, 2 Umhängetasche, 3 Tragetasche in der linken Hand. */
export type BagStyle = 0 | 1 | 2 | 3;

/** Zubehör aus Blender, nur in der nahen Fassung. */
export interface Extras {
  /** Sonnenbrille statt der gewöhnlichen Brille (`glasses`). */
  shades?: boolean;
  /** 1 Kopfhörer, 2 Ohrringe. */
  ears?: 1 | 2;
  /** 1 Krawatte (Hemd oder offene Jacke), 2 Halskette, 3 Dienstausweis am Band. */
  neck?: 1 | 2 | 3;
  /** Armbanduhr links (nur bei kurzen Ärmeln zu sehen). */
  watch?: boolean;
  /** Farbe von Krawatte, Ausweisband oder Kopfhörer. */
  color?: number;
}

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
  extras?: Extras;
  /** Farbe der Schutzweste über dem Hemd (ohne: keine). */
  vest?: number;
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
const ROLE = { shirt: 1, pants: 2, skin: 3, hair: 4, shoes: 5, accent: 6, bag: 7, brow: 8, extra: 9 } as const;
const roleHex = (r: number) => r * ROLE_BASE + 1000;
let recording = false;

const tmp = new THREE.Vector3();
const col = new THREE.Color();

/** Teil mit Farbe (fest oder je Punkt), Knochenzuordnung und Kopfmarke anhängen. */
function finish(g: THREE.BufferGeometry, color: number | ((v: THREE.Vector3) => number), skin: Skin, head = 0, cloth: (v: THREE.Vector3) => number = () => 0, accent = 0) {
  const n = g, strand = g.getAttribute('strand')?.array;
  n.deleteAttribute('uv'); n.deleteAttribute('strand');
  if (!n.index) n.setIndex([...Array(n.attributes.position.count).keys()]); // alle Teile indiziert, sonst lassen sie sich nicht verschmelzen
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
    if (strand) hd.set([strand[i * 3], strand[i * 3 + 1], strand[i * 3 + 2], head], i * 4);
    else if (head) hd.set([tmp.x, tmp.y - BODY.headY, tmp.z, head], i * 4);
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

const fixed = (b: number): Skin => () => [b, b, 0];
/** Glied mit Gelenk: oberhalb von j0 ganz Knochen a, unterhalb j1 ganz b, dazwischen weich. */
const joint = (a: number, b: number, j0: number, j1: number): Skin => (v) => [a, b, THREE.MathUtils.clamp((j0 - v.y) / (j0 - j1), 0, 1)];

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
const armShift = (y: number) => 0.054 * smoothstep(y, BODY.shoulderY - BODY.upperArm, BODY.shoulderY);

/** Hand: Finger ab den Knöcheln am eigenen Knochen (krümmen sich um Griffe), Daumen und Handteller am Handgelenk. */
const handSkin = (left: boolean): Skin => (v) => {
  const inner = BODY.shoulderX + 0.004 - Math.abs(v.x), w = BODY.shoulderY - BODY.upperArm - BODY.foreArm - v.y;
  return [left ? BONE.handL : BONE.handR, left ? BONE.fingersL : BONE.fingersR, inner + v.z > 0.043 && w < 0.083 ? 0 : smoothstep(w, 0.046, 0.06)];
};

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
const legCloth = (l: BodyLook) => (l.legs === 3 ? 2 : Math.min(l.legs, 1));
const cutOf = (top: TopStyle) => (top === 2 || top === 6 ? 1 : top === 3 ? 2 : top === 4 ? 3 : top === 7 ? 4 : 0);

/** `far`: grobe Fassung für die Ferne (gleiches Skelett, weniger Segmente, ohne Finger, Gesichtsteile und Kleinteile). */
function bodyParts(l: BodyLook, far: boolean): THREE.BufferGeometry[] {
  const B = BODY, parts: THREE.BufferGeometry[] = [];
  const cut = cutOf(l.top), lod = far ? '_f' : '';
  const part = (name: string, mirror = false) => figurePart(name + lod, mirror);
  const extra = (name: string, mirror = false) => ownRandom(() => part(name, mirror)); // liegt zusätzlich über dem Körper
  const spine = fixed(BONE.spine), torsoSkin = joint(BONE.root, BONE.spine, 0.95, 1.12);
  const top = () => CLOTH_TORSO + (l.top || 9); // 9 = schlicht (nur Falten)

  // Rumpf: drei Schnitte (fällt über die Hose, eingesteckt, weit), Brustkorb, Schulterblätter, Trapez
  parts.push(finish(part(`torso${Math.min(cut, 2)}`), (v) => (v.y > 1.39 ? dark(l.shirt, 0.8) : l.shirt), torsoSkin, 0, top, l.accent));
  // Becken und Gürtel (Hosenfarbe), Gürtelschnalle
  parts.push(finish(part('pelvis'), (v) => (v.y > 0.874 ? 0x1c1a18 : l.pants), (v) => (v.y < 0.77 ? [BONE.root, v.x < 0 ? BONE.legL : BONE.legR, 0.5] : [BONE.root, BONE.root, 0]), 0, (v) => (v.y > 0.874 ? 0 : CLOTH_PELVIS + Math.min(l.legs, 1))));
  if (!far && cut === 1) parts.push(finish(new THREE.BoxGeometry(0.046, 0.03, 0.012).translate(0, 0.892, 0.109), 0xb8a46a, fixed(BONE.root)));
  if (l.legs === 2) parts.push(finish(flare(0.9, 0.47, 0.168, 0.205, far), l.pants, flareSkin, 0, () => CLOTH_SKIRT));
  if (cut === 4) parts.push(finish(flare(0.94, 0.5, 0.174, 0.216, far), l.shirt, flareSkin, 0, () => CLOTH_COAT, l.accent));
  if (!far && cut === 0) parts.push(finish(part('crew'), dark(l.shirt, 0.88), spine)); // Halsbündchen
  // Kragen (Hemd, Jacke, Mantel), Kapuze im Nacken
  if (!far && cut && cut !== 3) parts.push(finish(part(`collar${cut === 1 ? 1 : 2}`), dark(l.shirt, cut === 1 ? 1.08 : 0.82), spine));
  if (!far && (cut === 2 || cut === 4)) parts.push(finish(extra('lapel'), dark(l.shirt, 0.86), torsoSkin)); // Revers
  if (l.vest !== undefined) {
    parts.push(finish(extra('vest'), l.vest, torsoSkin));
    if (!far) parts.push(finish(extra('pouches'), dark(l.vest, 1.35), torsoSkin));
  }
  if (cut === 3) parts.push(finish(part('hood'), dark(l.shirt, 0.9), spine));
  parts.push(finish(part('neck'), l.skin, joint(BONE.spine, BONE.head, 1.43, 1.47)));

  // Kopf mit Nase, Lippen und Augenhöhlen; Ohren
  parts.push(finish(part('head'), l.skin, fixed(BONE.head), 1, () => 0, recording ? roleHex(ROLE.brow) : browColor(l)));
  for (const mirror of [true, false]) parts.push(finish(part('ear', mirror), dark(l.skin, 0.92), fixed(BONE.head)));

  // Arme mit Händen, Ärmel kurz oder lang; Beine mit Schuhen
  for (const sx of [-1, 1]) {
    const mirror = sx < 0, a = mirror ? BONE.armL : BONE.armR, e = mirror ? BONE.elbowL : BONE.elbowR;
    const el = B.shoulderY - B.upperArm, wr = el - B.foreArm;
    const sleeveEnd = l.shortSleeves ? el + 0.12 : wr + 0.015;
    const bend = joint(a, e, el + 0.03, el - 0.04);
    if (l.shortSleeves) parts.push(finish(part('arm', mirror), (v) => (v.y > sleeveEnd ? l.shirt : l.skin), bend, 0, (v) => (v.y > sleeveEnd ? CLOTH_SLEEVE + l.top : 0), l.accent));
    parts.push(finish(l.shortSleeves ? extra('sleeveS', mirror) : part('sleeve', mirror), l.shirt, bend, 0, () => CLOTH_SLEEVE + l.top, l.accent)); // langer Ärmel ersetzt den Arm
    parts.push(finish(part('hand', mirror), l.skin, handSkin(mirror)));
  }
  for (const sx of [-1, 1]) {
    const mirror = sx < 0, a = mirror ? BONE.legL : BONE.legR, k = mirror ? BONE.kneeL : BONE.kneeR;
    const knee = B.hipY - B.thigh, shortEnd = knee + 0.06, bend = joint(a, k, knee + 0.04, knee - 0.04), cloth = () => CLOTH_LEG + legCloth(l);
    if (l.shorts) parts.push(finish(part('leg', mirror), (v) => (v.y < shortEnd ? l.skin : l.pants), bend, 0, (v) => (v.y < shortEnd ? 0 : cloth())));
    if (!l.shorts || l.legs !== 2) parts.push(finish(l.shorts ? extra('trouserS', mirror) : part('trouser', mirror), l.pants, bend, 0, cloth, l.accent)); // langes Hosenbein ersetzt das Bein
    const foot = fixed(mirror ? BONE.footL : BONE.footR);
    parts.push(finish(part('shoe', mirror), l.shoes, foot));
    parts.push(finish(part('sole', mirror), dark(l.shoes, 0.45), foot));
    if (!far) parts.push(finish(part('laces', mirror), dark(l.shoes, 1.35), foot));
  }

  return parts;
}

/** Frisur oder Kopfbedeckung. */
function hairParts(l: BodyLook, far: boolean): THREE.BufferGeometry[] {
  const st = l.hairStyle, B = BODY, parts: THREE.BufferGeometry[] = [], h = fixed(BONE.head), mark = st === 9 ? -3 : st === 3 || st === 11 ? 0 : st === 13 && !far ? -5 : !far ? -1 : st === 6 ? -2 : -4;
  if (!st) return parts;
  const part = (name: string) => figurePart(name + (far ? '_f' : ''));
  // Langes Haar fällt auf die Schultern und folgt dort dem Oberkörper
  parts.push(finish(part(`hair${st}`), l.hair, st === 2 || st === 12 || st === 14 ? joint(BONE.head, BONE.spine, B.headY - 0.07, B.headY - 0.2) : h, mark));
  if (st === 3) parts.push(finish(part('brim'), dark(l.hair, 0.8), h));
  if (st === 3 && !far) parts.push(finish(part('capseams'), dark(l.hair, 0.78), h));
  if ((st === 3 || st === 9) && !far) parts.push(finish(part('underhair'), recording ? roleHex(ROLE.brow) : browColor(l), h, -1)); // Schläfen und Nacken unter der Mütze
  if (st === 9) parts.push(finish(part('bobble'), dark(l.hair, 1.15), h, mark));
  if (st === 11) parts.push(finish(part('scarf'), dark(l.hair, 0.93), joint(BONE.head, BONE.spine, B.headY - 0.1, B.headY - 0.19)));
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

const EXTRA_COLOR = 0x23262c, GOLD = 0xb8903a, SILVER = 0xb4b9be;
/** Brillengestell: rund oder eckig je nach Eigenart. */
const frameOf = (l: BodyLook) => (l.extras?.shades ? 3 : !l.glasses ? 0 : (l.seed ?? 0.3) < 0.5 ? 1 : 2);
/** Krawatte und Ausweis liegen auf Hemd oder Jacke, die Kette auf dem Shirt, die Uhr am freien Handgelenk. */
const neckOf = (l: BodyLook) => { const c = cutOf(l.top), n = l.extras?.neck ?? 0; return n === 2 ? (c === 0 ? 2 : 0) : n && (c === 1 || (c === 2 && l.vest === undefined)) ? n : 0; };
const watchOf = (l: BodyLook) => !!l.extras?.watch && l.shortSleeves;
/** Schlüssel der Form des Zubehörs (leer: keins). */
const extrasKey = (l: BodyLook) => [frameOf(l), l.extras?.ears ?? 0, neckOf(l), neckOf(l) ? cutOf(l.top) : 0, watchOf(l) ? 1 : 0, fullBeard(l) ? 1 : 0].join('');
/** Vollbart statt Stoppeln (dieselbe Grenze wie im Shader: `sd`). */
const fullBeard = (l: BodyLook) => !!l.beard && (l.seed ?? 0.3) * 0.97 > 0.45;

/** Brille, Kopfhörer, Schmuck, Krawatte, Ausweis und Uhr (`scripts/blender/figuren.py`, nur nah). */
function extraParts(l: BodyLook, far: boolean): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  if (far) return parts;
  const head = fixed(BONE.head), torso = joint(BONE.root, BONE.spine, 0.95, 1.12), c = l.extras?.color ?? EXTRA_COLOR, cut = Math.min(cutOf(l.top), 2);
  const add = (name: string, color: number, s: Skin, mirror = false) => parts.push(finish(ownRandom(() => figurePart(name, mirror)), color, s));
  const frame = frameOf(l), neck = neckOf(l);
  if (fullBeard(l)) parts.push(finish(ownRandom(() => figurePart('beard')), recording ? roleHex(ROLE.brow) : browColor(l), head, -1));
  if (frame) add(`glasses${frame}`, frame === 1 ? 0x6b5a34 : 0x14110f, head);
  if (frame === 3) add('shades', 0x07080b, head);
  if (l.extras?.ears === 1) { add('headphones', c, head); add('cushions', 0x101114, head); }
  if (l.extras?.ears === 2) add('earrings', GOLD, head);
  if (neck === 1) add(`tie${cut}`, c, torso);
  if (neck === 2) add('necklace', GOLD, torso);
  if (neck === 3) { add(`lanyard${cut}`, c, torso); add(`badge${cut}`, 0xe9ebec, torso); add(`badgefront${cut}`, 0x33506e, torso); }
  if (watchOf(l)) { const wrist = fixed(BONE.elbowL); add('wristband', 0x1c1714, wrist, true); add('watch', SILVER, wrist, true); add('watchface', 0x0d1218, wrist, true); }
  return parts;
}

/** Brauen und Bart: natürliche Haarfarbe, unter Mützen und Tüchern dunkelbraun. */
const browColor = (l: BodyLook) => (l.hairStyle === 3 || l.hairStyle === 9 || l.hairStyle === 11 ? 0x2a1c12 : l.hair);

/**
 * Statur und Kopfmerkmale auf die fertige Form anwenden: Breite je Höhe, Bauch, Brust, Arm- und Beinstärke. Die Vorlagen
 * kommen dadurch mit einer Form je Kleidungsschnitt aus.
 */
function shapeBody(g: THREE.BufferGeometry, l: BodyLook, far: boolean) {
  const pos = g.getAttribute('position').array as Float32Array, si = g.getAttribute('skinIndex').array as Uint16Array, hd = g.getAttribute('aHead').array as Float32Array;
  const f = l.female ? 1 : 0, gi = l.girth ?? 0, fat = Math.max(0, gi);
  const mark = 1 + f + (l.old ? 2 : 0) + (l.beard ? 4 : 0) + (far && frameOf(l) ? 8 : 0) + (l.seed ?? 0.3) * 0.97;
  const bump = (y: number, c: number, r: number) => Math.exp(-(((y - c) / r) ** 2));
  for (let i = 0; i < pos.length / 3; i++) {
    const o = i * 3, x = pos[o], y = pos[o + 1], z = pos[o + 2], b = si[i * 4], sx = x < 0 ? -1 : 1;
    if (hd[i * 4 + 3] > 0) { hd[i * 4 + 3] = mark; if (f && y < BODY.headY) pos[o] = x * (1 - 0.09 * clamp((BODY.headY - y) / 0.1, 0, 1)); continue; }
    if (b === BONE.head || b === BONE.footL || b === BONE.footR) continue;
    if ((b >= BONE.armL && b <= BONE.elbowR) || b >= BONE.handL) { // Arm um seine Achse stärker oder schmaler, Schulter rückt mit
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
  const parts = [...bodyParts(l, far), ...hairParts(l, far), ...bagParts(l, far), ...extraParts(l, far)];
  const g = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  shapeBody(g, l, far);
  return g;
}

const ATTRS = ['position', 'normal', 'color', 'skinIndex', 'skinWeight', 'aHead', 'aCloth', 'aRole'] as const;
type Template = Record<(typeof ATTRS)[number] | 'index', Float32Array | Uint16Array>;
const templates = new Map<string, Template | null>();

/**
 * Vorlage eines Bausteins (Körper, Frisur, Tasche): je Form einmal gebaut, Farben je Rolle aufgezeichnet. Eigener Zufallsstrom: Wann eine
 * Vorlage zum ersten Mal entsteht, hängt vom Vorbauen im Leerlauf ab und darf den Spielablauf nicht verschieben.
 */
function template(kind: string, build: (l: BodyLook, far: boolean) => THREE.BufferGeometry[], l: BodyLook, far: boolean): Template | null {
  const key = `${kind}|${far ? 1 : 0}`;
  let t = templates.get(key);
  if (t !== undefined) return t;
  recording = true;
  try {
    const parts = ownRandom(() => build({
      ...l, shirt: roleHex(ROLE.shirt), pants: roleHex(ROLE.pants), skin: roleHex(ROLE.skin), hair: roleHex(ROLE.hair), shoes: roleHex(ROLE.shoes), accent: roleHex(ROLE.accent), bagColor: roleHex(ROLE.bag),
      extras: { ...l.extras, color: roleHex(ROLE.extra) },
    }, far));
    const g = parts.length ? ownRandom(() => mergeGeometries(parts)!) : null;
    parts.forEach((p) => p.dispose());
    t = g && Object.fromEntries([...ATTRS.map((n) => [n, g.getAttribute(n).array]), ['index', g.index!.array]]) as Template;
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
    template(`k${cutOf(l.top)}|${l.shortSleeves ? 1 : 0}|${l.shorts ? 1 : 0}|${l.legs === 2 ? 1 : 0}|${l.vest ?? ''}`, bodyParts, l, far),
    template(`h${l.hairStyle}`, hairParts, l, far), template(`t${l.bag ?? 0}`, bagParts, l, far),
    ...(far ? [] : [template(`x${extrasKey(l)}`, extraParts, l, far)]),
  ].filter((t): t is Template => !!t);
  const g = new THREE.BufferGeometry(), n = ts.reduce((a, t) => a + t.position.length / 3, 0);
  for (const name of ATTRS) {
    if (name === 'aRole') continue;
    const size = name === 'position' || name === 'normal' || name === 'color' ? 3 : 4;
    const a = name === 'skinIndex' ? new Uint16Array(n * 4) : new Float32Array(n * size);
    let at = 0; for (const t of ts) { a.set(t[name], at); at += t[name].length; }
    g.setAttribute(name, new THREE.BufferAttribute(a, size));
  }
  const index = new Uint16Array(ts.reduce((a, t) => a + t.index.length, 0));
  let ii = 0, base = 0; for (const t of ts) { for (let k = 0; k < t.index.length; k++) index[ii++] = t.index[k] + base; base += t.position.length / 3; }
  g.setIndex(new THREE.BufferAttribute(index, 1));
  const colors = g.getAttribute('color').array as Float32Array, cl = g.getAttribute('aCloth').array as Float32Array;
  const pal = [0, l.shirt, l.pants, l.skin, l.hair, l.shoes, l.accent, l.bagColor ?? 0x3a3f48, browColor(l), l.extras?.color ?? EXTRA_COLOR].map((c) => new THREE.Color(c));
  let i = 0;
  for (const t of ts) for (let k = 0; k < t.aRole.length; k += 3, i++) {
    const c = pal[t.aRole[k]], f = t.aRole[k + 1];
    if (t.aRole[k] > 0) { colors[i * 3] = c.r * f; colors[i * 3 + 1] = c.g * f; colors[i * 3 + 2] = c.b * f; }
    const x = cl[i * 4]; // Muster: Art des Teils (Zehner) aus der Vorlage, Stil aus dem Look
    cl[i * 4] = x < 10 ? (x > 0 ? l.top || 9 : 0) : x < 20 ? CLOTH_SLEEVE + l.top : x < 30 ? CLOTH_LEG + legCloth(l) : x < 40 ? CLOTH_PELVIS + Math.min(l.legs, 1) : x;
    const a = pal[t.aRole[k + 2]], on = t.aRole[k + 2] > 0 ? 1 : 0;
    cl[i * 4 + 1] = a.r * on; cl[i * 4 + 2] = a.g * on; cl[i * 4 + 3] = a.b * on;
  }
  shapeBody(g, l, far);
  return g;
}

/** Faltenrelief der Kleidung (`scripts/blender/stoff.py`), Bild kommt mit `loadFigures`. Felder von unten: Oberteil, Ärmel, Hosenbein. */
export const clothRelief = ownRandom(() => new THREE.Texture());
clothRelief.wrapS = THREE.RepeatWrapping;
clothRelief.generateMipmaps = true;
clothRelief.minFilter = THREE.LinearMipmapLinearFilter;
clothRelief.flipY = false; // ImageBitmap: schon beim Einlesen gedreht

/** Haarsträhnen 0..1 quer zum Büschel: breite, mittlere und feine. */
const HAIR = /* glsl */ `
      float strandRow(float v, float k) {
        float i = floor(v), f = v - i;
        f = f * f * (3.0 - 2.0 * f);
        return mix(fract(sin(i * 12.9898 + k) * 43758.5453), fract(sin((i + 1.0) * 12.9898 + k) * 43758.5453), f);
      }
      float strands(vec2 h) {
        float a = h.x + 0.5 * sin(h.y * 7.0 + h.x * 0.4);
        return 0.4 * strandRow(a * 0.55, 1.7) + 0.35 * strandRow(a * 1.3, 4.1) + 0.25 * strandRow(a * 2.9, 7.3);
      }`;

/** Gemeinsames Material aller Figuren: Vertexfarben, Gesicht (Augen, Brauen, Mund) aus aHead im Shader. */
export const bodyMat = (() => {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = waterTime;
    shader.uniforms.uCloth = { value: clothRelief };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aHead;\nattribute vec4 aCloth;\nvarying vec4 vHead;\nvarying vec4 vCloth;\nvarying vec3 vObj;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHead = aHead;\nvCloth = aCloth;\nvObj = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform sampler2D uCloth;\nvec2 clothH = vec2(0.0);\nvarying vec4 vHead;\nvarying vec4 vCloth;\nvarying vec3 vObj;\n' + HAIR)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        vec3 hdx = dFdx(vHead.xyz), hdy = dFdy(vHead.xyz);
        {
          // Kleidung: Muster in Ruhelage-Koordinaten (vObj), bewegt sich mit der Haut
          int pc = int(vCloth.x + 0.5);
          vec3 acc = vCloth.yzw, p = vObj, dpx = dFdx(vObj), dpy = dFdy(vObj);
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
          if (pc == 22 && (abs(p.y - 0.4) < 0.022 || abs(p.y - 0.27) < 0.022)) diffuseColor.rgb = acc; // Warnhose
          if (pc == 30) { // Jeans: Vordertaschen, Hosenschlitz, Gesäßtaschen
            float ax = abs(p.x);
            if (front && ax > 0.05 && ax < 0.13 && abs(p.y - 0.865 + (ax - 0.05) * 0.9) < 0.004) diffuseColor.rgb = min(diffuseColor.rgb * 1.35 + 0.03, vec3(1.0));
            if (front && ax < 0.004 && p.y > 0.77) diffuseColor.rgb *= 0.75;
            if (!front && abs(ax - 0.07) < 0.035 && p.y > 0.77 && p.y < 0.85 && min(0.035 - abs(ax - 0.07), min(p.y - 0.77, 0.85 - p.y)) < 0.005) diffuseColor.rgb = min(diffuseColor.rgb * 1.3 + 0.03, vec3(1.0));
          }
          if (pc > 0) { // Falten: an Ellbogen, Taille, Knien und Saum, dazu senkrechter Fall bei Mantel und Rock
            #define BUMP(c, r) exp(-pow((p.y - c) / r, 2.0))
            float m = pc < 10 ? 0.35 + 0.8 * BUMP(0.98, 0.07) + 0.5 * BUMP(1.27, 0.05) : pc < 20 ? 0.2 + BUMP(1.06, 0.06) + 0.8 * BUMP(0.86, 0.05) + 0.6 * BUMP(1.27, 0.05) : pc < 40 ? 0.2 + BUMP(0.44, 0.07) + 1.1 * BUMP(0.12, 0.05) + 0.9 * BUMP(0.78, 0.05) : 0.0;
            // Winkel um die Achse von Rumpf, Ärmel oder Bein; Feld im Relief: unterste Höhe, Höhe, mittlerer Halbmesser (wie FIELDS in stoff.py)
            float side = pc < 10 || pc >= 40 ? p.x : abs(p.x) - (pc < 20 ? 0.235 - 0.054 * smoothstep(1.06, 1.34, p.y) : 0.095);
            vec2 c = vec2(side, p.z), cx = vec2(p.x < 0.0 && pc >= 10 && pc < 40 ? -dpx.x : dpx.x, dpx.z), cy = vec2(p.x < 0.0 && pc >= 10 && pc < 40 ? -dpy.x : dpy.x, dpy.z);
            float r2 = max(dot(c, c), 0.0004), ang = atan(c.y, c.x);
            vec2 da = vec2(c.x * cx.y - c.y * cx.x, c.x * cy.y - c.y * cy.x) / r2, dy = vec2(dpx.y, dpy.y);
            if (pc < 40) {
              vec4 fd = pc < 10 ? vec4(0.84, 0.58, 0.1435, 0.0) : pc < 20 ? vec4(0.76, 0.62, 0.052, 1.0) : vec4(0.06, 0.86, 0.0765, 2.0);
              vec2 uv = vec2(ang * 0.15915494 + (p.x < 0.0 && pc >= 10 ? 0.37 : 0.0), (clamp((p.y - fd.x) / fd.y, 0.01, 0.99) + fd.w) / 3.0);
              vec3 t = textureGrad(uCloth, uv, vec2(da.x * 0.159, dy.x / fd.y / 3.0), vec2(da.y * 0.159, dy.y / fd.y / 3.0)).rgb;
              float k = min(0.45 + 0.75 * m, 1.3);
              t.xy = (t.xy * 2.0 - 1.0) * k;
              clothH = t.x * fd.z * da + t.y * dy;
              diffuseColor.rgb *= 1.0 + 0.55 * k * (t.z - 0.75);
            } else { // Mantel und Rock: senkrechte Bahnen
              float w = ang * 15.0 + 1.5 * sin(p.y * 9.0), s = smoothstep(0.9, 0.62, p.y);
              clothH = 0.05 * s * cos(w) * da;
              diffuseColor.rgb *= 1.0 + 0.09 * s * sin(w);
            }
          }
        }
        if (vHead.w < -0.5) { // Haar: Strähnen und Glanzband, Locken, Strickrippen
          vec3 h = vHead.xyz; float a = atan(h.x, h.z);
          if (vHead.w > -1.5) { // Büschel: feine Strähnen mit Relief, dunkel in der Tiefe, Glanzband bricht an den Strähnen
            float near = 1.0 - smoothstep(4.0, 14.0, length(vViewPosition)), s0 = mix(0.5, strands(h.xy), near);
            clothH = 0.0016 * near * vec2(strands(h.xy + hdx.xy) - s0, strands(h.xy + hdy.xy) - s0);
            diffuseColor.rgb *= mix(0.42, 1.12, h.z) * (0.72 + 0.56 * s0) * (0.92 + 0.22 * h.y) + 0.5 * h.z * s0 * exp(-pow((vObj.y - 1.62 - 0.03 * s0) / 0.024, 2.0));
          }
          else if (vHead.w < -4.5) diffuseColor.rgb *= 0.75 + 0.5 * fract(sin(dot(floor(vObj * 620.0), vec3(12.99, 78.23, 37.72))) * 43758.5); // geschoren
          else if (vHead.w < -3.5) diffuseColor.rgb *= 0.92 + 0.25 * exp(-pow((h.y - 0.08) / 0.024, 2.0));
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
            float edge = -0.04 + max(ax - 0.028, 0.0) * 0.72 + 0.0025 * sin(q.x * 520.0) * sin(q.y * 610.0);
            float k = smoothstep(edge + 0.007, edge - 0.007, q.y) * smoothstep(-0.014, 0.012, vHead.z) * (sd > 0.45 ? 0.86 : 0.44);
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
        }`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
        if (clothH != vec2(0.0)) { // Falten kippen die Normale (Höhenänderung je Bildpunkt)
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx);
          float det = dot(sx, r1) * faceDirection;
          normal = normalize(abs(det) * normal - sign(det) * (clothH.x * r1 + clothH.y * r2));
        }`);
  };
  m.customProgramCacheKey = () => 'human-body-7';
  return m;
})();
