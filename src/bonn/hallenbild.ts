/** Gemalte Flächen der Empfangshalle im Bonner Hauptbahnhof (blaues Rundfenster, Schaufenster, Schilder, Pläne, Abfahrtstafel), frei nachempfunden nach Fotos (`docs/BONN-VORLAGEN.md`). */
import * as THREE from 'three';
import type { UV } from './innenbau';

const B = 2048, H = 1024;
const uv = (x: number, y: number, w: number, h: number): UV => [(x + 1) / B, 1 - (y + h - 1) / H, (x + w - 1) / B, 1 - (y + 1) / H];
const SCHILDER = ['1', '2 – 5', 'Reisezentrum', 'Backstube am Gleis', 'Presse · Bücher · Reisebedarf', 'Ausgang Stadtmitte', 'Information', 'Fahrkarten', 'Schließfächer', 'Rauchen im ganzen Bahnhof verboten'] as const;
export const BILD = {
  fenster: uv(0, 0, 1024, 512), reise: uv(0, 520, 1000, 330), laden: uv(1030, 0, 500, 330), buch: uv(1540, 0, 500, 330), scheibe: uv(1030, 340, 200, 400),
  fahrplan: uv(1240, 340, 200, 280), ankunft: uv(1450, 340, 200, 280), stadtplan: uv(1660, 340, 380, 280), automat: uv(1240, 630, 140, 330), faecher: uv(1390, 630, 330, 330),
  schild: Object.fromEntries(SCHILDER.map((t, i) => [t, uv(i < 5 ? 0 : 520, 855 + (i % 5) * 33, 510, 32)])) as Record<(typeof SCHILDER)[number], UV>,
} as const;
const zufall = (s: number) => () => { s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff; return s / 0x7fffffff; };
type G = CanvasRenderingContext2D;
const feld = (g: G, x: number, y: number, w: number, h: number, f: (g: G) => void) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); f(g); g.restore(); };
const SCHRIFT = '"Segoe UI", Arial, sans-serif';

/** Halbrund mit Himmel aus blauem Glas, weißen Bändern und einem Korb voller Pflanzen; Bleiruten und Speichen. */
function rundfenster(g: G) {
  const r = zufall(41), blau = ['#0f4fae', '#1a6fd0', '#2b8fe6', '#0a3a8c', '#46b0f0', '#1560c0', '#6cc8f4']; g.fillStyle = '#0c1420'; g.fillRect(0, 0, 1024, 512);
  for (let j = 0; j < 16; j++) for (let i = 0; i < 22; i++) { g.fillStyle = blau[Math.floor(r() * 7)]; const x = i * 47 - 5, y = j * 32, s = Math.sin(i * 0.5 + j) * 5; g.beginPath(); g.moveTo(x + 1, y + 1 + s); g.lineTo(x + 45, y + 1 - s); g.lineTo(x + 45, y + 30 - s); g.lineTo(x + 1, y + 30 + s); g.fill(); }
  for (let k = 0; k < 11; k++) { const y = 70 + k * 42, x = r() * 420 - 80, l = 240 + r() * 330; g.fillStyle = k % 3 ? '#eef5fa' : '#cfe4f2'; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + l * 0.3, y - 34, x + l * 0.6, y + 30, x + l, y - 12); g.bezierCurveTo(x + l * 0.65, y + 48, x + l * 0.3, y - 8, x, y); g.fill(); g.strokeStyle = '#141c28'; g.lineWidth = 2; g.stroke(); g.save(); g.translate(1024, 0); g.scale(-1, 1); g.fill(); g.stroke(); g.restore(); }
  g.fillStyle = '#ece6cc'; g.beginPath(); g.ellipse(512, 300, 190, 88, -0.06, 0, 7); g.fill(); g.lineWidth = 5; g.stroke();
  for (let k = 0; k < 150; k++) { const a = r() * 6.283, q = Math.sqrt(r()), x = 512 + Math.cos(a) * q * 150, y = 235 + Math.sin(a) * q * 95; g.fillStyle = ['#2f8a3e', '#57ad4c', '#1f6632', '#8cc65a', '#2f8a3e', '#d8a72e', '#c4303a', '#f0e8f0'][Math.floor(r() * 8)]; g.beginPath(); g.ellipse(x, y, 17, 8, r() * 3, 0, 7); g.fill(); g.strokeStyle = 'rgba(12,20,16,.7)'; g.lineWidth = 1.5; g.stroke(); }
  g.strokeStyle = '#11151c'; for (let k = 1; k < 8; k++) { const a = (k * Math.PI) / 8; g.lineWidth = 9; g.beginPath(); g.moveTo(512 - Math.cos(a) * 118, 512 - Math.sin(a) * 118); g.lineTo(512 - Math.cos(a) * 520, 512 - Math.sin(a) * 520); g.stroke(); } for (const a of [118, 330, 505]) { g.lineWidth = a > 500 ? 14 : 10; g.beginPath(); g.arc(512, 512, a, Math.PI, 0); g.stroke(); } g.fillRect(0, 500, 1024, 12);
}
const regal = (g: G, w: number, y0: number, n: number, hoch: number, f: (x: number, y: number, k: number) => number) => { for (let j = 0; j < n; j++) { const y = y0 + (j + 1) * hoch; g.fillStyle = '#6a4a30'; g.fillRect(0, y, w, 5); let x = 6, k = 0; while (x < w - 12) x += f(x, y, k++) + 2; } };

export function malen(): THREE.Texture | null {
  if (typeof document === 'undefined') return null; const c = document.createElement('canvas'); c.width = B; c.height = H; const g = c.getContext('2d')!, r = zufall(5); g.fillStyle = '#777'; g.fillRect(0, 0, B, H); feld(g, 0, 0, 1024, 512, rundfenster);
  feld(g, 0, 520, 1000, 330, (q) => { // Reisezentrum: Schalter, Monitore, Prospekte
    const v = q.createLinearGradient(0, 0, 0, 330); v.addColorStop(0, '#f4f5f6'); v.addColorStop(0.68, '#d6dade'); v.addColorStop(0.7, '#7d7a76'); v.addColorStop(1, '#5d5a57'); q.fillStyle = v; q.fillRect(0, 0, 1000, 330); for (let i = 0; i < 12; i++) { q.fillStyle = '#fffdf2'; q.fillRect(30 + i * 82, 8 + (i % 2) * 14, 52, 7); }
    for (let i = 0; i < 5; i++) { const x = 90 + i * 178; q.fillStyle = '#1f3f7a'; q.fillRect(x, 70, 120, 34); q.fillStyle = '#fff'; q.font = `700 26px ${SCHRIFT}`; q.textAlign = 'center'; q.fillText(String(i + 1), x + 60, 96); q.fillStyle = '#e6e8ea'; q.fillRect(x - 12, 188, 144, 72); q.fillStyle = '#3d4854'; q.fillRect(x - 16, 180, 152, 9); q.fillStyle = '#20262c'; q.fillRect(x + 74, 146, 44, 30); q.fillStyle = '#79a9d6'; q.fillRect(x + 77, 149, 38, 24); q.fillStyle = ['#34465e', '#7a2b34', '#34465e', '#2e5a4c', '#34465e'][i]; q.fillRect(x + 18, 138, 40, 44); q.fillStyle = '#d3a884'; q.beginPath(); q.arc(x + 38, 124, 14, 0, 7); q.fill(); q.fillStyle = '#4a3324'; q.beginPath(); q.arc(x + 38, 120, 15, Math.PI, 0); q.fill(); }
    for (let i = 0; i < 26; i++) { q.fillStyle = ['#c43b32', '#2f6fb0', '#e0b13c', '#3f8a55', '#eee'][Math.floor(r() * 5)]; q.fillRect(6 + (i % 2) * 26, 100 + Math.floor(i / 2) * 14, 22, 12); q.fillRect(948 + (i % 2) * 26, 100 + Math.floor(i / 2) * 14, 22, 12); }
  });
  feld(g, 1030, 0, 500, 330, (q) => { // Backstube: Brotregal, Theke mit Auslage
    q.fillStyle = '#e9dcc2'; q.fillRect(0, 0, 500, 330); regal(q, 500, 20, 4, 34, (x, y) => { const w = 24 + r() * 22; q.fillStyle = ['#b9793a', '#8f5424', '#d29a52', '#a4652c'][Math.floor(r() * 4)]; q.beginPath(); q.ellipse(x + w / 2, y - 10, w / 2, 10, 0, 0, 7); q.fill(); q.strokeStyle = 'rgba(255,235,200,.5)'; q.beginPath(); q.moveTo(x + w * 0.3, y - 16); q.lineTo(x + w * 0.5, y - 6); q.stroke(); return w; });
    q.fillStyle = '#4a3222'; q.fillRect(0, 232, 500, 98); q.fillStyle = '#f7efdc'; q.fillRect(0, 186, 500, 46); for (let i = 0; i < 40; i++) { q.fillStyle = ['#d9a04e', '#b86c38', '#e8c88a', '#b03a3a', '#6c4424'][Math.floor(r() * 5)]; q.beginPath(); q.arc(12 + i * 12.4, 218 - (i % 3) * 9, 6, 0, 7); q.fill(); } q.fillStyle = 'rgba(190,225,240,.35)'; q.fillRect(0, 180, 500, 52); q.fillStyle = '#c9cdd0'; q.fillRect(0, 178, 500, 5);
  });
  feld(g, 1540, 0, 500, 330, (q) => { // Buchhandlung: Zeitschriften und Bücher
    q.fillStyle = '#dfe2e4'; q.fillRect(0, 0, 500, 330); const bunt = ['#c23b36', '#2f63a4', '#e2b23a', '#3f8b56', '#efece4', '#7a4a8c', '#26303a', '#d87a34']; regal(q, 500, 12, 4, 42, (x, y) => { const w = 7 + r() * 8, h = 26 + r() * 11; q.fillStyle = bunt[Math.floor(r() * 8)]; q.fillRect(x, y - h, w, h); q.fillStyle = 'rgba(255,255,255,.55)'; q.fillRect(x + 1.5, y - h + 6, w - 3, 3); return w; });
    for (let j = 0; j < 3; j++) for (let i = 0; i < 16; i++) { q.fillStyle = bunt[Math.floor(r() * 8)]; q.fillRect(6 + i * 31, 192 + j * 45, 27, 38); q.fillStyle = '#fff'; q.fillRect(9 + i * 31, 196 + j * 45, 21, 7); q.fillStyle = 'rgba(0,0,0,.25)'; q.fillRect(11 + i * 31, 208 + j * 45, 17, 18); }
  });
  feld(g, 1030, 340, 200, 400, (q) => { const v = q.createLinearGradient(0, 0, 0, 400); v.addColorStop(0, '#dfeaf2'); v.addColorStop(0.55, '#c3d2da'); v.addColorStop(1, '#8b979c'); q.fillStyle = v; q.fillRect(0, 0, 200, 400); q.fillStyle = 'rgba(120,96,74,.55)'; for (let i = 0; i < 5; i++) q.fillRect(i * 44 - 6, 190 + (i % 2) * 26, 38, 220); q.fillStyle = 'rgba(235,242,246,.6)'; for (let i = 0; i < 20; i++) q.fillRect(4 + (i % 5) * 44, 206 + Math.floor(i / 5) * 40, 9, 20); });
  for (const [x, grund, kopf] of [[1240, '#f2cf3c', 'Abfahrt'], [1450, '#f4f4f0', 'Ankunft']] as const) feld(g, x, 340, 200, 280, (q) => { q.fillStyle = grund; q.fillRect(0, 0, 200, 280); q.fillStyle = '#15181c'; q.textAlign = 'left'; q.font = `700 24px ${SCHRIFT}`; q.fillText(kopf, 10, 28); for (let s = 0; s < 2; s++) for (let j = 0; j < 40; j++) { q.fillStyle = 'rgba(20,24,28,.75)'; q.fillRect(10 + s * 95, 42 + j * 5.8, 10, 2.6); q.fillRect(26 + s * 95, 42 + j * 5.8, 25 + r() * 40, 2.6); } });
  feld(g, 1660, 340, 380, 280, (q) => { // Umgebungsplan: Straßen, Hofgarten, Rhein
    q.fillStyle = '#f3eee2'; q.fillRect(0, 0, 380, 280); q.fillStyle = '#e4d8c4'; for (let i = 0; i < 90; i++) q.fillRect(r() * 370, 30 + r() * 240, 14 + r() * 18, 8 + r() * 12); q.strokeStyle = '#fff'; q.lineWidth = 5; for (let i = 0; i < 9; i++) { q.beginPath(); q.moveTo(i * 48 - 30, 30); q.lineTo(i * 48 + 40, 280); q.stroke(); q.beginPath(); q.moveTo(0, 40 + i * 28); q.lineTo(380, 20 + i * 30); q.stroke(); } q.fillStyle = '#b8d69a'; q.fillRect(210, 170, 80, 60); q.strokeStyle = '#9cc4e4'; q.lineWidth = 30; q.beginPath(); q.moveTo(330, 20); q.quadraticCurveTo(350, 150, 372, 290); q.stroke(); q.strokeStyle = '#444'; q.lineWidth = 4; q.setLineDash([9, 6]); q.beginPath(); q.moveTo(20, 60); q.lineTo(170, 280); q.stroke(); q.setLineDash([]); q.fillStyle = '#c4303a'; q.beginPath(); q.arc(96, 172, 9, 0, 7); q.fill(); q.fillStyle = '#1f3f7a'; q.fillRect(0, 0, 380, 28); q.fillStyle = '#fff'; q.font = `600 19px ${SCHRIFT}`; q.fillText('Umgebungsplan', 10, 20);
  });
  feld(g, 1240, 630, 140, 330, (q) => { q.fillStyle = '#c8cdd1'; q.fillRect(0, 0, 140, 330); q.fillStyle = '#b3282d'; q.fillRect(0, 0, 140, 40); q.fillStyle = '#fff'; q.font = `600 20px ${SCHRIFT}`; q.textAlign = 'center'; q.fillText('Fahrkarten', 70, 27); q.fillStyle = '#1b2026'; q.fillRect(16, 60, 108, 92); q.fillStyle = '#4f93d0'; q.fillRect(22, 66, 96, 80); q.fillStyle = '#eaf3fa'; for (let i = 0; i < 6; i++) q.fillRect(28 + (i % 2) * 45, 74 + Math.floor(i / 2) * 23, 39, 17); q.fillStyle = '#2c3238'; q.fillRect(22, 172, 38, 40); q.fillRect(78, 172, 40, 9); q.fillRect(78, 192, 40, 9); q.fillStyle = '#23282d'; q.fillRect(24, 248, 92, 40); });
  feld(g, 1390, 630, 330, 330, (q) => { q.fillStyle = '#5a6066'; q.fillRect(0, 0, 330, 330); for (let j = 0; j < 4; j++) for (let i = 0; i < 5; i++) { q.fillStyle = (i + j) % 3 ? '#b9bfc4' : '#aeb5bb'; q.fillRect(3 + i * 65, 3 + j * 81, 60, 76); q.fillStyle = r() < 0.5 ? '#3d9a55' : '#b8352f'; q.fillRect(46 + i * 65, 36 + j * 81, 9, 9); q.fillStyle = '#2a2e33'; q.font = `600 15px ${SCHRIFT}`; q.textAlign = 'left'; q.fillText(String(101 + j * 5 + i), 9 + i * 65, 20 + j * 81); } });
  SCHILDER.forEach((t, i) => feld(g, i < 5 ? 0 : 520, 855 + (i % 5) * 33, 510, 32, (q) => { const rauch = i === 9; q.fillStyle = rauch ? '#e08a1e' : i === 3 ? '#5a3a22' : i === 4 ? '#7a1f2a' : '#1f3f7a'; q.fillRect(0, 0, 510, 32); q.fillStyle = rauch ? '#1c1a16' : '#fff'; q.font = `600 23px ${SCHRIFT}`; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(t, 255, 17, 490); }));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

/** Bodenplatten aus dunklem, poliertem Stein (Kante der Kachel 3,2 m). */
export function bodenbild(): THREE.Texture | null {
  if (typeof document === 'undefined') return null; const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d')!, r = zufall(23); for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { const v = 0.86 + r() * 0.26; g.fillStyle = `rgb(${112 * v},${98 * v},${88 * v})`; g.fillRect(i * 64, j * 64, 64, 64); } for (let i = 0; i < 9000; i++) { g.fillStyle = r() < 0.55 ? 'rgba(48,38,34,.35)' : 'rgba(214,196,178,.3)'; const s = 1 + r() * 2.4; g.fillRect(r() * 512, r() * 512, s, s); } g.strokeStyle = 'rgba(38,32,29,.75)'; g.lineWidth = 1.6; for (let i = 0; i < 8; i++) { g.beginPath(); g.moveTo(i * 64 + 0.5, 0); g.lineTo(i * 64 + 0.5, 512); g.moveTo(0, i * 64 + 0.5); g.lineTo(512, i * 64 + 0.5); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / 3.2, 1 / 3.2); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export interface Zeile { linie: string; nach: string; ueber: string; gleis: number; /** Sekunden bis zur Abfahrt */ t: number }
/** Wartezeit wie auf dem Bahnsteig: „fährt ein“, Sekunden, Minuten. */
export const wann = (t: number) => (t < 8 ? 'fährt ein' : t < 90 ? `${Math.max(10, Math.round(t / 10) * 10)} s` : `${Math.round(t / 60)} min`);
/** Große Anzeigetafel über dem Durchgang: zwei Spalten mit je neun Abfahrten, in der Mitte die Uhr. */
export class Tafel {
  static readonly B = 1536; static readonly H = 480; readonly textur: THREE.CanvasTexture | null; private g: G | null = null; private alt = '';
  constructor() { if (typeof document === 'undefined') { this.textur = null; return; } const c = document.createElement('canvas'); c.width = Tafel.B; c.height = Tafel.H; this.g = c.getContext('2d')!; this.textur = new THREE.CanvasTexture(c); this.textur.colorSpace = THREE.SRGBColorSpace; this.textur.anisotropy = 8; }
  zeige(z: readonly Zeile[], stunde: number): boolean {
    const m = Math.floor((stunde % 24) * 60), key = m + z.map((q) => q.linie + q.nach + wann(q.t)).join(); if (key === this.alt) return false; this.alt = key; const g = this.g; if (!g) return true; g.fillStyle = '#0d2a63'; g.fillRect(0, 0, Tafel.B, Tafel.H); g.textBaseline = 'middle';
    g.fillStyle = '#fff'; g.font = `700 34px ${SCHRIFT}`; g.textAlign = 'left'; g.fillText('Abfahrt', 18, 28); g.textAlign = 'right'; g.fillText(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`, Tafel.B - 18, 28);
    for (let s = 0; s < 2; s++) { const x = 14 + s * 766; g.textAlign = 'left'; g.font = `500 17px ${SCHRIFT}`; g.fillStyle = '#a9c0e8'; g.fillText('Zug', x + 6, 62); g.fillText('Ziel', x + 100, 62); g.fillText('Gleis', x + 552, 62); g.fillText('in', x + 632, 62);
      for (let i = 0; i < 9; i++) { const y = 76 + i * 44, q = z[s * 9 + i]; g.fillStyle = i % 2 ? '#123476' : '#0f2e6a'; g.fillRect(x, y, 742, 42); if (!q) continue; g.fillStyle = '#fff'; g.font = `700 24px ${SCHRIFT}`; g.fillText(q.linie, x + 6, y + 22, 88); g.font = `600 25px ${SCHRIFT}`; g.fillText(q.nach, x + 100, y + (q.ueber ? 15 : 22), 440); if (q.ueber) { g.font = `400 15px ${SCHRIFT}`; g.fillStyle = '#c4d4f0'; g.fillText(`über ${q.ueber}`, x + 100, y + 34, 440); g.fillStyle = '#fff'; } g.font = `700 25px ${SCHRIFT}`; g.fillText(String(q.gleis), x + 566, y + 22); g.fillStyle = q.t < 60 ? '#ffd84a' : '#fff'; g.fillText(wann(q.t), x + 632, y + 22, 106); } }
    this.textur!.needsUpdate = true; return true;
  }
}
