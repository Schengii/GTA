import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Leitkegel und Leitbake in echten Maßen (m, Fuß bei y = 0, Vertexfarben); geteilt von Absperrung, Sperren und Bautrupp. */
const RED = 0xc01f18, WHITE = 0xf4f4ee, ORANGE = 0xf2500c, RUBBER = 0x1c1d1f;
export const kitMaterial = () => new THREE.MeshLambertMaterial({ vertexColors: true });

/** Teil in einer Farbe (Vertexfarben, ohne Index und UV). */
function colored(g: THREE.BufferGeometry, color: number): THREE.BufferGeometry {
  const n = g.index ? g.toNonIndexed() : g, count = n.attributes.position.count, c = new Float32Array(count * 3), col = new THREE.Color(color);
  for (let i = 0; i < count; i++) c.set([col.r, col.g, col.b], i * 3);
  n.setAttribute('color', new THREE.BufferAttribute(c, 3));
  n.deleteAttribute('uv');
  return n;
}

/** Radius des Kegelmantels auf Höhe y. */
const coneR = (y: number) => 0.165 - (y - 0.05) * (0.13 / 0.7);

let coneGeo: THREE.BufferGeometry | null = null, bakeGeo: THREE.BufferGeometry | null = null;
/** Leitkegel (75 cm): orange mit zwei weißen Reflexbändern auf schwarzem Gummifuß. */
export function coneGeometry() {
  if (coneGeo) return coneGeo;
  const bands: [number, number, number][] = [[0.05, 0.29, ORANGE], [0.29, 0.42, WHITE], [0.42, 0.52, ORANGE], [0.52, 0.63, WHITE], [0.63, 0.75, ORANGE]];
  return coneGeo = mergeGeometries([
    ...bands.map(([a, b, c]) => colored(new THREE.CylinderGeometry(coneR(b), coneR(a), b - a, 12, 1, true).translate(0, (a + b) / 2, 0), c)),
    colored(new THREE.CircleGeometry(coneR(0.75), 12).rotateX(-Math.PI / 2).translate(0, 0.75, 0), 0x7a2806),
    colored(new THREE.BoxGeometry(0.42, 0.05, 0.42).translate(0, 0.025, 0), RUBBER),
  ])!;
}

/** Rote Schrägstreifen (45°) auf einer Tafel w × h um (0, 0), als Vielecke gegen den Uhrzeigersinn. */
export function stripePolygons(w: number, h: number, step: number): [number, number][][] {
  const clip = (pts: [number, number][], side: (p: [number, number]) => number) => {
    const out: [number, number][] = [];
    pts.forEach((a, i) => {
      const b = pts[(i + 1) % pts.length], da = side(a), db = side(b);
      if (da >= 0) out.push(a);
      if (da * db < 0) { const f = da / (da - db); out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]); }
    });
    return out;
  };
  const rect: [number, number][] = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], out: [number, number][][] = [];
  for (let c = -h / 2 - w; c < h / 2 + w; c += step * 2) {
    const p = clip(clip(rect, ([x, y]) => y - x - c), ([x, y]) => c + step - (y - x));
    if (p.length >= 3) out.push(p);
  }
  return out;
}

/** Leitbake: weiße Tafel mit roten Schrägstreifen auf schwerem Fuß, oben die Halterung der Leuchte (Leuchte sitzt bei y = 1,29). */
export function bakeGeometry() {
  if (bakeGeo) return bakeGeo;
  const v: number[] = [], nrm: number[] = [];
  for (const side of [1, -1]) for (const pg of stripePolygons(0.25, 1, 0.17)) for (let k = 1; k < pg.length - 1; k++) {
    for (const [x, y] of [pg[0], pg[k], pg[k + 1]]) { v.push(x * side, y + 0.67, side * 0.026); nrm.push(0, 0, side); } // Rückseite um die Hochachse gedreht
  }
  const stripes = new THREE.BufferGeometry();
  stripes.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  stripes.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  return bakeGeo = mergeGeometries([
    colored(new THREE.BoxGeometry(0.25, 1, 0.05).translate(0, 0.67, 0), WHITE),
    colored(stripes, RED),
    colored(new THREE.BoxGeometry(0.4, 0.12, 0.72).translate(0, 0.06, 0), RUBBER),
    colored(new THREE.BoxGeometry(0.06, 0.08, 0.06).translate(0, 1.21, 0), 0x303236),
  ])!;
}
