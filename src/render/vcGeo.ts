import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Baukasten für zusammengefasste Modelle mit Vertexfarben (ein Material, ein Zeichenaufruf): Kasten, Zylinder, Stab zwischen
 * zwei Punkten, extrudierter Querschnitt und Verjüngung. Alle Teile sind nicht indiziert, ohne uv, mit `color`, damit
 * `mergeGeometries` sie zusammenfassen kann. Rein (kein DOM), in Node testbar.
 */
export type Geo = THREE.BufferGeometry;

/** Geometrie einfärben (nicht indiziert, ohne uv). Die Eingabe wird freigegeben, falls kopiert wurde. */
export function paint(g: Geo, color: number): Geo {
  const n = g.index ? g.toNonIndexed() : g;
  if (n !== g) g.dispose();
  if (n.getAttribute('uv')) n.deleteAttribute('uv');
  const c = new THREE.Color(color), a = new Float32Array(n.attributes.position.count * 3);
  for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; }
  n.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return n;
}

/** Kasten mit Mittelpunkt (x, y, z); ry dreht um die Hochachse, rx um die Querachse (vor dem Verschieben). */
export function vbox(w: number, h: number, d: number, x: number, y: number, z: number, color: number, ry = 0, rx = 0): Geo {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  g.translate(x, y, z);
  return paint(g, color);
}

/** Stehender Zylinder (Unterkante y) mit Radius unten rb und oben rt. */
export function vcyl(rt: number, rb: number, h: number, x: number, y: number, z: number, color: number, seg = 8): Geo {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg, 1);
  g.translate(x, y + h / 2, z);
  return paint(g, color);
}

const UP = new THREE.Vector3(0, 1, 0);
/** Runder Stab von a nach b (Rohr, Ausleger, Strebe, Drahtstück). Dünne Stäbe (bis 4 Seiten) ohne Deckel: spart Dreiecke. */
export function rod(ax: number, ay: number, az: number, bx: number, by: number, bz: number, r: number, color: number, seg = 6): Geo {
  const d = new THREE.Vector3(bx - ax, by - ay, bz - az), len = d.length();
  const g = new THREE.CylinderGeometry(r, r, Math.max(len, 1e-3), seg, 1, seg <= 4);
  if (len > 1e-6) g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()));
  g.translate((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
  return paint(g, color);
}

/** Kantiger Stab (Kastenprofil) von a nach b mit Querschnitt w × w. */
export function bar(ax: number, ay: number, az: number, bx: number, by: number, bz: number, w: number, color: number): Geo {
  return rod(ax, ay, az, bx, by, bz, w * 0.7, color, 4);
}

/**
 * Querschnitt (Punkte in x/y, gegen den Uhrzeigersinn) entlang z von z0 bis z1 extrudiert. Für Wagenkästen, Dächer, Träger.
 */
export function extrudeZ(pts: readonly [number, number][], z0: number, z1: number, color: number): Geo {
  const shape = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: z1 - z0, bevelEnabled: false, curveSegments: 1 });
  g.translate(0, 0, z0);
  return paint(g, color);
}

/**
 * Grundriss (Punkte in x/z, z = vorwärts) senkrecht von y0 bis y1 extrudiert, z. B. die Front eines Führerstands.
 */
export function extrudeY(pts: readonly [number, number][], y0: number, y1: number, color: number): Geo {
  // Shape-y = -z, damit nach der Drehung um -90° um x die Höhe nach oben und das Vorwärts nach +z zeigt
  const shape = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z))); // Umlaufsinn gleicht ExtrudeGeometry selbst aus
  const g = new THREE.ExtrudeGeometry(shape, { depth: y1 - y0, bevelEnabled: false, curveSegments: 1 });
  g.rotateX(-Math.PI / 2);
  g.translate(0, y0, 0);
  return paint(g, color);
}

/**
 * Verjüngung nach vorn: Punkte mit z > z0 rücken mit der Höhe zurück, k(y) = 1 bei y0 bis k1 bei y1 (schräge Frontscheibe).
 */
export function taperZ(g: Geo, z0: number, y0: number, y1: number, k1: number): Geo {
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i);
    if (z <= z0) continue;
    const t = Math.min(1, Math.max(0, (p.getY(i) - y0) / (y1 - y0)));
    p.setZ(i, z0 + (z - z0) * (1 + (k1 - 1) * t));
  }
  p.needsUpdate = true;
  g.computeVertexNormals();
  return g;
}

/** Grundriss einer abgerundeten Front: Breite ±hw am Ansatz z0, vorn bei z0 + depth auf ±hw·tip verengt (Bogen mit n Stützpunkten). */
export function nosePlan(hw: number, z0: number, depth: number, tip = 0.72, n = 6): [number, number][] {
  const pts: [number, number][] = [[-hw, z0 - 0.01]];
  for (let k = 0; k <= n; k++) {
    const a = (k / n) * Math.PI; // von links über die Spitze nach rechts
    const x = -Math.cos(a), f = Math.sin(a);
    const w = hw * (tip + (1 - tip) * Math.pow(1 - f, 0.5));
    pts.push([x * w, z0 + depth * Math.pow(f, 0.6)]);
  }
  pts.push([hw, z0 - 0.01]);
  return pts;
}

/** Querschnitt eines Rechtecks mit abgerundeten oberen Ecken (Dach). */
export function roofProfile(hw: number, y0: number, y1: number, r: number, n = 4): [number, number][] {
  const pts: [number, number][] = [[-hw, y0], [hw, y0]];
  for (let k = 0; k <= n; k++) { const a = (k / n) * Math.PI / 2; pts.push([hw - r + Math.cos(a) * r, y1 - r + Math.sin(a) * r]); }
  for (let k = 0; k <= n; k++) { const a = Math.PI / 2 + (k / n) * Math.PI / 2; pts.push([-hw + r + Math.cos(a) * r, y1 - r + Math.sin(a) * r]); }
  return pts;
}

/** Teile zusammenfassen (leere Liste: ein unsichtbarer Winzling, damit immer eine gültige Geometrie entsteht). */
export function merge(parts: Geo[]): Geo {
  if (!parts.length) return vbox(0.001, 0.001, 0.001, 0, -50, 0, 0);
  const m = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  return m;
}
