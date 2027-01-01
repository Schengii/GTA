/** Instrumente und Bildschirm im Fahrerplatz, live auf Zeichenflächen gemalt (`cockpit.ts` legt sie ins Modell). */
import type { CockpitTyp } from './cockpitPlan';

export interface AnzeigeStand {
  kmh: number; top: number; /** 0..1 */ rpm: number; gear: string; fuel: number; /** Motorschaden 0..1 */ schaden: number;
  /** Blinker, die gerade leuchten */ links: boolean; rechts: boolean; licht: boolean; bremse: boolean;
  uhr: string; sender: string; ort: string; /** Zurückgelegte Meter */ weg: number;
}
type Ctx = CanvasRenderingContext2D;
interface Look { grund: string; blatt: string; ziffer: string; zeiger: string; akzent: string; rand: string }
const DUNKEL: Look = { grund: '#07090c', blatt: '#0b0e12', ziffer: '#eef2f5', zeiger: '#ff4a2a', akzent: '#7fd0ff', rand: '#59626b' };
const LOOKS: Partial<Record<CockpitTyp, Look>> = {
  kombi: { ...DUNKEL, ziffer: '#e6f2dc', zeiger: '#ff7a2a', akzent: '#8fd06a' },
  sport: { ...DUNKEL, blatt: '#0a0a0b', zeiger: '#ff2a1c', akzent: '#ffcf30', rand: '#a02018' },
  muscle: { ...DUNKEL, blatt: '#0a0b0a', ziffer: '#d6f0d2', zeiger: '#ff5a20', akzent: '#74d08a' },
  cabrio: { grund: '#2a1b12', blatt: '#efe7d3', ziffer: '#2a2018', zeiger: '#b3261a', akzent: '#7a4a22', rand: '#d8dadc' },
  pickup: { grund: '#1c1a18', blatt: '#eceae3', ziffer: '#22211f', zeiger: '#d8431a', akzent: '#3f6f9a', rand: '#b9bcbf' },
  stretch: { grund: '#1c120c', blatt: '#f1e8d2', ziffer: '#2c1f14', zeiger: '#7a1c14', akzent: '#a87a30', rand: '#c9a24a' },
  militaer: { grund: '#23271b', blatt: '#0d0f0b', ziffer: '#d9e0b8', zeiger: '#e8e4c8', akzent: '#9fb45a', rand: '#5a6044' },
  wohnmobil: { ...DUNKEL, akzent: '#ffb347' }, transporter: { ...DUNKEL, akzent: '#ff9a3a' }, taxi: { ...DUNKEL, akzent: '#ffd24a' },
  feuerwehr: { ...DUNKEL, akzent: '#ff6a4a' }, muell: { ...DUNKEL, akzent: '#ffa040' }, bus: { ...DUNKEL, akzent: '#8fe06a' },
};
/** Vollständig digitales Kombiinstrument statt Rundinstrumenten. */
const DIGITAL: ReadonlySet<CockpitTyp> = new Set<CockpitTyp>(['limousine', 'gelaendewagen', 'streife', 'rettung', 'polizeibus']);
const FONT = '"Arial Narrow", "Roboto Condensed", Arial, sans-serif';
const VON = Math.PI * 0.75, BIS = Math.PI * 2.25;

function text(c: Ctx, s: string, x: number, y: number, px: number, farbe: string, dick = 700, ausricht: CanvasTextAlign = 'center') {
  c.fillStyle = farbe; c.font = `${dick} ${px}px ${FONT}`; c.textAlign = ausricht; c.textBaseline = 'middle'; c.fillText(s, x, y);
}
/** Rundinstrument: Blatt, Teilstriche, Zahlen, Zeiger. */
function uhr(c: Ctx, L: Look, x: number, y: number, r: number, wert: number, zahlen: readonly string[], einheit: string, rot = 2, unterteilt = 5) {
  c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fillStyle = L.blatt; c.fill(); c.lineWidth = Math.max(2, r * 0.035); c.strokeStyle = L.rand; c.stroke();
  if (rot < 1) { c.beginPath(); c.arc(x, y, r * 0.9, VON + (BIS - VON) * rot, BIS); c.strokeStyle = '#d02a1c'; c.lineWidth = r * 0.06; c.stroke(); }
  const n = (zahlen.length - 1) * unterteilt;
  c.strokeStyle = L.ziffer;
  for (let i = 0; i <= n; i++) {
    const a = VON + ((BIS - VON) * i) / n, dick = i % unterteilt === 0;
    c.lineWidth = dick ? r * 0.035 : r * 0.014;
    c.beginPath(); c.moveTo(x + Math.cos(a) * r * (dick ? 0.78 : 0.84), y + Math.sin(a) * r * (dick ? 0.78 : 0.84)); c.lineTo(x + Math.cos(a) * r * 0.92, y + Math.sin(a) * r * 0.92); c.stroke();
    if (dick) text(c, zahlen[i / unterteilt], x + Math.cos(a) * r * 0.61, y + Math.sin(a) * r * 0.61, r * (r > 60 ? 0.2 : 0.28), L.ziffer);
  }
  if (einheit) text(c, einheit, x, y + r * 0.42, r * 0.14, L.ziffer, 400);
  const a = VON + (BIS - VON) * Math.max(0, Math.min(1, wert)), dx = Math.cos(a), dy = Math.sin(a), w = r * 0.035;
  c.fillStyle = L.zeiger; c.beginPath(); c.moveTo(x - dy * w - dx * r * 0.16, y + dx * w - dy * r * 0.16); c.lineTo(x + dx * r * 0.86, y + dy * r * 0.86); c.lineTo(x + dy * w - dx * r * 0.16, y - dx * w - dy * r * 0.16); c.fill();
  c.beginPath(); c.arc(x, y, r * 0.1, 0, Math.PI * 2); c.fillStyle = '#15171a'; c.fill();
}
const stufen = (top: number, n: number) => Array.from({ length: n + 1 }, (_, i) => String(Math.round((top * i) / n)));
/** Teilung des Tachos: Schritte von 20 oder 40 km/h, damit die Zahlen Platz haben. */
export const tachoStufen = (top: number) => { const schritt = top > 200 ? 40 : 20, n = Math.ceil(top / schritt); return stufen(n * schritt, n); };

function pfeil(c: Ctx, x: number, y: number, s: number, an: boolean) {
  c.fillStyle = an ? '#3dff6a' : '#1a2a1e'; c.beginPath();
  c.moveTo(x + s, y); c.lineTo(x, y - Math.abs(s) * 0.8); c.lineTo(x, y - Math.abs(s) * 0.35); c.lineTo(x - s * 0.7, y - Math.abs(s) * 0.35); c.lineTo(x - s * 0.7, y + Math.abs(s) * 0.35); c.lineTo(x, y + Math.abs(s) * 0.35); c.lineTo(x, y + Math.abs(s) * 0.8); c.fill();
}
function leuchten(c: Ctx, s: AnzeigeStand, w: number, y: number, px: number, mitte = w / 2, weit = w * 0.12) {
  pfeil(c, mitte - weit, y, -px, s.links); pfeil(c, mitte + weit, y, px, s.rechts);
  if (s.licht) { c.strokeStyle = '#5aa0ff'; c.lineWidth = px * 0.16; for (const k of [-0.4, 0, 0.4]) { c.beginPath(); c.moveTo(mitte - px * 1.4, y + k * px); c.lineTo(mitte - px * 0.75, y + k * px); c.stroke(); } c.beginPath(); c.arc(mitte - px * 0.6, y, px * 0.6, -Math.PI / 2, Math.PI / 2); c.stroke(); }
  if (s.bremse) { c.strokeStyle = '#ff3a2a'; c.lineWidth = px * 0.16; c.beginPath(); c.arc(mitte + px * 0.9, y, px * 0.6, 0, Math.PI * 2); c.stroke(); text(c, 'P', mitte + px * 0.9, y + 1, px * 0.95, '#ff3a2a'); }
}
const kmStand = (m: number, tag: number) => (18000 + (tag % 160000) + m / 1000).toFixed(0).padStart(6, '0');

/** Kombiinstrument hinter dem Lenkrad. `tag` macht den Kilometerstand je Wagen verschieden. */
export function maleInstrumente(c: Ctx, w: number, h: number, typ: CockpitTyp, s: AnzeigeStand, tag = 0) {
  const L = LOOKS[typ] ?? DUNKEL;
  c.fillStyle = L.grund; c.fillRect(0, 0, w, h);
  const v = Math.round(s.kmh), tank = Math.max(0, Math.min(1, s.fuel)), gang = s.gear || 'N';
  const warn = s.schaden > 0.55 ? '#ff5a2a' : null;
  if (DIGITAL.has(typ)) {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#0a1420'); g.addColorStop(1, '#05070a'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (const [x, k, akz, oben, unten] of [[h * 0.52, s.rpm, s.rpm > 0.88 ? '#ff3a2a' : L.akzent, gang, '×1000/min'], [w - h * 0.52, v / s.top, '#eef4f8', String(v), 'km/h']] as const) {
      const r = h * 0.41;
      c.lineWidth = h * 0.055; c.strokeStyle = '#1c2a36'; c.beginPath(); c.arc(x, h * 0.53, r, VON, BIS); c.stroke();
      c.strokeStyle = akz; c.beginPath(); c.arc(x, h * 0.53, r, VON, VON + (BIS - VON) * Math.max(0.004, Math.min(1, k))); c.stroke();
      for (let i = 0; i <= 8; i++) { const a = VON + ((BIS - VON) * i) / 8; c.strokeStyle = '#8c9aa6'; c.lineWidth = 2; c.beginPath(); c.moveTo(x + Math.cos(a) * r * 0.86, h * 0.53 + Math.sin(a) * r * 0.86); c.lineTo(x + Math.cos(a) * r * 0.78, h * 0.53 + Math.sin(a) * r * 0.78); c.stroke(); }
      text(c, oben, x, h * 0.5, h * 0.3, '#f4f8fa'); text(c, unten, x, h * 0.72, h * 0.085, '#93a2ae', 400);
    }
    text(c, s.uhr, w / 2, h * 0.3, h * 0.13, '#dfe8ee', 400);
    text(c, s.ort.slice(0, 22), w / 2, h * 0.45, h * 0.085, L.akzent, 400);
    text(c, s.sender.slice(0, 20), w / 2, h * 0.57, h * 0.08, '#9fb0bc', 400);
    balken(c, w / 2, h * 0.75, w * 0.16, h * 0.05, tank, tank < 0.15 ? '#ff5a2a' : '#e8eef2'); text(c, 'Tank', w / 2, h * 0.67, h * 0.065, '#8c9aa6', 400);
    text(c, `${kmStand(s.weg, tag)} km`, w / 2, h * 0.9, h * 0.075, warn ?? '#8c9aa6', 400);
    leuchten(c, s, w, h * 0.12, h * 0.065);
    return;
  }
  if (typ === 'sport') { // fünf Uhren, in der Mitte der Drehzahlmesser
    const y = h * 0.52;
    uhr(c, L, w * 0.075, h * 0.66, h * 0.24, tank, ['0', '½', '1'], 'Tank', 2, 2); uhr(c, L, w * 0.925, h * 0.66, h * 0.24, 0.45 + s.schaden * 0.5, ['50', '90', '130'], '°C', 0.85, 2);
    uhr(c, L, w * 0.245, y, h * 0.36, v / s.top, tachoStufen(s.top), 'km/h', 2, 2); uhr(c, L, w * 0.755, y, h * 0.36, 0.35 + s.rpm * 0.45, ['0', '2', '4', '6'], 'Öl bar', 2, 2);
    uhr(c, L, w * 0.5, h * 0.5, h * 0.48, s.rpm, ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'], '', 0.86, 4);
    c.fillStyle = '#120c08'; c.fillRect(w * 0.5 - h * 0.17, h * 0.6, h * 0.34, h * 0.2); text(c, String(v), w * 0.5 - h * 0.04, h * 0.705, h * 0.17, L.akzent); text(c, gang, w * 0.5 + h * 0.13, h * 0.705, h * 0.15, '#ffffff');
    leuchten(c, s, w, h * 0.09, h * 0.055, w / 2, w * 0.17);
    return;
  }
  if (typ === 'muscle') { // zwei Röhren (Lage wie im Modell)
    const r = h * 0.43;
    uhr(c, L, w * 0.25, h * 0.5, r, v / s.top, tachoStufen(s.top), 'km/h', 2, 4); uhr(c, L, w * 0.75, h * 0.5, r, s.rpm, ['0', '1', '2', '3', '4', '5', '6', '7'], '1/min × 1000', 0.84, 4);
    text(c, kmStand(s.weg, tag), w * 0.25, h * 0.77, h * 0.08, L.ziffer); text(c, gang, w * 0.75, h * 0.77, h * 0.13, L.akzent);
    pfeil(c, w * 0.485, h * 0.3, -h * 0.05, s.links); pfeil(c, w * 0.515, h * 0.3, h * 0.05, s.rechts); balken(c, w * 0.5, h * 0.62, w * 0.05, h * 0.04, tank, L.akzent);
    return;
  }
  if (typ === 'kleinwagen') { // ein großer Tacho, Drehzahl als Balken
    uhr(c, L, w * 0.5, h * 0.52, h * 0.46, v / s.top, tachoStufen(s.top), '', 2, 4);
    c.fillStyle = '#1a2b20'; c.fillRect(w * 0.5 - h * 0.17, h * 0.6, h * 0.34, h * 0.2); text(c, s.uhr, w * 0.5, h * 0.655, h * 0.085, '#b6f0c0'); text(c, `${kmStand(s.weg, tag)}`, w * 0.5, h * 0.75, h * 0.075, '#b6f0c0', 400);
    c.save(); c.translate(w * 0.09, h * 0.5); c.rotate(-Math.PI / 2); balken(c, 0, 0, h * 0.7, w * 0.05, s.rpm, s.rpm > 0.88 ? '#ff3a2a' : L.akzent); c.restore(); text(c, gang, w * 0.09, h * 0.93, h * 0.11, L.ziffer);
    c.save(); c.translate(w * 0.91, h * 0.5); c.rotate(-Math.PI / 2); balken(c, 0, 0, h * 0.7, w * 0.05, tank, tank < 0.15 ? '#ff5a2a' : '#e8eef2'); c.restore(); text(c, 'Tank', w * 0.91, h * 0.93, h * 0.08, L.ziffer, 400);
    pfeil(c, w * 0.18, h * 0.12, -h * 0.05, s.links); pfeil(c, w * 0.82, h * 0.12, h * 0.05, s.rechts);
    return;
  }
  const lkw = typ === 'lkw' || typ === 'feuerwehr' || typ === 'muell' || typ === 'bus' || typ === 'militaer', r = h * 0.42;
  const drehzahl = () => uhr(c, L, w * 0.21, h * 0.54, r, s.rpm, lkw ? ['0', '5', '10', '15', '20', '25'] : ['0', '1', '2', '3', '4', '5', '6'], lkw ? '×100/min' : '1/min × 1000', lkw ? 0.88 : 0.86, lkw ? 5 : 4);
  drehzahl();
  uhr(c, L, w * 0.79, h * 0.54, r, v / s.top, tachoStufen(s.top), 'km/h', 2, 4);
  const hell = L.blatt[1] === 'e' || L.blatt[1] === 'f';
  if (hell || typ === 'militaer') { // zwei kleine Uhren in der Mitte
    uhr(c, L, w * 0.5, h * 0.33, h * 0.19, tank, ['L', '½', 'V'], '', 2, 2); uhr(c, L, w * 0.5, h * 0.76, h * 0.19, 0.4 + s.schaden * 0.55, ['50', '90', '130'], '', 0.86, 2);
    text(c, kmStand(s.weg, tag), w * 0.79, h * 0.82, h * 0.075, L.ziffer); text(c, gang, w * 0.21, h * 0.82, h * 0.12, L.akzent);
    pfeil(c, w * 0.4, h * 0.09, -h * 0.055, s.links); pfeil(c, w * 0.6, h * 0.09, h * 0.055, s.rechts);
    return;
  }
  c.fillStyle = '#0d1a22'; c.fillRect(w * 0.385, h * 0.2, w * 0.23, h * 0.66); c.strokeStyle = '#2a3a44'; c.lineWidth = 2; c.strokeRect(w * 0.385, h * 0.2, w * 0.23, h * 0.66);
  text(c, s.uhr, w * 0.5, h * 0.29, h * 0.11, '#e4edf2'); text(c, gang, w * 0.5, h * 0.45, h * 0.2, L.akzent);
  balken(c, w * 0.5, h * 0.62, w * 0.17, h * 0.045, tank, tank < 0.15 ? '#ff5a2a' : '#e8eef2'); text(c, lkw ? 'Diesel' : 'Tank', w * 0.5, h * 0.55 + h * 0.012, h * 0.055, '#93a2ae', 400);
  if (lkw) { balken(c, w * 0.5, h * 0.74, w * 0.17, h * 0.045, 0.86, '#7fd0ff'); text(c, 'Druckluft', w * 0.5, h * 0.685, h * 0.055, '#93a2ae', 400); }
  text(c, `${kmStand(s.weg, tag)} km`, w * 0.5, h * 0.81, h * 0.07, warn ?? '#b5c2cb', 400);
  leuchten(c, s, w, h * 0.1, h * 0.06);
}
function balken(c: Ctx, x: number, y: number, w: number, h: number, k: number, farbe: string) {
  c.fillStyle = '#26323b'; c.fillRect(x - w / 2, y - h / 2, w, h); c.fillStyle = farbe; c.fillRect(x - w / 2, y - h / 2, w * Math.max(0, Math.min(1, k)), h);
}

/** Bildschirm in der Mitte: Karte (Ausschnitt der Minikarte), darüber Uhrzeit und Straße, darunter der Sender. */
export function maleSchirm(c: Ctx, w: number, h: number, typ: CockpitTyp, s: AnzeigeStand, karte: CanvasImageSource & { width: number; height: number }) {
  const L = LOOKS[typ] ?? DUNKEL, akz = L.akzent, k = Math.min(w, h * 1.4) / 320, oben = 26 * k, unten = 34 * k;
  c.fillStyle = '#0c1116'; c.fillRect(0, 0, w, h);
  const hh = h - oben - unten, q = karte.width * 0.7, sw = hh > w ? (q * w) / hh : q, sh = hh > w ? q : (q * hh) / w; // Mitte des runden Bilds: ein Rechteck darin hat keine leeren Ecken
  if (karte.width) c.drawImage(karte, (karte.width - sw) / 2, (karte.height - sh) / 2, sw, sh, 0, oben, w, hh);
  c.fillStyle = '#0c1116ee'; c.fillRect(0, 0, w, oben); c.fillRect(0, h - unten, w, unten);
  c.fillStyle = akz; c.fillRect(0, h - unten, w, 2 * k);
  text(c, s.uhr, w - 8 * k, oben / 2 + 1, 17 * k, '#eef4f8', 700, 'right'); text(c, s.ort.slice(0, Math.floor(w / (9 * k)) - 6), 8 * k, oben / 2 + 1, 16 * k, '#dbe5ec', 400, 'left');
  c.fillStyle = akz; c.beginPath(); c.arc(18 * k, h - unten / 2 + 1, 9 * k, 0, Math.PI * 2); c.fill(); text(c, '♪', 18 * k, h - unten / 2 + 1, 14 * k, '#0c1116');
  text(c, s.sender.slice(0, Math.floor(w / (9.5 * k)) - 5), 34 * k, h - unten / 2 + 1, 17 * k, '#eef4f8', 700, 'left');
}
