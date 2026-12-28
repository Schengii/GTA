/**
 * Nacharbeit an den fertigen Kacheln, für die man alle auf einmal sehen muss (Brücken und Gleise laufen über Kachelgrenzen):
 *  - Geländer der Brücken: Wo eine andere Brücke oder eine Straße seitlich anschließt, bleibt die Kante offen (Bits 16 und 32 des Decks). Überall sonst steht das
 *    Geländer, und es hält auf (`brueckenkoerper` in `buildParts.ts`).
 *  - Decks bekommen die Breite der Straße, die darauf liegt.
 *  - Pfeiler (`LineKind.pfeiler`): alle 22 m, aber nie auf einer Fahrbahn, einem Gleis oder einer Brücke darunter; dann rücken sie längs oder zur Mitte.
 *  - Zäune an Bahnstrecken auf eigenem Bahnkörper, unterbrochen an Straßen, Wegen, Bahnsteigen, Brücken, Häusern und wo schon ein Zaun oder eine Mauer steht.
 *  - Stützmauern am Rand des Bahnkörpers, wo das Gelände dahinter mindestens 1,3 m höher liegt: Das Höhenraster zeigt dort nur spitze Zacken.
 * Der Lauf nimmt zuerst weg, was er selbst gesetzt hat, und ändert nur Kacheln, in denen sich etwas ergibt: beliebig oft wiederholbar. Nach jedem Bau von
 * Kacheln, vor `orte.mjs` und `fern.mjs`:
 *   node --no-warnings scripts/bonn/bahnbruecken.mjs [pruefen]   (rund 20 s; `pruefen` zählt nur)
 */
import fs from 'node:fs';
import zlib from 'node:zlib';
import { GARTENLINIE, Ground, HN, LOW, LineKind, PFEILER_NULL, readTile, writeTile } from '../../src/bonn/format.ts';

const SIZE = 248, nur = process.argv[2] === 'pruefen', ordner = 'public/bonn/';
/** Name der hier gesetzten Bahnzäune: wie Gartenlinien ein fester Grundriss, am Anhang wiederzuerkennen. */
const BAHNZAUN = { a: 160, b: 3 };
/** Name der hier gesetzten Stützmauern. */
const STUETZ = 'gs';
const zahl = { kacheln: 0, breiter: 0, offen: 0, pfeiler: 0, versetzt: 0, ausgelassen: 0, zaun: 0, stuetz: 0 };
/** Weg- und Platzbeläge: Dort steht kein Zaun. */
const HART = new Set([...LOW, Ground.gehasphalt, Ground.platten, Ground.pflaster, Ground.kleinpflaster, Ground.bogen, Ground.bogenrot, Ground.klinker, Ground.rotplatten, Ground.grauplatten, Ground.naturstein, Ground.radpflaster, Ground.kies, Ground.hofgrau, Ground.hofrot, Ground.terrasse, Ground.wildpflaster, Ground.beton, Ground.becken, Ground.spielfeld, Ground.tartan]);

/** Raster über die ganze Stadt: Feldgröße 16 m. */
class Feld {
  constructor(g = 16) { this.g = g; this.m = new Map(); }
  add(x0, z0, x1, z1, v) { const g = this.g; for (let i = Math.floor(x0 / g); i <= Math.floor(x1 / g); i++) for (let j = Math.floor(z0 / g); j <= Math.floor(z1 / g); j++) { const k = i * 100003 + j, l = this.m.get(k); if (l) l.push(v); else this.m.set(k, [v]); } }
  at(x, z) { return this.m.get(Math.floor(x / this.g) * 100003 + Math.floor(z / this.g)) ?? []; }
  *nah(x, z, r) { const g = this.g, da = new Set(); for (let i = Math.floor((x - r) / g); i <= Math.floor((x + r) / g); i++) for (let j = Math.floor((z - r) / g); j <= Math.floor((z + r) / g); j++) for (const v of this.m.get(i * 100003 + j) ?? []) if (!da.has(v)) { da.add(v); yield v; } }
}
const drin = (rings, x, z) => { let on = false; for (const r of rings) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > z !== r[j + 1] > z && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) on = !on; return on; };
const lot = (s, x, z) => { const dx = s.bx - s.ax, dz = s.bz - s.az, k = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / (dx * dx + dz * dz || 1))); return { d: Math.hypot(s.ax + dx * k - x, s.az + dz * k - z), k }; };

const kacheln = new Map(), low = new Feld(), hart = new Feld(), haus = new Feld(), wasser = new Feld(), decks = new Feld(), gleise = new Feld(), zaeune = new Feld(), wege = new Feld(), steige = new Feld(), spuren = [], stuecke = [];
for (const f of fs.readdirSync(ordner).filter((n) => /^-?\d+_-?\d+\.bin$/.test(n))) {
  const [cx, cz] = f.slice(0, -4).split('_').map(Number), roh = zlib.gunzipSync(fs.readFileSync(ordner + f)), t = readTile(new Uint8Array(roh)), ox = cx * SIZE, oz = cz * SIZE, W = (r) => r.map((v, i) => v / 100 + (i % 2 ? oz : ox));
  t.lines = t.lines.filter((l) => l.kind !== LineKind.pfeiler && !(l.kind === LineKind.zaun && l.name === GARTENLINIE && l.a === BAHNZAUN.a && l.b === BAHNZAUN.b) && l.name !== STUETZ); kacheln.set(`${cx},${cz}`, { f, t, ox, oz, roh });
  const kasten = (feld, rings, v) => { let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; const r = rings[0]; for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); z0 = Math.min(z0, r[i + 1]); z1 = Math.max(z1, r[i + 1]); } feld.add(x0, z0, x1, z1, v); };
  const flaeche = (a, y) => { if (!HART.has(a.kind)) return; const q = { rings: a.rings.map(W), y }; if (LOW.has(a.kind)) kasten(low, q.rings, q); kasten(hart, q.rings, q); };
  for (const a of t.areas) flaeche(a); for (const c of t.cuts) { const q = { rings: [W(c.ring)], art: c.art }; if (c.art !== 2) for (const a of c.areas) flaeche(a); kasten(steige, q.rings, q); }
  for (const w of t.water) { const q = { rings: w.rings.map(W) }; kasten(wasser, q.rings, q); } for (const h of t.houses) for (const s of h.solids) if (s.ring.length > 5) { const q = { rings: [W(s.ring)] }; kasten(haus, q.rings, q); }
  const linie = (l, feld, v) => { const p = W(l.pts); for (let i = 2; i < p.length; i += 2) { const s = { ax: p[i - 2], az: p[i - 1], bx: p[i], bz: p[i + 1], ...v }; feld.add(Math.min(s.ax, s.bx), Math.min(s.az, s.bz), Math.max(s.ax, s.bx), Math.max(s.az, s.bz), s); } return p; };
  for (const l of t.lines) {
    if (l.kind === LineKind.gleis) { const p = linie(l, gleise, { art: l.a, eben: l.b === 1 }); if (l.b !== 1 && l.a !== 2) spuren.push({ p, art: l.a }); }
    else if (l.kind === LineKind.achse) linie(l, wege, { w: l.a / 200, achse: true }); else if (l.kind === LineKind.gasse || l.kind === LineKind.treppe) linie(l, wege, { w: 2 });
    else if (l.kind === LineKind.zaun || l.kind === LineKind.mauer || l.kind === LineKind.gelaender) linie(l, zaeune, { mauer: l.kind === LineKind.mauer });
  }
  for (const c of t.cuts) for (const l of c.lines) if (l.kind === LineKind.gleis && c.art === 1) linie(l, gleise, { art: l.a, eben: true });
}
const boden = (x, z) => { const cx = Math.floor(x / SIZE), cz = Math.floor(z / SIZE), k = kacheln.get(`${cx},${cz}`); if (!k) return null; const u = ((x - k.ox) / SIZE) * 64 + 1, v = ((z - k.oz) / SIZE) * 64 + 1, i = Math.min(HN - 2, Math.floor(u)), j = Math.min(HN - 2, Math.floor(v)), h = k.t.heights, a = u - i, b = v - j, q = j * HN + i; return ((h[q] * (1 - a) + h[q + 1] * a) * (1 - b) + (h[q + HN] * (1 - a) + h[q + HN + 1] * a) * b) / 100; };
const zelle = (x, z) => kacheln.get(`${Math.floor(x / SIZE)},${Math.floor(z / SIZE)}`);

// --- Decks so breit wie die Straße darauf: Die Rampe einer Brücke reicht oft in das nächste Straßenstück mit mehr Fahrstreifen hinein
for (const k of kacheln.values()) k.t.decks = k.t.decks.flatMap((d) => {
  if ((d.kind & 15) !== 0 || d.pts.length < 6) return [d]; const n = d.pts.length / 3, P = (i) => [d.pts[i * 3] / 100 + k.ox, d.pts[i * 3 + 2] / 100 + k.oz], breit = [];
  for (let i = 1; i < n; i++) { const a = P(i - 1), b = P(i), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2; let w = d.w, nah = 0.5; for (const s of wege.nah(x, z, 1)) { if (!s.achse) continue; const e = lot(s, x, z).d, m = Math.hypot(s.bx - s.ax, s.bz - s.az) || 1; if (e < nah && Math.abs((s.bx - s.ax) * (b[0] - a[0]) + (s.bz - s.az) * (b[1] - a[1])) / (m * l) > 0.97) { nah = e; w = Math.max(d.w, Math.round(s.w * 200)); } } breit.push(w - d.w >= 100 ? w : d.w); }
  if (breit.every((w) => w === d.w)) return [d]; zahl.breiter++; const out = []; for (let i = 0; i < breit.length;) { let j = i; while (j < breit.length && breit[j] === breit[i]) j++; out.push({ ...d, w: breit[i], pts: d.pts.slice(i * 3, (j + 1) * 3) }); i = j; } return out;
});

// --- Brücken: alle Abschnitte in der Welt
for (const k of kacheln.values()) for (const d of k.t.decks) {
  const p = []; for (let i = 0; i < d.pts.length; i += 3) p.push([d.pts[i] / 100 + k.ox, d.pts[i + 1] / 100, d.pts[i + 2] / 100 + k.oz]); const q = { k, d, p, w: d.w / 200, art: d.kind & 15, trag: !!(d.kind & 64) }; stuecke.push(q);
  for (let i = 1; i < p.length; i++) { const s = { ax: p[i - 1][0], az: p[i - 1][2], bx: p[i][0], bz: p[i][2], ya: p[i - 1][1], yb: p[i][1], q }; decks.add(Math.min(s.ax, s.bx) - q.w, Math.min(s.az, s.bz) - q.w, Math.max(s.ax, s.bx) + q.w, Math.max(s.az, s.bz) + q.w, s); }
}
/** Andere Brücke an dieser Stelle zwischen y0 und y1. */
const deckBei = (x, z, y0, y1, ohne, rand = 0) => decks.at(x, z).some((s) => { if (s.q === ohne) return false; const { d, k } = lot(s, x, z); if (d > s.q.w + rand) return false; const y = s.ya + (s.yb - s.ya) * k; return y > y0 && y < y1; });
const inArt = (feld, x, z) => feld.at(x, z).some((q) => drin(q.rings, x, z));

for (const k of kacheln.values()) {
  const neu = []; for (const d of k.t.decks) {
    const art = d.kind & 15; if (art === 6 || art === 7 || d.pts.length < 6) { neu.push(d); continue; } const q = stuecke.find((s) => s.d === d), w = q.w, fein = [];
    for (let i = 1; i < q.p.length; i++) { const a = q.p[i - 1], b = q.p[i], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 3)); for (let j = i === 1 ? 0 : 1; j <= n; j++) fein.push([0, 1, 2].map((m) => a[m] + ((b[m] - a[m]) * j) / n)); }
    const bits = []; for (let i = 1; i < fein.length; i++) {
      const a = fein[i - 1], b = fein[i], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, nx = -(b[2] - a[2]) / l, nz = (b[0] - a[0]) / l; let bit = d.kind & 48;
      for (const [m, s] of [[16, 1], [32, -1]]) if (!(bit & m)) {
        let offen = 0; for (const f of [0.15, 0.5, 0.85]) { const x = a[0] + (b[0] - a[0]) * f, y = a[1] + (b[1] - a[1]) * f, z = a[2] + (b[2] - a[2]) * f, X = x + nx * s * (w + 0.35), Z = z + nz * s * (w + 0.35), g = boden(X, Z); if (deckBei(X, Z, y - 0.7, y + 0.7, d === q.d ? q : null) || (g !== null && y - g < 0.45 && inArt(low, X + nx * s * 0.6, Z + nz * s * 0.6))) offen++; }
        if (offen > 1) { bit |= m; zahl.offen++; }
      }
      bits.push(bit);
    }
    // gleiche Abschnitte wieder zusammenfassen, Punkte der Karte behalten
    if (bits.every((b) => b === (d.kind & 48))) { neu.push(d); continue; }
    for (let i = 0; i < bits.length;) { let j = i; while (j < bits.length && bits[j] === bits[i]) j++; neu.push({ kind: (d.kind & ~48) | bits[i], w: d.w, pts: fein.slice(i, j + 1).flatMap((p) => [Math.round((p[0] - k.ox) * 100), Math.round(p[1] * 100), Math.round((p[2] - k.oz) * 100)]) }); i = j; }
  }
  k.t.decks = neu;
}

// --- Pfeiler: Stücke zu ganzen Brücken verketten, dann entlang der Achse setzen
const ende = (q, v) => { const p = v ? q.p[0] : q.p.at(-1); return `${q.art},${Math.round(q.w * 50)},${Math.round(p[0] * 5)},${Math.round(p[2] * 5)}`; }, traeger = stuecke.filter((q) => !q.trag && q.p.length > 1 && ![3, 6, 7].includes(q.art)), anfang = new Map(), mitVor = new Set();
for (const q of traeger) anfang.set(ende(q, true), q); for (const q of traeger) { const n = anfang.get(ende(q, false)); if (n && n !== q) mitVor.add(n); }
const fertig = new Set(), kette = (q) => { const l = []; while (q && !fertig.has(q)) { fertig.add(q); l.push(...(l.length ? q.p.slice(1) : q.p)); q = anfang.get(ende(q, false)); } return l; };
/** Steht ein Pfeiler hier jemandem im Weg? */
function besetzt(x, z, unten) {
  for (const [dx, dz] of [[0, 0], [1.1, 0], [-1.1, 0], [0, 1.1], [0, -1.1]]) if (inArt(low, x + dx, z + dz)) return true;
  for (const s of gleise.nah(x, z, 4)) if (lot(s, x, z).d < 2.7) return true;
  if (inArt(haus, x, z)) return true; return deckBei(x, z, -50, unten - 0.5, null, 0.9) || [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => steige.at(x + a, z + b).some((c) => drin(c.rings, x + a, z + b)));
}
const legen = (kind, a, b, p) => { const k = zelle(p[0], p[1]); if (!k) return false; k.t.lines.push({ kind, a, b, pts: p.map((v, i) => Math.round((v - (i % 2 ? k.oz : k.ox)) * 100)), name: kind === LineKind.zaun ? GARTENLINIE : '' }); return true; };
for (const q of [...traeger.filter((s) => !mitVor.has(s)), ...traeger]) {
  if (fertig.has(q)) continue; const p = kette(q), foot = q.art === 1 || q.art === 4, T = foot ? 0.45 : 1.1, w = q.w, m = []; let L = 0;
  for (let i = 1; i < p.length; i++) { const a = p[i - 1], b = p[i], l = Math.hypot(b[0] - a[0], b[2] - a[2]); if (l < 0.01) continue; for (let s = m.length ? 1 : 0; s <= Math.ceil(l); s++) { const f = Math.min(1, s / l); m.push({ s: L + l * f, x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, z: a[2] + (b[2] - a[2]) * f, dx: (b[0] - a[0]) / l, dz: (b[2] - a[2]) / l }); } L += l; }
  const stelle = (o) => { const unten = o.y - T, g = boden(o.x, o.z); if (g === null || unten - g < 2.2) return undefined; const nx = -o.dz, nz = o.dx; for (const quer of w > 3 ? [[-0.55, 0.55], [-0.35, 0.35], [-0.7, 0.2], [-0.2, 0.7], [0], [-0.5], [0.5]] : [[0]]) { const f = quer.map((v) => [o.x + nx * v * w, o.z + nz * v * w]); if (f.every(([x, z]) => !besetzt(x, z, unten))) return { f, unten }; } return null; };
  let letzter = -12; for (let ziel = 10; ziel < L; ) { let gefunden = null, hoch = false; for (let o = 0; o <= 12 && !gefunden; o++) for (const v of o ? [-o, o] : [0]) { const at = ziel + v; if (at < Math.max(3, letzter + 8) || at > L - 3) continue; const r = stelle(m.reduce((b, e) => (Math.abs(e.s - at) < Math.abs(b.s - at) ? e : b))); if (r !== undefined) hoch = true; if (r) { gefunden = { at, ...r, v }; break; } }
    if (gefunden) { if (legen(LineKind.pfeiler, Math.round((gefunden.unten + PFEILER_NULL) * 100), 0, gefunden.f.flat())) zahl.pfeiler++; if (gefunden.v) zahl.versetzt++; letzter = gefunden.at; ziel = gefunden.at + 22; } else { if (hoch) zahl.ausgelassen++; ziel += 22; } }
}

// --- Zäune neben den Gleisen
for (const { p, art } of spuren) for (const seite of [1, -1]) {
  const ab = art === 1 ? 3.6 : 2.9; let lauf = []; const schluss = () => { let l = 0; for (let i = 1; i < lauf.length; i++) l += Math.hypot(lauf[i][0] - lauf[i - 1][0], lauf[i][1] - lauf[i - 1][1]); if (l > 9) { // je Kachel ein Stück
      let st = [lauf[0]]; for (let i = 1; i < lauf.length; i++) { st.push(lauf[i]); if (zelle(...lauf[i]) !== zelle(...st[0]) || i === lauf.length - 1) { if (legen(LineKind.zaun, BAHNZAUN.a, BAHNZAUN.b, st.flat())) zahl.zaun += st.length - 1; st = [lauf[i]]; } } } lauf = []; };
  for (let i = 2; i < p.length; i += 2) {
    const ax = p[i - 2], az = p[i - 1], dx = p[i] - ax, dz = p[i + 1] - az, l = Math.hypot(dx, dz); if (l < 0.05) continue; const nx = (-dz / l) * seite, nz = (dx / l) * seite, n = Math.max(1, Math.round(l / 3));
    for (let j = i === 2 ? 0 : 1; j <= n; j++) {
      const X = ax + (dx * j) / n, Z = az + (dz * j) / n, x = X + nx * ab, z = Z + nz * ab, g = boden(x, z); let frei = g !== null && !inArt(hart, x, z) && !inArt(wasser, x, z) && !inArt(haus, x, z) && !inArt(haus, x + nx * 0.5, z + nz * 0.5) && !deckBei(x, z, g - 1.5, g + 3, null, 0.6);
      if (frei) for (const s of gleise.nah(x, z, 3)) if (lot(s, x, z).d < ab - 0.25) { frei = false; break; } if (frei) for (const s of wege.nah(x, z, 9)) if (lot(s, x, z).d < s.w + 1) { frei = false; break; }
      if (frei) for (const s of zaeune.nah(x, z, 3.2)) if (lot(s, x, z).d < 3) { frei = false; break; } if (frei) for (const c of steige.nah(x, z, 4)) if ([[0, 0], [2.5, 0], [-2.5, 0], [0, 2.5], [0, -2.5]].some(([a, b]) => drin(c.rings, x + a, z + b)) && c.art !== 2) { frei = false; break; }
      if (!frei) schluss(); else lauf.push([x, z]);
    }
  } schluss();
}

// --- Stützmauern: am Fuß entlang der Schottergrenze, so hoch wie das Gelände dahinter
for (const k of kacheln.values()) for (const a of k.t.areas) if (a.kind === Ground.schotter) for (const ring of a.rings) {
  const p = ring.map((v, i) => v / 100 + (i % 2 ? k.oz : k.ox)), rand = (v) => v < 2 || v > SIZE * 100 - 2, st = [];
  for (let i = 0; i < p.length; i += 2) {
    const j = (i + 2) % p.length, dx = p[j] - p[i], dz = p[j + 1] - p[i + 1], l = Math.hypot(dx, dz); if (l < 0.02) continue; const zu = (rand(ring[i]) && rand(ring[j]) && Math.abs(dx) < 0.03) || (rand(ring[i + 1]) && rand(ring[j + 1]) && Math.abs(dz) < 0.03), n = Math.max(1, Math.round(l / 2));
    const m = [p[i] + dx / 2 - (dz / l) * 0.05, p[i + 1] + dz / 2 + (dx / l) * 0.05], innen = drin(a.rings.map((q) => q.map((v, o) => v / 100 + (o % 2 ? k.oz : k.ox))), ...m) ? 1 : -1, nx = (-dz / l) * innen, nz = (dx / l) * innen;
    for (let q = 0; q < n; q++) {
      const ax = p[i] + (dx * q) / n, az = p[i + 1] + (dz * q) / n, bx = p[i] + (dx * (q + 1)) / n, bz = p[i + 1] + (dz * (q + 1)) / n, x = (ax + bx) / 2, z = (az + bz) / 2, fuss = Math.min(boden(ax, az) ?? 1e9, boden(bx, bz) ?? 1e9, boden(x - nx * 0.4, z - nz * 0.4) ?? 1e9); let oben = -1e9; for (const t of [1.5, 2.7, 3.9, 5]) oben = Math.max(oben, boden(x + nx * t, z + nz * t) ?? -1e9);
      let h = !zu && oben - fuss > 1.3 && oben - fuss < 9 ? oben - fuss + 0.15 : 0;
      if (h && (inArt(haus, x, z) || inArt(haus, x + nx, z + nz) || inArt(wasser, x, z) || inArt(low, x + nx * 1.5, z + nz * 1.5) || deckBei(x, z, fuss + 0.5, oben + 8, null, 1) || steige.at(x, z).some((c) => drin(c.rings, x, z) || drin(c.rings, x + nx * 2, z + nz * 2)))) h = 0;
      if (h) for (const g of gleise.nah(x, z, 3)) if (lot(g, x, z).d < 2) { h = 0; break; }
      if (h) for (const g of zaeune.nah(x, z, 2)) if (g.mauer && lot(g, x, z).d < 1.6) { h = 0; break; }
      st.push({ a: [ax, az], b: [bx, bz], h });
    }
  }
  for (let i = 0; i < st.length;) {
    if (!st[i].h) { i++; continue; } let j = i; while (j < st.length && st[j].h && (j === i || Math.hypot(st[j].a[0] - st[j - 1].b[0], st[j].a[1] - st[j - 1].b[1]) < 0.05)) j++;
    const lauf = st.slice(i, j), hoch = lauf.map((_, q) => Math.max(...lauf.slice(Math.max(0, q - 2), q + 3).map((v) => v.h))); i = j; if (lauf.reduce((v, q) => v + Math.hypot(q.b[0] - q.a[0], q.b[1] - q.a[1]), 0) < 6) continue;
    for (let q = 0; q < lauf.length;) { let e = q; while (e < lauf.length && Math.abs(hoch[e] - hoch[q]) < 0.35) e++; const h = Math.max(...hoch.slice(q, e)); k.t.lines.push({ kind: LineKind.mauer, a: Math.round(h * 100), b: 3, pts: [lauf[q].a, ...lauf.slice(q, e).map((v) => v.b)].flatMap(([x, z]) => [Math.round((x - k.ox) * 100), Math.round((z - k.oz) * 100)]), name: STUETZ }); zahl.stuetz += e - q; q = e; }
  }
}

for (const k of kacheln.values()) { const b = Buffer.from(writeTile(k.t)); if (b.equals(k.roh)) continue; zahl.kacheln++; if (nur) continue; const z = zlib.gzipSync(b, { level: 9 }); z.fill(0, 4, 8); fs.writeFileSync(ordner + k.f, z); }
console.log(`${nur ? 'Prüfung: ' : ''}${JSON.stringify(zahl)} (offen = Deckabschnitte zu 3 m ohne Geländer, zaun = Stücke zu 3 m, stuetz = Mauerstücke zu 2 m)`);
