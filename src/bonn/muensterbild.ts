/** Gemalte Flächen im Bonner Münster (Buntglas, Fresken, Goldmosaik, Brokat, Altarbilder) auf einem Blatt, frei nachempfunden nach Fotos (`docs/BONN-VORLAGEN.md`). */
import * as THREE from 'three';

export type UV = readonly [number, number, number, number];
const B = 2048, H = 1024;
const uv = (x: number, y: number, w: number, h: number): UV => [(x + 1) / B, 1 - (y + h - 1) / H, (x + w - 1) / B, 1 - (y + 1) / H];
export const BILD = {
  /** Sieben Fenster der Apsis, dazu ein blasses für Langhaus und Querarme. */
  apsis: Array.from({ length: 7 }, (_, i) => uv(i * 96, 0, 96, 360)), blass: uv(672, 0, 96, 360), rund: uv(780, 0, 160, 160), faecher: uv(950, 0, 300, 300),
  mosaik: uv(0, 400, 1024, 400), fresko: uv(1030, 400, 900, 300), gruen: uv(1260, 0, 256, 256), rot: uv(1030, 710, 256, 256), fries: uv(1530, 0, 400, 60),
  altar: [uv(1530, 80, 160, 220), uv(1700, 80, 160, 220), uv(1870, 80, 160, 220)], kreuz: uv(1960, 0, 64, 64), gold: uv(1300, 710, 256, 256),
} as const;
/** Ausschnitt eines Bildes, a und b von 0 bis 1. */
export const teil = (q: UV, a0: number, b0: number, a1: number, b1: number): UV => [q[0] + (q[2] - q[0]) * a0, q[1] + (q[3] - q[1]) * b0, q[0] + (q[2] - q[0]) * a1, q[1] + (q[3] - q[1]) * b1];

const zufall = (s: number) => () => { s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff; return s / 0x7fffffff; };
type G = CanvasRenderingContext2D;
const TUCH = ['#8d3a34', '#3c5a86', '#d8c9a2', '#6a7f52', '#a86b34', '#6d4a6e', '#c9b487'];

/** Stehende Gestalt im langen Gewand, `h` hoch, Füße bei (x, y). */
function gestalt(g: G, x: number, y: number, h: number, kleid: string, mantel: string, schein = '') {
  const b = h * 0.17; g.fillStyle = kleid; g.beginPath(); g.moveTo(x - b, y); g.quadraticCurveTo(x - b * 0.7, y - h * 0.5, x - b * 0.62, y - h * 0.8); g.lineTo(x + b * 0.62, y - h * 0.8); g.quadraticCurveTo(x + b * 0.7, y - h * 0.5, x + b, y); g.fill();
  g.fillStyle = mantel; g.beginPath(); g.moveTo(x - b * 0.62, y - h * 0.8); g.lineTo(x + b * 0.2, y - h * 0.8); g.lineTo(x - b * 0.1, y - h * 0.35); g.lineTo(x - b * 0.95, y - h * 0.12); g.fill();
  g.strokeStyle = 'rgba(30,20,15,.45)'; g.lineWidth = Math.max(1, h * 0.012); for (const e of [-0.4, 0.1, 0.5]) { g.beginPath(); g.moveTo(x + b * e * 0.6, y - h * 0.68); g.lineTo(x + b * e, y - 2); g.stroke(); }
  if (schein) { g.fillStyle = schein; g.beginPath(); g.arc(x, y - h * 0.89, h * 0.1, 0, 7); g.fill(); } g.fillStyle = '#d3a884'; g.beginPath(); g.ellipse(x, y - h * 0.88, h * 0.055, h * 0.07, 0, 0, 7); g.fill(); g.fillStyle = '#5a4030'; g.beginPath(); g.arc(x, y - h * 0.92, h * 0.056, Math.PI, 0); g.fill();
}
const feld = (g: G, x: number, y: number, w: number, h: number, f: (g: G) => void) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); f(g); g.restore(); };

/** Bleiverglasung: kleine bunte Scherben mit dunklen Stegen und einer Gestalt darin. */
function glas(g: G, w: number, h: number, farben: readonly string[], figur: number, saat: number) {
  const r = zufall(saat); g.fillStyle = '#0b0d14'; g.fillRect(0, 0, w, h); const n = 6, m = 23;
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { g.fillStyle = farben[Math.floor(r() * farben.length)]; const x = (i * w) / n, y = (j * h) / m, a = w / n, b = h / m, e = () => (r() - 0.5) * 7; g.beginPath(); g.moveTo(x + 1.4 + e() * 0.3, y + 1.4); g.lineTo(x + a - 1.4, y + 1.4 + Math.abs(e())); g.lineTo(x + a - 1.4 - Math.abs(e()), y + b - 1.4); g.lineTo(x + 1.4, y + b - 1.4 - Math.abs(e())); g.fill(); }
  for (let k = 0; k < figur; k++) { const y = h * (0.52 + k * 0.42); gestalt(g, w / 2 + (k ? 6 : -4), y, h * 0.34, k ? '#e8e2c8' : '#c93b2f', k ? '#d9a72c' : '#f0e6c4', '#ffd75a'); }
  g.fillStyle = '#14161c'; g.fillRect(w / 2 - 1.5, 0, 3, h); for (let j = 1; j < 6; j++) g.fillRect(0, (j * h) / 6 - 1.5, w, 3);
}
/** Verblasste, gealterte Malschicht mit Flecken. */
function alt(g: G, w: number, h: number, a: number) { const r = zufall(31); g.fillStyle = `rgba(150,128,98,${a})`; g.fillRect(0, 0, w, h); for (let i = 0; i < w * h * 0.012; i++) { g.fillStyle = r() < 0.5 ? 'rgba(60,44,30,.12)' : 'rgba(235,220,190,.13)'; const s = 1 + r() * 5; g.fillRect(r() * w, r() * h, s, s * (0.5 + r())); } }
/** Rankenmuster: versetzte Rauten mit Blüten. */
function brokat(g: G, w: number, grund: string, hell: string, dunkel: string) {
  g.fillStyle = grund; g.fillRect(0, 0, w, w); const s = w / 4; for (let j = -1; j < 9; j++) for (let i = -1; i < 5; i++) { const x = i * s + (j % 2 ? s / 2 : 0), y = (j * s) / 2; g.strokeStyle = hell; g.lineWidth = 2.4; g.beginPath(); g.moveTo(x, y - s * 0.42); g.quadraticCurveTo(x + s * 0.46, y, x, y + s * 0.42); g.quadraticCurveTo(x - s * 0.46, y, x, y - s * 0.42); g.stroke(); g.fillStyle = dunkel; for (let k = 0; k < 5; k++) { g.beginPath(); g.ellipse(x + Math.cos(k * 1.257) * 7, y + Math.sin(k * 1.257) * 7, 6, 3.4, k * 1.257, 0, 7); g.fill(); } g.fillStyle = hell; g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); }
}

/** Malt das Blatt; ohne Leinwand (Tests) null. */
export function malen(): THREE.Texture | null {
  if (typeof document === 'undefined') return null; const c = document.createElement('canvas'); c.width = B; c.height = H; const g = c.getContext('2d')!, r = zufall(77); g.fillStyle = '#888'; g.fillRect(0, 0, B, H);
  const blau = ['#1d4fc4', '#2f74e0', '#173a93', '#58a4ee', '#2559cf', '#0f2a6d', '#7fd0f0', '#c8353a', '#efc648', '#3d9a6a']; for (let i = 0; i < 7; i++) feld(g, i * 96, 0, 96, 360, (q) => glas(q, 96, 360, blau, 2, 11 + i * 37));
  feld(g, 672, 0, 96, 360, (q) => { q.fillStyle = '#39404a'; q.fillRect(0, 0, 96, 360); for (let j = 0; j < 24; j++) for (let i = 0; i < 5; i++) { const v = 205 + r() * 45; q.fillStyle = `rgb(${v - 14},${v},${v + 3})`; q.fillRect(i * 19.2 + 1, j * 15 + 1, 17.4, 13.2); } q.fillStyle = '#2b3038'; for (let j = 1; j < 6; j++) q.fillRect(0, j * 60 - 1, 96, 3); });
  feld(g, 780, 0, 160, 160, (q) => { glas(q, 160, 160, ['#f2e6c0', '#e9b84a', '#c84436', '#f7f0d8', '#4e84c4', '#f4d88a'], 0, 5); });
  feld(g, 950, 0, 300, 300, (q) => { // Fächerfenster: Speichen und Ringe aus Blei
    q.fillStyle = '#dfe9f2'; q.fillRect(0, 0, 300, 300); for (let k = 0; k < 16; k++) for (let j = 0; j < 4; j++) { const v = 190 + r() * 60; q.fillStyle = r() < 0.2 ? '#7aa7d8' : `rgb(${v - 20},${v - 4},${v + 5})`; q.beginPath(); q.arc(150, 150, 210 - j * 46, (k * Math.PI) / 8, ((k + 1) * Math.PI) / 8); q.arc(150, 150, 210 - (j + 1) * 46, ((k + 1) * Math.PI) / 8, (k * Math.PI) / 8, true); q.fill(); }
    q.strokeStyle = '#2b3038'; q.lineWidth = 4; for (let k = 0; k < 8; k++) { q.beginPath(); q.moveTo(150 - Math.cos((k * Math.PI) / 8) * 220, 150 - Math.sin((k * Math.PI) / 8) * 220); q.lineTo(150 + Math.cos((k * Math.PI) / 8) * 220, 150 + Math.sin((k * Math.PI) / 8) * 220); q.stroke(); } for (const a of [38, 84, 130]) { q.beginPath(); q.arc(150, 150, a, 0, 7); q.stroke(); }
  });
  feld(g, 0, 400, 1024, 400, (q) => { // Halbkuppel: x um die Apsis, y vom Gesims zum Scheitel; Goldgrund aus kleinen Steinen
    for (let j = 0; j < 50; j++) for (let i = 0; i < 128; i++) { const v = 0.75 + r() * 0.35; q.fillStyle = `rgb(${168 * v},${122 * v},${46 * v})`; q.fillRect(i * 8, j * 8, 7.4, 7.4); }
    q.fillStyle = '#5b6d4a'; q.fillRect(0, 330, 1024, 40); for (let i = 0; i < 64; i++) { q.fillStyle = i % 2 ? '#e8dcb8' : '#2b3442'; q.fillRect(i * 16, 372, 15, 26); } q.fillStyle = '#7d2f28'; q.fillRect(0, 366, 1024, 5);
    q.fillStyle = '#17324e'; q.beginPath(); q.ellipse(512, 170, 120, 172, 0, 0, 7); q.fill(); q.strokeStyle = '#d9c07a'; q.lineWidth = 9; q.stroke(); q.strokeStyle = '#a33a30'; q.lineWidth = 3; q.stroke(); gestalt(q, 512, 330, 300, '#e6dcc0', '#c79a3a', '#ffdf7a');
    for (const [x, h, a, b] of [[330, 230, '#7d8fa8', '#5d3a5e'], [694, 230, '#8c5048', '#d8c9a2'], [190, 210, '#d8c9a2', '#3c5a86'], [834, 210, '#6a7f52', '#d8c9a2']] as const) { gestalt(q, x, 338, h, a, b, '#ffdf7a'); q.strokeStyle = '#5a3a26'; q.lineWidth = 12; q.beginPath(); q.arc(x - 34, 250, 46, 3.6, 5.6); q.stroke(); q.beginPath(); q.arc(x + 34, 250, 46, 3.8, 5.8); q.stroke(); } alt(q, 1024, 400, 0.16);
  });
  feld(g, 1030, 400, 900, 300, (q) => { // Bilderfolge: drei Felder mit Menschengruppen unter gemalten Bögen
    for (let f = 0; f < 3; f++) { const x = f * 300, v = q.createLinearGradient(0, 0, 0, 300); v.addColorStop(0, '#56748c'); v.addColorStop(0.6, '#8fa08e'); v.addColorStop(1, '#7c6a4a'); q.fillStyle = v; q.fillRect(x, 0, 300, 300); q.fillStyle = '#a99f88'; for (let i = 0; i < 4; i++) q.fillRect(x + 24 + i * 72, 60 + (i % 2) * 20, 46, 110); q.fillStyle = '#6e6a5c'; for (let i = 0; i < 4; i++) q.fillRect(x + 38 + i * 72, 84 + (i % 2) * 20, 14, 40);
      for (let k = 0; k < 9; k++) gestalt(q, x + 28 + k * 30 + r() * 8, 268 + (k % 3) * 8, 150 + r() * 30, TUCH[Math.floor(r() * 7)], TUCH[Math.floor(r() * 7)], k === 4 ? '#e3b94e' : ''); q.fillStyle = '#c8a24a'; q.fillRect(x, 0, 6, 300); q.fillRect(x + 294, 0, 6, 300); } alt(q, 900, 300, 0.34); q.fillStyle = '#8d3a34'; q.fillRect(0, 0, 900, 8); q.fillRect(0, 290, 900, 10);
  });
  feld(g, 1260, 0, 256, 256, (q) => brokat(q, 256, '#94a88d', '#aebfa4', '#7f9479')); feld(g, 1030, 710, 256, 256, (q) => brokat(q, 256, '#5a2a22', '#a07038', '#7a3a2a')); feld(g, 1300, 710, 256, 256, (q) => brokat(q, 256, '#a07a2c', '#e2bd58', '#6e4f1c'));
  feld(g, 1530, 0, 400, 60, (q) => { q.fillStyle = '#e6dfcb'; q.fillRect(0, 0, 400, 60); q.fillStyle = '#a5432c'; q.fillRect(0, 0, 400, 5); for (let i = 0; i < 10; i++) { q.beginPath(); q.arc(20 + i * 40, 60, 19, Math.PI, 0); q.fill(); } q.fillStyle = '#5a6f94'; for (let i = 0; i < 33; i++) for (let j = 0; j < 2; j++) q.fillRect(4 + i * 12, 11 + j * 11, 7, 7); });
  [['#3b2a22', 3], ['#2c3a44', 2], ['#4a3320', 5]].forEach(([grund, n], i) => feld(g, 1530 + i * 170, 80, 160, 220, (q) => { const v = q.createRadialGradient(80, 80, 10, 80, 110, 150); v.addColorStop(0, '#c9a25a'); v.addColorStop(1, grund as string); q.fillStyle = v; q.fillRect(0, 0, 160, 220); for (let k = 0; k < (n as number); k++) gestalt(q, 80 + (k - ((n as number) - 1) / 2) * 28, 212, 130 + (k % 2) * 26, TUCH[(k * 3 + i) % 7], TUCH[(k * 2 + i + 2) % 7], k === 1 ? '#e8c65a' : ''); q.strokeStyle = '#b98a2e'; q.lineWidth = 10; q.strokeRect(0, 0, 160, 220); }));
  feld(g, 1960, 0, 64, 64, (q) => { q.fillStyle = '#e9e4d6'; q.fillRect(0, 0, 64, 64); q.strokeStyle = '#a5432c'; q.lineWidth = 4; q.beginPath(); q.arc(32, 32, 28, 0, 7); q.stroke(); q.fillStyle = '#a5432c'; for (let k = 0; k < 4; k++) { q.save(); q.translate(32, 32); q.rotate((k * Math.PI) / 2); q.beginPath(); q.moveTo(-3, 0); q.lineTo(-8, -22); q.lineTo(8, -22); q.lineTo(3, 0); q.fill(); q.restore(); } });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

/** Polierter dunkler Steinboden: Platten in Bahnen mit Adern, gekachelt (Kante 3,2 m). */
export function bodenbild(): THREE.Texture | null {
  if (typeof document === 'undefined') return null; const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d')!, r = zufall(9); for (let j = 0; j < 8; j++) for (let i = -1; i < 4; i++) { const x = i * 160 + (j % 3) * 55, v = 0.82 + r() * 0.36; g.fillStyle = `rgb(${128 * v},${116 * v},${104 * v})`; g.fillRect(x, j * 64, 160, 64); g.strokeStyle = 'rgba(40,34,30,.6)'; g.lineWidth = 1.4; g.strokeRect(x, j * 64, 160, 64); for (let k = 0; k < 3; k++) { g.strokeStyle = `rgba(225,215,198,${0.08 + r() * 0.16})`; g.lineWidth = 1; g.beginPath(); const a = x + r() * 150, b = j * 64 + r() * 60; g.moveTo(a, b); g.bezierCurveTo(a + 20, b + r() * 16 - 8, a + 40, b + r() * 20 - 10, a + 30 + r() * 50, b + r() * 24 - 12); g.stroke(); } }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / 3.2, 1 / 3.2); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
