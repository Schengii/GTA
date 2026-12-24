/**
 * Verkehrszeichen (an die StVO angelehnt) und Absperrtafeln für den quadratischen Schilderatlas (`labels.ts`).
 * Jede Funktion zeichnet in ein Feld von 128 × 128 Einheiten ab (0, 0); Tafeln mit anderem Seitenverhältnis
 * (Einbahnstraße, Bake, Schranke) füllen das Feld ganz aus und werden über die Maße des Schilds gestreckt.
 */
type Ctx = CanvasRenderingContext2D;
export const SIGN_RED = '#b8201a', SIGN_BLUE = '#0f4c9c', SIGN_YELLOW = '#f5bd0a', SIGN_WHITE = '#f7f7f1', SIGN_BLACK = '#131517';
/** Schrift der Verkehrszeichen: DIN-artig, wo vorhanden. */
export const SIGN_FONT = 'Bahnschrift, "DIN Alternate", "Roboto Condensed", "Arial Narrow", Arial, sans-serif';

const poly = (c: Ctx, pts: readonly (readonly [number, number])[]) => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); };
const disc = (c: Ctx, r: number, col: string) => { c.beginPath(); c.arc(64, 64, r, 0, Math.PI * 2); c.fillStyle = col; c.fill(); };
/** Vieleck mit runden Ecken (Fläche und gleichfarbiger, rund verbundener Rand). */
function rounded(c: Ctx, pts: readonly (readonly [number, number])[], round: number, col: string) {
  c.lineJoin = 'round'; c.lineWidth = round * 2; c.fillStyle = c.strokeStyle = col; poly(c, pts); c.fill(); c.stroke();
}
/** Rechteck mit runden Ecken. */
export function plate(c: Ctx, x: number, y: number, w: number, h: number, r: number, col: string) { c.beginPath(); c.roundRect(x, y, w, h, r); c.fillStyle = col; c.fill(); }
/** Blaue Tafel mit weißer Lichtkante. */
const blueBoard = (c: Ctx, rx = 9, ry = 9) => { c.beginPath(); c.roundRect(1, 1, 126, 126, [{ x: rx, y: ry }]); c.fillStyle = SIGN_WHITE; c.fill(); c.beginPath(); c.roundRect(1 + rx * 0.5, 1 + ry * 0.5, 126 - rx, 126 - ry, [{ x: rx * 0.7, y: ry * 0.7 }]); c.fillStyle = SIGN_BLUE; c.fill(); };
/** Blaue Scheibe mit weißer Lichtkante. */
const blueDisc = (c: Ctx) => { disc(c, 63, SIGN_WHITE); disc(c, 59, SIGN_BLUE); };

/** Gefahrzeichen: Dreieck mit runden Ecken, weißer Lichtkante, rotem Rand. */
export function triangle(c: Ctx, inner: (c: Ctx) => void) {
  rounded(c, [[64, 14], [118, 108], [10, 108]], 9, SIGN_WHITE);
  rounded(c, [[64, 15], [117, 107], [11, 107]], 7, SIGN_RED);
  rounded(c, [[64, 37], [98, 96], [30, 96]], 3, SIGN_WHITE);
  c.fillStyle = c.strokeStyle = SIGN_BLACK; c.lineCap = 'round'; c.lineJoin = 'round';
  inner(c);
}
const exclamation = (c: Ctx) => { poly(c, [[59, 49], [69, 49], [66.5, 78], [61.5, 78]]); c.fill(); c.beginPath(); c.arc(64, 87, 5, 0, Math.PI * 2); c.fill(); };

/** Blaue Scheibe mit rotem Rand (Haltverbote). */
const blueRed = (c: Ctx) => { disc(c, 63, SIGN_WHITE); disc(c, 61, SIGN_RED); disc(c, 48, SIGN_BLUE); };

/** Gehende Figur, Füße bei (x, y), Höhe h. */
function walker(c: Ctx, x: number, y: number, h: number, dir: 1 | -1 = 1) {
  c.save(); c.translate(x, y); c.scale((dir * h) / 50, h / 50); c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath(); c.arc(1, -45, 5, 0, Math.PI * 2); c.fill();
  c.lineWidth = 9; c.beginPath(); c.moveTo(0, -34); c.lineTo(-1, -21); c.stroke();
  c.lineWidth = 5.5; c.beginPath(); c.moveTo(0, -21); c.lineTo(7, -11); c.lineTo(8, -2); c.moveTo(-2, -21); c.lineTo(-5, -10); c.lineTo(-13, -2); c.stroke();
  c.lineWidth = 4; c.beginPath(); c.moveTo(2, -35); c.lineTo(11, -25); c.moveTo(-2, -35); c.lineTo(-10, -24); c.stroke();
  c.restore();
}

/** Fahrrad (Seitenansicht) um (x, y), Radstand rund 46 Einheiten mal `s`. */
export function bicycle(c: Ctx, x: number, y: number, s: number, w = 5) {
  c.save(); c.translate(x, y); c.scale(s, s); c.lineWidth = w; c.lineCap = 'round'; c.lineJoin = 'round';
  for (const k of [-24, 24]) { c.beginPath(); c.arc(k, 10, 15, 0, Math.PI * 2); c.stroke(); }
  c.beginPath(); c.moveTo(-24, 10); c.lineTo(-13, -14); c.lineTo(14, -14); c.lineTo(-2, 10); c.closePath(); c.moveTo(-2, 10); c.lineTo(-15, -21); c.moveTo(-22, -21); c.lineTo(-9, -21); c.moveTo(24, 10); c.lineTo(13, -23); c.lineTo(23, -25); c.stroke();
  c.restore();
}

/** Pfeil vom Fuß (64, 108) nach oben, links und rechts (Vorgeschriebene Fahrtrichtung). */
function turnArrow(c: Ctx, text: string) {
  c.fillStyle = c.strokeStyle = SIGN_WHITE; c.lineWidth = 13; c.lineCap = 'butt'; c.lineJoin = 'miter';
  const side = /[lr]/.test(text), stem = text.includes('s') ? 44 : side ? 52 : 44;
  c.beginPath(); c.moveTo(64, 106); c.lineTo(64, stem); c.stroke();
  if (text.includes('s')) { poly(c, [[42, 48], [64, 18], [86, 48]]); c.fill(); }
  const bar = text.includes('s') ? 76 : 52;
  for (const [ch, k] of [['l', -1], ['r', 1]] as const) if (text.includes(ch)) {
    c.beginPath(); c.moveTo(64 - k * 6.5, bar); c.lineTo(64 + k * 26, bar); c.stroke();
    poly(c, [[64 + k * 22, bar - 21], [64 + k * 50, bar], [64 + k * 22, bar + 21]]); c.fill();
  }
}

/** Alle Zeichen nach Stil; `text` trägt Zahl, Richtung (l/r/s) oder Aufschrift. */
export const SIGNS: Record<string, (c: Ctx, text: string) => void> = {
  speed(c, text) { disc(c, 63, SIGN_WHITE); disc(c, 61, SIGN_RED); disc(c, 46, SIGN_WHITE); c.fillStyle = SIGN_BLACK; c.font = `700 ${text.length > 2 ? 46 : 64}px ${SIGN_FONT}`; c.fillText(text, 64, 67, 80); },
  closed(c) { disc(c, 63, SIGN_WHITE); disc(c, 60, SIGN_RED); plate(c, 20, 54, 88, 20, 2, SIGN_WHITE); },
  nocars(c) { disc(c, 63, SIGN_WHITE); disc(c, 61, SIGN_RED); disc(c, 45, SIGN_WHITE); }, // Verbot für Fahrzeuge aller Art
  nostop(c) { blueRed(c); c.lineWidth = 11; c.strokeStyle = SIGN_RED; c.beginPath(); c.moveTo(30, 30); c.lineTo(98, 98); c.moveTo(98, 30); c.lineTo(30, 98); c.stroke(); }, // absolutes Haltverbot
  noparking(c) { blueRed(c); c.lineWidth = 11; c.strokeStyle = SIGN_RED; c.beginPath(); c.moveTo(30, 30); c.lineTo(98, 98); c.stroke(); }, // eingeschränktes Haltverbot
  children(c) { triangle(c, () => { walker(c, 53, 94, 40); walker(c, 76, 94, 31); }); }, // Achtung Kinder
  yield(c) { rounded(c, [[10, 18], [118, 18], [64, 112]], 9, SIGN_WHITE); rounded(c, [[11, 19], [117, 19], [64, 111]], 7, SIGN_RED); rounded(c, [[32, 32], [96, 32], [64, 88]], 3, SIGN_WHITE); },
  priority(c) { const d = (r: number, round: number, col: string) => rounded(c, [[64, 64 - r], [64 + r, 64], [64, 64 + r], [64 - r, 64]], round, col); d(55, 6, SIGN_BLACK); d(55, 4, SIGN_WHITE); d(39, 4, SIGN_BLACK); d(39, 2, SIGN_YELLOW); },
  rightfirst(c) { triangle(c, () => { c.lineWidth = 9; c.lineCap = 'butt'; c.beginPath(); c.moveTo(51, 56); c.lineTo(78, 92); c.moveTo(77, 56); c.lineTo(50, 92); c.stroke(); }); }, // Kreuzung mit Vorfahrt von rechts
  roundabout(c) {
    blueDisc(c); c.strokeStyle = c.fillStyle = SIGN_WHITE; c.lineWidth = 10; c.lineCap = 'butt';
    for (let k = 0; k < 3; k++) { // gegen den Uhrzeigersinn wie bei Rechtsverkehr
      const a0 = -Math.PI / 2 - k * (Math.PI * 2 / 3), a1 = a0 - 1.45, co = Math.cos(a1), si = Math.sin(a1), hx = 64 + co * 33, hy = 64 + si * 33, tx = si, ty = -co;
      c.beginPath(); c.arc(64, 64, 33, a0, a1, true); c.stroke();
      poly(c, [[hx + tx * 18, hy + ty * 18], [hx + co * 14, hy + si * 14], [hx - co * 14, hy - si * 14]]); c.fill();
    }
  },
  crossing(c) {
    blueBoard(c); rounded(c, [[64, 22], [109, 101], [19, 101]], 3, SIGN_WHITE);
    c.fillStyle = c.strokeStyle = SIGN_BLACK; for (let k = 0; k < 5; k++) { const x = 34 + k * 13; poly(c, [[x, 92], [x + 7, 92], [x + 5, 100], [x - 4, 100]]); c.fill(); }
    walker(c, 64, 92, 46, -1);
  },
  parking(c) { blueBoard(c); c.fillStyle = SIGN_WHITE; c.font = `700 104px ${SIGN_FONT}`; c.fillText('P', 64, 70); },
  turn(c, text) { blueDisc(c); turnArrow(c, text); },
  keepright(c) { blueDisc(c); c.save(); c.translate(64, 64); c.rotate(Math.PI * 0.75); c.translate(-64, -64); c.fillStyle = SIGN_WHITE; c.fillRect(57, 46, 14, 64); poly(c, [[40, 52], [64, 18], [88, 52]]); c.fill(); c.restore(); }, // rechts vorbei
  oneway(c, text) { // Tafel 3 : 1, Pfeil mit Schrift
    blueBoard(c, 4, 11); c.save(); if (text === 'r') { c.translate(128, 0); c.scale(-1, 1); }
    poly(c, [[7, 64], [25, 20], [25, 38], [120, 38], [120, 90], [25, 90], [25, 108]]); c.fillStyle = SIGN_WHITE; c.fill(); c.restore();
    c.save(); c.translate(text === 'r' ? 58 : 70, 66); c.scale(1, 3); c.fillStyle = SIGN_BLACK; c.font = `700 14px ${SIGN_FONT}`; c.fillText('Einbahnstraße', 0, 0, 84); c.restore();
  },
  dead(c) { blueBoard(c); c.fillStyle = SIGN_WHITE; c.fillRect(55, 46, 18, 66); c.fillStyle = SIGN_WHITE; c.fillRect(27, 20, 74, 26); c.fillStyle = SIGN_RED; c.fillRect(30, 23, 68, 20); }, // Sackgasse
  zone(c, text) { // Tempo-30-Zone
    plate(c, 1, 1, 126, 126, 9, SIGN_BLACK); plate(c, 3, 3, 122, 122, 8, SIGN_WHITE);
    c.save(); c.translate(64, 49); c.scale(0.68, 0.68); c.translate(-64, -64); SIGNS.speed(c, text); c.restore();
    c.fillStyle = SIGN_BLACK; c.font = `700 30px ${SIGN_FONT}`; c.fillText('ZONE', 64, 109);
  },
  living(c) { // verkehrsberuhigter Bereich (Tafel 3 : 2)
    blueBoard(c, 7, 10); c.fillStyle = c.strokeStyle = SIGN_WHITE;
    poly(c, [[74, 108], [74, 50], [70, 50], [92, 22], [116, 50], [112, 50], [112, 108]]); c.fill(); c.fillStyle = SIGN_BLUE; c.fillRect(81, 78, 11, 30); c.fillRect(97, 60, 9, 13);
    c.fillStyle = SIGN_WHITE; walker(c, 30, 88, 66); walker(c, 54, 92, 42, -1);
    c.beginPath(); c.ellipse(64, 101, 3.4, 5, 0, 0, Math.PI * 2); c.fill(); c.beginPath(); c.roundRect(14, 97, 30, 8, 3); c.fill(); c.beginPath(); c.ellipse(20, 107, 3.5, 5, 0, 0, Math.PI * 2); c.ellipse(38, 107, 3.5, 5, 0, 0, Math.PI * 2); c.fill();
  },
  police(c) { // Haltzeichen der Polizei: Stoppschild mit blauem Zusatzstreifen
    const oct = (r: number, col: string) => { poly(c, Array.from({ length: 8 }, (_, k) => [64 + Math.cos(Math.PI / 8 + (k * Math.PI) / 4) * r, 64 + Math.sin(Math.PI / 8 + (k * Math.PI) / 4) * r] as const)); c.fillStyle = col; c.fill(); };
    oct(66, SIGN_WHITE); oct(61, SIGN_RED);
    c.fillStyle = SIGN_WHITE; c.font = `700 47px ${SIGN_FONT}`; c.fillText('STOP', 64, 55, 100);
    c.fillStyle = SIGN_BLUE; c.fillRect(18, 79, 92, 22); c.fillStyle = SIGN_WHITE; c.font = `700 20px ${SIGN_FONT}`; c.fillText('POLIZEI', 64, 91, 84);
  },
  detour(c, text) { // Umleitungswegweiser: gelbe Tafel, deren Spitze in die Richtung zeigt
    const shape = text === 's' ? [[14, 44], [64, 10], [114, 44], [114, 118], [14, 118]] as const : [[10, 22], [88, 22], [118, 64], [88, 106], [10, 106]] as const;
    c.save(); if (text === 'l') { c.translate(128, 0); c.scale(-1, 1); }
    rounded(c, shape, 5, SIGN_BLACK); rounded(c, shape, 2, SIGN_YELLOW); c.restore();
    const x = text === 'l' ? 70 : text === 'r' ? 58 : 64;
    c.fillStyle = SIGN_BLACK; c.font = `700 25px ${SIGN_FONT}`; c.fillText('Umleitung', x, text === 's' ? 103 : 44, 92);
    c.save(); c.translate(x, text === 's' ? 60 : 80); c.rotate(text === 'l' ? Math.PI : text === 's' ? -Math.PI / 2 : 0);
    c.fillRect(-34, -6, 46, 12); poly(c, [[8, -18], [36, 0], [8, 18]]); c.fill(); c.restore();
  },
  accident(c) { // Gefahrstelle mit Zusatzzeichen „Unfall“
    c.save(); c.translate(18, -4); c.scale(0.72, 0.72); triangle(c, exclamation); c.restore();
    plate(c, 14, 88, 100, 38, 5, SIGN_BLACK); plate(c, 16.5, 90.5, 95, 33, 3.5, SIGN_WHITE);
    c.fillStyle = SIGN_BLACK; c.font = `700 28px ${SIGN_FONT}`; c.fillText('Unfall', 64, 108, 88);
  },
  warn(c) { triangle(c, exclamation); },
  narrow(c) { triangle(c, () => { c.lineWidth = 5; c.beginPath(); c.moveTo(53, 92); c.lineTo(53, 52); c.moveTo(75, 92); c.lineTo(75, 80); c.lineTo(67, 72); c.lineTo(67, 54); c.stroke(); }); }, // einseitig verengte Fahrbahn
  work(c) {
    triangle(c, () => {
      c.beginPath(); c.arc(57, 54, 5, 0, Math.PI * 2); c.fill();
      c.lineWidth = 7; c.beginPath(); c.moveTo(56, 63); c.lineTo(52, 75); c.stroke(); // Rumpf gebeugt
      c.lineWidth = 4.5; c.beginPath(); c.moveTo(52, 76); c.lineTo(58, 84); c.lineTo(56, 93); c.moveTo(51, 76); c.lineTo(46, 84); c.lineTo(40, 93); c.stroke();
      c.lineWidth = 3.5; c.beginPath(); c.moveTo(57, 63); c.lineTo(66, 72); c.stroke();
      c.lineWidth = 2.6; c.beginPath(); c.moveTo(57, 68); c.lineTo(77, 84); c.stroke(); // Stiel
      poly(c, [[70, 94], [94, 94], [86, 82], [78, 83]]); c.fill(); // Erdhaufen
    });
  },
  plate(c, text) { // Zusatzzeichen (Tafel 3 : 1)
    c.beginPath(); c.roundRect(1, 2, 126, 124, [{ x: 5, y: 15 }]); c.fillStyle = SIGN_BLACK; c.fill(); c.beginPath(); c.roundRect(3, 8, 122, 112, [{ x: 4, y: 11 }]); c.fillStyle = SIGN_WHITE; c.fill();
    c.save(); c.translate(64, 68); c.scale(1, 3); c.fillStyle = SIGN_BLACK; c.font = `700 19px ${SIGN_FONT}`; c.fillText(text, 0, 0, 112); c.restore();
  },
  barrier(c) { // Absperrschranke: rot-weiße Felder, dunkle Unterkante
    for (let k = 0; k < 10; k++) { c.fillStyle = k % 2 ? SIGN_WHITE : SIGN_RED; c.fillRect(k * 12.8, 0, 13, 128); }
    c.fillStyle = 'rgba(0,0,0,.22)'; c.fillRect(0, 119, 128, 9); c.fillStyle = 'rgba(255,255,255,.25)'; c.fillRect(0, 0, 128, 7);
  },
  bake(c, text) { // Leitbake (Tafel 1 : 4): Streifen fallen zur Seite, auf der man vorbeifährt (l/r)
    c.fillStyle = SIGN_WHITE; c.fillRect(0, 0, 128, 128);
    c.save(); if (text === 'l') { c.translate(128, 0); c.scale(-1, 1); }
    c.fillStyle = SIGN_RED; for (let y = -64; y < 160; y += 42.7) { poly(c, [[0, y], [128, y + 32], [128, y + 53], [0, y + 21]]); c.fill(); }
    c.restore();
  },
};

/** Zielangaben der Wegweiser: Farbe und Zeichen des Symbols, `far` = Ziel außerhalb der Innenstadt (gelbe Zeile). */
const GUIDE: Record<string, { bg: string; fg: string; glyph: string; far?: boolean }> = {
  Zentrum: { bg: SIGN_WHITE, fg: SIGN_BLACK, glyph: '◎' }, Hauptbahnhof: { bg: SIGN_RED, fg: SIGN_WHITE, glyph: 'Hbf' }, Busbahnhof: { bg: '#1b7a3c', fg: SIGN_YELLOW, glyph: 'H' },
  Krankenhaus: { bg: SIGN_WHITE, fg: SIGN_RED, glyph: '✚' }, Polizei: { bg: '#1c5a36', fg: SIGN_WHITE, glyph: '★' },
  Flughafen: { bg: SIGN_BLUE, fg: SIGN_WHITE, glyph: '✈', far: true }, Flugplatz: { bg: SIGN_BLUE, fg: SIGN_WHITE, glyph: '✈', far: true }, Strand: { bg: SIGN_BLUE, fg: SIGN_WHITE, glyph: '≈', far: true },
};
/** Zeile eines Wegweisers (`text` = Richtung l/s/r, Doppelpunkt, Ziel) in ein Feld W × H ab (0, 0). */
export function drawGuide(c: Ctx, text: string, W: number, H: number) {
  const [dir, name] = text.split(':'), g = GUIDE[name] ?? GUIDE.Zentrum, right = dir === 'r', m = H / 2;
  c.fillStyle = SIGN_BLACK; c.fillRect(0, 0, W, H); c.fillStyle = g.far ? SIGN_YELLOW : SIGN_WHITE; c.fillRect(3, 2, W - 6, H - 4);
  c.save(); c.translate(right ? W - 44 : 44, m); c.rotate(dir === 'l' ? Math.PI : dir === 's' ? -Math.PI / 2 : 0); // Pfeil außen auf der Seite der Richtung
  c.fillStyle = SIGN_BLACK; c.fillRect(-27, -5.5, 34, 11); poly(c, [[2, -20], [29, 0], [2, 20]]); c.fill(); c.restore();
  const ix = right ? 16 : 88;
  plate(c, ix, 12, 58, H - 24, 7, SIGN_BLACK); plate(c, ix + 2, 14, 54, H - 28, 5, g.bg);
  c.fillStyle = g.fg; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 ${g.glyph.length > 1 ? 27 : 42}px ${SIGN_FONT}, "Segoe UI Symbol"`; c.fillText(g.glyph, ix + 29, m + 3, 50);
  c.fillStyle = SIGN_BLACK; c.textAlign = 'left'; c.font = `700 48px ${SIGN_FONT}`; c.fillText(name, ix + 74, m + 4, W - 88 - 74 - 14);
}
/**
 * Zeile einer Autobahntafel (blau, weiße Schrift): „Zeichen:Pfeil:Text“. Zeichen `A1` steht im weiß umrandeten Feld, eine Zahl ist
 * die Nummer der Ausfahrt; Pfeil `s` geradeaus, `r` nach rechts oben.
 */
export function drawMotorway(c: Ctx, text: string, W: number, H: number) {
  const [mark, dir, name] = text.split(':'), m = H / 2;
  c.fillStyle = SIGN_BLUE; c.fillRect(0, 0, W, H);
  c.textBaseline = 'middle'; c.textAlign = 'center'; c.font = `700 ${mark.length > 2 ? 32 : 40}px ${SIGN_FONT}`;
  plate(c, 12, 11, 76, H - 22, 9, SIGN_WHITE);
  if (mark.startsWith('A')) { plate(c, 16, 15, 68, H - 30, 6, SIGN_BLUE); c.fillStyle = SIGN_WHITE; } else c.fillStyle = SIGN_BLUE;
  c.fillText(mark, 50, m + 3, 60);
  c.fillStyle = SIGN_WHITE; c.textAlign = 'left'; c.font = `700 50px ${SIGN_FONT}`; c.fillText(name, 108, m + 4, W - 108 - 92);
  c.save(); c.translate(W - 44, m); c.rotate(dir === 'r' ? Math.PI / 4 : 0);
  c.fillRect(-5.5, -6, 11, 34); poly(c, [[-21, -1], [0, -30], [21, -1]]); c.fill(); c.restore();
}
