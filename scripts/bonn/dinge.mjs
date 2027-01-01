/** Einzelne Dinge und Linien einer Kachel: Bäume, Laternen, Möbel, Markierungen, Zäune, Gleise, Brücken. */
import { Ground, LOW, LineKind as L, ThingKind as T } from '../../src/bonn/format.ts';
import { blick, malForm, malNummer, malRadius } from './denkmale.mjs';
import { JUNGE_BAEUME, MODELLMAUERN, PLATZMOEBEL, baumDazu, baumFalsch, leuchten, moebliert } from './korrektur.mjs';
import * as F from './flaechen.mjs';
import { BIT } from './raster.mjs';
import { BRUECKENLICHT, getragen } from './bruecken.mjs';
import { SIZE } from './boden.mjs';
import { spurfrei } from './spurfrei.mjs';
import { leuchtenform } from './leuchtenwahl.mjs';
import { LEUCHTEN } from '../../src/bonn/leuchten.ts';
import { GARTENDINGE } from '../../src/bonn/gartendinge.ts';
import { RANK, isBridge, isRail, isTunnel, isZahn, pathWidth } from './strassen.mjs';

const num = (s) => { const v = parseFloat(String(s ?? '').replace(',', '.')); return v === v ? v : 0; };
/** Fester Zufall aus der Lage. */
export const zufall = (x, z, k = 0) => { const h = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return h - Math.floor(h); };
/** Drehung (0–255) so, dass die Vorderseite (+z bei 0) nach (dx, dz) zeigt. */
export const turn = (dx, dz) => Math.round((Math.atan2(dx, dz) / (2 * Math.PI)) * 256) & 255;
/** Richtung zur nächsten Fahrbahn (oder zum nächsten Weg), null ab `max` m. */
export function towardRoad(R, x, z, max = 9, bit = BIT.fahrbahn) {
  let best = null, bd = max;
  for (let i = 0; i < 24; i++) { const a = (i * Math.PI) / 12, dx = Math.sin(a), dz = Math.cos(a), t = R.ray(x, z, dx, dz, max, (b) => b & bit); if (t < bd) { bd = t; best = [dx, dz, t]; } }
  return best;
}
/** Punkt und Richtung auf einer Linie nach `s` Metern. */
export function along(p, s) {
  for (let i = 1; i < p.length; i++) { const dx = p[i][0] - p[i - 1][0], dz = p[i][1] - p[i - 1][1], l = Math.hypot(dx, dz); if (s <= l || i === p.length - 1) return [p[i - 1][0] + (dx / (l || 1)) * s, p[i - 1][1] + (dz / (l || 1)) * s, dx / (l || 1), dz / (l || 1)]; s -= l; }
  return [p[0][0], p[0][1], 1, 0];
}
/** Abstand eines Punkts von einer Strecke. */
const abstand = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz); };
export const length = (p) => { let s = 0; for (let i = 1; i < p.length; i++) s += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return s; };
/** Linie seitlich versetzen (d > 0 = rechts der Laufrichtung). */
export function shift(p, d) {
  if (!d) return p;
  return p.map((q, i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; return [q[0] - (dz / l) * d, q[1] + (dx / l) * d]; });
}
/** Stück einer Linie von s0 bis s1. */
export function part(p, s0, s1) {
  const a = along(p, s0), out = [[a[0], a[1]]]; let s = 0;
  for (let i = 1; i < p.length; i++) { s += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); if (s > s0 + 0.01 && s < s1 - 0.01) out.push(p[i]); }
  const b = along(p, s1); out.push([b[0], b[1]]); return out;
}

/** Laubbaum: Höhe in dm aus der Karte, sonst nach Gattung geschätzt. */
function tree(t, x, z, krone) {
  const needle = t.leaf_type === 'needleleaved' || /Picea|Pinus|Abies|Taxus|Larix|Thuja|Cedrus/.test(t.genus ?? t.species ?? ''), h = krone || num(t.height) || (num(t.circumference) ? Math.min(24, 5 + num(t.circumference) * 7) : 0) || 7 + zufall(x, z) * 8;
  return { kind: needle ? T.nadelbaum : T.laubbaum, n: Math.round(h * 10) };
}
/** Halbmesser (m) der Dinge, die nicht auf der Fahrbahn stehen dürfen. */
const NEBEN = { [T.laterne]: 0.4, [T.laubbaum]: 0.6, [T.nadelbaum]: 0.6, [T.papierkorb]: 0.4, [T.hydrant]: 0.4, [T.bank]: 0.8, [T.haltestelle]: 0.35, [T.briefkasten]: 0.5, [T.litfass]: 1, [T.schaltkasten]: 0.7, [T.automat]: 0.4, [T.container]: 1.4, [T.schild]: 0.3, [T.zeichen]: 0.12, [T.wegweiser]: 0.2, [T.stadtplan]: 0.7, [T.fahne]: 0.3, [T.ampel]: 0.3, [T.fahrradstaender]: 0.5 }, WARTEHAUS = 1.1;
/** Was ein Modell selbst mitbringt (`moebliert` in korrektur.mjs). */
const MITGEBRACHT = new Set([T.haltestelle, T.bank, T.papierkorb, T.automat, T.laterne, T.mal]);
const MAL = /memorial|monument|wayside|artwork|fountain/;
const POINT = [
  [(t) => t.natural === 'tree', (t, x, z, krone) => tree(t, x, z, krone(x, z))],
  [(t) => t.highway === 'street_lamp', (t) => ({ kind: T.laterne, n: t })],
  [(t) => t.amenity === 'bench', () => ({ kind: T.bank })],
  [(t) => t.amenity === 'waste_basket', () => ({ kind: T.papierkorb })],
  [(t) => t.emergency === 'fire_hydrant' && /pillar/.test(t['fire_hydrant:type'] ?? ''), () => ({ kind: T.hydrant })],
  [(t) => t.barrier === 'bollard', () => ({ kind: T.poller })],
  [(t) => t.amenity === 'bicycle_parking', (t) => ({ kind: T.fahrradstaender, n: Math.min(40, num(t.capacity) || 6) })],
  [(t) => t.highway === 'bus_stop' || t.railway === 'tram_stop', (t) => ({ kind: T.haltestelle, text: t.name ?? '', n: t.shelter === 'yes' ? 1 : 0 })],
  [(t) => t.amenity === 'post_box', () => ({ kind: T.briefkasten })],
  [(t) => t.tourism === 'information' && /map|board/.test(t.information ?? ''), () => ({ kind: T.stadtplan })],
  [(t) => MAL.test(`${t.historic};${t.tourism};${t.amenity}`), (t, x, z) => { const f = malForm(t, 0, zufall(x, z, 3)); return f && { kind: T.mal, form: f }; }],
  [(t) => t.advertising === 'column', () => ({ kind: T.litfass })],
  [(t) => t.amenity === 'recycling', () => ({ kind: T.container })],
  [(t) => t.man_made === 'street_cabinet', () => ({ kind: T.schaltkasten })],
  [(t) => t.man_made === 'flagpole', () => ({ kind: T.fahne })],
  [(t) => t.amenity === 'vending_machine', () => ({ kind: T.automat })],
];

/** Böden, auf denen Bäume von selbst wachsen; überall sonst stehen nur Straßenbäume. */
const WEICH = new Set([Ground.rasen, Ground.wiese, Ground.garten, Ground.wald, Ground.gebuesch, Ground.acker, Ground.beet, Ground.erde, Ground.efeu]);
/** Aufschrift einer Haltestelle: „Name;Linie,Linie“ aus den Linienwegen der Karte, höchstens 15 Linien. */
function haltText(c, p, name) {
  const nah = c.halteI.near(p.x - 60, p.z - 60, p.x + 60, p.z + 60).filter((h) => !name || !h.name || h.name === name).map((h) => [Math.hypot(h.x - p.x, h.z - p.z), h]).sort((a, b) => a[0] - b[0]); if (!nah.length) return name;
  const eng = nah.filter((h) => h[0] < Math.max(14, nah[0][0] + 3)), nr = [...new Set(eng.flatMap(([, h]) => h.linien.map((l) => l[0])))].filter((l) => l.length < 5).sort((a, b) => a.localeCompare(b, 'de', { numeric: true })); return `${name || nah[0][1].name};${nr.slice(0, 15).join(',')}`;
}
/** `areas`: gezeichnete Beläge der Kachel (cm); `hof`: Ausstattung der Gärten und Strecken der Hecken (`gaerten.mjs`). */
export function things(c, cx, cz, drops, areas, hof = { things: [], hecken: [] }) {
  const ox = cx * SIZE, oz = cz * SIZE, R = c.R, out = [], inside = (x, z) => x >= ox && x < ox + SIZE && z >= oz && z < oz + SIZE;
  const spur = spurfrei(c.strasseI.near(ox - 30, oz - 30, ox + SIZE + 30, oz + SIZE + 30));
  /** Lage, an der ein Ding mit Halbmesser `r` keiner Bahn im Weg steht: daneben gerückt; null = dort ist kein Platz oder es ist ein Baum (Dächer und Fahrleitung der Bahnsteige sehen aus der Luft wie Kronen aus). */
  const gleise = c.linieI.near(ox - 20, oz - 20, ox + SIZE + 20, oz + SIZE + 20).filter((w) => isRail(w.t) && !isTunnel(w.t));
  const amGleis = (x, z, r, baum) => { for (let i = 0; i < 3; i++) { let d = 9, nx = 0, nz = 0; for (const { p } of gleise) for (let k = 1; k < p.length; k++) { const [ax, az] = p[k - 1], dx = p[k][0] - ax, dz = p[k][1] - az, l = dx * dx + dz * dz || 1, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l)), qx = x - ax - dx * u, qz = z - az - dz * u, e = Math.hypot(qx, qz); if (e < d) { const L = Math.sqrt(l); d = e; [nx, nz] = e > 0.05 ? [qx / e, qz / e] : [-dz / L, dx / L]; } } const fehlt = (baum ? 3.2 : 1.4 + r) - d; if (fehlt <= 0) return [x, z]; if (baum) return null; x += nx * (fehlt + 0.03); z += nz * (fehlt + 0.03); } return null; };
  /** Laterne dieser Kachel, oder der Schein einer Laterne kurz hinter der Grenze. */
  const laterne = (x, z, ry, n) => { if (inside(x, z)) out.push({ kind: T.laterne, x: F.cm(x - ox), z: F.cm(z - oz), ry, n, text: '' }); else if (x > ox - 16 && x < ox + SIZE + 16 && z > oz - 16 && z < oz + SIZE + 16) for (const [arm] of LEUCHTEN[n].licht) out.push({ kind: T.lichtrand, x: F.cm(x + Math.sin((ry / 128) * Math.PI) * arm - ox), z: F.cm(z + Math.cos((ry / 128) * Math.PI) * arm - oz), ry: 0, n: Math.round(LEUCHTEN[n].weit * 60), text: '' }); };
  /** Lage der Wartehalle (Pfosten wie in `buildThings.ts`), an der keiner ihrer Pfosten auf einer Fahrbahn steht: vom Bordstein weg gerückt; null = dort ist kein Platz. */
  const wartehaus = (x0, z0, ry) => { const p = spur.punkt(x0, z0, WARTEHAUS); if (!p) return null; const a = (ry / 128) * Math.PI, s = Math.sin(a), k = Math.cos(a); for (let o = 0; o < 2.5; o += 0.3) { const x = p[0] - s * o, z = p[1] - k * o; if (o && R.at(x - s * 0.7, z - k * 0.7) & BIT.haus) return null; if ([[-1.95, 0.1], [1.95, 0.1], [-1.8, -0.62], [0, 0.1], [0, -0.62], [1.8, -0.62]].every(([u, v]) => { const a = x + k * u + s * v, b = z - s * u + k * v; return !spur.tief(a, b, 0.25) && !decks.some((w) => RANK[w.t.highway] < 7 && w.p.some((p, i) => i && abstand(a, b, w.p[i - 1], p) < (w.w ?? 4) / 2 + 0.25)); })) return [x, z]; } return null; };
  /** `n` ist bei Laternen, was die Karte über sie weiß. */
  const put = (kind, x, z, ry = 0, n = 0, text = '') => { if (MITGEBRACHT.has(kind) ? moebliert(x, z) : (kind === T.laubbaum || kind === T.nadelbaum) && baumFalsch(x, z)) return; if (kind === T.laterne) { const f = leuchtenform(c, x, z, n || undefined); n = f.n; if (f.x !== undefined) { if (!unterDeck(f.x, f.z)) laterne(f.x, f.z, turn(f.dx, f.dz), n); return; } } if (gleise.length && (NEBEN[kind] || kind === T.busch || kind === T.ampel)) { const q = amGleis(x, z, NEBEN[kind] ?? 0.2, kind === T.laubbaum || kind === T.nadelbaum || kind === T.busch); if (!q) return; if (q[0] !== x && R.at(q[0], q[1]) & (BIT.haus | BIT.fahrbahn)) { if (kind !== T.ampel) return; } else [x, z] = q; } if (NEBEN[kind]) { const haus = kind === T.haltestelle && n && wartehaus(x, z, ry); if (kind === T.haltestelle && n && !haus) n = 0; const q = haus || spur.punkt(x, z, NEBEN[kind]); if (!q || (q[0] !== x && R.at(q[0], q[1]) & BIT.haus)) return; [x, z] = q; if (kind === T.laterne && unterDeck(x, z, 0.4)) return; /* ragte durch die Fahrbahn der Brücke */ } if (kind === T.fahrradstaender) { const a = (ry / 128) * Math.PI, frei = (m) => [-1, 1].every((v) => !spur.tief(x + Math.cos(a) * v * m, z - Math.sin(a) * v * m, 0.35)); while (n > 4 && !frei((Math.min(12, Math.round(n / 2)) - 1) * 0.45)) n -= 2; if (!frei((Math.max(2, Math.round(n / 2)) - 1) * 0.45)) return; } if (kind === T.laterne) laterne(x, z, ry, n); else if (inside(x, z)) out.push({ kind, x: F.cm(x - ox), z: F.cm(z - oz), ry, n, text: text.slice(0, 160) }); };
  for (const [x, z, h] of [...BRUECKENLICHT, ...leuchten]) { const m = (22 * h) / 6; if (x > ox - m && x < ox + SIZE + m && z > oz - m && z < oz + SIZE + m) out.push({ kind: T.lichtrand, x: F.cm(x - ox), z: F.cm(z - oz), ry: 0, n: Math.round(h * 10), text: '' }); }
  const near = (idx, m = 14) => idx.near(ox - m, oz - m, ox + SIZE + m, oz + SIZE + m), lamps = [], trees = [], kronen = near(c.kroneI), decks = near(c.deckI), unterDeck = (x, z, rand = 2) => decks.some((w) => w.p.some((p, i) => i && abstand(x, z, w.p[i - 1], p) < (w.w ?? 4) / 2 + rand));
  const flaechen = (areas ?? []).map((a) => { const b = [Infinity, Infinity, -Infinity, -Infinity], r = a.rings[0]; for (let i = 0; i < r.length; i += 2) { b[0] = Math.min(b[0], r[i]); b[1] = Math.min(b[1], r[i + 1]); b[2] = Math.max(b[2], r[i]); b[3] = Math.max(b[3], r[i + 1]); } return { kind: a.kind, rings: a.rings, b }; });
  /** Belag, der an dieser Stelle gezeichnet wird; null = außerhalb der Kachel, auf einem Bahnsteig oder in einem Trog. */
  const boden = (x, z) => { const a = (x - ox) * 100, b = (z - oz) * 100; for (const f of flaechen) { if (a < f.b[0] || b < f.b[1] || a > f.b[2] || b > f.b[3]) continue; let on = false; for (const r of f.rings) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > b !== r[j + 1] > b && a < ((r[j] - r[i]) * (b - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) on = !on; if (on) return f.kind; } return null; };
  const wege = near(c.wegI).filter((w) => w.t.highway !== 'pedestrian' && !isTunnel(w.t) && !isBridge(w.t)).map((w) => ({ p: w.p, r: w.t.footway === 'sidewalk' ? 0.9 : pathWidth(w.t) / 2 }));
  const aufWeg = (x, z, rand) => wege.some((w) => w.p.some((p, i) => i && abstand(x, z, w.p[i - 1], p) < w.r + rand));
  /** Richtungen, in denen näher als `r` ein Haus oder Dach steht. */
  const hausNah = (x, z, r) => { for (let i = 0; i < 12; i++) if (R.ray(x, z, Math.sin(i * 0.5236), Math.cos(i * 0.5236), r, (b) => b & (BIT.haus | BIT.dach)) < r) return true; return false; };
  /**
   * Stellt einen Baum oder Busch auf (`karte`: Er ist einzeln verzeichnet, sonst stammt er aus der Luftauswertung und ist unsicherer). Fahrbahnen, Gleise und Wege
   * bleiben frei. Auf Pflaster findet die Luftauswertung auch Markisen, Masten und Hauskanten: Dort zählen nur hohe Kronen mit Abstand zum Haus, und am Straßenrand
   * rücken sie wie echte Straßenbäume an den Bordstein, wenn daneben noch Platz zum Gehen bleibt.
   */
  const baum = (kind, x, z, n, karte) => {
    const h = kind === T.busch ? 3 : n / 10, wald = R.at(x, z) & BIT.wald; if (R.at(x, z) & (BIT.haus | BIT.dach | BIT.wasser) || (!karte && R.at(x, z) & BIT.bahn) || unterDeck(x, z)) return;
    const q = spur.punkt(x, z, 0.7, karte ? 2.5 : 1.2); if (!q) return; [x, z] = q; if (!amGleis(x, z, 0, true) || R.at(x, z) & (BIT.haus | BIT.fahrbahn)) return;
    if (inside(x, z)) {
      const g = boden(x, z); if (g === null || LOW.has(g)) return; if (!WEICH.has(g)) {
        if (kind === T.busch || (!karte && (h < 7 || hausNah(x, z, 3.2)))) return; const d = towardRoad(R, x, z, 4); if (d && d[2] > 0.8) { const a = x + d[0] * (d[2] - 0.8), b = z + d[1] * (d[2] - 0.8), k = boden(a, b); if (k !== null && !LOW.has(k) && !spur.tief(a, b, 0.6) && amGleis(a, b, 0, true)) { x = a; z = b; } } if (hausNah(x, z, karte ? 1.6 : 2.4)) return;
      } else if (!wald && !karte && hausNah(x, z, 2)) return;
      for (let i = 0; i < 6; i++) { const k = boden(x + 0.45 * Math.sin(i * 1.0472), z + 0.45 * Math.cos(i * 1.0472)); if (k !== null && LOW.has(k)) return; }
      if (aufWeg(x, z, karte ? 0 : 0.5)) return; if (!free(trees, x, z, karte ? 3 : wald ? Math.max(3, Math.min(5, 2.2 + h * 0.13)) : WEICH.has(g) ? Math.max(5, Math.min(10, 2.8 + h * 0.36)) : 10)) return;
    }
    trees.push([x, z]); put(kind, x, z, 0, Math.round(n));
  };
  const free = (l, x, z, r) => !l.some((q) => Math.hypot(q[0] - x, q[1] - z) < r);
  /** Höhe der gemessenen Krone über einem Baum der Karte (0 = keine gefunden). */
  const krone = (x, z) => { const jung = JUNGE_BAEUME.find(({ um: [a, b, r] }) => Math.hypot(a - x, b - z) < r); if (jung) return jung.h * (0.88 + 0.24 * zufall(x, z, 9)); let d = 4, h = 0; for (const k of kronen) { const q = Math.hypot(k[0] - x, k[1] - z); if (q < d && k[2] > 3) { d = q; h = k[2]; } } return h; };
  for (const [x, z, h] of baumDazu) if (inside(x, z)) { trees.push([x, z]); put(T.laubbaum, x, z, Math.floor(zufall(x, z) * 256), Math.round(h * 10)); }
  const male = []; // schon aufgestellte Denkmäler: [x, z, Form]
  const belegt = (x, z) => R.at(x, z) & (BIT.haus | BIT.fahrbahn | BIT.bahn);
  const mal = (form, x, z, ry, r = 0) => { const klein = form === 'Stolperstein'; if (male.some(([a, b, f]) => Math.hypot(a - x, b - z) < (klein ? 0.12 : f === form ? 9 : malRadius(form) + malRadius(f)))) return; if (klein ? R.at(x, z) & BIT.haus : belegt(x, z)) { let q = null; if (!klein) for (let r = 1; r <= 4 && !q; r++) for (let k = 0; k < 8 && !q; k++) { const a = x + r * Math.cos(k * 0.785), b = z + r * Math.sin(k * 0.785); if (!belegt(a, b)) q = [a, b]; } if (!q) return; [x, z] = q; } if (!klein) { const q = spur.punkt(x, z, Math.min(1.6, malRadius(form)) + 0.15, 4); if (!q || (q[0] !== x && R.at(q[0], q[1]) & BIT.haus)) return; [x, z] = q; } male.push([x, z, form]); put(T.mal, x, z, ry, malNummer(form, r)); };
  for (const f of near(c.flaecheI)) if (MAL.test(`${f.t.historic};${f.t.tourism};${f.t.amenity}`)) { const q = f.r[0], x = q.reduce((s, p) => s + p[0], 0) / q.length, z = q.reduce((s, p) => s + p[1], 0) / q.length, w = Math.max(...q.map((p) => Math.hypot(p[0] - x, p[1] - z))); if (w > 9) continue; const form = malForm(f.t, w, zufall(x, z, 3)), d = towardRoad(R, x, z, 12); if (form) mal(form, x, z, d ? turn(d[0], d[1]) : 0, w); }
  for (const { um: [a, b], laternen, koerbe, baenke } of PLATZMOEBEL) { for (const [x, z] of laternen) { lamps.push([x, z]); put(T.laterne, x, z, turn(a - x, b - z)); } for (const [x, z] of koerbe) put(T.papierkorb, x, z); for (const [x, z, dx, dz] of baenke) put(T.bank, x, z, turn(dx, dz)); }
  for (const p of near(c.punktI, 30)) {
    for (const [test, make] of POINT) if (test(p.t)) {
      const o = make(p.t, p.x, p.z, krone); if (!o || ((o.kind === T.laterne || o.kind === T.bank || o.kind === T.papierkorb) && PLATZMOEBEL.some(({ um: [a, b, r] }) => Math.hypot(a - p.x, b - p.z) < r))) break; let { x, z } = p, ry = Math.floor(zufall(x, z) * 256);
      if (o.kind === T.laterne) { if (getragen(x, z)) break; lamps.push([x, z]); const d = towardRoad(R, x, z, 12); if (d) ry = turn(d[0], d[1]); if (R.at(x, z) & BIT.haus) break; }
      else if (o.kind === T.laubbaum || o.kind === T.nadelbaum) { baum(o.kind, x, z, o.n, true); break; }
      else if (blick(p.t) === blick(p.t)) { const a = (blick(p.t) * Math.PI) / 180; ry = turn(Math.sin(a), -Math.cos(a)); }
      else { const d = towardRoad(R, x, z, 7) ?? towardRoad(R, x, z, 6, BIT.dach); if (d) ry = turn(d[0], d[1]); }
      if (o.kind === T.mal) { mal(o.form, x, z, ry); break; }
      if (o.kind !== T.laterne && (R.at(x, z) & BIT.fahrbahn) && o.kind !== T.poller) { const d = towardRoad(R, x, z, 0.1); if (d) break; }
      put(o.kind, x, z, ry, o.n ?? 0, o.kind === T.haltestelle ? haltText(c, p, o.text) : o.text ?? ''); break;
    }
  }
  // Baumreihen, in denen die Karte keine einzelnen Bäume nennt
  for (const w of near(c.linieI)) if (w.t.natural === 'tree_row') { const l = length(w.p); for (let s = 0; s <= l; s += 8) { const [x, z] = along(w.p, s); const o = tree(w.t, x, z, krone(x, z)); baum(o.kind, x, z, o.n, true); } }
  // Alle übrigen Bäume an ihrer gemessenen Stelle (`baeume.mjs`), höchste zuerst; `baum` sortiert aus, was im Weg stünde oder zur selben Krone gehört
  for (const [kx, kz, h] of kronen) {
    if (h < 3.6) baum(T.busch, kx, kz, h * 8, false); else baum(zufall(kx, kz, 7) < (R.at(kx, kz) & BIT.wald ? 0.12 : 0.16) ? T.nadelbaum : T.laubbaum, kx, kz, Math.min(34, h) * 10, false);
  }
  const G = 6.5; // ohne Oberflächenmodell: Wälder und Gärten nach Zufall
  if (!c.kroneI.g.size) for (let i = Math.floor(ox / G) - 1; i <= (ox + SIZE) / G + 1; i++) for (let j = Math.floor(oz / G) - 1; j <= (oz + SIZE) / G + 1; j++) {
    const x = (i + 0.15 + 0.7 * zufall(i, j, 1)) * G, z = (j + 0.15 + 0.7 * zufall(i, j, 2)) * G, b = R.at(x, z);
    if (b & BIT.wald && !(b & (BIT.fahrbahn | BIT.haus | BIT.wasser | BIT.dach | BIT.bahn)) && zufall(i, j, 3) < 0.8 && free(trees, x, z, 4)) { trees.push([x, z]); const nadel = zufall(i, j, 4) < 0.12; put(nadel ? T.nadelbaum : T.laubbaum, x, z, 0, Math.round(100 + zufall(i, j, 5) * 110)); }
    else if (b & BIT.gruen && !(b & (BIT.fahrbahn | BIT.haus | BIT.strasse | BIT.wasser | BIT.dach | BIT.bahn | BIT.wald)) && zufall(i, j, 6) < 0.13 && free(trees, x, z, 5)) { // Gärten
      const clear = [0, 1, 2, 3, 4, 5].every((k) => !(R.at(x + 3 * Math.cos(k), z + 3 * Math.sin(k)) & (BIT.haus | BIT.fahrbahn))); if (!clear) continue;
      trees.push([x, z]); if (zufall(i, j, 7) < 0.35) put(T.busch, x, z, 0, Math.round(10 + zufall(i, j, 8) * 14)); else put(zufall(i, j, 7) < 0.45 ? T.nadelbaum : T.laubbaum, x, z, 0, Math.round(40 + zufall(i, j, 5) * 70));
    }
  }
  // Laternen, wo die Karte keine nennt: abwechselnd am Fahrbahnrand
  for (const w of near(c.strasseI, 40)) {
    const k = RANK[w.t.highway]; if (k < 2 || k > 6 || isTunnel(w.t) || isBridge(w.t) || w.t.lit === 'no') continue; const l = length(w.p); let side = 1;
    for (let s = 14; s < l - 6; s += 29) { const [x, z, dx, dz] = along(w.p, s), d = w.w / 2 + 0.55; side = -side; for (const g of [side, -side]) { const lx = x - dz * d * g, lz = z + dx * d * g; if (R.at(lx, lz) & (BIT.fahrbahn | BIT.haus)) continue; if (free(lamps, lx, lz, 24)) { lamps.push([lx, lz]); put(T.laterne, lx, lz, turn(dz * g, -dx * g)); } break; } }
  }
  // Fußgängerzonen, beleuchtete Wege und Plätze
  const lamp = (x, z, dx, dz, r) => { if (R.at(x, z) & (BIT.fahrbahn | BIT.haus | BIT.dach | BIT.wasser | BIT.bahn) || !free(lamps, x, z, r)) return; lamps.push([x, z]); put(T.laterne, x, z, turn(dx, dz)); };
  for (const w of near(c.wegI, 40)) {
    const zone = w.t.highway === 'pedestrian'; if (isTunnel(w.t) || isBridge(w.t) || w.t.lit === 'no' || w.t.highway === 'steps' || w.t.footway === 'sidewalk' || w.t.footway === 'crossing' || (!zone && w.t.lit !== 'yes' && w.t.lit !== '24/7')) continue;
    const l = length(w.p); let side = 1; if (l < 12) continue;
    for (let s = Math.min(12, l / 2); s < l - 4; s += zone ? 24 : 30) {
      const [x, z, dx, dz] = along(w.p, s); side = -side; // in der Gasse nah an die Häuser, damit die Mitte frei bleibt
      const room = R.ray(x, z, -dz * side, dx * side, 9, (b) => b & BIT.haus), d = zone ? Math.max(pathWidth(w.t) / 2, Math.min(4.5, room - 0.7)) : pathWidth(w.t) / 2 + 0.5; if (room < d + 0.4) continue;
      lamp(x - dz * d * side, z + dx * d * side, dz * side, -dx * side, zone ? 19 : 25);
    }
  }
  for (const f of near(c.flaecheI, 40)) if ((f.t.highway === 'pedestrian' || f.t.place === 'square') && f.t.lit !== 'no') for (const r of F.offset(F.evenOdd(f.r.map((q) => F.path(q))), -3.2)) {
    if (F.area(r) < 60) continue; const p = [...r, r[0]].map((q) => [q.X / 100, q.Y / 100]), l = length(p);
    for (let s = 8; s < l; s += 22) { const [x, z, dx, dz] = along(p, s); lamp(x, z, -dz, dx, 18); }
  }
  // Straßenschilder: ein Mast je Kreuzung zweier benannter Straßen, auf dem Gehweg
  for (const q of near(c.schildI, 2)) {
    let best = null; for (let i = 0; i < 16; i++) for (const r of [5, 6.5, 8, 10]) { const a = (i * Math.PI) / 8 + 0.2, x = q.x + Math.cos(a) * r, z = q.z + Math.sin(a) * r; if (R.at(x, z) & (BIT.fahrbahn | BIT.haus | BIT.dach | BIT.wasser | BIT.bahn) || !(R.at(x, z) & BIT.strasse)) continue; let s = r; for (const k of [0, 1, 2, 3, 4, 5]) if (R.at(x + 0.9 * Math.cos(k), z + 0.9 * Math.sin(k)) & (BIT.fahrbahn | BIT.haus)) s += 2; if (!best || s < best[0]) best = [s, x, z]; }
    if (best && free(lamps, best[1], best[2], 0.8)) put(T.schild, best[1], best[2], q.a, q.b, `${q.na}|${q.nb}`);
  }
  // Verkehrszeichen (`zeichen.mjs`): Sie stehen zuerst fest, Laternen und Masten daneben stören sie nicht
  for (const q of near(c.zeichenI, 1)) if (!q.insel) put(T.zeichen, q.x, q.z, turn(-q.dx, -q.dz), 0, q.t); else if (inside(q.x, q.z)) out.push({ kind: T.zeichen, x: F.cm(q.x - ox), z: F.cm(q.z - oz), ry: turn(-q.dx, -q.dz), n: 0, text: q.t }); // auf der Insel, mitten auf der Straße
  for (const q of near(c.weiserI, 1)) put(T.wegweiser, q.x, q.z, 0, 0, q.t);
  for (const q of near(c.bodenI, 1)) if (!unterDeck(q.x, q.z)) put(T.bodenzeichen, q.x, q.z, turn(q.dx, q.dz), q.n);
  // Abgesenkte Bordsteine: Überwege und Einfahrten
  for (const [x, z, r] of drops) if (free(out.filter((o) => o.kind === T.senke).map((o) => [o.x / 100 + ox, o.z / 100 + oz]), x, z, 0.5)) put(T.senke, x, z, 0, F.cm(r));
  for (const q of near(c.querI, 25)) put(T.senke, q.x, q.z, 0, F.cm(q.w / 2 + 1.5));
  // Ampeln: Mast am rechten Rand vor der Kreuzung
  for (const a of near(c.ampelI, 25)) put(T.ampel, a.x, a.z, turn(-a.dx, -a.dz), a.arm ? 1 : 0);
  // Masten und Möbel, die an ausgerundeten Ecken auf den Asphalt geraten, rücken auf den nächsten Gehweg oder die nächste Insel
  const VOM_ASPHALT = new Set([T.laterne, T.zeichen, T.schild, T.ampel, T.papierkorb, T.briefkasten, T.automat, T.wegweiser, T.stadtplan, T.container, T.fahrradstaender, T.litfass, T.haltestelle, T.mal]), asphalt = (x, z) => { const g = boden(x, z); return g !== null && g !== Ground.parkplatz && LOW.has(g); };
  for (const o of out) {
    if (!VOM_ASPHALT.has(o.kind) || (o.kind === T.laterne && LEUCHTEN[o.n].r === 0)) continue; const x = o.x / 100 + ox, z = o.z / 100 + oz; if (!asphalt(x, z) || unterDeck(x, z)) continue;
    suche: for (let r = 0.4; r < 3.7; r += 0.4) for (let k = 0; k < 16; k++) { const s = Math.sin(k * 0.3927), e = Math.cos(k * 0.3927), a = x + s * r, b = z + e * r; if (!inside(a + s * 0.25, b + e * 0.25) || boden(a, b) === null || asphalt(a, b) || asphalt(a + s * 0.35, b + e * 0.35) || R.at(a, b) & (BIT.haus | BIT.bahn)) continue; o.x = F.cm(a + s * 0.25 - ox); o.z = F.cm(b + e * 0.25 - oz); break suche; }
  }
  // Bäume weichen Masten und Möbeln aus: weg von ihnen, sonst fallen sie weg
  const stamm = (o) => o.kind === T.laubbaum || o.kind === T.nadelbaum || o.kind === T.busch, moebel = out.filter((o) => NEBEN[o.kind] && !stamm(o) && o.kind !== T.lichtrand && o.kind !== T.senke);
  for (let i = out.length - 1; i >= 0; i--) {
    const o = out[i]; if (!stamm(o)) continue; const m = moebel.find((q) => Math.abs(q.x - o.x) < 100 && Math.hypot(q.x - o.x, q.z - o.z) < 100); if (!m) continue; const d = Math.hypot(o.x - m.x, o.z - m.z), a0 = d > 3 ? Math.atan2(o.x - m.x, o.z - m.z) : 0; let da = false;
    for (let k = 0; k < 8 && !da; k++) { const a = a0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 4), px = Math.round(m.x + Math.sin(a) * 150), pz = Math.round(m.z + Math.cos(a) * 150), x = ox + px / 100, z = oz + pz / 100, g = boden(x, z); if (px < 0 || pz < 0 || px > SIZE * 100 || pz > SIZE * 100 || g === null || LOW.has(g) || R.at(x, z) & (BIT.haus | BIT.fahrbahn) || moebel.some((q) => Math.hypot(q.x - px, q.z - pz) < 100)) continue; o.x = px; o.z = pz; da = true; }
    if (!da) out.splice(i, 1);
  }
  // Sträucher, die nur die gemessene Hecke sind, fallen weg; Gartenmöbel stehen nicht in Bäumen, Autos nicht in Masten
  if (hof.hecken.length) for (let i = out.length - 1; i >= 0; i--) { const o = out[i]; if (o.kind === T.busch && hof.hecken.some(([ax, az, bx, bz]) => Math.abs(o.x - (ax + bx) / 2) < 1500 + Math.abs(bx - ax) && Math.abs(o.z - (az + bz) / 2) < 1500 + Math.abs(bz - az) && abstand(o.x, o.z, [ax, az], [bx, bz]) < 130)) out.splice(i, 1); }
  const hindernis = out.filter((o) => stamm(o) || (NEBEN[o.kind] && o.kind !== T.lichtrand && o.kind !== T.senke)); for (const o of hof.things) { const r = o.kind === T.stellplatz ? 190 : GARTENDINGE[o.n % 64].r * 100 + 25; if (!hindernis.some((q) => Math.hypot(q.x - o.x, q.z - o.z) < r)) out.push(o); }
  // Stellplätze, auf denen nichts anderes steht
  const fest = out.filter((o) => (NEBEN[o.kind] || o.kind === T.poller || o.kind === T.mal) && o.kind !== T.lichtrand).map((o) => [o.x / 100 + ox, o.z / 100 + oz, NEBEN[o.kind] ?? 0.25]);
  for (const [x, z, ry, art] of near(c.platzI, 0)) { const a = (ry / 128) * Math.PI, dx = Math.sin(a), dz = Math.cos(a); if (!fest.some(([px, pz, r]) => { const u = Math.abs((px - x) * dx + (pz - z) * dz), v = Math.abs((pz - z) * dx - (px - x) * dz); return u < 2.4 + Math.min(r, 0.5) && v < 0.95 + Math.min(r, 0.5); })) put(T.stellplatz, x, z, ry, art); }
  return out;
}

export function lines(c, cx, cz) {
  const ox = cx * SIZE, oz = cz * SIZE, clip = F.rect(0, 0, F.cm(SIZE), F.cm(SIZE)), out = [];
  const near = (idx, m = 14) => idx.near(ox - m, oz - m, ox + SIZE + m, oz + SIZE + m);
  const add = (kind, p, a, b = 0, name = '') => { for (const r of F.cutLines([F.path(p, ox, oz)], clip)) if (r.length > 1) out.push({ kind, a: Math.round(a), b: Math.round(b), pts: r.flatMap((q) => [q.X, q.Y]), name }); };
  const height = (t, d) => Math.min(600, (num(t.height) || d) * 100), spur = spurfrei(c.strasseI.near(ox - 30, oz - 30, ox + SIZE + 30, oz + SIZE + 30));
  const neben = (kind, p, r, a, b) => { for (const q of spur.linie(p, r)) add(kind, q, a, b); };
  for (const w of near(c.linieI)) {
    const b = w.t.barrier; if (isTunnel(w.t) || MODELLMAUERN.has(w.id)) continue;
    if (b === 'fence' || b === 'guard_rail' || b === 'railing') neben(L.zaun, w.p, 0.4, height(w.t, b === 'fence' ? 1.5 : 1), /chain/.test(w.t.fence_type ?? '') ? 2 : /wire/.test(w.t.fence_type ?? '') ? 3 : /wood/.test(`${w.t.fence_type};${w.t.material}`) ? 7 : /metal|railing/.test(`${w.t.fence_type};${w.t.material}`) ? 1 : 0);
    else if (/noise_barrier/.test(w.t.wall ?? '')) neben(L.mauer, w.p, 0.3, height(w.t, 3), 4);
    else if (b === 'wall' || b === 'retaining_wall' || b === 'city_wall') neben(L.mauer, w.p, 0.45, height(w.t, b === 'city_wall' ? 5 : 1.6), /brick/.test(w.t.material ?? '') ? 1 : /stone/.test(w.t.material ?? '') || b !== 'wall' ? 2 : 0);
    else if (b === 'hedge') neben(L.hecke, w.p, Math.max(0.5, num(w.t.width) / 2 || 0.5), height(w.t, 1.5), Math.max(40, num(w.t.width) * 100 || 80));
    else if (/^(rail|light_rail|tram|narrow_gauge)$/.test(w.t.railway ?? '') && !isBridge(w.t)) add(L.gleis, w.p, w.t.railway === 'rail' ? 1 : isZahn(w.t) ? 2 : 0, w.t.embedded === 'yes' || w.t.railway === 'tram' || w.t['embedded_rails'] ? 1 : 0);
    if ((/^(rail|light_rail|tram)$/.test(w.t.railway ?? '') || isZahn(w.t)) && w.t.electrified === 'contact_line' && !isBridge(w.t)) add(L.draht, w.p, w.t.railway === 'rail' ? 1 : 0);
  }
  for (const m of c.mastI.near(ox, oz, ox + SIZE, oz + SIZE)) if (m[0] < ox + SIZE && m[1] < oz + SIZE) out.push({ kind: L.fahrmast, a: m[4], b: 0, pts: [m[0] - ox, m[1] - oz, m[2] - ox, m[3] - oz].map(F.cm), name: '' });
  for (const w of near(c.wegI)) if (w.t.highway === 'steps' && !isTunnel(w.t)) add(L.treppe, w.p, Math.max(120, num(w.t.width) * 100 || 250), 0);
  for (const w of near(c.strasseI)) if (!isTunnel(w.t)) { add(L.achse, w.p, w.w * 100, RANK[w.t.highway], w.t.name ?? w.t.ref ?? ''); }
  for (const w of near(c.wegI)) if (w.t.highway === 'pedestrian' && w.t.area !== 'yes' && !isTunnel(w.t)) add(L.gasse, w.p, 0, 0, w.t.name ?? '');
  for (const m of near(c.markI)) add(m.kind, m.p, m.a, m.b);
  return out;
}
