import type { AtlasName, LabelStyle } from './labels';
import { posterLook } from './posterLook';
import { drawTafel, drawWeiser, drawZeiger } from './tafelArt';
import { SIGNS, SIGN_FONT, bicycle, drawGuide, drawMotorway, plate } from './trafficSigns';

/** Zeichner für die Felder der Schilder-Atlanten; von `labels.ts` nachgeladen, sobald das erste Schild ein Feld braucht. */
const hashStr = (s: string) => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); };

type Ctx = CanvasRenderingContext2D;
const poly = (c: Ctx, pts: [number, number][]) => { c.beginPath(); pts.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py))); c.closePath(); };

function drawSquare(c: Ctx, style: LabelStyle, text: string, x: number, y: number) {
  const cx = x + 64, cy = y + 64;
  c.textAlign = 'center'; c.textBaseline = 'middle';
  if (SIGNS[style]) SIGNS[style](c, text);
  else if (style === 'ground' && text.startsWith('mark:')) { // Fahrbahnmarkierung: Fahrrad, Tempo 30, Schriftzug (SCHULE)
    const t = text.slice(5);
    c.fillStyle = c.strokeStyle = '#e6e4dc';
    if (t === 'bike') bicycle(c, cx, cy + 8, 1.25, 6);
    else if (t === '30') { c.lineWidth = 9; c.beginPath(); c.arc(cx, cy, 56, 0, Math.PI * 2); c.stroke(); c.font = `700 70px ${SIGN_FONT}`; c.fillText(t, cx, cy + 5); }
    else { c.save(); c.translate(cx, cy); c.scale(1, 2.6); c.font = `700 40px ${SIGN_FONT}`; c.fillText(t, 0, 2, 124); c.restore(); }
  }
  else if (style === 'ground' && text.startsWith('arrow:')) { // Richtungspfeil auf der Fahrspur (l/s/r, world/roadMarks.ts); Zelle wird auf 1,5 × 5 m gestreckt
    const t = text.slice(6);
    c.save(); c.beginPath(); c.rect(x, y, 128, 128); c.clip(); // schlank wie auf echten Straßen: Schaft 0,15 m, Spitze 2 m lang, Abzweig im Bogen
    c.fillStyle = '#cfccc2';
    const both = t.includes('l') && t.includes('r'), s = t.includes('s'), w = 6.5;
    c.fillRect(cx - w, y + (s ? 48 : 84), 2 * w, 80);
    if (s) { poly(c, [[cx - 21, y + 54], [cx, y + 2], [cx + 21, y + 54]]); c.fill(); }
    for (const [ch, k] of [['l', -1], ['r', 1]] as const) if (t.includes(ch)) {
      const o = s ? 16 : both ? 4 : 0;
      c.beginPath(); c.moveTo(cx - k * w, y + 90 + o); c.quadraticCurveTo(cx - k * w, y + 40 + o, cx + k * 30, y + 34 + o); c.lineTo(cx + k * 30, y + 46 + o); c.quadraticCurveTo(cx + k * w, y + 52 + o, cx + k * w, y + 96 + o); c.closePath(); c.fill();
      poly(c, [[cx + k * 28, y + 18 + o], [cx + k * 60, y + 40 + o], [cx + k * 28, y + 62 + o]]); c.fill();
    }
    c.globalCompositeOperation = 'destination-out'; // abgefahren: feine Lücken, in Fahrtrichtung gestreckt
    for (let i = 0, n = t.length * 7919 + 17; i < 420; i++) { n = (n * 1103515245 + 12345) & 0x7fffffff; const px = n % 128, py = (n >> 8) % 128; c.globalAlpha = 0.15 + 0.4 * ((n >> 16) % 100) / 100; c.fillRect(x + px, y + py, 1 + (n >> 5) % 2, 1); }
    c.restore();
  } else if (style === 'ground') { // flach auf den Boden gemalte Schrift (Landeplatz-H, reservierte Stellfläche)
    const big = text.length === 1;
    c.fillStyle = big ? '#2b3a4a' : '#e8c64a'; c.font = `800 ${big ? 112 : 34}px sans-serif`; c.fillText(text, cx, cy + (big ? 7 : 2), 122);
  } else if (style === 'track') { // Gleisschild: dunkelblaue Tafel, „Gleis“ klein, Nummer groß
    c.fillStyle = '#fbfbf4'; c.fillRect(x + 4, y + 4, 120, 120);
    c.fillStyle = '#14305c'; c.fillRect(x + 9, y + 9, 110, 110);
    c.fillStyle = '#fbfbf4'; c.font = '700 22px sans-serif'; c.fillText('GLEIS', cx, y + 32, 96);
    c.font = '800 76px sans-serif'; c.fillText(text, cx, cy + 14, 90);
  } else if (style === 'andreas') { // Andreaskreuz: zwei gekreuzte weiße Balken mit rotem Rand (Bahnübergang)
    c.save(); c.translate(cx, cy);
    for (const ang of [Math.PI / 4, -Math.PI / 4]) {
      c.rotate(ang); c.fillStyle = '#c4281c'; c.fillRect(-62, -15, 124, 30); c.fillStyle = '#fbfbf4'; c.fillRect(-58, -11, 116, 22); c.rotate(-ang);
    }
    c.fillStyle = '#fbfbf4'; c.fillRect(-9, -9, 18, 18); // Mitte ohne Rahmenlinien
    c.restore();
  }
}

function drawShop(c: Ctx, style: LabelStyle, text: string, x: number, y: number) {
  const W = 256, H = 64;
  c.textAlign = 'left'; c.textBaseline = 'middle';
  const label = (col: string, size = 30, tx = 84) => { c.fillStyle = col; c.font = `800 ${size}px sans-serif`; c.fillText(text.toUpperCase(), x + tx, y + H / 2 + 2, W - tx - 8); };
  if (style === 'shopfood') { // rot-gelb, Burger
    c.fillStyle = '#c8321f'; c.fillRect(x, y, W, H);
    c.fillStyle = '#f2c200'; c.fillRect(x, y, W, 6); c.fillRect(x, y + H - 6, W, 6);
    c.fillStyle = '#e0a458'; c.beginPath(); c.ellipse(x + 40, y + 22, 24, 13, 0, Math.PI, 0); c.fill(); // Brötchen oben
    c.fillStyle = '#4fa03a'; c.fillRect(x + 14, y + 24, 52, 5);
    c.fillStyle = '#5a2e1a'; c.fillRect(x + 16, y + 29, 48, 8);
    c.fillStyle = '#f2c200'; poly(c, [[x + 14, y + 37], [x + 66, y + 37], [x + 58, y + 43], [x + 22, y + 43]]); c.fill();
    c.fillStyle = '#e0a458'; c.beginPath(); c.ellipse(x + 40, y + 47, 24, 7, 0, 0, Math.PI); c.fill(); // Brötchen unten
    label('#fff7d6', 27);
  } else if (style === 'shopgun') { // anthrazit, rotes Fadenkreuz
    c.fillStyle = '#23262b'; c.fillRect(x, y, W, H);
    c.strokeStyle = '#d03a2a'; c.lineWidth = 4; c.strokeRect(x + 3, y + 3, W - 6, H - 6);
    c.strokeStyle = '#d03a2a'; c.lineWidth = 4; c.beginPath(); c.arc(x + 40, y + 32, 19, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.moveTo(x + 40, y + 6); c.lineTo(x + 40, y + 58); c.moveTo(x + 14, y + 32); c.lineTo(x + 66, y + 32); c.stroke();
    c.fillStyle = '#d03a2a'; c.beginPath(); c.arc(x + 40, y + 32, 4, 0, Math.PI * 2); c.fill();
    label('#f0e6d8', 25);
  } else if (style === 'shopgarage') { // blau mit Warnstreifen, Schraubenschlüssel
    c.fillStyle = '#1f5fbf'; c.fillRect(x, y, W, H);
    for (let k = -H; k < W; k += 22) { c.fillStyle = '#f2c200'; poly(c, [[x + k, y + H], [x + k + 11, y + H], [x + k + 23, y + H - 8], [x + k + 12, y + H - 8]]); c.fill(); poly(c, [[x + k, y], [x + k + 11, y], [x + k + 23, y + 8], [x + k + 12, y + 8]]); c.fill(); }
    c.save(); c.translate(x + 40, y + 32); c.rotate(-0.7);
    c.fillStyle = '#e8e8e4'; c.fillRect(-5, -22, 10, 44); c.beginPath(); c.arc(0, -24, 10, 0, Math.PI * 2); c.fill(); c.fillStyle = '#1f5fbf'; c.fillRect(-4, -36, 8, 12);
    c.beginPath(); c.arc(0, 24, 9, 0, Math.PI * 2); c.fillStyle = '#e8e8e4'; c.fill(); c.restore();
    label('#ffffff', 28);
  } else if (style === 'shopbarber') { // dunkelblau mit rot-weiß-blauen Schrägstreifen, Schere
    c.fillStyle = '#1b2a44'; c.fillRect(x, y, W, H);
    for (const top of [0, H - 8]) for (let k = -1; k < W / 12 + 1; k++) { c.fillStyle = ['#c8321f', '#f4f0e4', '#3a62b0', '#f4f0e4'][(k + 4) % 4]; poly(c, [[x + k * 12, y + top + 8], [x + k * 12 + 12, y + top + 8], [x + k * 12 + 20, y + top], [x + k * 12 + 8, y + top]]); c.fill(); }
    c.save(); c.translate(x + 42, y + 32); c.rotate(-0.5); c.lineCap = 'round';
    for (const s of [-1, 1]) {
      c.strokeStyle = '#f1ece0'; c.lineWidth = 5; c.beginPath(); c.moveTo(-6, -s * 3); c.lineTo(23, s * 8); c.stroke();
      c.strokeStyle = '#d9b45a'; c.lineWidth = 4; c.beginPath(); c.arc(-14, -s * 7, 6.5, 0, 7); c.stroke();
    }
    c.fillStyle = '#d9b45a'; c.beginPath(); c.arc(2, 0, 2.6, 0, 7); c.fill(); c.restore();
    label('#f4ead0', 30);
  } else { // shopdealer: türkis, Auto
    const g = c.createLinearGradient(x, y, x, y + H); g.addColorStop(0, '#22c2b5'); g.addColorStop(1, '#127c78');
    c.fillStyle = g; c.fillRect(x, y, W, H);
    c.strokeStyle = '#f4fffe'; c.lineWidth = 3; c.strokeRect(x + 3, y + 3, W - 6, H - 6);
    c.fillStyle = '#f4fffe'; poly(c, [[x + 10, y + 40], [x + 16, y + 28], [x + 34, y + 24], [x + 50, y + 24], [x + 62, y + 32], [x + 72, y + 34], [x + 74, y + 42]]); c.fill();
    c.fillStyle = '#127c78'; c.beginPath(); c.arc(x + 28, y + 44, 8, 0, Math.PI * 2); c.arc(x + 58, y + 44, 8, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#f4fffe'; c.beginPath(); c.arc(x + 28, y + 44, 4, 0, Math.PI * 2); c.arc(x + 58, y + 44, 4, 0, Math.PI * 2); c.fill();
    label('#ffffff', 30);
  }
}

/** Zeichnet ein Feld des Atlas. */
export function paint(c: Ctx, an: AtlasName, style: LabelStyle, text: string, x: number, y: number, CW: number, CH: number) {
  c.save();
  c.beginPath(); c.rect(x, y, CW, CH); c.clip();
  c.clearRect(x, y, CW, CH);
  if (an === 'sq') { c.translate(x, y); c.scale(CW / 128, CH / 128); drawSquare(c, style, text, 0, 0); }
  else if (an === 'tafel') { c.translate(x, y); c.scale(CW / 128, CH / 128); drawTafel(c, text); }
  else if (an === 'weiser') { c.translate(x, y); drawWeiser(c, text, CW, CH); }
  else if (an === 'guide') { c.translate(x, y); (style === 'motorway' ? drawMotorway : style === 'zeiger' ? drawZeiger : drawGuide)(c, text, CW, CH); }
  else if (an === 'shop') drawShop(c, style, text, x, y);
  else {
    c.textAlign = 'center'; c.textBaseline = 'middle';
    if (style === 'street') {
      plate(c, x, y, CW, CH, 5, '#f4f4ee'); plate(c, x + 2, y + 2, CW - 4, CH - 4, 4, '#123c7c');
      c.fillStyle = '#f4f4ee'; c.font = `600 23px ${SIGN_FONT}`;
    } else if (style === 'number') {
      c.fillStyle = '#f2f1ea'; c.fillRect(x, y, CW, CH);
      c.strokeStyle = '#b3261e'; c.lineWidth = 3; c.strokeRect(x + 2, y + 2, CW - 4, CH - 4);
      c.fillStyle = '#16181a'; c.font = '800 24px sans-serif';
    } else {
      const look = posterLook(text, hashStr(text));
      c.fillStyle = look.bg; c.fillRect(x, y, CW, CH);
      c.fillStyle = 'rgba(255,255,255,.18)';
      if (look.stripes) for (let k = 0; k < CW; k += 24) c.fillRect(x + k, y, 10, CH);
      c.fillStyle = look.fg; c.font = '800 21px sans-serif';
    }
    c.fillText(text, x + CW / 2, y + CH / 2 + 1, CW - 12);
  }
  c.restore();
}
