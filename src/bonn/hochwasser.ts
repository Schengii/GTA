/**
 * Hochwasser am Rhein (im Pausenmenü wählbar, nachgeladen von `gate.ts`): Der Rhein steigt um 6 m auf rund 8,8 m am Bonner Pegel. Unter Wasser stehen dann das Beueler Ufer, die Leinpfade und
 * die Siegaue, aber nicht die Altstadt. Eine eigene Wasserfläche über den überfluteten Feldern des Höhenrasters, damit Tunnel und U-Bahn trocken bleiben; weit außerhalb der Stadt
 * läuft sie auf den gewohnten Spiegel aus. Überflutete Straßen und Wege sind für Verkehr und Fußgänger gesperrt, Schiffe und Fähren ruhen.
 */
import * as THREE from 'three';
import { SEA_LEVEL } from '../world/terrain';
import type { RoadGraph } from './roadGraph';
import { WayFlag } from './mapFormat';
import { BONN_BOX, bonnCoarse, bonnDist, bonnFlut } from './region';
import { RHEIN_LANG, rheinPunkt } from './rhein';

/** Wasserspiegel über dem Nullpunkt der Spielwelt (51,5 m über dem Meer). */
export const FLUT_Y = 4.5;
const FELD = 31, RAND = 2200, X0 = Math.floor((BONN_BOX.x0 - RAND) / FELD), Z0 = Math.floor((BONN_BOX.z0 - RAND) / FELD), NX = Math.ceil((BONN_BOX.x1 + RAND) / FELD) - X0 + 1, NZ = Math.ceil((BONN_BOX.z1 + RAND) / FELD) - Z0 + 1;
/** Spiegel an einer Stelle: in der Stadt eben, ringsum bis `RAND` auf den normalen Stand fallend. */
const spiegel = (x: number, z: number) => { const t = Math.min(1, bonnDist(x, z) / RAND); return FLUT_Y + (SEA_LEVEL - FLUT_Y) * t * t * (3 - 2 * t); };

let nass: Uint8Array | null = null;
/** Überflutete Rasterpunkte, vom Fluss aus gefüllt: Mulden hinter dem Deich bleiben trocken. Dazu ein Feld Rand, damit das Wasser bis an die Böschung reicht. */
export function flutRaster(): Uint8Array {
  if (nass) return nass; const n = new Uint8Array(NX * NZ), stapel: number[] = [], pruef = (i: number, j: number) => { if (i < 1 || j < 1 || i >= NX - 1 || j >= NZ - 1) return; const k = j * NX + i; if (n[k]) return; const x = (i + X0) * FELD, z = (j + Z0) * FELD; if (bonnCoarse(x, z) >= spiegel(x, z) - 0.02 || bonnDist(x, z) >= RAND) return; n[k] = 1; stapel.push(k); };
  for (let s = 0; s <= RHEIN_LANG; s += 30) { const p = rheinPunkt(s); pruef(Math.round(p.x / FELD) - X0, Math.round(p.z / FELD) - Z0); }
  while (stapel.length) { const k = stapel.pop()!, i = k % NX, j = Math.floor(k / NX); pruef(i + 1, j); pruef(i - 1, j); pruef(i, j + 1); pruef(i, j - 1); }
  return (nass = n);
}
const da = (i: number, j: number) => i >= 0 && j >= 0 && i < NX && j < NZ && nass![j * NX + i] === 1;
/** Steht das Wasser bis in dieses Feld? */
const feldNass = (i: number, j: number) => da(i, j) || da(i + 1, j) || da(i, j + 1) || da(i + 1, j + 1);
/** Spiegel des Hochwassers an dieser Stelle; null abseits des überfluteten Gebiets. Ob der Boden darunter liegt, prüft `bonnFlutAt`. */
export function flutHoehe(x: number, z: number): number | null { if (!nass) return null; return feldNass(Math.floor(x / FELD) - X0, Math.floor(z / FELD) - Z0) ? spiegel(x, z) : null; }

/** Wasserfläche: je Feld zwei Dreiecke. */
export function flutFlaeche(mat: THREE.Material): THREE.Mesh {
  flutRaster(); const pos: number[] = [], idx: number[] = [], nr = new Map<number, number>();
  const ecke = (i: number, j: number) => { const k = j * NX + i; let v = nr.get(k); if (v === undefined) { nr.set(k, (v = pos.length / 3)); const x = (i + X0) * FELD, z = (j + Z0) * FELD; pos.push(x, spiegel(x, z), z); } return v; };
  for (let j = 0; j < NZ - 1; j++) for (let i = 0; i < NX - 1; i++) if (feldNass(i, j)) { const a = ecke(i, j), b = ecke(i + 1, j), c = ecke(i, j + 1), d = ecke(i + 1, j + 1); idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.name = 'Hochwasser'; m.renderOrder = 2; return m;
}

/** Straßenstücke eines Netzes, die unter Wasser stehen (Brücken und Tunnel nicht). Das Raster ist grob, deshalb zählt schon knapp darüber. */
export function flutKanten(g: RoadGraph): Uint8Array {
  flutRaster(); const out = new Uint8Array(g.edges.length);
  g.edges.forEach((e, k) => { if (g.ways[e.way].flags & (WayFlag.bruecke | WayFlag.tunnel)) return; const p = e.pts;
    for (let i = 2; i < p.length && !out[k]; i += 2) { const l = Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]), n = Math.max(1, Math.ceil(l / 12)); for (let q = 0; q <= n; q++) { const x = p[i - 2] + ((p[i] - p[i - 2]) * q) / n, z = p[i - 1] + ((p[i + 1] - p[i - 1]) * q) / n, y = flutHoehe(x, z); if (y !== null && bonnCoarse(x, z) < y + 0.1) { out[k] = 1; break; } } } });
  return out;
}
const alt = new WeakMap<RoadGraph, { go: number; back: number }[]>();
/** Sperrt die überfluteten Stücke oder gibt sie frei. Die Wegsuche nimmt sie nur noch, wenn das Ziel selbst dort liegt. */
export function flutNetz(g: RoadGraph, an: boolean) {
  const vor = alt.get(g); if (vor) { g.edges.forEach((e, k) => { e.go = vor[k].go; e.back = vor[k].back; }); alt.delete(g); } g.zu = null; if (!an) return;
  alt.set(g, g.edges.map(({ go, back }) => ({ go, back }))); g.zu = flutKanten(g); g.edges.forEach((e, k) => { if (g.zu![k]) { e.go = e.go * 40 + 60; e.back = e.back * 40 + 60; } });
}
/** Schaltet Spiegel und Fläche; die Netze folgen in `gate.ts`, sobald sie geladen sind. */
export function flutAn(scene: THREE.Scene, mat: THREE.Material): () => void { const m = flutFlaeche(mat); scene.add(m); bonnFlut.hoehe = flutHoehe; return () => { scene.remove(m); m.geometry.dispose(); bonnFlut.hoehe = null; }; }
