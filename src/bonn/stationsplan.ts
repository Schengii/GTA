/**
 * Grundriss der begehbaren U-Bahn-Stationen (rein, testbar): rechnet aus den Verläufen der Bahnen (`bahnNetz.ts`) und den Schächten der Zugänge (`ubahn.ts`) je Station
 * Bahnsteige, Gleiströge, Treppen, Verteiler und Gänge aus. Alles besteht aus gewölbten Vielecken mit ebenem oder geneigtem Boden (`Flaeche`); wo zwei aneinanderliegen,
 * ist offen, alle übrigen Kanten sind Wände. Dieselben Flächen und Wände gelten für das Bild (`station.ts`), das Laufen und die Kugeln.
 * Lage der Gleise und Zugänge aus der Karte; die Gänge dazwischen sucht der kürzeste Weg um die Schächte herum, sie bilden keine bestimmte Station nach.
 */
import { Gleis, type Kurs, stelle } from './bahnNetz';
import { type Abgang, ABGAENGE } from './ubahn';
import { TREPPEN, WEGE } from './unterwege';

export type P2 = readonly [number, number];
/** Ebene y = [0] + [1]·x + [2]·z, bezogen auf den ersten Punkt des Vielecks. */
type Ebene = readonly [number, number, number];
export type Art = 'steig' | 'gleis' | 'treppe' | 'verteiler' | 'gang';
/** Begehbare Fläche: Umriss, Boden und Decke. `frei`: Kanten (Nummer des Anfangspunkts) ohne Wand am Fuß eines Schachts, `mund`: Kanten, hinter denen die Röhre weitergeht. */
export interface Flaeche { art: Art; p: readonly P2[]; boden: Ebene; decke: Ebene; frei?: readonly number[]; mund?: readonly number[] }
/** Wandstück: von a nach b, Richtung ins Innere, Unter- und Oberkante an beiden Enden. `art`: 0 Wand, 1 Sturz oder Absatz (nur zu sehen), 2 Tunnelmund (hält nur auf), 3 Bank (hält nur auf, die Kamera sieht darüber hinweg). */
export interface Wand { a: P2; b: P2; n: P2; ya: readonly [number, number]; yb: readonly [number, number]; art: 0 | 1 | 2 | 3; von: Art; /** Absatz im Boden (sonst Sturz an der Decke) */ stufe?: boolean }
/** Gleis in der Station: Punkte alle `SCHRITT` m von −`HALB` bis `HALB`, Seite des Bahnsteigs in Richtung der Querachse. */
export interface StationsGleis { q: number[]; seite: 1 | -1; /** Verläufe darauf: Wegmeter der Hallenmitte, Fahrtrichtung entlang der Längsachse */ kurse: { k: Kurs; s: number; vor: 1 | -1 }[]; /** Trog quer je Schritt; `wa`, `wb`: dort steht eine Wand oder die Bahnsteigkante, sonst liegt das Nachbargleis daneben */ a: number[]; b: number[]; wa: boolean; wb: boolean }
export interface Station {
  name: string; /** Mitte, Richtung längs und quer (rechts davon) */ o: P2; d: P2; r: P2; /** Schienenoberkante, Bahnsteig, Verteiler (m) */ y0: number; steig: number; ebene: number; /** lichte Höhe der Gänge */ licht: number;
  gleise: StationsGleis[]; flaechen: Flaeche[]; waende: Wand[]; /** Achsen der Gänge vom Schacht zum Verteiler (für Schilder und Tests) */ wege: { zu: string; p: P2[] }[]; /** dieselben zum Ablegen */ gesucht: Wege[string]; /** Umkreis */ kreis: number;
  /** Öffnungen zu den Schächten: Mitte und Richtung hinein, lichte Weite quer */ tore: { p: P2; u: P2; innen: readonly [number, number] }[];
  /** Bahnsteige: Kante und Wand quer je Schritt; Insel: beide Seiten sind Kanten */ steige: { a: number[]; b: number[]; insel: boolean }[]; /** Bänke: Lage längs und quer, Blickrichtung quer */ baenke: { s: number; q: number; n: 1 | -1 }[];
}
/** Halbe Länge der Halle, Schritt längs, Breite der Seitenbahnsteige, Kante ab Gleismitte, Breite der Gänge. */
export const BANK = 1.3, HALB = 34, SCHRITT = 4.25; const STEIG = 4.6, GANG = 3.2;
/** Über der Schiene: Bahnsteig, Decke der Halle, Verteiler; lichte Höhe der Gänge; Trog darunter. */
export const HOCH = 0.9, DECKE = 4.6, KANTE = 1.45; const OBEN = 5.6, TROG = -0.15;
/** Lichte Höhe der Gänge: Unter dem abgesenkten Platz an der Rheinallee und an flachen Zugängen bleibt weniger Platz als sonst. */
const lichte = (name: string) => (name === 'Bad Godesberg Bahnhof' ? 2.18 : name === 'Plittersdorfer Straße' || name === 'Hauptbahnhof' ? 2.45 : 2.55);
/** Tiefe des Verteilers längs, Länge der Treppen je Meter Höhe. */
const TIEF = 5, LAUF = 1.9;
const SCHRITTE = Math.round((2 * HALB) / SCHRITT);

/** Zugang: Fuß eines Schachts oder Ende eines vorhandenen Gangs, Richtung in den Berg, Höhe, lichte Weite quer. */
interface Fuss { name: string; f: P2; u: P2; y: number; innen: readonly [number, number]; grube: Abgang | null }
const nur = (s: string) => s.toLowerCase().replace(/[^a-zäöüß]/g, '');
const passt = (halt: string, zugang: string) => nur(halt).includes(nur(zugang)) || nur(zugang).includes(nur(halt));

export const hoehe = (e: Ebene, o: P2, x: number, z: number) => e[0] + e[1] * (x - o[0]) + e[2] * (z - o[1]);
/** Liegt (x, z) in der Fläche (Rand eingeschlossen)? Umlauf immer gleich herum. */
export function drin(p: readonly P2[], x: number, z: number, rand = 1e-4): boolean {
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const ex = p[i][0] - p[j][0], ez = p[i][1] - p[j][1]; if (ex * (z - p[j][1]) - ez * (x - p[j][0]) < -rand * Math.hypot(ex, ez)) return false; } return true;
}
const rechtsrum = (p: P2[]) => p.reduce((s, q, i) => { const n = p[(i + 1) % p.length]; return s + q[0] * n[1] - n[0] * q[1]; }, 0) < 0;
/** Vieleck mit einheitlichem Umlauf; Nummern der Kanten wandern mit. */
function flaeche(art: Art, p: P2[], boden: Ebene, decke: Ebene, mehr: Pick<Flaeche, 'frei' | 'mund'> = {}): Flaeche {
  if (!rechtsrum(p)) return { art, p, boden, decke, ...mehr }; const n = p.length, um = (l?: readonly number[]) => l?.map((i) => (n - i) % n), q = [p[0], ...p.slice(1).reverse()]; // Kante i→i+1 wird zu n−1−i nach dem Umdrehen um den ersten Punkt
  return { art, p: q, boden, decke, ...(mehr.frei && { frei: um(mehr.frei)!.map((i) => (i + n - 1) % n) }), ...(mehr.mund && { mund: um(mehr.mund)!.map((i) => (i + n - 1) % n) }) };
}
const eben = (y: number): Ebene => [y, 0, 0];

/** Ein Gang als Streifen von a nach b, Boden von ya nach yb. */
function streifen(art: Art, a: P2, b: P2, halb: readonly [number, number], ya: number, yb: number, ca: number, cb: number, frei?: number[]): Flaeche {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l, at = (q: P2, v: number): P2 => [q[0] - dz * v, q[1] + dx * v], p = [at(a, halb[0]), at(b, halb[0]), at(b, halb[1]), at(a, halb[1])], g = (yb - ya) / l, h = (cb - ca) / l;
  return flaeche(art, p, [ya, g * dx, g * dz], [ca, h * dx, h * dz], frei && { frei });
}
const achteck = (o: P2, r: number, y: number, licht: number): Flaeche => flaeche('gang', Array.from({ length: 8 }, (_, i): P2 => { const w = ((i + 0.5) * Math.PI) / 4, R = r / Math.cos(Math.PI / 8); return [o[0] + Math.cos(w) * R, o[1] + Math.sin(w) * R]; }), eben(y), eben(y + licht));

/** Kürzester Weg für einen Gang von `a` in eines der Ziele; `zu` = dort darf seine Mitte nicht liegen. */
function weg(a: P2, ziel: (x: number, z: number) => boolean, zu: (x: number, z: number) => boolean, box: readonly [number, number, number, number], sperren: { v?: Int8Array }): P2[] | null {
  const G = 0.5, nx = Math.ceil((box[2] - box[0]) / G), nz = Math.ceil((box[3] - box[1]) / G), n = nx * nz, kosten = new Float32Array(n).fill(Infinity), von = new Int32Array(n).fill(-1), sperre = (sperren.v ??= new Int8Array(n)), ort = (k: number): P2 => [box[0] + ((k % nx) + 0.5) * G, box[1] + (Math.floor(k / nx) + 0.5) * G];
  const frei = (k: number) => { if (!sperre[k]) { const [x, z] = ort(k); sperre[k] = zu(x, z) ? 1 : 2; } return sperre[k] === 2; }, start = Math.floor((a[0] - box[0]) / G) + Math.floor((a[1] - box[1]) / G) * nx;
  /** Warteschlange in Fächern zu 0,5 m: Alle Schritte sind kurz, ein Haufen lohnt nicht. */
  const fach: number[][] = [[start]]; kosten[start] = 0; let ende = -1;
  for (let f = 0; f < fach.length && ende < 0; f++) for (let i = 0; i < (fach[f]?.length ?? 0); i++) {
    const k = fach[f][i]; if (Math.floor(kosten[k] / G) < f) continue; if (ziel(...ort(k))) { ende = k; break; }
    const cx = k % nx, cz = Math.floor(k / nx); for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      if ((!dx && !dz) || cx + dx < 0 || cx + dx >= nx || cz + dz < 0 || cz + dz >= nz) continue; const m = k + dx + dz * nx, c = kosten[k] + G * Math.hypot(dx, dz); if (c >= kosten[m] - 1e-6 || !frei(m)) continue; kosten[m] = c; von[m] = k; const g = Math.floor(c / G); (fach[g] ??= []).push(m);
    }
  }
  if (ende < 0) return null; const roh: P2[] = []; for (let k = ende; k >= 0; k = von[k]) roh.push(ort(k)); roh.reverse(); roh[0] = a;
  const sicht = (p: P2, q: P2) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]), m = Math.ceil(l / 0.25); for (let i = 1; i < m; i++) if (zu(p[0] + ((q[0] - p[0]) * i) / m, p[1] + ((q[1] - p[1]) * i) / m)) return false; return true; };
  const out: P2[] = [a]; for (let i = 0; i < roh.length - 1;) { let j = roh.length - 1; while (j > i + 1 && !sicht(roh[i], roh[j])) j--; out.push(roh[j]); i = j; } return out;
}

/** Wände, Stürze und Absätze aus den Kanten: Ein Stück ist offen, wenn dahinter eine andere Fläche auf ähnlicher Höhe liegt. */
export function kanten(fl: readonly Flaeche[]): Wand[] {
  const out: Wand[] = [], box = fl.map((f) => [Math.min(...f.p.map((q) => q[0])) - 0.1, Math.min(...f.p.map((q) => q[1])) - 0.1, Math.max(...f.p.map((q) => q[0])) + 0.1, Math.max(...f.p.map((q) => q[1])) + 0.1]);
  fl.forEach((f, i) => f.p.forEach((a, e) => {
    if (f.frei?.includes(e)) return; const b = f.p[(e + 1) % f.p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.01) return; const nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l, B = (p: P2) => hoehe(f.boden, f.p[0], ...p), D = (p: P2) => hoehe(f.decke, f.p[0], ...p), at = (t: number): P2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], ax = a[0] - nx * 0.004, az = a[1] - nz * 0.004, bx = b[0] - nx * 0.004, bz = b[1] - nz * 0.004;
    /** Abschnitte der Kante, hinter denen ein Nachbar liegt: genau geschnitten, ein Raster übersähe kurze Wandstücke und ließe dort einen Schlitz. */
    const teile: { j: number; t0: number; t1: number }[] = []; for (let j = 0; j < fl.length; j++) {
      if (j === i || Math.max(ax, bx) < box[j][0] || Math.min(ax, bx) > box[j][2] || Math.max(az, bz) < box[j][1] || Math.min(az, bz) > box[j][3]) continue; const p = fl[j].p; let t0 = 0, t1 = 1;
      for (let n = 0, v = p.length - 1; n < p.length; v = n++) { const ex = p[n][0] - p[v][0], ez = p[n][1] - p[v][1], c0 = ex * (az - p[v][1]) - ez * (ax - p[v][0]) + 1e-4 * Math.hypot(ex, ez), c1 = ex * (bz - p[v][1]) - ez * (bx - p[v][0]) + 1e-4 * Math.hypot(ex, ez); if (c0 < 0 && c1 < 0) t1 = -1; else if (c0 < 0) t0 = Math.max(t0, c0 / (c0 - c1)); else if (c1 < 0) t1 = Math.min(t1, c0 / (c0 - c1)); }
      if (t1 - t0 > 0.0005 / l) teile.push({ j, t0, t1 });
    }
    const marken = [0, ...teile.flatMap((t) => [t.t0, t.t1]), 1].sort((x, y) => x - y).filter((t, k, m) => !k || t - m[k - 1] > 0.0005 / l); if (marken.at(-1)! < 1) marken.push(1); const rand = 0.03 / l, art = f.mund?.includes(e) ? 2 : 0;
    const stueck = (t0: number, t1: number, was: (p: P2) => [number, number], w: 0 | 1 | 2, stufe?: boolean) => { const p = at(t0), q = at(t1), ya = was(p), yb = was(q); if (ya[1] - ya[0] < 0.03 && yb[1] - yb[0] < 0.03) return; out.push({ a: p, b: q, n: [nx, nz], ya, yb, art: w, von: f.art, ...(stufe && { stufe }) }); };
    let wand = -1; const zu = (bis: number) => { if (wand >= 0) stueck(Math.max(0, wand - rand), Math.min(1, bis + rand), (p) => [B(p), D(p)], art); wand = -1; };
    for (let k = 1; k < marken.length; k++) {
      const u = marken[k - 1], o = marken[k], c = at((u + o) / 2), da = teile.filter((t) => t.t0 < (u + o) / 2 && t.t1 > (u + o) / 2 && Math.abs(hoehe(fl[t.j].boden, fl[t.j].p[0], ...c) - B(c)) <= 1.6).map((t) => fl[t.j]); if (!da.length) { if (wand < 0) wand = u; continue; } zu(u);
      // höchster Boden und niedrigste Decke dahinter (die sieht man); die Kante folgt deren Neigung, waagerecht stieße sie als Strich durch Boden und Decke
      stueck(u, o, (p) => [B(p), Math.max(B(p), ...da.map((g) => hoehe(g.boden, g.p[0], ...p)))], 1, true); stueck(u, o, (p) => [Math.min(D(p), ...da.map((g) => hoehe(g.decke, g.p[0], ...p))), D(p)], 1);
    } zu(1);
  })); return out;
}

/** Halte aller Kurse im Tunnel, je Station. */
export function tiefeHalte(kurse: readonly Kurs[]): Map<string, { k: Kurs; s: number; rechts: boolean }[]> {
  const m = new Map<string, { k: Kurs; s: number; rechts: boolean }[]>(); for (const k of kurse) for (const h of k.halte) if (k.art[stelle(k, h.s).i] & Gleis.tunnel) { const l = m.get(h.name); if (l) l.push({ k, s: h.s, rechts: h.rechts }); else m.set(h.name, [{ k, s: h.s, rechts: h.rechts }]); } return m;
}

/** Offene Enden vorhandener Unterführungen, an die eine Station anschließt (`Weg.tor` in `unterwege.ts`). */
const tore = (): Fuss[] => WEGE.flatMap((w) => (w.tor ? [{ name: w.tor.station, f: w.tor.p, u: w.tor.u, y: w.tor.y, innen: [-w.tor.w / 2, w.tor.w / 2] as const, grube: null }] : []));

/** Vorab gesuchte Gänge je Station und Zugang: Ende und Bahnsteig, Punkte [x, z, …] (`stationswege.json`, geschrieben von `stationsplan.test.ts`; die Suche dauert zu lang für das Spiel). */
export type Wege = Record<string, ([string, number[]] | null)[]>;

function plane(name: string, halte: { k: Kurs; s: number; rechts: boolean }[], fertig: Wege | null): Station | null {
  const fuesse: Fuss[] = [...ABGAENGE.filter((a) => passt(name, a.name)).map((a): Fuss => ({ name: a.model, f: [a.o[0] + a.u[0] * a.ende, a.o[1] + a.u[1] * a.ende], u: a.u, y: a.y - a.t + 0.08, innen: a.innen, grube: a })), ...tore().filter((t) => passt(name, t.name))]; if (!fuesse.length) return null; const LICHT = lichte(name); fuesse.sort((a, b) => b.y - a.y); // die ebenen Gänge zuletzt, sie weichen den Rampen der anderen aus
  // Achse: Richtung des ersten Verlaufs, Mitte über alle Halte
  const lage = halte.map(({ k, s }) => stelle(k, s)), a0 = stelle(halte[0].k, halte[0].s - 15), b0 = stelle(halte[0].k, halte[0].s + 15), L = Math.hypot(b0.x - a0.x, b0.z - a0.z), d: P2 = [(b0.x - a0.x) / L, (b0.z - a0.z) / L], r: P2 = [-d[1], d[0]];
  const mitte = (f: (x: number, z: number) => number) => { const v = lage.map((p) => f(p.x - lage[0].x, p.z - lage[0].z)); return (Math.min(...v) + Math.max(...v)) / 2; }, ms = mitte((x, z) => x * d[0] + z * d[1]), mq = mitte((x, z) => x * r[0] + z * r[1]), o: P2 = [lage[0].x + d[0] * ms + r[0] * mq, lage[0].z + d[1] * ms + r[1] * mq];
  const W = (s: number, q: number): P2 => [o[0] + d[0] * s + r[0] * q, o[1] + d[1] * s + r[1] * q], S = (x: number, z: number): P2 => [(x - o[0]) * d[0] + (z - o[1]) * d[1], (x - o[0]) * r[0] + (z - o[1]) * r[1]];
  const gleise: StationsGleis[] = []; for (const { k, s, rechts } of halte) {
    const p0 = stelle(k, s - 5), p1 = stelle(k, s + 5), vor = (p1.x - p0.x) * d[0] + (p1.z - p0.z) * d[1] > 0 ? 1 : -1, s0 = S(stelle(k, s).x, stelle(k, s).z)[0];
    const q = Array.from({ length: SCHRITTE + 1 }, (_, i) => { const p = stelle(k, s + (-HALB + i * SCHRITT - s0) * vor); return S(p.x, p.z)[1]; }), m = SCHRITTE / 2, da = gleise.find((g) => Math.abs(g.q[m] - q[m]) < 1.5), lauf = { k, s: s - s0 * vor, vor: vor as 1 | -1 }; if (!da) gleise.push({ q, seite: (vor * (rechts ? 1 : -1)) as 1 | -1, kurse: [lauf], a: [], b: [], wa: true, wb: true }); else if (!da.kurse.some((c) => c.k === k)) da.kurse.push(lauf);
  }
  const m = SCHRITTE / 2; gleise.sort((a, b) => a.q[m] - b.q[m]);
  const tief = Math.min(...fuesse.map((f) => f.y)), direkt = tief - Math.max(...lage.map((p) => p.y)) < 2.5, y0 = tief - (direkt ? HOCH : OBEN), steig = y0 + HOCH, ebene = direkt ? steig : y0 + OBEN, fl: Flaeche[] = [], steige: Station['steige'] = [];
  // Halle: Tröge und Bahnsteige, je Schritt ein Viereck
  const grenzen: { art: 'steig' | 'gleis'; a: number[]; b: number[]; insel?: boolean }[] = [];
  gleise.forEach((g, i) => {
    const vor = gleise[i - 1], nach = gleise[i + 1], bei = (o: StationsGleis | undefined, s: 1 | -1) => o && Math.abs(o.q[m] - g.q[m]) < 6 && o.seite === s, halb = (o: StationsGleis) => g.q.map((q, j) => (q + o.q[j]) / 2);
    g.wa = g.seite < 0 || !bei(vor, -1); g.wb = g.seite > 0 || !bei(nach, 1);
    g.a = g.seite < 0 ? g.q.map((q) => q - KANTE) : g.wa ? g.q.map((q) => q - 2.3) : halb(vor!); g.b = g.seite > 0 ? g.q.map((q) => q + KANTE) : g.wb ? g.q.map((q) => q + 2.3) : halb(nach!); grenzen.push({ art: 'gleis', a: g.a, b: g.b });
    if (g.seite > 0) { const kante = g.q.map((q) => q + KANTE); if (nach && nach.seite < 0) grenzen.push({ art: 'steig', a: kante, b: nach.q.map((q) => q - KANTE), insel: true }); else { const w = Math.max(...kante) + STEIG; grenzen.push({ art: 'steig', a: kante, b: kante.map(() => w) }); } }
    else if (!(vor && vor.seite > 0)) { const kante = g.q.map((q) => q - KANTE), w = Math.min(...kante) - STEIG; grenzen.push({ art: 'steig', a: kante.map(() => w), b: kante }); }
  });
  for (const g of grenzen) { if (g.art === 'steig') steige.push({ a: g.a, b: g.b, insel: !!g.insel }); for (let i = 0; i < SCHRITTE; i++) { const s = -HALB + i * SCHRITT, y = g.art === 'steig' ? steig : y0 + TROG, mund = g.art === 'gleis' ? [...(i === 0 ? [3] : []), ...(i === SCHRITTE - 1 ? [1] : [])] : []; fl.push(flaeche(g.art, [W(s, g.a[i]), W(s + SCHRITT, g.a[i + 1]), W(s + SCHRITT, g.b[i + 1]), W(s, g.b[i])], eben(y), eben(y0 + DECKE), mund.length ? { mund } : {})); } }
  // Enden: Treppe je Bahnsteig, darüber quer der Verteiler
  const gruben = fuesse.flatMap((f) => (f.grube ? [f.grube] : [])), lauf = direkt ? 0 : (ebene - steig) * LAUF, enden = [-1, 1].map((e) => {
    const i = e < 0 ? 0 : SCHRITTE, tr = steige.map((g) => { const c = (g.a[i] + g.b[i]) / 2, links = grenzen.some((q) => q.art === 'gleis' && Math.abs(q.b[i] - g.a[i]) < 0.01), rechts = grenzen.some((q) => q.art === 'gleis' && Math.abs(q.a[i] - g.b[i]) < 0.01); return g.insel ? [c - 2.3, c + 2.3] : [g.a[i] + (links ? 0.75 : 0), g.b[i] - (rechts ? 0.75 : 0)]; });
    const q0 = Math.min(...tr.map((t) => t[0])), q1 = Math.max(...tr.map((t) => t[1])), s1 = HALB + lauf, s2 = s1 + (direkt ? 3 : TIEF);
    const gut = direkt || !gruben.some((a) => { for (let x = -(a.vor ?? 0); x <= a.ende; x += 0.5) for (const v of [a.innen[0], (a.innen[0] + a.innen[1]) / 2, a.innen[1]]) { const [s, q] = S(a.o[0] + a.u[0] * x - a.u[1] * v, a.o[1] + a.u[1] * x + a.u[0] * v); if (s * e > HALB + lauf * 0.3 && s * e < s2 + 0.6 && q > q0 - 0.6 && q < q1 + 0.6) return true; } return false; }); return { e, tr, gut, halle: (direkt ? tr : [[q0, q1]]).map(([a, b]) => ({ s1, s2, a, b })) };
  });
  // Gänge: von jedem Fuß in den näheren Verteiler; wo ein Schacht von oben hineinragt, bleibt das Ende zu
  const abstand = GANG / 2 + 0.35, hq = Math.max(...steige.flatMap((g) => [...g.a, ...g.b].map(Math.abs)));
  const nah = WEGE.map((w, i) => ({ w, i })).filter(({ w }) => w.tor && passt(name, w.tor.station)), schaechte = [...gruben, ...TREPPEN.filter((t) => nah.some((q) => q.i === t.weg))];
  const zu = (x: number, z: number) => {
    for (const { w } of nah) for (const a of w.achsen) for (let i = 1; i < a.p.length; i++) { const [ax, az] = a.p[i - 1], dx = a.p[i][0] - ax, dz = a.p[i][1] - az, k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); if (Math.hypot(ax + dx * k - x, az + dz * k - z) < (a.w ?? w.w) / 2 + (a === w.achsen.at(-1) ? 0.3 : abstand)) return true; }
    for (const a of schaechte) { const dx = x - a.o[0], dz = z - a.o[1], s = dx * a.u[0] + dz * a.u[1], v = dz * a.u[0] - dx * a.u[1]; if (s > -(a.vor ?? 0) - 0.4 - abstand && s < a.ende + abstand && v > a.innen[0] - abstand && v < a.innen[1] + abstand) return true; }
    const [s, q] = S(x, z), as = Math.abs(s); if (direkt) return as < HALB + abstand && Math.abs(q) < hq + abstand; return enden[s < 0 ? 0 : 1].tr.some(([a, b]) => as > HALB && as < HALB + lauf + abstand && q > a - abstand && q < b + abstand);
  };
  const start = fuesse.map((f): P2 => [f.f[0] + f.u[0] * 2.6, f.f[1] + f.u[1] * 2.6]), ecken = [...start, W(-60, -15), W(-60, 15), W(60, -15), W(60, 15)], box = [Math.min(...ecken.map((p) => p[0])) - 12, Math.min(...ecken.map((p) => p[1])) - 12, Math.max(...ecken.map((p) => p[0])) + 12, Math.max(...ecken.map((p) => p[1])) + 12] as const;
  const sperren: { v?: Int8Array } = {}, wege: Station['wege'] = [], gesucht: Wege[string] = [], benutzt = new Set<string>(); fuesse.forEach((f, i) => {
    let n: P2[] | null = null, wo = '', l0 = Infinity; const vorab = fertig?.[name]?.[i]; if (vorab) { wo = vorab[0]; n = Array.from({ length: vorab[1].length / 2 }, (_, k): P2 => [vorab[1][k * 2], vorab[1][k * 2 + 1]]); } const hoch = fertig || f.y > ebene + 0.1 ? [] : fl.filter((g) => g.art === 'gang' && g.p.some((q) => hoehe(g.boden, g.p[0], ...q) > f.y + 0.25)).map((g) => ({ ...g, m: [0, 1].map((c) => g.p.reduce((s, q) => s + q[c], 0) / g.p.length), R: Math.max(...g.p.map((q) => Math.hypot(q[0] - g.p[0][0], q[1] - g.p[0][1]))) + abstand })), sperrt = (x: number, z: number) => zu(x, z) || hoch.some((g) => Math.hypot(x - g.m[0], z - g.m[1]) < g.R && Array.from({ length: 8 }, (_, k) => k * Math.PI / 4).some((w) => { const X = x + Math.cos(w) * abstand, Z = z + Math.sin(w) * abstand; return drin(g.p, X, Z) && hoehe(g.boden, g.p[0], X, Z) > f.y + 0.25; }));
    if (!fertig) for (const [ei, e] of enden.entries()) if (e.gut) e.halle.forEach((h, hi) => { const p = weg(start[i], (x, z) => { const [s, q] = S(x, z); return s * e.e > h.s1 + (direkt ? 1.2 : 1.7) && s * e.e < h.s2 - (direkt ? 0.4 : 1.7) && q > h.a + 1.7 && q < h.b - 1.7; }, hoch.length ? sperrt : zu, box, hoch.length ? {} : sperren); if (!p) return; let l = 0; for (let k = 1; k < p.length; k++) l += Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1]); if (l < l0) { l0 = l; n = p.map(([x, z]): P2 => [Math.round(x * 100) / 100, Math.round(z * 100) / 100]); wo = `${ei}${hi}`; } });
    const p = n as P2[] | null; gesucht.push(p && [wo, p.flat()]); if (!p) return; benutzt.add(wo); wege.push({ zu: f.name, p: [f.f, ...p] }); fl.push(streifen('gang', f.f, [f.f[0] + f.u[0] * 2.6, f.f[1] + f.u[1] * 2.6], f.innen, f.y, f.y, f.y + LICHT, f.y + LICHT, [3]));
    let y = f.y; for (let k = 0; k < p.length - 1; k++) {
      const a = p[k], b = p[k + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), t: P2 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], at = (s: number): P2 => [a[0] + t[0] * s, a[1] + t[1] * s], R = GANG / 2, hang = Math.max(0, l - 2 * R), dy = Math.sign(ebene - y) * Math.min(Math.abs(ebene - y), hang * 0.12), H = [-R, R] as const; fl.push(achteck(a, R, y, LICHT));
      if (Math.abs(dy) < 0.005) fl.push(streifen('gang', a, b, H, y, y, y + LICHT, y + LICHT)); else { const m = Math.min(hang, Math.abs(dy) / 0.06), y1 = y + dy; fl.push(streifen('gang', a, at(R), H, y, y, y + LICHT, y + LICHT), streifen('gang', at(R), at(R + m), H, y, y1, y + LICHT, y1 + LICHT), streifen('gang', at(R + m), b, H, y1, y1, y1 + LICHT, y1 + LICHT)); y = y1; }
    }
  });
  for (const [ei, e] of enden.entries()) for (const [hi, h] of e.halle.entries()) { if (!benutzt.has(`${ei}${hi}`)) continue; fl.push(streifen('verteiler', W(e.e * h.s1, 0), W(e.e * h.s2, 0), e.e > 0 ? [h.a, h.b] : [-h.b, -h.a], ebene, ebene, ebene + (direkt ? DECKE - HOCH : LICHT), ebene + (direkt ? DECKE - HOCH : LICHT))); if (!direkt) for (const [a, b] of e.tr) fl.push(streifen('treppe', W(e.e * HALB, 0), W(e.e * h.s1, 0), e.e > 0 ? [a, b] : [-b, -a], steig, ebene, steig + 2.95, ebene + LICHT)); }
  // Bänke: an der Wand der Seitenbahnsteige, auf Inseln neben der Mitte
  const waende = kanten(fl), baenke: Station['baenke'] = []; for (const g of steige) for (const s of g.insel ? [-21, 0, 21] : [-26, -13, 0, 13, 26]) { const i = Math.round((s + HALB) / SCHRITT), wandB = !gleise.some((t) => Math.abs(t.q[i] + g.b[i] * -1) < KANTE + 0.1), n = wandB ? -1 : 1, q = g.insel ? (g.a[i] + g.b[i]) / 2 + 1.7 : wandB ? g.b[i] - 0.05 : g.a[i] + 0.05; baenke.push({ s, q, n }); const e = [W(s - BANK, q), W(s + BANK, q), W(s + BANK, q + n * 0.55), W(s - BANK, q + n * 0.55)], y = [steig, steig + 0.5] as const, c = W(s, q + n * 0.27); for (let k = 0; k < 4; k++) { const a = e[k], b = e[(k + 1) % 4], l = Math.hypot(b[0] - a[0], b[1] - a[1]); let nx = (b[1] - a[1]) / l, nz = -(b[0] - a[0]) / l; if ((a[0] - c[0]) * nx + (a[1] - c[1]) * nz < 0) { nx = -nx; nz = -nz; } waende.push({ a, b, n: [nx, nz], ya: y, yb: y, art: 3, von: 'steig' }); } }
  return { name, o, d, r, baenke, y0, steig, ebene, licht: LICHT, gleise, flaechen: fl, waende, wege, gesucht, tore: fuesse.map((f) => ({ p: f.f, u: f.u, innen: f.innen })), steige, kreis: Math.max(...fl.flatMap((f) => f.p.map((p) => Math.hypot(p[0] - o[0], p[1] - o[1])))) + 1 };
}

/** Zieht die Gleise aller Kurse in den Stationen auf eine Höhe: auf `EBEN` m um die Mitte genau, dann weich bis `AUS`, nie außerhalb der Tunnel. */
const EBEN = HALB + 3, AUS = 125, weich = (t: number) => { const u = Math.max(0, Math.min(1, t)); return u * u * (3 - 2 * u); };
function ebnen(st: Station, halte: { k: Kurs; s: number }[]) {
  for (const { k } of halte) {
    const n = k.s.length, off = Array.from({ length: n }, () => 0); let c = -1, d0 = 6; for (const h of halte) if (h.k === k) for (let i = 0; i < n; i++) if (Math.abs(k.s[i] - h.s) < d0) { d0 = Math.abs(k.s[i] - h.s); c = h.s; } if (c < 0) continue;
    const portal = (dir: 1 | -1) => { for (let m = 0; m < AUS + 60; m += 2) if (c + dir * m < 0 || c + dir * m > k.lang) return Infinity; else if (!(k.art[stelle(k, c + dir * m).i] & Gleis.tunnel)) return m; return Infinity; }, e = { [1]: Math.min(AUS, portal(1)), [-1]: Math.min(AUS, portal(-1)) };
    for (let i = 0; i < n; i++) { const m = k.s[i] - c, l = e[m < 0 ? -1 : 1]; if (Math.abs(m) < l) off[i] = 1 - weich((Math.abs(m) - EBEN) / Math.max(1, l - EBEN)); } for (let i = 0; i < n; i++) if (off[i]) k.y[i] += (st.y0 - k.y[i]) * off[i];
  }
}

/** Alle Stationen mit Zugängen; zieht dabei die Gleise darin auf ihre Höhe. */
export function planeStationen(kurse: readonly Kurs[], fertig: Wege | null = null): Station[] {
  const out: Station[] = []; for (const [name, halte] of tiefeHalte(kurse)) { const st = plane(name, halte, fertig); if (!st) continue; ebnen(st, halte.filter((h, i) => halte.findIndex((q) => q.k === h.k) === i)); out.push(st); } return out;
}

/** Boden der Station für etwas in Höhe `y` (der höchste, den es erreicht) oder null: nicht darin, darüber oder darunter. */
export function stationsBoden(st: Station, x: number, z: number, y: number): number | null {
  if (Math.abs(x - st.o[0]) > st.kreis || Math.abs(z - st.o[1]) > st.kreis || y < st.y0 - 3) return null; let best: number | null = null;
  for (const f of st.flaechen) { const p = f.p[0], b = hoehe(f.boden, p, x, z); if (b > y + 1.5 || (best !== null && b <= best) || y > hoehe(f.decke, p, x, z) + 0.2 || !drin(f.p, x, z, 0.02)) continue; best = b; } return best;
}
/** Schiebt einen Kreis (Radius `r`, Füße in Höhe `y`) von den Wänden weg. */
export function stationsStoss(st: Station, x: number, z: number, r: number, y: number): { x: number; z: number } | null {
  let px = 0, pz = 0, hit = false; for (let runde = 0; runde < 3; runde++) {
    let neu = false; for (const w of st.waende) {
      if (w.art === 1) continue; const [ax, az] = w.a, ex = w.b[0] - ax, ez = w.b[1] - az, l2 = ex * ex + ez * ez, X = x + px - ax, Z = z + pz - az, k = Math.max(0, Math.min(1, (X * ex + Z * ez) / l2)), u = w.ya[0] + (w.yb[0] - w.ya[0]) * k, o = w.ya[1] + (w.yb[1] - w.ya[1]) * k; if (y > o - 0.3 || y + 1.7 < u) continue;
      const dx = X - ex * k, dz = Z - ez * k, innen = dx * w.n[0] + dz * w.n[1], d = Math.hypot(dx, dz); if (d >= r && !(innen < 0 && innen > -0.45 && k > 0 && k < 1)) continue;
      if (k > 0 && k < 1) { if (innen < -0.45) continue; px += w.n[0] * (r - innen); pz += w.n[1] * (r - innen); } else { if (d < 1e-4 || innen < 0) continue; px += (dx / d) * (r - d); pz += (dz / d) * (r - d); } neu = hit = true;
    } if (!neu) break;
  } return hit ? { x: px, z: pz } : null;
}
/** Erster Treffer eines Strahls auf Wände, Böden und Decken. */
export function stationsStrahl(st: Station, r: { ox: number; oy: number; oz: number; dx: number; dy: number; dz: number }, maxT: number): number | null {
  let best = maxT, hit = false; const nimm = (t: number) => { if (t > 0.01 && t < best) { best = t; hit = true; } };
  for (const w of st.waende) { if (w.art === 3) continue; const v = r.dx * w.n[0] + r.dz * w.n[1]; if (v >= -1e-6) continue; const t = ((w.a[0] - r.ox) * w.n[0] + (w.a[1] - r.oz) * w.n[1]) / v; if (t <= 0 || t >= best) continue; const ex = w.b[0] - w.a[0], ez = w.b[1] - w.a[1], k = ((r.ox + r.dx * t - w.a[0]) * ex + (r.oz + r.dz * t - w.a[1]) * ez) / (ex * ex + ez * ez), y = r.oy + r.dy * t; if (k < -0.001 || k > 1.001 || y < w.ya[0] + (w.yb[0] - w.ya[0]) * k || y > w.ya[1] + (w.yb[1] - w.ya[1]) * k) continue; nimm(t); }
  for (const f of st.flaechen) for (const [e, s] of [[f.boden, -1], [f.decke, 1]] as const) { const v = r.dy - e[1] * r.dx - e[2] * r.dz; if (v * s <= 1e-6) continue; const t = (hoehe(e, f.p[0], r.ox, r.oz) - r.oy) / v; if (t > 0 && t < best && drin(f.p, r.ox + r.dx * t, r.oz + r.dz * t)) nimm(t); }
  return hit ? best : null;
}
