import * as THREE from 'three';
import { FarObjects, type FarPart, type FarSky } from '../render/farObject';
import { KIND, Mesher } from '../render/mesher';
import { merge, rod, vbox, vcyl, type Geo } from '../render/vcGeo';
import { FREIGHT } from './freight';
import { BOX_H, BOX_L, BOX_W, CRANES, CRANE_BACK, CRANE_H, CRANE_HALF, CRANE_RAIL, CRANE_REACH, CUTTERS, GANTRY, KEEPER, MOBILE, PORT_ROAD, STACKS } from './harborLayout';
import { BRIDGE, FREIGHTER, HARBOR_CENTER, HARBOR_STEPS, ISLAND, LEAF, NORTH_QUAY, QUAY_Y, STEP_L, STEP_W, bridgeProfile, type Rect } from './harborSpot';
import { railMaterial } from './railScene';
import { SEA_LEVEL, terrainHeight } from './terrain';
import { cutter, freighter } from './umland';

/**
 * Bauwerk des Hafens (nachgeladen): Kaimauern, Straße und Klappbrücke, Container, festgemachte Kutter; dazu die weithin sichtbaren
 * Containerbrücken, Krane und der Frachter (`FarObjects`). Lagen: `harborLayout.ts`, `harborSpot.ts`; Betrieb: `harborLife.ts`.
 */
const BED = -8, ASPHALT = 0x4d5054, SLAB = 0xa19d93, LINE = 0xe6e6e0, YELLOW = 0xe0b400, STEEL = 0x8d949a, DARK = 0x2e3338, EPS = 0.015;
export const BOX_COLORS = [0xb5432f, 0x2f6f9a, 0x3f8a5a, 0xd9a52a, 0x8a8f94, 0x7a4a8a, 0xd8d4c8, 0x1f4f7a, 0xc2703a];
/** Sichtweite der Anlage (die Fernteile bleiben immer). */
const REACH = 760;
/** Bis hierher haben die Container Wellblechwände. */
const DETAIL = 260;

/** Kaiplatten (12 m, leicht verschieden hell) mit Randbalken. */
function plates(m: Mesher, r: Rect, color: number, kind: 2 | 4) {
  const n = Math.round((r.x1 - r.x0) / 12), k = Math.round((r.z1 - r.z0) / 12), w = (r.x1 - r.x0) / n, d = (r.z1 - r.z0) / k, c = new THREE.Color();
  for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) {
    const x = r.x0 + i * w, z = r.z0 + j * d, g = 0.035;
    c.setHex(color).multiplyScalar(0.94 + 0.12 * Math.abs(Math.sin(i * 12.9 + j * 7.7)));
    m.quad([x + g, QUAY_Y, z + d - g], [x + w - g, QUAY_Y, z + d - g], [x + w - g, QUAY_Y, z + g], [x + g, QUAY_Y, z + g], c.getHex(), kind);
  }
  m.quad([r.x0, QUAY_Y - 0.01, r.z1], [r.x1, QUAY_Y - 0.01, r.z1], [r.x1, QUAY_Y - 0.01, r.z0], [r.x0, QUAY_Y - 0.01, r.z0], 0x4a4843, KIND.concrete); // Fugen
}
/** Kaimauer entlang einer Kante (a → b, außen links von der Laufrichtung) mit Fendern und gelber Kante. */
function wall(m: Mesher, ax: number, az: number, bx: number, bz: number, gaps: readonly [number, number][] = []) {
  const len = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / len, uz = (bz - az) / len, nx = uz, nz = -ux; // Normale nach außen (Wasser)
  const at = (s: number, o: number) => [ax + ux * s + nx * o, az + uz * s + nz * o] as const;
  m.quad([ax, BED, az], [bx, BED, bz], [bx, QUAY_Y, bz], [ax, QUAY_Y, az], 0x8f8a7f, KIND.stone, true);
  for (let s = 0; s < len; s += 6) {
    const e = Math.min(len, s + 6), mid = (s + e) / 2, [x, z] = at(mid, 0);
    if (gaps.some(([a, b]) => mid > a - 2 && mid < b + 2)) continue;
    m.box(x - nx * 0.28, QUAY_Y - 0.55, z - nz * 0.28, Math.abs(ux) * (e - s - 0.05) + Math.abs(nx) * 0.7, 0.57, Math.abs(uz) * (e - s - 0.05) + Math.abs(nz) * 0.7, 0xb3aea3, KIND.concrete);
    m.box(x - nx * 0.1, QUAY_Y + 0.02, z - nz * 0.1, Math.abs(ux) * (e - s) + Math.abs(nx) * 0.16, 0.012, Math.abs(uz) * (e - s) + Math.abs(nz) * 0.16, YELLOW, KIND.asphalt);
    const [fx, fz] = at(s + 3, 0.22);
    m.box(fx, -2.4, fz, Math.abs(ux) * 0.55 + Math.abs(nx) * 0.44, 2.2, Math.abs(uz) * 0.55 + Math.abs(nz) * 0.44, 0x17181a);
  }
}
const strip = (m: Mesher, x0: number, x1: number, z0: number, z1: number, y: number, c: number, kind: 0 | 2 | 4 = 4) => m.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], c, kind);

function ground(): Mesher {
  const m = new Mesher(), N = NORTH_QUAY, I = ISLAND, B = BRIDGE;
  plates(m, N, SLAB, KIND.concrete); plates(m, I, 0x6a6c6e, KIND.asphalt);
  const steps = (z: number) => HARBOR_STEPS.filter((s) => s.z === z);
  wall(m, N.x1, N.z1, N.x0, N.z1, [[N.x1 - B.x - 6, N.x1 - B.x + 6], ...steps(N.z1).map((s): [number, number] => [N.x1 - s.x - 1.5, N.x1 - s.x + 1.5])]);
  wall(m, N.x0, N.z1, N.x0, 896); wall(m, N.x1, 896, N.x1, N.z1);
  wall(m, I.x1, I.z1, I.x0, I.z1, steps(I.z1).map((s) => [I.x1 - s.x - 1.5, I.x1 - s.x + 1.5])); wall(m, I.x0, I.z0, I.x1, I.z0, [[B.x - 6 - I.x0, B.x + 6 - I.x0], ...steps(I.z0).map((s): [number, number] => [s.x - I.x0 - 1.5, s.x - I.x0 + 1.5])]);
  wall(m, I.x0, I.z1, I.x0, I.z0); wall(m, I.x1, I.z0, I.x1, I.z1);
  for (const s of HARBOR_STEPS) for (let k = 0; k < 10; k++) { const l = STEP_L / 10; m.box(s.x, -4, s.z + s.s * (k + 0.5) * l, STEP_W, 4 + QUAY_Y - 0.02 - (k + 0.5) * 0.24, l, k % 2 ? 0xa5a096 : 0xb3aea3, KIND.concrete); }
  // Hafenstraße: Anschluss an die Landstraße auf dem Gelände, dann auf dem Kai
  const h = PORT_ROAD.half;
  for (let z = PORT_ROAD.z0; z < N.z0; z += 1.2) { const e = Math.min(N.z0 + 0.02, z + 1.2), y = (x: number, q: number) => Math.max(terrainHeight(x, q), q > N.z0 - 1.3 ? QUAY_Y - 0.05 : -9) + 0.06; for (let i = 0; i < 4; i++) { const a = B.x - h + (i * h) / 2, b = a + h / 2; m.quad([a, y(a, e), e], [b, y(b, e), e], [b, y(b, z), z], [a, y(a, z), z], ASPHALT, KIND.asphalt); } }
  strip(m, B.x - h, B.x + h, N.z0, B.r0, QUAY_Y + EPS, ASPHALT); strip(m, B.x - h, B.x + h, B.r1, 1011, QUAY_Y + EPS, ASPHALT);
  for (const s of [-1, 1]) for (const [a, b] of [[N.z0, B.r0], [B.r1, 1005]]) strip(m, B.x + s * (h - 0.25) - 0.07, B.x + s * (h - 0.25) + 0.07, a, b, QUAY_Y + EPS * 2, LINE);
  for (let z = N.z0 + 2; z < B.r0; z += 6) strip(m, B.x - 0.07, B.x + 0.07, z, z + 3, QUAY_Y + EPS * 2, LINE);
  // Containerinsel: Fahrspuren, Stellplatzmarken, Kranschienen
  for (const z of [1005.4, 1011]) strip(m, I.x0 + 6, I.x1 - 6, z - 0.08, z + 0.08, QUAY_Y + EPS, YELLOW);
  for (let x = I.x0 + 8; x < I.x1 - 8; x += 7) strip(m, x, x + 3, 1008.1, 1008.28, QUAY_Y + EPS, LINE);
  for (const z of CRANE_RAIL) { strip(m, I.x0 + 3, I.x1 - 3, z - 0.3, z + 0.3, QUAY_Y + EPS, 0x3a3a3a, 0); m.box((I.x0 + I.x1) / 2, QUAY_Y, z, I.x1 - I.x0 - 6, 0.05, 0.1, 0xb8bcc0); }
  for (const x of [I.x0 + 3, I.x1 - 3]) for (const z of CRANE_RAIL) m.box(x, QUAY_Y, z, 0.6, 0.9, 0.6, YELLOW);
  // Umschlagbahnhof: bündige Schienen, Prellbock, Kranbahn, Ladestraße
  strip(m, FREIGHT.x0, N.x1, FREIGHT.z - 1.3, FREIGHT.z + 1.3, QUAY_Y + EPS, 0x55524c, 2);
  for (const s of [-0.75, 0.75]) m.box((FREIGHT.x0 + N.x1) / 2, QUAY_Y, FREIGHT.z + s, N.x1 - FREIGHT.x0, 0.06, 0.08, 0xc4c8cc);
  m.box(FREIGHT.x0 - 0.6, QUAY_Y, FREIGHT.z, 0.8, 1.3, 2.8, 0xb5432f).box(FREIGHT.x0 - 0.15, QUAY_Y + 0.75, FREIGHT.z, 0.2, 0.35, 2.4, LINE);
  for (const z of [GANTRY.z0, GANTRY.z1]) strip(m, 272, 400, z - 0.25, z + 0.25, QUAY_Y + EPS, 0x3a3a3a, 0);
  strip(m, 246, 402, 847, 857, QUAY_Y + EPS, 0x5b5e62); for (let x = 250; x < 398; x += 8) strip(m, x, x + 4, 851.9, 852.1, QUAY_Y + EPS * 2, LINE);
  // Zaun an der Landseite
  for (const [a, b] of [[97, 227], [242, 403]]) m.quad([a, QUAY_Y, 812.6], [b, QUAY_Y, 812.6], [b, QUAY_Y + 2.2, 812.6], [a, QUAY_Y + 2.2, 812.6], 0x8d949a, KIND.mesh, true);
  return m;
}

/** Feste Teile der Klappbrücke: Rampen, Widerlager, Geländer, Wärterhaus. */
function bridgeParts(m: Mesher) {
  const B = BRIDGE, w = B.half;
  for (const [a, b] of [[B.r0, B.h0], [B.h1, B.r1]]) {
    for (let z = a; z < b; z += 2) {
      const e = Math.min(b, z + 2), y0 = bridgeProfile(z) + EPS, y1 = bridgeProfile(e) + EPS, q = (x0: number, x1: number, o: number, c: number, kind: 2 | 4) => m.quad([x0, y1 + o, e], [x1, y1 + o, e], [x1, y0 + o, z], [x0, y0 + o, z], c, kind);
      q(B.x - w, B.x + w, 0, ASPHALT, KIND.asphalt); if (Math.round((z - a) / 2) % 3 < 2) q(B.x - 0.07, B.x + 0.07, 0.012, LINE, KIND.asphalt);
      for (const s of [-1, 1]) {
        const x = B.x + s * (w + 0.1); q(x - 0.3, x + 0.3, 0.06, 0xb3aea3, KIND.concrete);
        m.quad([x + s * 0.3, BED, s > 0 ? e : z], [x + s * 0.3, BED, s > 0 ? z : e], [x + s * 0.3, (s > 0 ? y0 : y1) + 0.06, s > 0 ? z : e], [x + s * 0.3, (s > 0 ? y1 : y0) + 0.06, s > 0 ? e : z], 0x9a958b, KIND.stone, true);
        if (z >= B.r0 + 4 && e <= B.r1 - 4) { m.box(x, y0, z + 0.1, 0.09, 1.15, 0.09, 0x3a5a6a); for (const o of [0.55, 1.1]) m.rod([x, y0 + o, z], [x, y1 + o, e], 0.04, 0x3a5a6a, 5); }
      }
    }
  }
  for (const z of [B.h0 - 0.02, B.h1 + 0.02]) m.quad([B.x - w - 0.4, BED, z], [B.x + w + 0.4, BED, z], [B.x + w + 0.4, B.deck - 1.3, z], [B.x - w - 0.4, B.deck - 1.3, z], 0x8f8a7f, KIND.stone, true);
  for (const [z, s] of [[B.h0, 1], [B.h1, -1]] as const) { m.box(B.x, B.deck - 0.04, z - s * 0.12, w * 2, 0.06, 0.24, YELLOW); for (const x of [-w - 0.9, w + 0.9]) m.box(B.x + x, BED, z - s * 2.4, 1.3, 10.4, 4.2, 0x9a958b, KIND.concrete).box(B.x + x, B.deck + 0.8, z - s * 2.4, 1.5, 0.3, 4.4, 0x3a5a6a); }
  // Wärterhaus: Pfeiler, Turm, Kanzel mit Rundumfenstern
  const K = KEEPER, y = QUAY_Y;
  m.box(K.x, BED, K.z, 6, 10, 7, 0x9a958b, KIND.stone).box(K.x, 2, K.z, K.w, 4.4, K.d, 0x8a4a38, KIND.stone).box(K.x, 6.4, K.z, K.w + 1.4, 0.25, K.d + 1.4, 0xb3aea3, KIND.concrete);
  m.box(K.x, 6.65, K.z, K.w, 0.9, K.d, 0xe9e4d8).box(K.x, 7.55, K.z, K.w - 0.1, 1.25, K.d - 0.1, 0x1f2c36).box(K.x, 8.8, K.z, K.w + 1, 0.3, K.d + 1, 0x3a5a6a).box(K.x, 9.1, K.z, 0.12, 3, 0.12, STEEL);
  for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) m.box(K.x + sx * (K.w / 2 - 0.1), 7.55, K.z + sz * (K.d / 2 - 0.03), 0.14, 1.25, 0.1, 0xe9e4d8);
  m.box(K.x - K.w / 2 - 0.02, y + 1.9, K.z, 0.1, 2.1, 1.1, 0x3a5a6a); m.box(K.x - 3.6, BED, K.z + 1, 1.6, 9.55, 2, 0x9a958b, KIND.concrete); // Steg zur Rampe
}
/** Klappe, liegend von z = 0 (Drehlager) nach z = LEAF, Oberkante y = 0. */
function leafGeometry(): THREE.BufferGeometry {
  const m = new Mesher(), w = BRIDGE.half, L = LEAF - 0.05;
  m.box(0, -0.35, L / 2, w * 2, 0.35, L, 0x5a5d60, KIND.asphalt, 0, true);
  for (let z = 1; z < L; z += 1.4) m.box(0, 0, z, w * 2 - 0.6, 0.012, 0.1, 0x3c3f42);
  for (const s of [-1, 1]) {
    m.quad([s * (w - 0.7), -1.5, 0.1], [s * (w - 0.7), -0.7, L], [s * (w - 0.7), -0.35, L], [s * (w - 0.7), -0.35, 0.1], 0x2f6f8a, 0, true).quad([s * (w - 1.1), -1.5, 0.1], [s * (w - 1.1), -0.7, L], [s * (w - 1.1), -0.35, L], [s * (w - 1.1), -0.35, 0.1], 0x2f6f8a, 0, true);
    m.quad([s * (w - 1.1), -1.5, 0.1], [s * (w - 0.7), -1.5, 0.1], [s * (w - 0.7), -0.7, L], [s * (w - 1.1), -0.7, L], 0x24586e, 0, true);
    for (let z = 0.6; z <= L; z += 2.2) m.box(s * (w - 0.08), 0, z, 0.09, 1.15, 0.09, 0x3a5a6a, 0, 0, true);
    for (const y of [0.55, 1.1]) m.rod([s * (w - 0.08), y, 0.2], [s * (w - 0.08), y, L], 0.04, 0x3a5a6a, 5);
    for (let k = 0; k < 7; k++) m.box(s * (w + 0.02), -0.33, 1 + k * 2, 0.05, 0.3, 1, k % 2 ? 0xf4f0e4 : 0xc4281c);
  }
  for (let z = 2; z < L; z += 2.6) m.box(0, -0.8, z, w * 2 - 1.6, 0.45, 0.16, 0x24586e, 0, 0, true);
  for (let k = 0; k < 10; k++) m.box(-w + 0.5 + k, -0.3, L + 0.03, 1, 0.3, 0.05, k % 2 ? 0xf4f0e4 : 0xc4281c);
  return m.build();
}

/** Wellblechwände und Türen eines Containers (weiß, eingefärbt je Exemplar); Mitte unten. */
function boxGeometry(): THREE.BufferGeometry {
  const m = new Mesher(), l = BOX_L / 2, w = BOX_W / 2, h = BOX_H, n = 14, W = 0xffffff, D = 0xb4b4b4;
  m.quad([-l, h, w], [l, h, w], [l, h, -w], [-l, h, -w], 0xe6e6e6);
  for (const s of [-1, 1]) for (let k = 0; k < n; k++) {
    const a = -l + 0.15 + (k * (2 * l - 0.3)) / n, d = (2 * l - 0.3) / n, z = s * w, i = s * (w - 0.07), q = (x0: number, z0: number, x1: number, z1: number, c: number) => s > 0 ? m.quad([x0, 0.12, z0], [x1, 0.12, z1], [x1, h - 0.1, z1], [x0, h - 0.1, z0], c) : m.quad([x1, 0.12, z1], [x0, 0.12, z0], [x0, h - 0.1, z0], [x1, h - 0.1, z1], c);
    q(a, z, a + d * 0.4, z, W); q(a + d * 0.4, z, a + d * 0.5, i, D); q(a + d * 0.5, i, a + d * 0.9, i, 0xdcdcdc); q(a + d * 0.9, i, a + d, z, D);
  }
  for (const s of [-1, 1]) { m.box(0, 0, s * (w - 0.06), 2 * l, 0.14, 0.12, D).box(0, h - 0.12, s * (w - 0.06), 2 * l, 0.12, 0.12, D); for (const e of [-1, 1]) m.box(e * (l - 0.08), 0, s * (w - 0.08), 0.16, h, 0.16, D); }
  m.quad([l - 0.05, 0.1, w], [l - 0.05, 0.1, -w], [l - 0.05, h, -w], [l - 0.05, h, w], 0xe0e0e0).quad([-l + 0.05, 0.1, -w], [-l + 0.05, 0.1, w], [-l + 0.05, h, w], [-l + 0.05, h, -w], 0xe0e0e0);
  for (const z of [-0.8, -0.3, 0.3, 0.8]) m.box(l - 0.02, 0.15, z, 0.05, h - 0.3, 0.05, 0x9a9a9a);
  return m.build();
}

const CRANE_COLORS = [0x2f6f9a, 0xc2482c, 0xd9a52a];
/** Containerbrücke; lokal: x quer zum Kai, z zum Wasser, Ursprung auf Kaihöhe bei z = 1020. */
export function craneGeo(color: number, up: boolean): Geo {
  const p: Geo[] = [], H = CRANE_H, W = CRANE_HALF, z0 = CRANE_RAIL[0] - 1020, z1 = CRANE_RAIL[1] - 1020, back = CRANE_BACK - 1020, reach = CRANE_REACH - 1020;
  for (const x of [-W, W]) for (const z of [z0, z1]) { p.push(vbox(0.9, H, 1.1, x, H / 2 + 1, z, color), vbox(2.4, 0.9, 1, x, 0.75, z, DARK)); for (const o of [-0.8, 0, 0.8]) p.push(rod(x + o, 0.32, z - 0.2, x + o, 0.32, z + 0.2, 0.32, 0x1c1c1e, 10)); }
  for (const z of [z0, z1]) p.push(vbox(2 * W, 0.9, 0.9, 0, 1.7, z, color), vbox(2 * W, 0.8, 0.8, 0, H, z, color));
  for (const x of [-W, W]) p.push(vbox(0.7, 0.9, z1 - z0, x, 12, 0, color), rod(x, 12, z0, x, H, z1, 0.22, color, 6), vbox(0.7, 0.9, z1 - z0, x, H + 0.5, 0, color));
  for (const s of [-1.9, 1.9]) p.push(vbox(0.55, 1.5, z1 + 1 - back, s, H + 1.5, (back + z1 + 1) / 2, color));
  p.push(vbox(5.6, 3, 6, 0, H + 3.8, back + 5, 0xe6e6e0), vbox(5.7, 0.3, 6.1, 0, H + 5.4, back + 5, DARK));
  for (const s of [-1, 1]) p.push(rod(s * 5, H + 0.5, z1, s * 1.9, H + 14, z1 - 0.5, 0.35, color, 6), rod(s * 5, H + 0.5, z0, s * 1.9, H + 14, z1 - 0.5, 0.26, color, 6), rod(s * 1.9, H + 14, z1 - 0.5, s * 1.9, H + 2, back + 2, 0.12, DARK, 5));
  p.push(vbox(5, 0.6, 0.8, 0, H + 14, z1 - 0.5, color));
  const L = reach - z1 - 1, boom: Geo[] = [];
  for (const s of [-1.9, 1.9]) boom.push(vbox(0.55, 1.5, L, s, 0, L / 2, color));
  for (let z = 2; z < L; z += 5) boom.push(vbox(3.8, 0.25, 0.25, 0, 0.6, z, color));
  boom.push(vbox(4.4, 0.8, 0.8, 0, 0, L, 0xffd23a));
  const b = merge(boom); if (up) b.rotateX(-1.36); b.translate(0, H + 1.5, z1 + 1); p.push(b);
  if (!up) for (const s of [-1.9, 1.9]) p.push(rod(s, H + 14, z1 - 0.5, s, H + 2, z1 + L * 0.5, 0.12, DARK, 5), rod(s, H + 14, z1 - 0.5, s, H + 2, z1 + L * 0.95, 0.12, DARK, 5));
  for (let y = 2; y < H; y += 3) p.push(vbox(0.9, 0.1, 1.6, W + 0.9, y, z0 + ((y / 3) % 2) * 0.7, DARK)); // Treppenturm
  p.push(rod(W + 1.4, 1, z0 + 0.8, W + 1.4, H, z0 + 0.8, 0.07, YELLOW, 5));
  return merge(p);
}
/** Laufkatze mit Seilen, Greifrahmen und Führerkabine; Ursprung an der Fahrbahn, Last 0..1 = Seillänge in y (Skalierung). */
export const trolleyGeo = (): Geo => merge([vbox(4.6, 0.7, 3.2, 0, -0.5, 0, 0xe6e6e0), vbox(1.7, 2, 1.7, 2, -2, 1.4, 0xe6e6e0), vbox(1.74, 0.9, 1.74, 2, -1.8, 1.42, 0x1f2c36)]);
const gantryGeo = (): Geo => {
  const p: Geo[] = [], G = GANTRY, d = (G.z1 - G.z0) / 2, H = G.h, C = 0xd9a52a;
  for (const x of [-4.5, 4.5]) for (const z of [-d, d]) p.push(vbox(0.7, H - 1, 0.7, x, (H - 1) / 2 + 0.8, z, C), vbox(1.8, 0.7, 0.8, x, 0.6, z, DARK), rod(x - 0.5, 0.3, z - 0.15, x - 0.5, 0.3, z + 0.15, 0.3, 0x1c1c1e, 10), rod(x + 0.5, 0.3, z - 0.15, x + 0.5, 0.3, z + 0.15, 0.3, 0x1c1c1e, 10));
  for (const z of [-d, d]) p.push(vbox(9, 0.6, 0.6, 0, 1.4, z, C), vbox(9, 0.6, 0.6, 0, H - 0.2, z, C), rod(-4.5, 1.4, z, 4.5, H - 0.4, z, 0.14, C, 5));
  for (const x of [-2, 2]) p.push(vbox(0.7, 1.4, 2 * d + 3, x, H + 0.7, 0, C));
  p.push(vbox(2.2, 1.8, 2.4, 3.2, H - 1.6, d - 3, 0xe6e6e0), vbox(2.24, 0.8, 2.44, 3.2, H - 1.4, d - 3, 0x1f2c36));
  return merge(p);
};
const mobileGeo = (): Geo => {
  const p: Geo[] = [vbox(7, 1.1, 4, 0, 1.1, 0, DARK), vbox(4, 3, 3.6, -0.6, 3.6, 0, 0xe6e6e0), vbox(3.4, 1.2, 3.7, -1.6, 5.6, 0, YELLOW), vbox(1.6, 1.8, 1.6, 1.8, 7.6, 1.6, 0x1f2c36), vcyl(0.9, 1.1, 11, 0, 5, 0, YELLOW, 10)];
  for (const x of [-2.6, -0.9, 0.9, 2.6]) for (const z of [-1.7, 1.7]) p.push(rod(x, 0.6, z - 0.25, x, 0.6, z + 0.25, 0.6, 0x1c1c1e, 10));
  for (const s of [-1, 1]) for (const e of [-1, 1]) p.push(vbox(2.6, 0.3, 0.6, s * 4.4, 0.7, e * 2.4, YELLOW), vbox(0.9, 0.2, 0.9, s * 5.6, 0.1, e * 2.4, DARK));
  const a = [0.6, 11, 0], b = [15, 27, 12]; // Gitterausleger über das Becken
  for (const [u, v] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) p.push(rod(a[0] + u, a[1] + v, a[2] - u, b[0] + u * 0.3, b[1] + v * 0.3, b[2] - u * 0.3, 0.1, YELLOW, 5));
  for (let k = 0; k < 14; k++) { const f = k / 14, g = (k + 1) / 14, s = k % 2 ? 0.6 : -0.6, q = (t: number, u: number) => [a[0] + (b[0] - a[0]) * t + u * (1 - 0.7 * t), a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t - u * (1 - 0.7 * t)] as const; p.push(rod(...q(f, s), ...q(g, -s), 0.05, YELLOW, 4)); }
  p.push(rod(0, 16, 0, b[0], b[1], b[2], 0.06, DARK, 4), rod(b[0], b[1], b[2], b[0], 6, b[2], 0.05, DARK, 4), vbox(0.7, 1.1, 0.7, b[0], 5.6, b[2], 0xc2482c));
  return merge(p);
};

export class HarborScene {
  readonly group = new THREE.Group();
  /** Klappen der Brücke (Norden, Süden); `rotation.x` öffnet. */
  readonly leaves: THREE.Group[] = [];
  /** Laufkatzen der beiden arbeitenden Containerbrücken und des Portalkrans samt Last. */
  readonly trolleys: { root: THREE.Group; car: THREE.Group; load: THREE.Mesh; ropes: THREE.Mesh; kind: 'ship' | 'rail' }[] = [];
  readonly cutters: THREE.Mesh[] = [];
  private far: FarObjects;
  private yard: FarPart;
  private boxes: THREE.InstancedMesh; private plain: THREE.InstancedMesh;
  readonly boxGeo = boxGeometry();
  readonly paint = new THREE.MeshLambertMaterial({ vertexColors: true });

  constructor(scene: THREE.Scene) {
    this.group.name = 'hafen'; scene.add(this.group);
    const m = ground(); bridgeParts(m);
    const base = new THREE.Mesh(m.build(), railMaterial()); base.receiveShadow = true; base.matrixAutoUpdate = false; base.name = 'hafen-boden'; this.group.add(base);
    const leaf = leafGeometry();
    for (const s of [1, -1]) {
      const hinge = new THREE.Group(), tilt = new THREE.Group(), o = new THREE.Mesh(leaf, railMaterial());
      hinge.position.set(BRIDGE.x, BRIDGE.deck + EPS, s > 0 ? BRIDGE.h0 : BRIDGE.h1); hinge.rotation.y = s > 0 ? 0 : Math.PI;
      o.castShadow = o.receiveShadow = true; tilt.add(o); hinge.add(tilt); this.group.add(hinge); this.leaves.push(tilt);
    }
    const boat = cutter();
    for (const [x, z, ry] of CUTTERS) { const o = new THREE.Mesh(boat, this.paint); o.position.set(x, SEA_LEVEL, z); o.rotation.order = 'YXZ'; o.rotation.y = ry; o.castShadow = true; this.group.add(o); this.cutters.push(o); }
    // Fernteile
    const far = this.far = new FarObjects(scene), solid = (p: FarPart) => far.hazy(new THREE.MeshLambertMaterial({ vertexColors: true, fog: false }), p);
    const put = (geo: Geo, x: number, y: number, z: number, ry = 0) => { const p = far.add(x, y, z, 1500, 1), o = new THREE.Mesh(geo, solid(p)); o.rotation.y = ry; o.castShadow = o.receiveShadow = true; p.root.add(o); return p; };
    CRANES.forEach((k, n) => { const p = put(craneGeo(CRANE_COLORS[n], k.up), k.x, QUAY_Y, 1020); if (!k.up) this.addTrolley(p, CRANE_H + 0.6, 'ship', solid(p)); });
    const g = put(gantryGeo(), GANTRY.x, QUAY_Y, (GANTRY.z0 + GANTRY.z1) / 2); this.addTrolley(g, GANTRY.h, 'rail', solid(g));
    put(mobileGeo(), MOBILE.x, QUAY_Y, MOBILE.z);
    // Container: Farbe je Exemplar, nah mit Wellblech, fern als glatte Kästen
    const p = this.yard = far.add(HARBOR_CENTER.x, QUAY_Y, HARBOR_CENTER.z, 1500, 1), mat = solid(p), count = STACKS.reduce((n, s) => n + s.n, 0), t = new THREE.Matrix4(), c = new THREE.Color();
    this.boxes = new THREE.InstancedMesh(this.boxGeo, mat, count); this.plain = new THREE.InstancedMesh(vbox(BOX_L, BOX_H, BOX_W, 0, BOX_H / 2, 0, 0xdedede), mat, count);
    let i = 0;
    for (const s of STACKS) for (let k = 0; k < s.n; k++) { t.makeRotationY((s.seed + k) % 2 ? Math.PI : 0).setPosition(s.x - p.x, k * BOX_H, s.z - p.z); c.setHex(BOX_COLORS[(s.seed * 7 + k * 5) % BOX_COLORS.length]); for (const o of [this.boxes, this.plain]) { o.setMatrixAt(i, t); o.setColorAt(i, c); } i++; }
    for (const o of [this.boxes, this.plain]) { o.computeBoundingSphere(); p.root.add(o); }
    this.boxes.castShadow = this.boxes.receiveShadow = true;
    put(freighter(), FREIGHTER.x, SEA_LEVEL, FREIGHTER.z, Math.PI / 2);
  }
  private addTrolley(p: FarPart, y: number, kind: 'ship' | 'rail', mat: THREE.Material) {
    const car = new THREE.Group(), body = new THREE.Mesh(trolleyGeo(), mat), ropes = new THREE.Mesh(merge([[-1.6, -0.8], [1.6, -0.8], [-1.6, 0.8], [1.6, 0.8]].map(([x, z]) => rod(x, -1, z, x, 0, z, 0.04, 0x1c1c1e, 4))), mat);
    const load = new THREE.Mesh(merge([vbox(5.9, 0.35, 2.2, 0, 0.3, 0, 0xffd23a)]), mat), box = new THREE.Mesh(this.boxGeo, new THREE.MeshLambertMaterial({ vertexColors: true, color: kind === 'ship' ? 0x2f6f9a : 0xb5432f, fog: false }));
    box.position.y = -BOX_H; box.name = 'last'; load.add(box); body.castShadow = load.castShadow = true;
    car.position.y = y; car.add(body, ropes, load); p.root.add(car);
    this.trolleys.push({ root: p.root, car, load, ropes, kind });
  }

  /** Vor dem Zeichnen, mit der endgültigen Kameralage. */
  update(cam: THREE.Vector3, sky: FarSky, visible: boolean) {
    this.group.visible = visible && Math.hypot(cam.x - HARBOR_CENTER.x, cam.z - HARBOR_CENTER.z) < REACH;
    this.far.update(cam, sky, visible);
    this.boxes.visible = this.yard.dist < DETAIL; this.plain.visible = !this.boxes.visible;
  }
  get near() { return this.group.visible; }
}
