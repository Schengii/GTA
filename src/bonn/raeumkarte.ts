/**
 * Räumkarte des Winterdienstes: Rund um den Spieler steht je Feld, wie frei die Fahrbahn von Schnee ist (0 = zugeschneit, 1 = geräumt und gestreut). Der Bodenshader (`materials.ts`) und die Haftung (`winterdienst.ts`) lesen dieselbe Karte.
 * Dringlichkeitsstufen nach bonnorange (Ein Tag beim Winterdienst, 2024): 1 verkehrswichtige Straßen und Steigungen auf Linienwegen, 2 ebene Linienwege, übrige Steigungen und Ortsverkehr, 3 alles andere. Eine Stufe beginnt erst, wenn die vorige sicher ist.
 */
import * as THREE from 'three';
import { type MapWay, Way, WayFlag } from './mapFormat';
import type { RoadGraph } from './roadGraph';

/** Felder je Seite, Feldgröße (m) und Schritt (Felder), in dem die Karte mitwandert. */
export const FELDER = 384, WEITE = 2.5; const SCHRITT = 40;
const leer = new THREE.DataTexture(new Uint8Array(1), 1, 1, THREE.RedFormat); leer.needsUpdate = true;
/** `uRaeum`: Ecke (x, z), Seitenlänge, 1 = Karte gilt. */
export const raeumUniforms = { uRaeum: { value: new THREE.Vector4(0, 0, 1, 0) }, uRaeumT: { value: leer } };
/** Anteil der Schneedecke auf der Fahrbahn; außerhalb der Karte `sonst`. */
export const RAEUM_GLSL = /* glsl */ `
  uniform vec4 uRaeum; uniform sampler2D uRaeumT;
  float raeumMenge(vec2 w, float sonst) {
    if (uRaeum.w < 0.5) return sonst;
    vec2 u = (w - uRaeum.xy) / uRaeum.z; float innen = 1.0 - smoothstep(0.42, 0.49, max(abs(u.x - 0.5), abs(u.y - 0.5)));
    return mix(sonst, mix(0.95, 0.06, textureLod(uRaeumT, u, 0.0).r), innen);
  }`;

export type Stufe = 1 | 2 | 3;
/** Dringlichkeit einer Straße; `steigung` = Höhenunterschied je Meter. */
export function stufe(w: Pick<MapWay, 'cls' | 'flags'>, steigung: number): Stufe {
  if (w.cls <= Way.haupt) return 1; if (w.cls === Way.sammel) return steigung > 0.05 ? 1 : 2; return w.flags & WayFlag.bus || (w.cls === Way.wohn && steigung > 0.06) ? 2 : 3;
}

/** Wie weit der Winterdienst in jeder Stufe ist. */
export class Raeumstand {
  readonly k: [number, number, number] = [1, 0.7, 0.15];
  /** `fall` = Schneefall 0..1. Bei Schneefall wird nur Stufe 1 gehalten, alles andere schneit zu. */
  update(dt: number, fall: number) {
    const k = this.k, hin = (i: number, ziel: number, s: number) => { k[i] += Math.max(-dt / s, Math.min(dt / s, ziel - k[i])); };
    if (fall > 0.05) { hin(0, 1 - 0.55 * fall, 20); hin(1, 0, 60 / fall); hin(2, 0, 60 / fall); return; }
    hin(0, 1, 30); if (k[0] > 0.9) hin(1, 1, 90); if (k[1] > 0.9) hin(2, 0.6, 260);
  }
}

export class Raeumkarte {
  private art = new Uint8Array(FELDER * FELDER); private spur = new Float32Array(FELDER * FELDER); private daten = new Uint8Array(FELDER * FELDER); private tex = new THREE.DataTexture(this.daten, FELDER, FELDER, THREE.RedFormat);
  private ix = NaN; private iz = NaN; private alt = [-1, -1, -1]; private neu = true;
  constructor(private graph: Pick<RoadGraph, 'near' | 'edges' | 'ways'>, private hoehe: (x: number, z: number) => number) { this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter; }
  private malt(f: (i: number) => void, x: number, z: number, x2: number, z2: number, r: number) {
    const ox = this.ix * WEITE, oz = this.iz * WEITE, dx = x2 - x, dz = z2 - z, l2 = dx * dx + dz * dz || 1e-6, feld = (v: number, o: number) => Math.max(0, Math.min(FELDER - 1, Math.floor((v - o) / WEITE)));
    if (Math.max(x, x2) + r < ox || Math.max(z, z2) + r < oz || Math.min(x, x2) - r > ox + FELDER * WEITE || Math.min(z, z2) - r > oz + FELDER * WEITE) return;
    for (let j = feld(Math.min(z, z2) - r, oz); j <= feld(Math.max(z, z2) + r, oz); j++) for (let i = feld(Math.min(x, x2) - r, ox); i <= feld(Math.max(x, x2) + r, ox); i++) {
      const px = ox + (i + 0.5) * WEITE - x, pz = oz + (j + 0.5) * WEITE - z, t = Math.max(0, Math.min(1, (px * dx + pz * dz) / l2)); if (Math.hypot(px - dx * t, pz - dz * t) <= r) f(j * FELDER + i);
    }
  }
  /** Karte um den Spieler legen; die Spuren der Räumfahrzeuge wandern mit. */
  private lege(px: number, pz: number) {
    const halb = FELDER / 2, um = (v: number) => Math.round(v / WEITE / SCHRITT) * SCHRITT - halb, ix = um(px), iz = um(pz); if (ix === this.ix && iz === this.iz) return;
    const alt = this.spur, dx = ix - this.ix, dz = iz - this.iz; this.spur = new Float32Array(FELDER * FELDER);
    if (Math.abs(dx) < FELDER && Math.abs(dz) < FELDER) for (let j = Math.max(0, -dz); j < Math.min(FELDER, FELDER - dz); j++) { const a = Math.max(0, -dx), b = Math.min(FELDER, FELDER - dx); this.spur.set(alt.subarray((j + dz) * FELDER + a + dx, (j + dz) * FELDER + b + dx), j * FELDER + a); }
    this.ix = ix; this.iz = iz; this.neu = true; const { art, graph } = this; art.fill(3);
    for (const e of graph.near(px, pz, (FELDER * WEITE) / 2 + SCHRITT * WEITE)) {
      const q = graph.edges[e], w = graph.ways[q.way], p = q.pts, n = p.length, eben = q.len < 30 || w.flags & (WayFlag.bruecke | WayFlag.tunnel), s = stufe(w, eben ? 0 : Math.abs(this.hoehe(p[0], p[1]) - this.hoehe(p[n - 2], p[n - 1])) / q.len); if (s === 3) continue;
      for (let k = 2; k < n; k += 2) this.malt((i) => { if (art[i] > s) art[i] = s; }, p[k - 2], p[k - 1], p[k], p[k + 1], w.w / 20 + 1.2);
    }
  }
  /** Ein Räumfahrzeug ist von a nach b gefahren. */
  raeume(ax: number, az: number, bx: number, bz: number) { if (Number.isNaN(this.ix)) return; this.malt((i) => { this.spur[i] = 1; }, ax, az, bx, bz, 3.4); this.neu = true; }
  update(dt: number, px: number, pz: number, k: readonly number[], fall: number) {
    this.lege(px, pz); const { art, spur, daten } = this; if (fall > 0.05) { const weg = (dt * fall) / 90; for (let i = 0; i < spur.length; i++) if (spur[i] > 0) { spur[i] = Math.max(0, spur[i] - weg); this.neu = true; } }
    if (!this.neu && k.every((v, i) => Math.abs(v - this.alt[i]) < 0.012)) return; this.neu = false; this.alt = [...k];
    for (let i = 0; i < daten.length; i++) daten[i] = Math.max(k[art[i] - 1], spur[i]) * 255; this.tex.needsUpdate = true; raeumUniforms.uRaeumT.value = this.tex; raeumUniforms.uRaeum.value.set(this.ix * WEITE, this.iz * WEITE, FELDER * WEITE, 1);
  }
  /** Wie frei ist die Fahrbahn hier (0..1)? Außerhalb der Karte 0,7 wie im Shader. */
  frei(x: number, z: number): number { const i = Math.floor(x / WEITE) - this.ix, j = Math.floor(z / WEITE) - this.iz; return i >= 0 && j >= 0 && i < FELDER && j < FELDER ? this.daten[j * FELDER + i] / 255 : 0.7; }
  aus() { raeumUniforms.uRaeum.value.w = 0; this.neu = true; }
}
/** Haftung auf verschneiter Straße: `fall` = Schneefall, `decke` = Schneedecke, `frei` = geräumt 0..1. */
export const winterGriff = (fall: number, decke: number, frei: number) => Math.max(0.4, 1 - 0.46 * fall * (1 - 0.5 * frei) - decke * (0.03 + 0.27 * (1 - frei)));
