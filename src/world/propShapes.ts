import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { PropShape } from './city';
import { PALM_TOP } from './propDims';

/**
 * Einheitsformen für Straßenmöbel: Grundfläche 1 × 1 (x, z um 0), Höhe 0..1. Die Instanzmatrix skaliert auf w, h, d,
 * genau wie beim Quader. Alle Teile ohne Index, damit sie sich zusammenfassen lassen.
 */
const flat = (g: THREE.BufferGeometry) => { const n = g.index ? g.toNonIndexed() : g; if (n !== g) g.dispose(); n.deleteAttribute('uv'); return n; };
/** Dreiecke ohne Fläche entfernen (Drehkörper mit Radius 0 erzeugen an der Spitze je Segment eines). */
function solid(g: THREE.BufferGeometry) {
  const p = g.attributes.position, keep: number[] = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1).sub(a); c.fromBufferAttribute(p, i + 2).sub(a);
    if (b.cross(c).lengthSq() > 1e-12) keep.push(i, i + 1, i + 2);
  }
  for (const n of Object.keys(g.attributes)) g.setAttribute(n, new THREE.Float32BufferAttribute(keep.flatMap((i) => [0, 1, 2].map((k) => g.attributes[n].getComponent(i, k))), 3));
  return g;
}
const lathe = (pts: [number, number][], seg = 10) => solid(flat(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg)));

/** Hydrant: Fußflansch, Säule, Ring, gewölbte Kappe und zwei seitliche Anschlüsse. */
function hydrant() {
  const body = lathe([[0.5, 0], [0.5, 0.07], [0.33, 0.1], [0.33, 0.7], [0.42, 0.74], [0.3, 0.84], [0, 1.0]], 6);
  const nozzle = flat(new THREE.CylinderGeometry(0.11, 0.11, 0.9, 6, 1, true).rotateZ(Math.PI / 2).translate(0, 0.55, 0));
  const front = flat(new THREE.CylinderGeometry(0.14, 0.14, 0.32, 6).rotateX(Math.PI / 2).translate(0, 0.5, 0.3));
  return mergeGeometries([body, nozzle, front])!;
}

/** Leitkegel: quadratischer Fuß, Kegel mit abgerundeter Spitze. */
function cone() {
  const base = flat(new THREE.BoxGeometry(1, 0.08, 1).translate(0, 0.04, 0));
  const c = lathe([[0.36, 0.08], [0.07, 0.97], [0, 1.0]], 8);
  return mergeGeometries([base, c])!;
}

/** Fels: Ikosaeder mit fest verschobenen Ecken (gleiche Ecke, gleiche Verschiebung), unten abgeflacht; 20 Dreiecke. */
function dune() {
  const R = 4, S = 10, pos: number[] = [0.12, 1, 0], idx: number[] = [];
  for (let j = 1; j <= R; j++) for (let i = 0; i < S; i++) { // Kamm seitlich versetzt: Luvseite flach, Leeseite steiler
    const t = j / R, a = (i / S) * Math.PI * 2, y = (0.5 + 0.5 * Math.cos(t * Math.PI)) ** 1.15;
    pos.push(Math.cos(a) * 0.5 * t + 0.12 * (1 - t), y, Math.sin(a) * 0.5 * t);
  }
  for (let i = 0; i < S; i++) {
    idx.push(0, 1 + ((i + 1) % S), 1 + i);
    for (let j = 0; j < R - 1; j++) { const a = 1 + j * S + i, b = 1 + j * S + ((i + 1) % S); idx.push(a, b, a + S, b, b + S, a + S); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return flat(g);
}
function rock() {
  const g = new THREE.IcosahedronGeometry(0.5, 0);
  const p = g.attributes.position;
  const h = (x: number, y: number, z: number, k: number) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + k * 19.3) * 43758.5453; return s - Math.floor(s); };
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), f = 0.72 + 0.5 * h(x, y, z, 1);
    p.setXYZ(i, x * f * (0.9 + 0.25 * h(x, y, z, 2)), Math.max(-0.32, y * f * 0.85), z * f);
  }
  g.computeBoundingBox();
  const b = g.boundingBox!, sx = 1 / (b.max.x - b.min.x), sy = 1 / (b.max.y - b.min.y), sz = 1 / (b.max.z - b.min.z);
  g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2).scale(sx, sy, sz); // Einheitsmaß wie die anderen Formen
  const n = flat(g);
  n.computeVertexNormals();
  return n;
}

/** Säulenkaktus: Stamm mit runder Kuppe und zwei angewinkelten Armen in verschiedener Höhe (54 Dreiecke). */
function cactus() {
  const arm = (sg: number, y: number, top: number) => [
    flat(new THREE.CylinderGeometry(0.05, 0.05, 0.36, 3, 1, true).rotateZ(Math.PI / 2).translate(sg * 0.24, y, 0)),
    lathe([[0.075, 0], [0.075, 0.88], [0, 1]], 4).scale(1, top - y + 0.04, 1).translate(sg * 0.42, y - 0.04, 0),
  ];
  return mergeGeometries([lathe([[0.115, 0], [0.115, 0.94], [0, 1]], 6), ...arm(1, 0.42, 0.8), ...arm(-1, 0.56, 0.9)])!;
}

/** Palmenstamm: leicht gebogen, unten dicker; die Spitze liegt bei x = PALM_TOP (Anteil der Breite). */
function palm() {
  const c = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.55, 0), new THREE.Vector3(PALM_TOP, 1, 0));
  const g = flat(new THREE.TubeGeometry(c, 4, 0.11, 5)), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const t = Math.min(1, Math.max(0, p.getY(i))), o = c.getPoint(t), k = 1.25 - 0.6 * t; p.setX(i, o.x + (p.getX(i) - o.x) * k); p.setZ(i, p.getZ(i) * k); }
  g.computeVertexNormals();
  return g;
}

/** Palmwedel: neun überhängende Blätter mit Mittelrippe, von beiden Seiten sichtbar; Ansatz bei y = 1. */
function fronds() {
  const pos: number[] = [];
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2 + (k % 2) * 0.2, c = Math.cos(a), s = Math.sin(a), droop = k % 2 ? 0.75 : 0.45;
    const P = (r: number, side: number, y: number): [number, number, number] => [c * r - s * side, y, s * r + c * side];
    const A = P(0, 0, 0.94), L = P(0.26, 0.075, 1.0), M = P(0.26, 0, 1.1), R = P(0.26, -0.075, 1.0), T = P(0.5, 0, 1.06 - droop);
    for (const [x, y, z] of [[A, M, L], [A, R, M], [M, T, L], [M, R, T]]) pos.push(...x, ...y, ...z, ...x, ...z, ...y);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** Busch: verformte Kugel, unten abgeflacht (20 Dreiecke). */
const bush = () => { const g = lumpy(0.5, 0, 0, 0, 2.3); g.computeBoundingBox(); const b = g.boundingBox!; return g.translate(0, -b.min.y - 0.05, 0).scale(1 / (b.max.x - b.min.x), 1 / (b.max.y - b.min.y), 1 / (b.max.z - b.min.z)); };

export const PROP_SHAPES: Record<PropShape, THREE.BufferGeometry> = {
  cyl: flat(new THREE.CylinderGeometry(0.5, 0.5, 1, 8).translate(0, 0.5, 0)),
  round: flat(new RoundedBoxGeometry(1, 1, 1, 1, 0.12).translate(0, 0.5, 0)),
  hydrant: hydrant(),
  cone: cone(),
  glass: flat(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)),
  rock: rock(),
  cactus: cactus(),
  palm: palm(),
  fronds: fronds(),
  bush: bush(),
  dune: dune(),
};

/** Glasscheiben (Wartehäuschen): leicht getönt, durchscheinend, glänzend. */
export const propGlassMat = new THREE.MeshPhongMaterial({ transparent: true, opacity: 0.32, depthWrite: false, specular: 0x9ab0c0, shininess: 90 });

/**
 * Straßenlaterne: konischer Mast mit Sockel und geschwungenem Ausleger, der 1,6 m über die Fahrbahn reicht (in +x),
 * Leuchtenkopf als flacher Kasten. Ursprung am Mastfuß; der Leuchtkörper (Glas) liegt bei LAMP_HEAD.
 */
export const LAMP_HEAD = { x: 1.55, y: 6.05 };
export const lampPostGeo = (() => {
  const mast = lathe([[0.16, 0], [0.11, 0.6], [0.07, 6.1]], 6);
  const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 5.8, 0), new THREE.Vector3(0.1, 6.35, 0), new THREE.Vector3(1.2, 6.3, 0));
  const arm = flat(new THREE.TubeGeometry(curve, 4, 0.05, 3));
  const head = flat(new THREE.BoxGeometry(0.75, 0.16, 0.34).translate(LAMP_HEAD.x, LAMP_HEAD.y + 0.15, 0));
  return mergeGeometries([mast, arm, head])!;
})();
/** Laterne der Altstadt: gusseiserner Mast mit Ringen, Querarm mit Strebe, hängende Glocke; Leuchte an derselben Stelle wie LAMP_HEAD. */
export const oldLampPostGeo = (() => {
  const mast = lathe([[0.24, 0], [0.2, 0.5], [0.1, 0.75], [0.07, 5.9], [0.13, 6.5], [0, 6.8]], 6);
  const arm = flat(new THREE.BoxGeometry(LAMP_HEAD.x + 0.1, 0.07, 0.07).translate(LAMP_HEAD.x / 2, 6.45, 0));
  const strut = flat(new THREE.BoxGeometry(0.9, 0.05, 0.05).rotateZ(0.75).translate(0.36, 6.12, 0));
  const bell = lathe([[0.36, 0], [0.2, 0.22], [0, 0.36]], 6).translate(LAMP_HEAD.x, LAMP_HEAD.y + 0.07, 0);
  return mergeGeometries([mast, arm, strut, bell])!;
})();
/** Leuchtfläche unter dem Laternenkopf. */
export const lampGlowGeo = flat(new THREE.BoxGeometry(0.6, 0.05, 0.26).translate(LAMP_HEAD.x, LAMP_HEAD.y + 0.05, 0));

/** Lichtkegel unter dem Laternenkopf (offener Kegelstumpf bis zum Boden, Material `makeLampConeMaterial`). */
export const lampConeGeo = flat(new THREE.CylinderGeometry(0.2, 2.5, LAMP_HEAD.y, 14, 1, true).translate(LAMP_HEAD.x, LAMP_HEAD.y / 2, 0));

/** Ampelmast mit Sockel und Querträger; Gehäuse sitzen wie bisher am Mastkopf. */
export const signalMastGeo = (() => {
  const mast = lathe([[0.16, 0], [0.16, 0.4], [0.1, 0.48], [0.085, 4.6], [0, 4.7]], 6);
  const box = flat(new THREE.BoxGeometry(0.2, 0.32, 0.14).translate(0, 1.1, 0.12)); // Taster-Kasten für Fußgänger
  return mergeGeometries([mast, box])!;
})();

/**
 * Signalköpfe eines Ampelmasts (Ursprung am Mastfuß, Blick zum Autofahrer nach +z, Fußgängerkopf nach -x): Gehäuse, Schuten über
 * den Linsen, Kontrastblende mit weißem Rand. Vertexfarben, damit ein Mesh reicht.
 */
export const signalHeadGeo = (() => {
  const pos: number[] = [], col: number[] = [], DARK = new THREE.Color(0x1c1f23), WHITE = new THREE.Color(0xe8e8e2);
  const quad = (p: number[][], c = DARK) => { for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...p[i]); col.push(c.r, c.g, c.b); } };
  const box = (x: number, y: number, z: number, w: number, h: number, d: number) => {
    const g = new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z).toNonIndexed(), p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); col.push(DARK.r, DARK.g, DARK.b); }
  };
  box(0, 3.12, 0.05, 0.44, 1.3, 0.34); box(-0.05, 2.3, 0, 0.26, 0.72, 0.32);
  const board = (w: number, h: number, z: number, c: THREE.Color) => quad([[-w, 3.77 - h, z], [w, 3.77 - h, z], [w, 3.77 + h, z], [-w, 3.77 + h, z]], c);
  board(0.36, 0.79, -0.06, WHITE); board(0.31, 0.74, -0.05, DARK);
  quad([[0.36, 2.98, -0.07], [-0.36, 2.98, -0.07], [-0.36, 4.56, -0.07], [0.36, 4.56, -0.07]]); // Rückseite
  for (let k = 0; k < 3; k++) { // Schuten: Dach beidseitig, Wangen außen
    const y = 4.26 - k * 0.4, w = 0.17, a = 0.22, b = 0.44, l = 0.24;
    quad([[-w, y, b], [w, y, b], [w, y + 0.03, a], [-w, y + 0.03, a]]); quad([[-w, y + 0.03, a], [w, y + 0.03, a], [w, y, b], [-w, y, b]]);
    quad([[w, y - l, a], [w, y - l * 0.35, b], [w, y, b], [w, y, a]]); quad([[-w, y, a], [-w, y, b], [-w, y - l * 0.35, b], [-w, y - l, a]]);
  }
  for (let k = 0; k < 2; k++) { const y = 2.91 - k * 0.3, w = 0.13, a = -0.18, b = -0.32; quad([[b, y, -w], [b, y, w], [a, y + 0.02, w], [a, y + 0.02, -w]]); quad([[a, y + 0.02, -w], [a, y + 0.02, w], [b, y, w], [b, y, -w]]); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  return g;
})();
/** Runde Linse im Einheitsmaß (Vorderseite bei z = 0,5, Unterkante y = 0). */
export const signalLensGeo = flat(new THREE.CircleGeometry(0.5, 10).translate(0, 0.5, 0.5));

/**
 * Bäume: Laubbaum aus mehreren unregelmäßig verformten Kugeln (deterministisch verrauscht) und ein Stamm mit Ästen;
 * Nadelbaum aus fünf gestaffelten, leicht gezackten Kegeln. Die Normalen zeigen weich von der Mitte weg (wie bei
 * dichtem Laub), statt jede Fläche hart abzusetzen; Laubstruktur und ausgefranste Ränder zeichnet der Shader.
 */
function softNormals(g: THREE.BufferGeometry, normal: (v: THREE.Vector3, out: THREE.Vector3) => void) {
  const p = g.attributes.position, n = g.attributes.normal as THREE.BufferAttribute, v = new THREE.Vector3(), o = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { normal(v.fromBufferAttribute(p, i), o); o.normalize(); n.setXYZ(i, o.x, o.y, o.z); }
  return g;
}
/** Laubballen; mit `crown` (Mitte der ganzen Krone) zur Hälfte nach außen von der Krone gerichtet. */
function lumpy(r: number, x: number, y: number, z: number, seed: number, crown?: THREE.Vector3) {
  const g = new THREE.IcosahedronGeometry(r, 0);
  const p = g.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = Math.sin(v.x * 3.1 + seed) * Math.cos(v.z * 2.7 + seed * 1.7) * Math.sin(v.y * 2.3 + seed * 0.6);
    v.multiplyScalar(1 + n * 0.3);
    if (v.y < -r * 0.3) v.y *= 0.7; // unten abgeflacht
    p.setXYZ(i, v.x + x, v.y + y, v.z + z);
  }
  g.computeVertexNormals();
  const c = new THREE.Vector3(x, y, z), d = new THREE.Vector3();
  return flat(softNormals(g, (v, out) => out.copy(v).sub(c).normalize().add(d.copy(v).sub(crown ?? c).normalize()).add(crown ? d.set(0, 0.25, 0) : d.set(0, 0, 0))));
}
const CROWN = new THREE.Vector3(0, 3.8, 0);
/** Zweigflächen rund um die Krone (beidseitig, Blätter schneidet der Shader aus): lockern den Umriss auf. `aCard`: Lage auf der Fläche, z = Nummer ≥ 1. */
function leafCards(n: number) {
  const pos: number[] = [], nor: number[] = [], card: number[] = [], o = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3(), p = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const y = 0.92 - 1.5 * ((i + 0.5) / n), a = i * 2.39996, r = Math.sqrt(1 - y * y); // gleichmäßig verteilt (goldener Winkel), unten offen
    o.set(Math.cos(a) * r, y, Math.sin(a) * r);
    u.set(-Math.sin(a), 0.5 * Math.sin(i * 1.7), Math.cos(a)).normalize(); v.copy(o).applyAxisAngle(u, 0.6 * Math.sin(i * 2.9)).normalize();
    const s = 0.72 + 0.2 * Math.sin(i * 4.1), P = (a2: number, b: number) => p.set(o.x * 1.75, 3.75 + o.y * 1.5, o.z * 1.75).addScaledVector(u, a2 * s).addScaledVector(v, b * s);
    for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1], [-1, -1], [1, 1], [1, -1], [-1, -1], [-1, 1], [1, 1]]) {
      P(x, z); pos.push(p.x, p.y, p.z); nor.push(o.x, o.y * 0.8 + 0.3, o.z); card.push(x, z, i + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aCard', new THREE.Float32BufferAttribute(card, 3));
  g.normalizeNormals();
  return g;
}
const noCards = (g: THREE.BufferGeometry) => g.setAttribute('aCard', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3));
export const leafCrownGeo = mergeGeometries([leafCards(16), ...[
  lumpy(1.55, 0, 3.65, 0, 1, CROWN), lumpy(1.15, 1.05, 3.3, 0.5, 2, CROWN), lumpy(1.1, -1.0, 3.5, -0.45, 3, CROWN), lumpy(1.0, 0.15, 4.6, -0.2, 4, CROWN),
  lumpy(0.92, -0.35, 3.15, 1.05, 5, CROWN), lumpy(0.88, 0.55, 3.95, -1.05, 6, CROWN),
].map(noCards)])!;
/** Nadeln: Normalen schräg nach außen und oben, so wirkt jede Etage wie ein Zweigkranz. */
const pineNormals = (g: THREE.BufferGeometry) => softNormals(g, (v, out) => out.set(v.x, Math.hypot(v.x, v.z) * 0.7 + 0.15, v.z));
export const pineCrownGeo = mergeGeometries([0, 1, 2, 3, 4].map((k) => {
  const r = 1.75 - k * 0.32, y = 1.9 + k * 0.85;
  const g = new THREE.ConeGeometry(r, 1.7, 7, 1, true);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) { const a = Math.atan2(p.getZ(i), p.getX(i)); const s = 1 + 0.12 * Math.sin(a * 9 + k); p.setX(i, p.getX(i) * s); p.setZ(i, p.getZ(i) * s); p.setY(i, p.getY(i) - 0.15 * Math.abs(Math.sin(a * 4.5 + k))); }
  g.computeVertexNormals();
  return pineNormals(flat(g.translate(0, y, 0)));
}))!;
export const trunkGeo = mergeGeometries([
  lathe([[0.3, 0], [0.19, 0.3], [0.15, 1.9], [0.11, 3.1]], 6),
  flat(new THREE.CylinderGeometry(0.04, 0.08, 1.2, 4, 1, true).translate(0, 0.6, 0).rotateZ(0.7).translate(0.05, 2.0, 0)),
  flat(new THREE.CylinderGeometry(0.035, 0.07, 1.1, 4, 1, true).translate(0, 0.55, 0).rotateZ(-0.6).rotateY(2.2).translate(-0.03, 2.3, 0.02)),
])!;

/**
 * Fernstufe der Bäume (Chunks weiter als `TREE_LOD_REACH`): gleiche Umrisse mit einem Bruchteil der Dreiecke
 * (Laubkrone 20 statt 184, Nadelkrone 12 statt 70, Stamm 8 statt 52).
 */
export const leafCrownFarGeo = lumpy(2.0, 0.05, 3.8, 0, 1, CROWN);
export const pineCrownFarGeo = pineNormals(flat(new THREE.ConeGeometry(1.75, 5.0, 6, 1, true).translate(0, 3.5, 0)));
export const trunkFarGeo = flat(new THREE.CylinderGeometry(0.13, 0.22, 2.7, 4, 1, true).translate(0, 1.35, 0));
