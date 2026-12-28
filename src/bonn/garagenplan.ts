/**
 * Befahrbare Parkhäuser und Tiefgaragen in Bonn, rein gerechnet: Aus Einfahrt, Rechteck und Zahl der Ebenen (`garagen.json` aus `scripts/bonn/garagen.mjs`) entstehen
 * Fahrgassen, Stellplätze, Stützen und Rampen. Lage und Grundriss sind echt, die Einteilung innen ist frei gewählt. Bild, Fahren, Kamera und Kugeln benutzen denselben Plan.
 *
 * Eigenes Maß einer Anlage: u quer zur Einfahrt (rechts für den, der von innen hinaussieht), w hinein, y Höhe. Einfahrt bei u = 0, w = 0.
 */
export interface Anlage {
  x: number; z: number; /** Straße vor dem Tor */ y: number; /** Außenrichtung */ ry: number; art: 'haus' | 'tief'; /** Portal mit zwei Spuren, eine Spur, eingehauste Rampe */ tor: 'breit' | 'eng' | 'rampe';
  /** Halle in u und w; bei Tiefgaragen endet bei `w0` die Rampe von der Straße */ u0: number; u1: number; w0: number; w1: number; /** Ebenen, Abstand und tiefster Boden */ n: number; h: number; unten: number;
}
/** Kasten in u, w und y. */
export interface Kiste { u0: number; u1: number; w0: number; w1: number; y0: number; y1: number }
export interface Platz { u: number; w: number; k: number; /** Drehung im eigenen Maß: Richtung [u, w], in die der Wagen zeigt */ du: number; dw: number; nr: number }
/** Rampe zwischen den Ebenen: Streifen, dessen Höhe entlang `achse` von `von` nach `bis` um eine Ebene steigt. */
export interface Rampe { u0: number; u1: number; w0: number; w1: number; achse: 'u' | 'w'; von: number; bis: number }
export interface Plan extends Anlage {
  s: number; c: number; /** halbe Breite des Tors */ tb: number; rampe: Rampe | null; plaetze: Platz[]; stuetzen: Kiste[]; waende: Kiste[]; /** Mittellinien der Fahrgassen [u0, w0, u1, w1] */ gassen: [number, number, number, number][];
  /** Entfernteste Ecke von der Einfahrt */ kreis: number; /** Oberkante des Innenraums */ oben: number;
}
/** Stellplatz, Fahrgasse, Rampe zwischen den Ebenen (Länge) und lichter Abstand der Decke unter der nächsten Ebene. */
export const TIEF = 5, BREIT = 2.5, GASSE = 6, LAUF = 18, DECKE = 0.25;
/** Lichte Höhe von Tor und Zufahrt. */
export const TORHOEHE = 2.42;
const ENDE = 6.5, STUETZE = 0.2, /** freier Platz vor und hinter der Rampe */ VOR = 7.5;

export const ebene = (p: Anlage, k: number) => p.unten + k * p.h;
/** Ebene, auf der man hereinkommt. */
export const eingang = (p: Anlage) => (p.art === 'haus' ? 0 : p.n - 1);
export const welt = (p: Plan, u: number, w: number): [number, number] => [p.x + u * p.c - w * p.s, p.z - u * p.s - w * p.c];
export const lokal = (p: Plan, x: number, z: number): [number, number] => { const a = x - p.x, b = z - p.z; return [a * p.c - b * p.s, -(a * p.s + b * p.c)]; };

export function plane(a: Anlage): Plan {
  const tb = a.tor === 'breit' ? 3.35 : 1.75, U = a.u1 - a.u0, W = a.w1 - a.w0, laengs = W >= U, L = Math.max(U, W), B = Math.min(U, W), oben = ebene(a, a.n - 1) + a.h - DECKE, voll = { y0: a.unten - 2, y1: oben + 1 };
  const zwei = B >= 27.5, kern = zwei ? B - 2 * TIEF - 2 * GASSE : 0;
  // Die Reihe gegenüber der Einfahrt trägt die Rampe: q läuft von der Seite des Tors weg
  const torQ = laengs ? -a.u0 : 0, um = laengs && !zwei && torQ > B / 2 + 0.01, zu = (s: number, q: number): [number, number] => { const e = um ? B - q : q; return laengs ? [a.u0 + e, a.w0 + s] : [a.u0 + s, a.w0 + e]; };
  const kiste = (s0: number, s1: number, q0: number, q1: number, y0: number, y1: number): Kiste => { const [p, r] = zu(s0, q0), [t, v] = zu(s1, q1); return { u0: Math.min(p, t), u1: Math.max(p, t), w0: Math.min(r, v), w1: Math.max(r, v), y0, y1 }; };
  // Rampe
  let rampe: Rampe | null = null, s0 = 0; const rq: [number, number] = zwei ? (kern > 7 ? [B / 2 - 3, B / 2 + 3] : [TIEF + GASSE, B - TIEF - GASSE]) : [B - TIEF, B], n = L >= LAUF + 14 && (zwei || B >= 15.4) ? a.n : 1;
  if (n > 1) { s0 = (L - LAUF) / 2; const k = kiste(s0, s0 + LAUF, rq[0], rq[1], 0, 0), achse = laengs ? 'w' : 'u'; rampe = { u0: k.u0, u1: k.u1, w0: k.w0, w1: k.w1, achse, von: achse === 'w' ? k.w0 : k.u0, bis: achse === 'w' ? k.w1 : k.u1 }; }
  // Wände: außen einen Meter dick, damit nichts hindurchrutscht
  const waende: Kiste[] = [{ u0: a.u0 - 1, u1: a.u0, w0: a.w0 - 1, w1: a.w1 + 1, ...voll }, { u0: a.u1, u1: a.u1 + 1, w0: a.w0 - 1, w1: a.w1 + 1, ...voll }, { u0: a.u0 - 1, u1: a.u1 + 1, w0: a.w1, w1: a.w1 + 1, ...voll }], tw = a.w0, e = ebene(a, eingang(a));
  waende.push({ u0: a.u0 - 1, u1: -tb, w0: tw - 1, w1: tw, ...voll }, { u0: tb, u1: a.u1 + 1, w0: tw - 1, w1: tw, ...voll }); if (n > 1) waende.push(a.art === 'haus' ? { u0: -tb, u1: tb, w0: tw - 1, w1: tw, y0: e + TORHOEHE, y1: voll.y1 } : { u0: -tb, u1: tb, w0: tw - 1, w1: tw, y0: voll.y0, y1: e - 0.4 });
  waende.push({ u0: -tb - 1, u1: -tb, w0: -1.2, w1: tw, ...voll, y1: a.y + 3 }, { u0: tb, u1: tb + 1, w0: -1.2, w1: tw, ...voll, y1: a.y + 3 }); // Zufahrt und Portal
  if (a.tor === 'breit') waende.push({ u0: -0.6, u1: 0.6, w0: -1.2, w1: 0, y0: a.y - 1, y1: a.y + 1.1 });
  if (rampe) { // Wände neben der Rampe, Abschluss unter ihrem oberen und über ihrem unteren Ende
    const h0 = ebene(a, 0), h1 = ebene(a, n - 1); for (const q of rq) if (q > 0.1 && q < B - 0.1) waende.push(kiste(s0, s0 + LAUF, q - 0.1, q + 0.1, voll.y0, voll.y1));
    waende.push(kiste(s0 + LAUF - 0.1, s0 + LAUF + 0.1, rq[0], rq[1], voll.y0, h0 + a.h - 1.2), kiste(s0 - 0.1, s0 + 0.1, rq[0], rq[1], h1 - 0.6, voll.y1));
    if (zwei && kern > 7) for (const [q0, q1] of [[TIEF + GASSE, rq[0]], [rq[1], B - TIEF - GASSE]]) waende.push(kiste(s0, s0 + LAUF, q0, q1, voll.y0, voll.y1));
  }
  // Stellplätze: Reihen an den Längswänden, dazu eine oder zwei im Kern
  const plaetze: Platz[] = [], stuetzen: Kiste[] = [], reihen: { q0: number; vorn: 1 | -1; s0: number; s1: number; kern?: true }[] = [{ q0: 0, vorn: 1, s0: 0.6, s1: L - 0.6 }];
  if (zwei) { reihen.push({ q0: B - TIEF, vorn: -1, s0: 0.6, s1: L - 0.6 }); if (kern >= 10) reihen.push({ q0: B / 2 - TIEF, vorn: -1, s0: ENDE, s1: L - ENDE, kern: true }, { q0: B / 2, vorn: 1, s0: ENDE, s1: L - ENDE, kern: true }); else reihen.push({ q0: B / 2 - TIEF / 2, vorn: 1, s0: ENDE, s1: L - ENDE, kern: true }); }
  else if (B >= 15.4) reihen.push({ q0: B - TIEF, vorn: -1, s0: 0.6, s1: L - 0.6, kern: true });
  const frei = (k: Kiste, r: number) => !(k.u1 > -tb - r && k.u0 < tb + r && k.w0 < a.w0 + ENDE); // Weg vom Tor in die Gasse
  for (let k = 0; k < n; k++) { let nr = 0; for (const r of reihen) {
    const m = Math.floor((r.s1 - r.s0) / BREIT), a0 = r.s0 + (r.s1 - r.s0 - m * BREIT) / 2; for (let i = 0; i <= m; i++) {
      const s = a0 + i * BREIT, sperre = (x0: number, x1: number) => !!rampe && !!r.kern && x1 > s0 - VOR && x0 < s0 + LAUF + VOR;
      if (i % 3 === 0 && !sperre(s, s)) { const q = r.vorn > 0 ? r.q0 + TIEF - 0.6 : r.q0 + 0.6, st = kiste(s - STUETZE, s + STUETZE, q - STUETZE, q + STUETZE, ebene(a, k), ebene(a, k) + a.h - DECKE); if (k !== eingang(a) || frei(st, 0.5)) stuetzen.push(st); }
      if (i === m || sperre(s, s + BREIT)) continue; const f = kiste(s, s + BREIT, r.q0, r.q0 + TIEF, 0, 0); if (k === eingang(a) && !frei(f, 0.2)) continue;
      const [ua, wa] = zu(0, 0), [ub, wb] = zu(0, r.vorn); plaetze.push({ u: (f.u0 + f.u1) / 2, w: (f.w0 + f.w1) / 2, k, du: ub - ua, dw: wb - wa, nr: ++nr });
    } } }
  const gq = zwei ? [TIEF + GASSE / 2, B - TIEF - GASSE / 2] : [B >= 15.4 ? B / 2 : (TIEF + B) / 2], gassen = gq.map((q) => [...zu(0.5, q), ...zu(L - 0.5, q)] as [number, number, number, number]); if (zwei) for (const s of [ENDE / 2, L - ENDE / 2]) gassen.push([...zu(s, TIEF), ...zu(s, B - TIEF)] as [number, number, number, number]);
  return { ...a, n, s: Math.sin(a.ry), c: Math.cos(a.ry), tb, rampe, plaetze, stuetzen, waende, gassen, oben: ebene(a, n - 1) + a.h - DECKE, kreis: Math.max(...[a.u0, a.u1].flatMap((u) => [Math.hypot(u, a.w0), Math.hypot(u, a.w1)])) + 2 };
}

const inHalle = (p: Plan, u: number, w: number) => u >= p.u0 && u <= p.u1 && w >= p.w0 && w <= p.w1;
/** Boden der Zufahrt zwischen Tor und Halle. */
export const zufahrt = (p: Plan, w: number) => p.y + ((ebene(p, eingang(p)) - p.y) * Math.max(0, Math.min(1, w / (p.w0 || 1))));
/** Höhe der Rampe über der unteren Ebene (0..h), null daneben. */
export function steigung(p: Plan, u: number, w: number): number | null { const r = p.rampe; return !r || u < r.u0 || u > r.u1 || w < r.w0 || w > r.w1 ? null : (p.h * ((r.achse === 'u' ? u : w) - r.von)) / (r.bis - r.von); }
/** Boden im eigenen Maß für etwas in Höhe `y`: die höchste Fläche, die es erreicht; null = nicht in der Anlage. */
export function bodenIn(p: Plan, u: number, w: number, y: number): number | null {
  if (w >= 0 && w < p.w0 && Math.abs(u) <= p.tb) { const f = zufahrt(p, w); return y < f + 1.9 && y > f - 2.5 ? f : null; }
  if (!inHalle(p, u, w) || y > p.oben || y < p.unten - 2.5) return null; const t = steigung(p, u, w), o = p.unten + (t ?? 0), m = t === null ? p.n - 1 : p.n - 2; let k = 0; while (k < m && o + (k + 1) * p.h <= y + 1.5) k++; return o + k * p.h;
}
export const bodenAn = (p: Plan, x: number, z: number, y: number) => bodenIn(p, ...lokal(p, x, z), y);
/** Gelten hier die Wände der Anlage? Auch im Portal vor dem Tor, sonst stünde man an der Hauswand. */
const gilt = (p: Plan, u: number, w: number, y: number) => bodenIn(p, u, w, y) !== null || (w < 0 && w > -2.2 && Math.abs(u) < p.tb && Math.abs(y - p.y) < 1.8);

/** Verschiebung eines Kreises aus Wänden und Stützen; undefined = nicht in der Anlage. */
export function stossAn(p: Plan, x: number, z: number, r: number, y: number): { x: number; z: number } | null | undefined {
  const [u, w] = lokal(p, x, z); if (!gilt(p, u, w, y)) return undefined; let a = u, b = w, hit = false;
  for (let lauf = 0; lauf < 2; lauf++) for (const l of [p.waende, p.stuetzen]) for (const k of l) {
    if (y + 1.2 < k.y0 || y + 0.3 > k.y1 || a < k.u0 - r || a > k.u1 + r || b < k.w0 - r || b > k.w1 + r) continue; const nu = Math.max(k.u0, Math.min(k.u1, a)), nw = Math.max(k.w0, Math.min(k.w1, b)), du = a - nu, dw = b - nw, d = Math.hypot(du, dw);
    if (d >= r) continue; hit = true; if (d > 1e-6) { a = nu + (du / d) * r; b = nw + (dw / d) * r; continue; }
    const wege = [a - k.u0, k.u1 - a, b - k.w0, k.w1 - b], i = wege.indexOf(Math.min(...wege)); if (i === 0) a = k.u0 - r; else if (i === 1) a = k.u1 + r; else if (i === 2) b = k.w0 - r; else b = k.w1 + r;
  }
  return hit ? { x: (a - u) * p.c - (b - w) * p.s, z: -(a - u) * p.s - (b - w) * p.c } : null;
}

/** Entfernung bis zu Wand, Stütze, Boden oder Decke für einen Strahl, der in der Anlage beginnt; null = freie Bahn oder zum Tor hinaus. */
export function strahlAn(p: Plan, r: { ox: number; oy: number; oz: number; dx: number; dy: number; dz: number }, maxT: number): number | null {
  const [u, w] = lokal(p, r.ox, r.oz), du = r.dx * p.c - r.dz * p.s, dw = -(r.dx * p.s + r.dz * p.c); if (!gilt(p, u, w, r.oy - 0.5) && bodenIn(p, u, w, r.oy - 1.4) === null) return null;
  let best = maxT; for (const l of [p.waende, p.stuetzen]) for (const k of l) { let a = 0, b = best; for (const [o, d, lo, hi] of [[u, du, k.u0, k.u1], [w, dw, k.w0, k.w1], [r.oy, r.dy, k.y0, k.y1]]) { if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) { b = -1; break; } continue; } const t0 = (lo - o) / d, t1 = (hi - o) / d; a = Math.max(a, Math.min(t0, t1)); b = Math.min(b, Math.max(t0, t1)); } if (a <= b && a < best) best = a; }
  for (let t = 0.2; t < best; t += 0.2) { // Boden und Decke
    const a = u + du * t, b = w + dw * t, y = r.oy + r.dy * t; if (b < 0) return best < maxT ? best : null; const f = bodenIn(p, a, b, y); if (f === null) return t; const decke = b < p.w0 ? f + TORHOEHE : f + p.h - DECKE; if (y < f || y > decke) return t;
  }
  return best < maxT ? best : null;
}
