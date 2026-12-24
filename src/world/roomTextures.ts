/**
 * Gemalte Oberflächen der Innenräume (Boden, Wand, Decke), nachgeladen mit `interior.ts`. Jede Art zeichnet eine nahtlos
 * wiederholbare Kachel von `SIZE` Metern Kantenlänge; der Zufall kommt aus einem eigenen Strom, damit das Spiel unberührt bleibt.
 */
import * as THREE from 'three';

export type FloorStyle = 'dielen' | 'fischgraet' | 'fliesen' | 'karo' | 'marmor' | 'stein' | 'teppich' | 'linoleum' | 'beton' | 'terrazzo' | 'gummi';
export type WallStyle = 'putz' | 'tapete' | 'ornament' | 'ziegel' | 'kacheln' | 'beton' | 'bretter' | 'blech' | 'quader';
export type CeilingStyle = 'raster' | 'glatt' | 'bohlen' | 'trapez';
export type Surface = FloorStyle | WallStyle | CeilingStyle;

/** Kantenlänge der Kachel in Metern; ein Vielfaches des Musters. */
export const SIZE: Record<Surface, number> = {
  dielen: 3.2, fischgraet: 2.4, fliesen: 2.4, karo: 1.6, marmor: 3.2, stein: 3.2, teppich: 2, linoleum: 3, beton: 4, terrazzo: 2, gummi: 2,
  putz: 3, tapete: 1.6, ornament: 1.6, ziegel: 2, kacheln: 1.2, bretter: 1.8, blech: 1.6, quader: 3.2,
  raster: 2.4, glatt: 3, bohlen: 1.6, trapez: 2,
};
const N = 512;
type G = CanvasRenderingContext2D;
type Rnd = () => number;

const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const stream = (seed: number): Rnd => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** Farbe `c` um `k` heller (über 1) oder dunkler, mit leichtem Stich ins Warme (`w`). */
const tone = (c: number, k: number, a = 1, w = 0) => {
  const f = (v: number, q: number) => Math.max(0, Math.min(255, Math.round(v * k * q)));
  return `rgba(${f(c >> 16 & 255, 1 + w)},${f(c >> 8 & 255, 1)},${f(c & 255, 1 - w)},${a})`;
};

/** Wolken: große weiche Flecken, an den Rändern nahtlos. */
function mottle(g: G, r: Rnd, c: number, n: number, spread: number, alpha: number, min = 30, max = 130) {
  for (let k = 0; k < n; k++) {
    const x = r() * N, y = r() * N, q = min + r() * (max - min), col = tone(c, r() < 0.5 ? 1 - spread : 1 + spread, alpha), off = col.replace(/[\d.]+\)$/, '0)');
    for (const dx of x < q ? [0, N] : x > N - q ? [0, -N] : [0]) for (const dy of y < q ? [0, N] : y > N - q ? [0, -N] : [0]) {
      const f = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, q);
      f.addColorStop(0, col); f.addColorStop(1, off);
      g.fillStyle = f; g.fillRect(x + dx - q, y + dy - q, q * 2, q * 2);
    }
  }
}
/** Feines Korn. */
function grain(g: G, r: Rnd, c: number, n: number, spread: number, alpha: number, size = 1.4) {
  for (let k = 0; k < n; k++) { g.fillStyle = tone(c, 1 + (r() - 0.5) * 2 * spread, alpha); const s = 0.6 + r() * size; g.fillRect(r() * N, r() * N, s, s); }
}
/** Ein Brett mit Maserung; `along`: Faser entlang x oder y. */
function board(g: G, r: Rnd, x: number, y: number, w: number, h: number, c: number, along: boolean, gap = 1.2) {
  const k = 0.86 + r() * 0.26, warm = (r() - 0.5) * 0.08;
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.fillStyle = tone(c, k, 1, warm); g.fillRect(x, y, w, h);
  const len = along ? w : h, wid = along ? h : w, n = Math.max(3, Math.round(wid / 2.6));
  for (let i = 0; i < n; i++) { // Fasern: leicht gewellte Linien, dunkler und heller
    const o = ((i + r()) / n) * wid, bow = (r() - 0.5) * wid * 0.3;
    g.strokeStyle = tone(c, k * (r() < 0.65 ? 0.78 + r() * 0.12 : 1.12), 0.28 + r() * 0.3, warm); g.lineWidth = 0.5 + r() * 1.1;
    g.beginPath();
    if (along) { g.moveTo(x, y + o); g.bezierCurveTo(x + len * 0.3, y + o + bow, x + len * 0.7, y + o - bow, x + len, y + o); } else { g.moveTo(x + o, y); g.bezierCurveTo(x + o + bow, y + len * 0.3, x + o - bow, y + len * 0.7, x + o, y + len); }
    g.stroke();
  }
  if (r() < 0.3 && wid > 10) { // Ast
    const ax = x + r() * w, ay = y + r() * h; g.fillStyle = tone(c, k * 0.55, 0.7); g.beginPath(); g.ellipse(ax, ay, along ? 4 : 2, along ? 2 : 4, 0, 0, 7); g.fill();
  }
  g.restore();
  g.fillStyle = tone(c, 0.42, 0.85); // Fugen mit heller Kante daneben
  if (along) { g.fillRect(x, y, w, gap); g.fillRect(x, y, gap, h); g.fillStyle = tone(c, 1.35, 0.25); g.fillRect(x, y + gap, w, 1); } else { g.fillRect(x, y, gap, h); g.fillRect(x, y, w, gap); g.fillStyle = tone(c, 1.35, 0.25); g.fillRect(x + gap, y, 1, h); }
}
/** Platte mit Fuge und angedeuteter Kante. */
function slab(g: G, x: number, y: number, w: number, h: number, fill: string, joint: string, gap: number, edge = 0.16) {
  g.fillStyle = joint; g.fillRect(x, y, w, h);
  g.fillStyle = fill; g.fillRect(x + gap / 2, y + gap / 2, w - gap, h - gap);
  g.fillStyle = `rgba(255,255,255,${edge})`; g.fillRect(x + gap / 2, y + gap / 2, w - gap, 1.4); g.fillRect(x + gap / 2, y + gap / 2, 1.4, h - gap);
  g.fillStyle = `rgba(0,0,0,${edge})`; g.fillRect(x + gap / 2, y + h - gap / 2 - 1.4, w - gap, 1.4); g.fillRect(x + w - gap / 2 - 1.4, y + gap / 2, 1.4, h - gap);
}
/** Marmoradern innerhalb eines Rechtecks. */
function veins(g: G, r: Rnd, x: number, y: number, w: number, h: number, c: number, n: number, dark: boolean) {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  const a = r() * 6.28;
  for (let i = 0; i < n; i++) {
    let px = x + r() * w, py = y + r() * h, d = a + (r() - 0.5) * 0.8;
    g.strokeStyle = tone(c, dark ? 1.9 : 0.62, 0.1 + r() * 0.24); g.lineWidth = 0.4 + r() * (i < 2 ? 2 : 0.8);
    g.beginPath(); g.moveTo(px, py);
    for (let s = 0; s < 14; s++) { d += (r() - 0.5) * 0.9; px += Math.cos(d) * w * 0.09; py += Math.sin(d) * w * 0.09; g.lineTo(px, py); }
    g.stroke();
  }
  g.restore();
}

const PAINT: Record<Surface, (g: G, r: Rnd, c: number, c2: number) => void> = {
  dielen: (g, r, c) => {
    const rows = 20, h = N / rows;
    for (let j = 0; j < rows; j++) { const cut = r() * N, l = N * (0.42 + r() * 0.2); for (const [x, w] of [[cut, l], [cut + l - N, N - l], [cut - N, l], [cut + l, N - l]]) board(g, r, x, j * h, w, h + 0.5, c, true); }
  },
  fischgraet: (g, r, c) => { // Stäbe 1:5, halb waagerecht, halb senkrecht; das Raster wiederholt sich nach zehn Stabbreiten
    const cells = 30, s = N / cells, n = 5;
    for (let y = -n; y < cells; y++) for (let x = -n; x < cells; x++) {
      const d = ((x - y) % (2 * n) + 2 * n) % (2 * n);
      if (d === 0) board(g, stream(hash(`h${(x + cells) % cells},${(y + cells) % cells}`)), x * s, y * s, n * s, s, c, true, 0.9);
      else if (d === 2 * n - 1) board(g, stream(hash(`v${(x + cells) % cells},${(y + cells) % cells}`)), x * s, y * s, s, n * s, c, false, 0.9);
    }
    void r;
  },
  fliesen: (g, r, c) => { const n = 4, s = N / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) slab(g, i * s, j * s, s, s, tone(c, 0.95 + r() * 0.1), tone(c, 0.62), 3.2); mottle(g, r, c, 40, 0.18, 0.16, 20, 90); grain(g, r, c, 2600, 0.22, 0.35); },
  karo: (g, r, c, c2) => { const n = 4, s = N / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) slab(g, i * s, j * s, s, s, tone((i + j) % 2 ? c : c2, 0.95 + r() * 0.08), tone(0x8a867c, 0.8), 2.2, 0.2); grain(g, r, 0x808080, 1500, 0.6, 0.1); },
  marmor: (g, r, c) => {
    const n = 4, s = N / n, dark = (c >> 8 & 255) < 90;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { slab(g, i * s, j * s, s, s, tone(c, 0.95 + r() * 0.09), tone(c, 0.6), 1.6, 0.12); veins(g, r, i * s + 1, j * s + 1, s - 2, s - 2, c, 9, dark); }
  },
  stein: (g, r, c) => { // Platten verschiedener Breite in versetzten Reihen
    const rows = 5, h = N / rows;
    for (let j = 0; j < rows; j++) { const o = r() * N, w = [0.22, 0.3, 0.2, 0.28].map((v) => v * N); let x = o; for (const q of w) { const f = tone(c, 0.84 + r() * 0.28, 1, (r() - 0.5) * 0.06); for (const d of [0, -N]) slab(g, x + d, j * h, q, h, f, tone(c, 0.5), 5, 0.14); x += q; } }
    mottle(g, r, c, 90, 0.35, 0.16, 12, 60); grain(g, r, c, 5000, 0.35, 0.3, 1.8);
  },
  teppich: (g, r, c) => { // Teppichfliesen 0,5 m, Florrichtung wechselt
    const n = 4, s = N / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const k = (i + j) % 2 ? 1.05 : 0.95; g.fillStyle = tone(c, k); g.fillRect(i * s, j * s, s, s);
      for (let q = 0; q < 900; q++) { g.fillStyle = tone(c, k * (0.72 + r() * 0.6), 0.5); const x = i * s + r() * s, y = j * s + r() * s; if ((i + j) % 2) g.fillRect(x, y, 1, 3 + r() * 3); else g.fillRect(x, y, 3 + r() * 3, 1); }
      g.fillStyle = tone(c, 0.7, 0.6); g.fillRect(i * s, j * s, s, 1); g.fillRect(i * s, j * s, 1, s);
    }
  },
  linoleum: (g, r, c) => { g.fillStyle = tone(c, 1); g.fillRect(0, 0, N, N); mottle(g, r, c, 90, 0.12, 0.22, 14, 70); for (let k = 0; k < 1500; k++) { g.fillStyle = tone(c, r() < 0.5 ? 0.8 : 1.16, 0.35); g.fillRect(r() * N, r() * N, 1 + r() * 5, 0.8 + r()); } g.fillStyle = tone(c, 0.72, 0.8); g.fillRect(0, 0, 1.4, N); g.fillRect(N / 2, 0, 1.4, N); },
  beton: (g, r, c) => {
    g.fillStyle = tone(c, 1); g.fillRect(0, 0, N, N); mottle(g, r, c, 110, 0.16, 0.24, 20, 120); grain(g, r, c, 5200, 0.3, 0.3, 1.6);
    for (let k = 0; k < 4; k++) { let x = r() * N, y = r() * N, d = r() * 6.28; g.strokeStyle = tone(c, 0.55, 0.45); g.lineWidth = 0.8; g.beginPath(); g.moveTo(x, y); for (let s = 0; s < 18; s++) { d += (r() - 0.5) * 1.1; x += Math.cos(d) * 9; y += Math.sin(d) * 9; g.lineTo(x, y); } g.stroke(); }
    g.fillStyle = tone(c, 0.6, 0.8); g.fillRect(0, 0, N, 2); g.fillRect(0, 0, 2, N);
  },
  terrazzo: (g, r, c) => {
    g.fillStyle = tone(c, 1); g.fillRect(0, 0, N, N);
    const chips = [0xe8e2d4, 0x6a6660, 0xb8a084, 0x9a5a48, 0xf6f4ee, 0x4a5a58];
    for (let k = 0; k < 5200; k++) { const x = r() * N, y = r() * N, s = 0.6 + r() * r() * 3.4, a = r() * 3; g.fillStyle = tone(chips[Math.floor(r() * chips.length)], 0.9 + r() * 0.2, 0.42); g.beginPath(); for (let q = 0; q < 5; q++) g.lineTo(x + Math.cos(a + q * 1.26) * s * (0.6 + r() * 0.5), y + Math.sin(a + q * 1.26) * s * (0.6 + r() * 0.5)); g.fill(); }
    g.fillStyle = tone(0xb09a5a, 1, 0.9); g.fillRect(0, 0, N, 2); g.fillRect(0, 0, 2, N); // Messingschienen
  },
  gummi: (g, r, c) => { // Sportboden aus Granulat, Platten von einem Meter
    g.fillStyle = tone(c, 1); g.fillRect(0, 0, N, N); grain(g, r, c, 9000, 0.4, 0.5, 1.6);
    for (let k = 0; k < 2200; k++) { g.fillStyle = tone([0x6f8fa8, 0x9aa2a8, 0xb06a4a][Math.floor(r() * 3)], 1, 0.5); const s = 0.8 + r() * 1.7; g.fillRect(r() * N, r() * N, s, s); }
    g.fillStyle = tone(c, 0.55, 0.8); for (const o of [0, N / 2]) { g.fillRect(o, 0, 1.6, N); g.fillRect(0, o, N, 1.6); }
  },
  putz: (g, r, c) => { g.fillStyle = tone(c, 1); g.fillRect(0, 0, N, N); mottle(g, r, c, 70, 0.05, 0.3, 40, 150); for (let k = 0; k < 2200; k++) { g.strokeStyle = tone(c, r() < 0.5 ? 0.93 : 1.05, 0.3); g.lineWidth = 0.7; const x = r() * N, y = r() * N, a = r() * 6.28; g.beginPath(); g.arc(x, y, 3 + r() * 5, a, a + 1.1); g.stroke(); } },
  tapete: (g, r, c) => { // Streifen mit Ranken
    const n = 8, s = N / n;
    for (let i = 0; i < n; i++) { g.fillStyle = tone(c, i % 2 ? 1.03 : 0.94); g.fillRect(i * s, 0, s, N); g.fillStyle = tone(c, 0.8, 0.5); g.fillRect(i * s, 0, 1, N); }
    for (let i = 0; i < n; i += 2) for (let j = 0; j < 8; j++) { const x = (i + 0.5) * s, y = j * s + (i % 4 ? s / 2 : 0); for (const d of [0, N]) { g.strokeStyle = g.fillStyle = tone(c, 0.78, 0.55); g.lineWidth = 1.2; g.beginPath(); g.arc(x - 7, y + 18 - d, 7, -1.5, 1.6); g.arc(x + 7, y + 34 - d, 7, 1.6, 4.7); g.stroke(); for (const a of [0, 1.57, 3.14, 4.71]) { g.beginPath(); g.ellipse(x + Math.cos(a) * 4, y + Math.sin(a) * 4 - d, 4, 2.2, a, 0, 7); g.fill(); } } }
    grain(g, r, c, 1200, 0.1, 0.2);
  },
  ornament: (g, r, c) => { // Damast: gespiegelte Blattformen im versetzten Raster
    g.fillStyle = tone(c, 1); g.fillRect(0, 0, N, N); g.fillStyle = tone(c, 0.84, 0.75);
    const s = N / 4;
    for (let i = -1; i <= 4; i++) for (let j = -1; j <= 4; j++) {
      const x = (i + 0.5) * s, y = (j + (((i % 2) + 2) % 2 ? 0.5 : 0)) * s + s / 2;
      for (const m of [-1, 1]) {
        g.beginPath(); g.moveTo(x, y - 44); g.bezierCurveTo(x + m * 30, y - 24, x + m * 14, y - 4, x + m * 30, y + 6); g.bezierCurveTo(x + m * 20, y + 12, x + m * 12, y + 8, x + m * 8, y + 2); g.bezierCurveTo(x + m * 12, y + 24, x + m * 4, y + 30, x, y + 46); g.closePath(); g.fill();
        g.beginPath(); g.ellipse(x + m * 36, y - 26, 11, 5, m * -0.9, 0, 7); g.fill(); g.beginPath(); g.ellipse(x + m * 38, y + 28, 10, 4.5, m * 0.8, 0, 7); g.fill();
      }
      g.save(); g.fillStyle = tone(c, 1.06, 0.9); g.beginPath(); g.ellipse(x, y - 8, 4, 12, 0, 0, 7); g.fill(); g.restore();
    }
    grain(g, r, c, 1200, 0.08, 0.2);
  },
  ziegel: (g, r, c) => {
    const rows = 26, h = N / rows, cols = 8, w = N / cols;
    g.fillStyle = tone(c, 1.22); g.fillRect(0, 0, N, N); grain(g, r, c, 3000, 0.4, 0.4, 1.6);
    for (let j = 0; j < rows; j++) for (let i = -1; i < cols; i++) {
      const k = stream(hash(`z${j},${(i + cols) % cols}`)), f = tone(c, 0.72 + k() * 0.42, 1, (k() - 0.5) * 0.14), x = (i + (j % 2 ? 0.5 : 0)) * w;
      slab(g, x, j * h, w, h, f, 'rgba(0,0,0,0)', 3, 0.14);
      for (let q = 0; q < 6; q++) { g.fillStyle = tone(c, 0.5 + k() * 0.7, 0.35); g.fillRect(x + 3 + k() * (w - 9), j * h + 3 + k() * (h - 8), 1 + k() * 3, 1 + k() * 2); }
    }
  },
  kacheln: (g, r, c) => { const cols = 6, rows = 12, w = N / cols, h = N / rows; for (let j = 0; j < rows; j++) for (let i = -1; i < cols; i++) { const x = (i + (j % 2 ? 0.5 : 0)) * w, k = stream(hash(`k${j},${(i + cols) % cols}`))(); slab(g, x, j * h, w, h, tone(c, 0.96 + k * 0.06), tone(c, 0.74), 2.4, 0.22); g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(x + 6, j * h + 6, w * 0.45, 3); } void r; },
  bretter: (g, r, c) => { const n = 12, w = N / n; for (let i = 0; i < n; i++) { const cut = r() * N; board(g, r, i * w, cut - N, w + 0.5, N, c, false, 2); board(g, r, i * w, cut, w + 0.5, N, c, false, 2); } },
  blech: (g, r, c) => { const n = 10, w = N / n; for (let i = 0; i < n; i++) { const f = g.createLinearGradient(i * w, 0, (i + 1) * w, 0); for (const [o, k] of [[0, 0.7], [0.18, 1.08], [0.5, 1.0], [0.72, 0.92], [0.86, 0.66], [1, 0.7]]) f.addColorStop(o, tone(c, k)); g.fillStyle = f; g.fillRect(i * w, 0, w + 1, N); } for (let i = 0; i < n; i += 2) for (let j = 0; j < 3; j++) { g.fillStyle = tone(c, 0.5, 0.9); g.beginPath(); g.arc((i + 0.45) * w, (j + 0.5) * N / 3, 2.4, 0, 7); g.fill(); } mottle(g, r, c, 30, 0.12, 0.14); },
  quader: (g, r, c) => {
    const rows = 7, h = N / rows, cols = 4, w = N / cols;
    for (let j = 0; j < rows; j++) for (let i = -1; i < cols; i++) { const k = stream(hash(`q${j},${(i + cols) % cols}`)); slab(g, (i + (j % 2 ? 0.5 : 0)) * w, j * h, w, h, tone(c, 0.9 + k() * 0.17, 1, (k() - 0.5) * 0.04), tone(c, 0.68), 3.4, 0.18); }
    mottle(g, r, c, 80, 0.2, 0.13, 14, 70); grain(g, r, c, 4200, 0.2, 0.3, 1.6);
  },
  raster: (g, r, c) => { // Mineralfaserplatten 0,6 m in Tragschienen
    const n = 4, s = N / n; g.fillStyle = tone(c, 1); g.fillRect(0, 0, N, N);
    for (let k = 0; k < 2600; k++) { g.fillStyle = tone(c, 0.72, 0.3 + r() * 0.3); g.beginPath(); g.ellipse(r() * N, r() * N, 0.6 + r() * 1.8, 0.5 + r() * 0.6, r() * 3, 0, 7); g.fill(); }
    for (let i = 0; i < n; i++) { g.fillStyle = tone(c, 0.7, 0.9); g.fillRect(i * s - 1, 0, 7, N); g.fillRect(0, i * s - 1, N, 7); g.fillStyle = tone(c, 1.06); g.fillRect(i * s, 0, 5, N); g.fillRect(0, i * s, N, 5); }
  },
  glatt: (g, r, c) => { g.fillStyle = tone(c, 1); g.fillRect(0, 0, N, N); mottle(g, r, c, 40, 0.03, 0.3, 60, 160); grain(g, r, c, 1400, 0.05, 0.3); },
  bohlen: (g, r, c) => { const n = 8, h = N / n; for (let j = 0; j < n; j++) { const cut = r() * N; board(g, r, cut - N, j * h, N, h + 0.5, c, true, 2); board(g, r, cut, j * h, N, h + 0.5, c, true, 2); } },
  trapez: (g, r, c) => { const n = 8, w = N / n; for (let i = 0; i < n; i++) { const f = g.createLinearGradient(0, i * w, 0, (i + 1) * w); for (const [o, k] of [[0, 0.62], [0.12, 1.05], [0.5, 1.0], [0.62, 0.55], [0.9, 0.5], [1, 0.62]]) f.addColorStop(o, tone(c, k)); g.fillStyle = f; g.fillRect(0, i * w, N, w + 1); } mottle(g, r, c, 20, 0.1, 0.12); },
};

const cache = new Map<string, THREE.CanvasTexture>();
/** Kachel der Art in der Farbe `c` (beim Karo die zweite Farbe in `c2`), einmal gemalt und danach geteilt. */
export function surface(kind: Surface, c: number, c2 = 0): THREE.Texture {
  const key = `${kind}:${c}:${c2}`, have = cache.get(key);
  if (have) return have;
  const el = document.createElement('canvas');
  el.width = el.height = N;
  // In Software malen: Auf der Grafikkarte baut der Browser für jede neue Strichart erst eine Zeichenkette auf (bis 0,4 s Standbild)
  PAINT[kind](el.getContext('2d', { willReadFrequently: true })!, stream(hash(key)), c, c2);
  const tex = new THREE.CanvasTexture(el);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  cache.set(key, tex);
  return tex;
}
