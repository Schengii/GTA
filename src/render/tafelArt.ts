/**
 * Weitere Verkehrszeichen und Tafeln (Atlas `tafel`, Bonn): Halt, Enden von Zonen, Fußgängerzone, Geh- und Radwege, Fahrradstraße, Höhe, Gewicht, Zusatzzeichen,
 * Ortstafeln und Haltestellen. Gezeichnet wird in ein Feld von 128 × 128 Einheiten, das die Maße des Schilds strecken (`src/bonn/zeichen.ts`).
 */
import { bicycle, plate, SIGN_BLACK, SIGN_BLUE, SIGN_FONT, SIGN_RED, SIGN_WHITE, SIGN_YELLOW, SIGNS } from './trafficSigns';
import { NR, ZEILE, tafelMass, weiserMass } from '../bonn/zeichen';

type Ctx = CanvasRenderingContext2D;
const disc = (c: Ctx, r: number, col: string) => { c.beginPath(); c.arc(64, 64, r, 0, Math.PI * 2); c.fillStyle = col; c.fill(); };
const poly = (c: Ctx, pts: readonly (readonly [number, number])[], col: string) => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fillStyle = col; c.fill(); };
const font = (c: Ctx, px: number, col = SIGN_BLACK, w = 700) => { c.fillStyle = col; c.font = `${w} ${px}px ${SIGN_FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; };
const redRing = (c: Ctx) => { disc(c, 63, SIGN_WHITE); disc(c, 61, SIGN_RED); disc(c, 46, SIGN_WHITE); };
const blueDisc = (c: Ctx) => { disc(c, 63, SIGN_WHITE); disc(c, 59, SIGN_BLUE); };
const whiteBoard = (c: Ctx) => { plate(c, 1, 1, 126, 126, 9, SIGN_BLACK); plate(c, 3, 3, 122, 122, 8, SIGN_WHITE); };
/** Schräge schwarze Striche der Zeichen „Ende“. */
const ende = (c: Ctx, breit = 3.2, n = 5) => { c.strokeStyle = SIGN_BLACK; c.lineWidth = breit; c.lineCap = 'butt'; for (let k = 0; k < n; k++) { const d = (k - (n - 1) / 2) * 7; c.beginPath(); c.moveTo(12 + d, 116 + d * 0.2); c.lineTo(116 + d, 12 + d * 0.2); c.stroke(); } };
/** Erwachsener mit Kind an der Hand (Gehweg, Fußgängerzone), Füße bei y. */
function paar(c: Ctx, x: number, y: number, s: number, col: string) {
  c.save(); c.translate(x, y); c.scale(s, s); c.fillStyle = c.strokeStyle = col; c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath(); c.arc(-9, -62, 6.5, 0, 7); c.fill(); c.beginPath(); c.moveTo(-15, -53); c.lineTo(-3, -53); c.lineTo(3, -20); c.lineTo(-21, -20); c.closePath(); c.fill(); // Frau mit Rock
  c.lineWidth = 6; c.beginPath(); c.moveTo(-13, -21); c.lineTo(-17, -2); c.moveTo(-5, -21); c.lineTo(-3, -2); c.stroke(); c.lineWidth = 4.5; c.beginPath(); c.moveTo(-15, -50); c.lineTo(-23, -34); c.moveTo(-3, -50); c.lineTo(7, -34); c.lineTo(15, -30); c.stroke();
  c.beginPath(); c.arc(20, -42, 5, 0, 7); c.fill(); c.lineWidth = 8; c.beginPath(); c.moveTo(20, -32); c.lineTo(20, -20); c.stroke(); c.lineWidth = 4.5; c.beginPath(); c.moveTo(18, -19); c.lineTo(15, -2); c.moveTo(22, -19); c.lineTo(27, -3); c.moveTo(18, -33); c.lineTo(13, -27); c.moveTo(22, -33); c.lineTo(28, -24); c.stroke(); // Kind
  c.restore();
}
const rad = (c: Ctx, x: number, y: number, s: number, col: string, w = 4.5) => { c.strokeStyle = c.fillStyle = col; bicycle(c, x, y, s, w); };
const auto = (c: Ctx, x: number, y: number, s: number, col: string) => { c.save(); c.translate(x, y); c.scale(s, s); poly(c, [[-30, 6], [-29, -4], [-18, -6], [-9, -16], [12, -16], [21, -6], [30, -3], [30, 6]], col); c.beginPath(); c.arc(-17, 7, 6.5, 0, 7); c.arc(17, 7, 6.5, 0, 7); c.fill(); c.restore(); };
const pfeilInnen = (c: Ctx, x0: number, y0: number, x1: number, y1: number) => { const l = Math.hypot(x1 - x0, y1 - y0), a = (x1 - x0) / l, b = (y1 - y0) / l; poly(c, [[x1, y1], [x1 - a * 13 - b * 7, y1 - b * 13 + a * 7], [x1 - a * 13 + b * 7, y1 - b * 13 - a * 7]], SIGN_BLACK); };

/** Schrift in Zeilen, die in die Breite passen; Trennung an Leerzeichen und nach Bindestrichen. */
function zeilen(c: Ctx, text: string, breit: number, max: number): string[] {
  const teile = text.split(/(?<=[ -])/), out: string[] = []; let z = '';
  for (const t of teile) { if (z && c.measureText((z + t).trimEnd()).width > breit) { out.push(z.trimEnd()); z = t; } else z += t; } out.push(z.trimEnd());
  return out.length > max ? [...out.slice(0, max - 1), out.slice(max - 1).join(' ')] : out;
}

const TAFELN: Record<string, (c: Ctx, text: string, b: number) => void> = {
  stop(c) { const oct = (r: number, col: string) => poly(c, Array.from({ length: 8 }, (_, k) => [64 + Math.cos(Math.PI / 8 + (k * Math.PI) / 4) * r, 64 + Math.sin(Math.PI / 8 + (k * Math.PI) / 4) * r] as const), col); oct(68, SIGN_WHITE); oct(63.5, SIGN_RED); font(c, 50, SIGN_WHITE); c.fillText('STOP', 64, 67, 104); },
  zoneend(c, text) { // Ende der Tempo-30-Zone: alles grau, schräg durchgestrichen
    whiteBoard(c); c.save(); c.translate(64, 49); c.scale(0.68, 0.68); c.translate(-64, -64); disc(c, 62, '#8b8d8a'); disc(c, 47, SIGN_WHITE); font(c, 62, '#8b8d8a'); c.fillText(text, 64, 67, 80); c.restore(); font(c, 30, '#8b8d8a'); c.fillText('ZONE', 64, 109); ende(c);
  },
  livingend(c) { SIGNS.living(c, ''); c.strokeStyle = SIGN_RED; c.lineWidth = 8; c.beginPath(); c.moveTo(6, 120); c.lineTo(122, 8); c.stroke(); },
  bikeroad(c) { plate(c, 1, 1, 126, 126, 9, SIGN_WHITE); plate(c, 4, 4, 120, 120, 7, SIGN_WHITE); disc(c, 50, SIGN_BLUE); c.save(); c.translate(0, -2); rad(c, 64, 62, 1.18, SIGN_WHITE); c.restore(); plate(c, 1, 100, 126, 27, 6, SIGN_WHITE); font(c, 19); c.fillText('Fahrradstraße', 64, 115, 118); },
  bikeroadend(c, _t, b) { TAFELN.bikeroad(c, '', b); ende(c); },
  pedzone(c) { whiteBoard(c); c.save(); c.translate(64, 50); c.scale(0.72, 0.72); c.translate(-64, -64); blueDisc(c); paar(c, 60, 104, 1.25, SIGN_WHITE); c.restore(); font(c, 28); c.fillText('ZONE', 64, 112); },
  pedzoneend(c) { whiteBoard(c); c.save(); c.translate(64, 50); c.scale(0.72, 0.72); c.translate(-64, -64); disc(c, 61, '#8b8d8a'); paar(c, 60, 104, 1.25, SIGN_WHITE); c.restore(); font(c, 28, '#8b8d8a'); c.fillText('ZONE', 64, 112); ende(c); },
  footpath(c) { blueDisc(c); paar(c, 60, 108, 1.3, SIGN_WHITE); },
  bikepath(c) { blueDisc(c); rad(c, 64, 66, 1.35, SIGN_WHITE); },
  shared(c) { blueDisc(c); c.fillStyle = SIGN_WHITE; c.fillRect(9, 62, 110, 4); paar(c, 60, 57, 0.62, SIGN_WHITE); rad(c, 64, 88, 0.95, SIGN_WHITE); }, // gemeinsamer Geh- und Radweg
  separate(c) { blueDisc(c); c.fillStyle = SIGN_WHITE; c.fillRect(62, 9, 4, 110); rad(c, 37, 68, 0.62, SIGN_WHITE, 5); paar(c, 88, 88, 0.72, SIGN_WHITE); }, // getrennter Rad- und Gehweg
  height(c, text) { redRing(c); font(c, 35); c.fillText(text.replace(/ ?m$/, ' m'), 64, 66, 74); pfeilInnen(c, 64, 60, 64, 45); pfeilInnen(c, 64, 70, 64, 85); poly(c, [[52, 20], [76, 20], [64, 41]], SIGN_BLACK); poly(c, [[52, 108], [76, 108], [64, 87]], SIGN_BLACK); },
  weight(c, text) { redRing(c); font(c, 38); c.fillText(text, 64, 66, 82); },
  notruck(c) { redRing(c); poly(c, [[25, 47], [72, 47], [72, 78], [25, 78]], SIGN_BLACK); poly(c, [[75, 55], [91, 55], [101, 67], [101, 78], [75, 78]], SIGN_BLACK); c.fillStyle = SIGN_BLACK; c.beginPath(); c.arc(38, 82, 7.5, 0, 7); c.fill(); c.beginPath(); c.arc(89, 82, 7.5, 0, 7); c.fill(); },
  plus(c, text, b) { // Zusatzzeichen: weiße Tafel, schwarzer Rand; „Rad frei“ mit Sinnbild
    c.scale(1, b); const H = 128 / b; plate(c, 1, 1, 126, H - 2, 6, SIGN_BLACK); plate(c, 3.2, 3.2, 121.6, H - 6.4, 4.5, SIGN_WHITE);
    if (text === 'Rad frei') { rad(c, 34, H / 2 - 1, 0.68, SIGN_BLACK, 4.5); font(c, 25); c.fillText('frei', 91, H / 2 + 1); } else if (text === 'Kfz frei') { auto(c, 36, H / 2 + 2, 0.8, SIGN_BLACK); font(c, 25); c.fillText('frei', 91, H / 2 + 1); }
    else { font(c, 25); const l = zeilen(c, text, 112, 2), px = l.length > 1 ? 21 : 27; font(c, px); l.forEach((t, i) => c.fillText(t, 64, H / 2 + 1 + (i - (l.length - 1) / 2) * (px + 2), 114)); }
  },
  gruenpfeil(c, text) { // Zeichen 720 und 721 (nur Radverkehr)
    plate(c, 1, 1, 126, 126, 6, '#4a4e50'); plate(c, 3, 3, 122, 122, 5, SIGN_BLACK); const y = text ? 44 : 64, G = '#1fae5a'; c.fillStyle = G; c.fillRect(20, y - 9, 52, 18); poly(c, [[66, y - 29], [108, y], [66, y + 29]], G); if (text) rad(c, 64, 96, 0.72, SIGN_WHITE, 5);
  },
  pfeiltafel(c, _t, b) { // Richtungstafel (Zeichen 625): rote Winkel nach rechts
    c.scale(1, b); const H = 128 / b; plate(c, 0.5, 0.5, 127, H - 1, 3, SIGN_WHITE); c.save(); c.beginPath(); c.rect(2, 2, 124, H - 4); c.clip(); for (let x = -4; x < 128; x += 33) poly(c, [[x, 0], [x + 15, 0], [x + 15 + H / 2, H / 2], [x + 15, H], [x, H], [x + H / 2, H / 2]], SIGN_RED); c.restore();
  },
  autobahn(c) { // Zeichen 330.1: zwei Fahrbahnen unter einer Brücke
    plate(c, 1, 1, 126, 126, 8, SIGN_WHITE); plate(c, 4, 4, 120, 120, 6, SIGN_BLUE); poly(c, [[44, 20], [59, 20], [57, 112], [18, 112]], SIGN_WHITE); poly(c, [[69, 20], [84, 20], [110, 112], [71, 112]], SIGN_WHITE); c.fillStyle = SIGN_BLUE; c.fillRect(10, 36, 108, 24); c.fillStyle = SIGN_WHITE; c.fillRect(14, 41, 100, 13);
  },
  autobahnende(c) { TAFELN.autobahn(c, '', 1); c.save(); c.beginPath(); c.rect(4, 4, 120, 120); c.clip(); c.strokeStyle = SIGN_RED; c.lineWidth = 9; c.beginPath(); c.moveTo(0, 128); c.lineTo(128, 0); c.stroke(); c.restore(); },
  ausfahrt(c, _t, b) { // Zeichen 333: Pfeilschild am Beginn der Ausfahrt
    c.scale(1, b); const H = 128 / b; const F = (r: number, col: string) => poly(c, [[r, r], [104 - r * 0.4, r], [127 - r * 1.4, H / 2], [104 - r * 0.4, H - r], [r, H - r]], col); F(0.5, SIGN_WHITE); F(2.6, SIGN_BLUE); font(c, 22, SIGN_WHITE, 600); c.fillText('Ausfahrt', 55, H / 2 + 1, 92);
  },
  entfernung(c, text, b) { // Ankündigungsbake (Zeichen 450): je 100 m ein Streifen
    c.scale(1, b); const H = 128 / b, n = +text; plate(c, 1, 1, 126, H - 2, 5, SIGN_WHITE); plate(c, 5, 5, 118, H - 10, 4, SIGN_BLUE); c.save(); c.beginPath(); c.rect(5, 5, 118, H - 10); c.clip(); for (let i = 0; i < n; i++) { const y = H / 2 + (i - (n - 1) / 2) * 92; poly(c, [[0, y + 52], [128, y - 20], [128, y - 52], [0, y + 20]], SIGN_WHITE); } c.restore();
  },
  town(c, text, b) { // Ortstafel: gelb mit schwarzem Rand, Stadt oder Kreis in kleiner Schrift
    c.scale(1, b); const H = 128 / b, stadt = text === 'Bonn'; plate(c, 0.5, 0.5, 127, H - 1, 6, SIGN_YELLOW); plate(c, 1.5, 1.5, 125, H - 3, 5.5, SIGN_BLACK); plate(c, 3.5, 3.5, 121, H - 7, 4.5, SIGN_YELLOW); font(c, stadt ? 34 : 24, SIGN_BLACK, 600); const l = zeilen(c, text, 112, 2);
    l.forEach((t, i) => c.fillText(t, 64, (stadt ? 51 : 34) + (i - (l.length - 1) / 2) * 23, 114)); font(c, 14, SIGN_BLACK, 600); c.fillText(stadt ? 'Bundesstadt' : 'Rhein-Sieg-Kreis', 64, stadt ? 23 : l.length > 1 ? 70 : 62, 114);
  },
  townend(c, text, b) { TAFELN.town(c, text, b); c.strokeStyle = SIGN_RED; c.lineWidth = 6; const H = 128 / b; c.beginPath(); c.moveTo(5, H - 6); c.lineTo(123, 6); c.stroke(); },
  halt(c, text, b) { // Haltestelle: weiße Tafel, grünes H auf Gelb, Name, darunter die Linien; `text` = Name;Linie,Linie…
    c.scale(1, b); const H = 128 / b, [name, linien = ''] = text.split(';'), nr = linien.split(',').filter(Boolean), GRUEN = '#0b7a3e'; plate(c, 0.5, 0.5, 127, H - 1, 5, '#c9ccc8'); plate(c, 1.5, 1.5, 125, H - 3, 4.5, SIGN_WHITE);
    c.save(); c.translate(64, 38); c.scale(0.5, 0.5); c.translate(-64, -64); disc(c, 63, GRUEN); disc(c, 52, SIGN_YELLOW); font(c, 84, GRUEN); c.fillText('H', 64, 69); c.restore();
    font(c, 17, SIGN_BLACK, 600); const l = zeilen(c, name, 118, 2); l.forEach((t, i) => c.fillText(t, 64, 83 + i * 17, 119)); const y0 = 88 + l.length * 17;
    const je = nr.length > 8 ? 5 : 4, g = Math.min(28, 118 / je); font(c, 15, SIGN_WHITE); nr.slice(0, je * 3).forEach((t, i) => { const z = Math.floor(i / je), n = Math.min(je, Math.min(nr.length, je * 3) - z * je), x = 64 + ((i % je) - (n - 1) / 2) * g, y = y0 + z * 19, bahn = /^(1[68]|6\d)$/.test(t); plate(c, x - g / 2 + 1, y - 8, g - 2, 16, bahn ? 2 : 7, bahn ? '#1d4f9b' : /^N/.test(t) ? '#20242c' : '#b3201c'); c.fillStyle = SIGN_WHITE; c.fillText(t, x, y + 1, g - 5); });
  },
};
/** Zeichnet die Tafel `art[:Aufschrift]` in das Feld 128 × 128. */
/** Gibt es zu diesem Schild ein Bild? */
export const kenntTafel = (art: string) => art in TAFELN || art in SIGNS || art === 'weis' || art === 'portal';
export function drawTafel(c: Ctx, text: string) {
  const k = text.indexOf(':'), art = k < 0 ? text : text.slice(0, k), rest = k < 0 ? '' : text.slice(k + 1), [w, h] = tafelMass(art);
  c.textAlign = 'center'; c.textBaseline = 'middle'; const f = TAFELN[art]; if (f) f(c, rest, w / h); else SIGNS[art]?.(c, rest);
}

const GRUND: Record<string, string> = { g: SIGN_YELLOW, b: SIGN_BLUE, w: SIGN_WHITE }, STIFT: Record<string, string> = { g: SIGN_BLACK, b: SIGN_WHITE, w: SIGN_BLACK };
/** Vorwegweiser und Autobahntafel (`weis:…`, Aufbau in `zeichen.ts`) in ein Feld W × H, gezeichnet in Zentimetern der Tafel. */
export function drawWeiser(c: Ctx, text: string, W: number, H: number) {
  const m = weiserMass(text.slice(5).replace(/;@.*/, '')), b = m.w * 100, h = m.h * 100, stift = STIFT[m.grund]; c.scale(W / b, H / h); c.lineJoin = 'round';
  plate(c, 0.5, 0.5, b - 1, h - 1, 7, GRUND[m.grund]); plate(c, 2, 2, b - 4, h - 4, 6, stift); plate(c, 4, 4, b - 8, h - 8, 5, GRUND[m.grund]); let y = 3;
  m.bloecke.forEach((k, n) => {
    const bh = k.h * 100, rechts = /[rR]/.test(k.pfeil), x0 = rechts ? 11 : 58, breit = b - 69, my = y + bh / 2; if (n) { c.fillStyle = stift; c.fillRect(4, y - 1, b - 8, 2); }
    // Pfeil: links oder rechts neben den Zielen, abbiegend mit geknicktem Schaft
    const s = Math.min(1, bh / 74), P = (x: number, z: number): [number, number] => [(rechts ? b - 34 : 32) + x * s, my + z * s]; c.strokeStyle = c.fillStyle = stift; c.lineWidth = 5.5 * s; c.lineCap = 'butt'; c.beginPath();
    const d = /[lL]/.test(k.pfeil) ? -1 : 1, spitze = (x: number, z: number, ux: number, uz: number) => poly(c, [P(x + ux * 13, z + uz * 13), P(x - uz * 9, z + ux * 9), P(x + uz * 9, z - ux * 9)], stift);
    if (k.pfeil === 's') { c.moveTo(...P(0, 27)); c.lineTo(...P(0, -14)); c.stroke(); spitze(0, -15, 0, -1); }
    else if (k.pfeil === 'L' || k.pfeil === 'R') { c.moveTo(...P(-10 * d, 27)); c.lineTo(...P(-10 * d, 8)); c.lineTo(...P(7 * d, -13)); c.stroke(); spitze(7 * d, -13, 0.63 * d, -0.78); }
    else { c.moveTo(...P(-12 * d, 27)); c.lineTo(...P(-12 * d, -2)); c.quadraticCurveTo(...P(-12 * d, -13), ...P(-2 * d, -13)); c.lineTo(...P(7 * d, -13)); c.stroke(); spitze(7 * d, -13, d, 0); }
    // Ziele; aufeinanderfolgende Zeilen gleicher Farbe teilen sich ein Feld
    const z0 = my - (k.zeilen.length * ZEILE * 100) / 2, zh = ZEILE * 100;
    for (let i = 0; i < k.zeilen.length; ) { const f = k.zeilen[i].farbe; let j = i + 1; while (j < k.zeilen.length && k.zeilen[j].farbe === f) j++; if (GRUND[f]) { const lang = Math.max(...k.zeilen.slice(i, j).map((z) => (z.nr ? NR(z.nr) * 100 + 6 : 0) + z.ziel.length * 11.8)); plate(c, x0 - 5, z0 + i * zh + 1, Math.min(breit + 6, lang + 12), (j - i) * zh - 2, 3, GRUND[f]); } i = j; }
    k.zeilen.forEach((z, i) => {
      const col = STIFT[z.farbe] ?? stift, ym = z0 + (i + 0.5) * zh; let x = x0;
      if (z.nr) { const nr = z.nr.replace(/^[ABL] /, ''), nb = NR(z.nr) * 100, a = z.nr[0] === 'A'; c.strokeStyle = a ? SIGN_WHITE : SIGN_BLACK; c.lineWidth = 1.8; c.beginPath(); if (a) { c.moveTo(x + 5, ym - 10); c.lineTo(x + nb - 5, ym - 10); c.lineTo(x + nb, ym); c.lineTo(x + nb - 5, ym + 10); c.lineTo(x + 5, ym + 10); c.lineTo(x, ym); c.closePath(); } else c.rect(x, ym - 10, nb, 20); c.fillStyle = a ? SIGN_BLUE : SIGN_YELLOW; c.fill(); c.stroke(); font(c, 17, a ? SIGN_WHITE : SIGN_BLACK, 600); c.fillText(nr, x + nb / 2, ym + 1, nb - 8); x += nb + 6; }
      if (z.ziel) { font(c, 21, col, 600); c.textAlign = 'left'; c.fillText(z.ziel, x, ym + 1.2, Math.max(20, x0 + breit - x)); c.textAlign = 'center'; }
    }); y += bh;
  });
}

/** Wegweiser in ein Feld W × H: „l|r:Ziel:Entfernung[:rad]“, die Spitze zeigt in die Richtung; rot für Fußgänger, mit `rad` weiß mit roter Schrift (Radverkehrsnetz NRW). */
export function drawZeiger(c: Ctx, text: string, W: number, H: number) {
  const [dir, ziel, weit, rad] = text.split(':'), ROT = rad ? '#b8141c' : '#a3161f', links = dir === 'l', s = 34; c.beginPath();
  if (links) { c.moveTo(s, 1); c.lineTo(W - 1, 1); c.lineTo(W - 1, H - 1); c.lineTo(s, H - 1); c.lineTo(1, H / 2); } else { c.moveTo(W - s, 1); c.lineTo(1, 1); c.lineTo(1, H - 1); c.lineTo(W - s, H - 1); c.lineTo(W - 1, H / 2); } c.closePath(); c.fillStyle = rad ? SIGN_WHITE : ROT; c.fill(); if (rad) { c.lineWidth = 3; c.strokeStyle = ROT; c.stroke(); }
  c.fillStyle = rad ? ROT : SIGN_WHITE; c.textBaseline = 'middle'; c.font = `600 46px ${SIGN_FONT}`; c.textAlign = 'left'; c.fillText(ziel, links ? 50 : 16, H / 2 + 3, W - 176); c.font = `500 30px ${SIGN_FONT}`; c.textAlign = 'right'; c.fillText(weit, links ? W - 14 : W - 44, H / 2 + 4, 92);
}
