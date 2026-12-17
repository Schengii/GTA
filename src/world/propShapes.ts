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
/** Leuchtfläche unter dem Laternenkopf. */
export const lampGlowGeo = flat(new THREE.BoxGeometry(0.6, 0.05, 0.26).translate(LAMP_HEAD.x, LAMP_HEAD.y + 0.05, 0));

/** Ampelmast mit Sockel und Querträger; Gehäuse sitzen wie bisher am Mastkopf. */
export const signalMastGeo = (() => {
  const mast = lathe([[0.16, 0], [0.16, 0.4], [0.1, 0.48], [0.085, 4.6], [0, 4.7]], 6);
  const box = flat(new THREE.BoxGeometry(0.2, 0.32, 0.14).translate(0, 1.1, 0.12)); // Taster-Kasten für Fußgänger
  return mergeGeometries([mast, box])!;
})();

/**
 * Bäume: Laubbaum aus mehreren unregelmäßig verformten Kugeln (deterministisch verrauscht) und ein Stamm mit zwei Ästen;
 * Nadelbaum aus fünf gestaffelten, leicht gezackten Kegeln.
 */
function lumpy(r: number, x: number, y: number, z: number, seed: number) {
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
  return flat(g);
}
export const leafCrownGeo = mergeGeometries([
  lumpy(1.65, 0, 3.6, 0, 1), lumpy(1.2, 1.05, 3.2, 0.5, 2), lumpy(1.15, -1.0, 3.5, -0.4, 3), lumpy(1.05, 0.1, 4.5, -0.2, 4),
])!;
export const pineCrownGeo = mergeGeometries([0, 1, 2, 3, 4].map((k) => {
  const r = 1.75 - k * 0.32, y = 1.9 + k * 0.85;
  const g = new THREE.ConeGeometry(r, 1.7, 7, 1, true);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) { const a = Math.atan2(p.getZ(i), p.getX(i)); const s = 1 + 0.12 * Math.sin(a * 9 + k); p.setX(i, p.getX(i) * s); p.setZ(i, p.getZ(i) * s); p.setY(i, p.getY(i) - 0.15 * Math.abs(Math.sin(a * 4.5 + k))); }
  g.computeVertexNormals();
  return flat(g.translate(0, y, 0));
}))!;
export const trunkGeo = mergeGeometries([
  lathe([[0.28, 0], [0.18, 0.3], [0.13, 2.7]], 5),
  flat(new THREE.CylinderGeometry(0.04, 0.08, 1.2, 4, 1, true).translate(0, 0.6, 0).rotateZ(0.7).translate(0.05, 2.0, 0)),
])!;

/**
 * Fernstufe der Bäume (Chunks weiter als `TREE_LOD_REACH`): gleiche Umrisse mit einem Bruchteil der Dreiecke
 * (Laubkrone 20 statt 80, Nadelkrone 12 statt 70, Stamm 8 statt 28).
 */
export const leafCrownFarGeo = lumpy(1.95, 0.05, 3.8, 0, 1);
export const pineCrownFarGeo = flat(new THREE.ConeGeometry(1.75, 5.0, 6, 1, true).translate(0, 3.5, 0));
export const trunkFarGeo = flat(new THREE.CylinderGeometry(0.13, 0.22, 2.7, 4, 1, true).translate(0, 1.35, 0));
