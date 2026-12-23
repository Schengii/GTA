import { KIND, type Kind, type Mesher, type ProfilePoint } from '../render/mesher';
import { DECK_AISLE, DECK_CAP, DECK_GAP, DECK_LEVELS, DECK_RISE, ROAD, SIDEWALK_H, type SiteSpot } from './city';
import { FB, FB_DECK, FB_REACH } from './footbridge';
import type { ModelKit } from './modelKit';
import { hashCoords } from './rng';

/**
 * Sichtbares Parkhaus und sichtbare Fußgängerbrücke (nachgeladen, Teil der Grundstücksnetze in `lotScene.ts`). Höhen, Hindernisse,
 * Schilder und Leuchtflächen bleiben in `city.ts` bzw. `footbridge.ts`; beide Seiten nutzen dieselben Maße. Rein.
 */
type V3 = [number, number, number];
/** Gruppe um (x, z) mit Radius r: `far` zeichnet die einfachen Teile, `near` stellt die Modelle auf (`swapper` in `siteDetail.ts`). */
export type Swap = (x: number, z: number, r: number, far: () => void, near: (k: ModelKit) => void) => void;
const H = SIDEWALK_H, C = KIND.concrete;

const SLAB = 0xaaa79e, EDGE = 0xc2beb3, COAT = 0x777c80, RAMP = 0x565a60, LINE = 0xe8e8e0, STEEL = 0x4a5259, RAILING = 0x9aa1a7, FIN = [0xa9c2a6, 0xc3d3bb, 0xdcdfd0, 0xeeeae0];

/** Parkhaus: beschichtete Decken, glatte Rampe, Betonbrüstung mit Geländer, Lamellenfassade, Leuchten, Einfahrt mit Schranke. */
export function parkingDeck(m: Mesher, s: SiteSpot, sw: Swap = (_x, _z, _r, far) => far()) {
  const { x, z } = s, half = s.w / 2, A = DECK_AISLE, top = H + DECK_LEVELS * DECK_RISE, strip = half - A, x1 = x - half + DECK_CAP, x0 = x + half;
  const flat = (cx: number, cz: number, w: number, d: number, y: number, color: number, kind: Kind = KIND.asphalt) => m.quad([cx - w / 2, y, cz + d / 2], [cx + w / 2, y, cz + d / 2], [cx + w / 2, y, cz - d / 2], [cx - w / 2, y, cz - d / 2], color, kind);
  const slab = (cx: number, cz: number, w: number, d: number, y: number) => {
    m.box(cx, y - 0.4, cz, w, 0.4, d, EDGE, C); flat(cx, cz, w - 0.5, d - 0.5, y + 0.004, y < top - 1 ? 0x858a8f : COAT, y < top - 1 ? KIND.ceiling : KIND.asphalt); // Zwischenebene: von den Deckenleuchten erhellt
    m.quad([cx - w / 2, y - 0.4, cz - d / 2], [cx + w / 2, y - 0.4, cz - d / 2], [cx + w / 2, y - 0.4, cz + d / 2], [cx - w / 2, y - 0.4, cz + d / 2], SLAB, KIND.ceiling);
  };
  const stalls = Math.floor((s.w - 2) / 2.6), sx0 = x - (stalls * 2.6) / 2;
  for (const e of [-1, 1]) { for (let n = 0; n <= stalls; n++) flat(sx0 + n * 2.6, z + e * 5.4, 0.1, 5, H + 0.056, LINE, KIND.ceiling); flat(x, z + e * 7.9, stalls * 2.6, 0.1, H + 0.056, LINE, KIND.ceiling); }
  for (let lv = 1; lv <= DECK_LEVELS; lv++) for (const e of [-1, 1]) {
    const y = H + lv * DECK_RISE, cz = z + e * (A + strip / 2);
    slab(x, cz, s.w, strip, y);
    for (let k = 1; k < 4; k++) m.box(x - half + (s.w * k) / 4, y - 0.75, cz, 0.3, 0.35, strip - 0.4, SLAB, KIND.ceiling, 0, true); // Unterzüge
    const run = s.w - 1.2, parts = Math.round(run / 2.6), pz = z + e * (half - 1.4);
    sw(x, pz, half * 0.7, () => { m.rod([x - half + 0.6, y - 0.55, z + e * (half - 1.4)], [x0 - 0.6, y - 0.55, z + e * (half - 1.4)], 0.05, 0xa83226, 6); }, (k) => { for (let n = 0; n < parts; n++) k.put('Sprinklerrohr', x + (n + 0.5 - parts / 2) * (run / parts), y - 0.55, pz, 0, undefined, [run / parts / 2.6, 1, 1]); }); // Löschwasserleitung
    for (let n = 0; n <= stalls; n++) if (sx0 + n * 2.6 > x - half + 0.5) flat(sx0 + n * 2.6, z + e * 5.4, 0.1, 5, y + 0.012, LINE, lv < DECK_LEVELS ? KIND.ceiling : KIND.asphalt);
    flat(x, z + e * 7.9, stalls * 2.6, 0.1, y + 0.012, LINE, lv < DECK_LEVELS ? KIND.ceiling : KIND.asphalt);
  }
  for (let lv = 0; lv <= DECK_LEVELS; lv++) for (const e of [-1, 1]) sw(x, z + e * 7.5, half * 0.7, () => { for (let n = 0; n < stalls; n++) m.box(sx0 + n * 2.6 + 1.3, H + lv * DECK_RISE + (lv ? 0 : 0.04), z + e * 7.5, 1.7, 0.1, 0.16, 0xd8d4c8, lv < DECK_LEVELS ? KIND.ceiling : C); }, (k) => { for (let n = 0; n < stalls; n++) k.put('Radstopper', sx0 + n * 2.6 + 1.3, H + lv * DECK_RISE + (lv ? 0 : 0.04), z + e * 7.5); }); // Radstopper
  for (const e of [-1, 1]) flat(x, z + e * (A + strip / 2), s.w - 0.1, strip - 0.1, H + 0.047, 0x7a7f85, KIND.ceiling); // Boden unter der Decke
  slab(x - half + DECK_CAP / 2, z, DECK_CAP, 2 * A, top);
  // Rampe: glatte Fahrfläche mit Querrillen und Pfeilen, geschlossene Wangen, Randlinien
  const ry = (px: number) => H + Math.min(1, (x0 - px) / (x0 - x1)) * (top - H) + 0.02;
  const ramp = (a: number, b: number, za: number, zb: number, lift: number, color: number, kind: Kind = KIND.asphalt) => m.quad([b, ry(b) + lift, z + zb], [a, ry(a) + lift, z + zb], [a, ry(a) + lift, z + za], [b, ry(b) + lift, z + za], color, kind);
  ramp(x0, x1, -A, A, 0, RAMP);
  for (let p = x1 + 0.6; p < x0 - 0.4; p += 0.8) ramp(p + 0.09, p, -A + 0.45, A - 0.45, 0.008, 0x44474c);
  for (const e of [-1, 1]) {
    const w = z + e * A, a: V3 = [x0, H, w], b: V3 = [x1, H, w], c: V3 = [x1, ry(x1), w];
    if (e > 0) m.quad(b, a, c, c, EDGE, C); else m.quad(a, b, c, c, EDGE, C);
    ramp(x0 - 0.2, x1, e * (A - 0.3) - 0.06, e * (A - 0.3) + 0.06, 0.012, 0xe6b422);
    m.box(x1 + (x0 - x1) * 0.03, top - 0.02, w, (x0 - x1) * 0.06, 0.02, 0.3, EDGE, C);
  }
  m.quad([x1, H, z - A], [x1, H, z + A], [x1, top, z + A], [x1, top, z - A], SLAB, C);
  for (const t of [0.12, 0.42, 0.72]) { const p = x0 - (x0 - x1) * t; ramp(p, p - 1.3, -1.45 - 0.08, -1.45 + 0.08, 0.014, LINE); m.quad([p - 2, ry(p - 2) + 0.014, z - 1.45], [p - 1.2, ry(p - 1.2) + 0.014, z - 1.1], [p - 1.2, ry(p - 1.2) + 0.014, z - 1.8], [p - 2, ry(p - 2) + 0.014, z - 1.45], LINE, KIND.asphalt, true); }
  // Brüstungen an denselben Stellen wie die Hindernisse in `addParkingLot`: Betonsockel mit Stahlgeländer
  const wall = (cx: number, cz: number, w: number, d: number, y: number) => {
    const al = w > d, L = al ? w : d, p = (t: number, yy: number): V3 => [cx + (al ? t : 0), y + yy, cz + (al ? 0 : t)];
    m.box(cx, y, cz, w, 0.5, d, EDGE, C);
    for (const yy of [0.74, 0.98]) m.rod(p(-L / 2 + 0.1, yy), p(L / 2 - 0.1, yy), yy > 0.9 ? 0.04 : 0.025, RAILING, 5);
    const n = Math.max(1, Math.round(L / 2.2)); for (let k = 0; k <= n; k++) { const t = -L / 2 + 0.1 + ((L - 0.2) * k) / n; m.rod(p(t, 0.5), p(t, 0.98), 0.03, RAILING, 4); }
  };
  for (let lv = 1; lv <= DECK_LEVELS; lv++) {
    const y = H + lv * DECK_RISE, last = lv === DECK_LEVELS;
    for (const e of [-1, 1]) {
      wall(x, z + e * (half - 0.15), s.w, 0.3, y); wall(x0 - 0.15, z + e * (A + strip / 2), 0.3, strip, y); wall(x - half + 0.15, z + e * (A + strip / 2), 0.3, strip, y);
      const end = last ? x1 : x0 - DECK_GAP[0] * (x0 - x1);
      wall((x0 + end) / 2, z + e * A, x0 - end, 0.3, y);
    }
    if (last) wall(x - half + 0.15, z, 0.3, 2 * A, y);
  }
  // Pfeiler mit Warnanstrich und Ebenenfarbe
  for (const px of [-half + 0.4, 0, half - 0.4]) for (const pz of [-half + 0.4, -A - 0.55, A + 0.55, half - 0.4]) {
    m.box(x + px, H, z + pz, 0.7, top - H - 0.4, 0.7, 0xb3b0a7, KIND.ceiling);
    for (let lv = 0; lv < DECK_LEVELS; lv++) { const y = H + lv * DECK_RISE; for (let k = 0; k < 4; k++) m.box(x + px, y + 0.25 + k * 0.2, z + pz, 0.72, 0.2, 0.72, k % 2 ? 0x1d1f22 : 0xe6b422); m.box(x + px, y + 1.5, z + pz, 0.72, 0.5, 0.72, lv ? 0x2f6fa8 : 0x3f8f62); }
  }
  // Leuchten unter den Decken
  for (let lv = 1; lv <= DECK_LEVELS; lv++) for (const lx of [-4.5, 4.5]) for (const e of [-1, 1]) sw(x + lx, z + e * 6.2, 1.5, () => { m.box(x + lx, H + lv * DECK_RISE - 0.42, z + e * 6.2, 1.95, 0.03, 0.42, 0xe4e6e8, 0, 0, true); }, (k) => k.put('Deckenleuchte', x + lx, H + lv * DECK_RISE - 0.4, z + e * 6.2));
  // Nur in der Nähe: Feuerlöscher und Rettungszeichen an den mittleren Pfeilern, Kassenautomat am Pfeiler neben der Einfahrt
  for (const e of [-1, 1]) sw(x, z + e * (A + 0.55), 1, () => {}, (k) => {
    for (let lv = 0; lv < DECK_LEVELS; lv++) {
      const y = H + lv * DECK_RISE, pz = z + e * (A + 0.55);
      k.put('Feuerloescher', x, y, pz + e * 0.365, e > 0 ? 0 : Math.PI);
      for (const q of [-1, 1]) k.put('Fluchtwegschild', x + q * 0.355, y + 2.1, pz, (q * Math.PI) / 2);
    }
  });
  for (const e of [-1, 1]) sw(x + half - 0.4, z + e * (A + 0.9), 0.5, () => {}, (k) => k.put('Kassenautomat', x + half - 0.4, H + 0.04, z + e * (A + 0.915), e > 0 ? 0 : Math.PI));
  // Lamellen vor der Nord- und Südseite, nach oben unregelmäßig
  for (const e of [-1, 1]) {
    const fz = z + e * (half + 0.16), n = Math.floor((s.w - 0.6) / 0.5);
    for (const y of [H + 2.75, top - 0.2]) m.box(x, y, z + e * (half + 0.05), s.w, 0.08, 0.1, STEEL, 0, 0, true);
    for (let k = 0; k <= n; k++) {
      const h = hashCoords(k, Math.round(x + z) * e, 61), px = x - (n * 0.5) / 2 + k * 0.5;
      if (e > 0 && Math.abs(px - x) < 2.6) { m.box(px, H + 2.6, fz, 0.06, top - 1.35 - H - 2.6, 0.2, FIN[h % 4], 0, 0, true); continue; } // Platz für das Schild
      m.box(px, H + 2.6 - (h % 3) * 0.12, fz, 0.06, top + 0.75 + ((h >>> 4) % 5) * 0.14 - H - 2.6 + (h % 3) * 0.12, 0.2, FIN[(h >>> 8) % 4], 0, 0, true);
    }
  }
  // Einfahrt: Höhenbegrenzung, Schrankensäulen mit offenem Baum, Parkscheinautomat, Haltlinie
  const ex = x0 + 0.1;
  sw(ex, z, 3, () => {
    m.box(ex, H + 2.95, z, 0.14, 0.95, 5.4, 0x2a3a44, 0, 0, true);
    for (let k = 0; k < 10; k++) m.box(ex + 0.02, H + 2.3, z - 2.43 + k * 0.54, 0.12, 0.16, 0.54, k % 2 ? 0x1d1f22 : 0xe6b422, 0, 0, true);
    for (const q of [-2, 2]) m.rod([ex, H + 2.95, z + q], [ex, H + 2.46, z + q], 0.015, STEEL, 3);
    for (const e of [-1, 1]) {
      const gz = z + e * (A + 0.3);
      m.box(ex, H, gz, 0.34, 1.05, 0.3, 0xe6b422); m.box(ex, H + 1.05, gz, 0.38, 0.05, 0.34, 0x23282e); m.box(ex + 0.18, H + 0.72, gz, 0.02, 0.16, 0.18, e > 0 ? 0x38c060 : 0x7fb6e8, KIND.glow);
      for (let k = 0; k < 5; k++) m.box(ex + 0.24, H + 0.95 + k * 0.44, gz, 0.05, 0.44, 0.1, k % 2 ? 0xc4281c : 0xf0f0ea);
    }
  }, (k) => { k.put('Hoehenbegrenzung', ex, H, z); for (const e of [-1, 1]) k.put('Parkschranke', ex, H, z + e * (A + 0.3)); });
  flat(x0 - 0.3, z + 1.45, 0.3, 2.4, H + 0.09, LINE);
  // Dachbeleuchtung auf der Brüstung zur Rampe
  for (const lx of [-3.5, 4]) for (const e of [-1, 1]) sw(x + lx, z + e * A, 0.5, () => { const p: V3 = [x + lx, top + 0.5, z + e * A]; m.rod(p, [p[0], top + 4.2, p[2]], 0.06, STEEL, 6, 0.045); m.box(p[0], top + 4.2, p[2] + e * 0.45, 0.22, 0.07, 1.1, STEEL, 0, 0, true); m.box(p[0], top + 4.18, p[2] + e * 0.6, 0.16, 0.02, 0.7, 0xfff3d6, KIND.glow, 0, true); }, (k) => k.put('Dachmast', x + lx, top + 0.5, z + e * A, e > 0 ? 0 : Math.PI));
}

/** Fußgängerbrücke: Treppen mit glatten Wangen und Handläufen, Fachwerksteg mit Drahtgitter, Tonnendach, Y-Stützen. */
export function footbridge(m: Mesher, s: SiteSpot) {
  const { x, z } = s, hw = FB.width / 2, BLUE = 0x2f5d8a, BLUE2 = 0x3f719f, GREY = 0x8d9398, TREAD = 0xbdb9ae, WALL = 0xa19e95, D = FB_DECK, L = FB.flat, ROOF = D + 2.75;
  for (const sd of [-1, 1]) {
    const at = (n: number) => z + sd * (FB_REACH - FB.run * n); // Vorderkante der Stufe n
    for (let n = 0; n < FB.steps; n++) {
      const a = at(n), b = at(n + 1), y = H + (n + 1) * FB.rise, yo = n ? y - FB.rise : H - 0.1, w = hw - 0.12;
      const q = (za: number, ya: number, zb: number, yb: number, c: number, k: Kind = C) => sd > 0 ? m.quad([x - w, ya, za], [x + w, ya, za], [x + w, yb, zb], [x - w, yb, zb], c, k) : m.quad([x + w, ya, za], [x - w, ya, za], [x - w, yb, zb], [x + w, yb, zb], c, k);
      q(a, yo, a, y, 0x86837a); q(a, y, b, y, TREAD); // Setz- und Trittstufe
      q(a, y + 0.006, a - sd * 0.09, y + 0.006, 0xe0b62a, KIND.plain); q(a + sd * 0.004, y - 0.06, a + sd * 0.004, y, 0xe0b62a, KIND.plain);
    }
    // Wangen: Wandscheibe bis zum Boden, oben ein Stahlband längs der Steigung
    const z0 = at(0) + sd * 0.1, z1 = z + sd * L, slope = (u: number) => H + FB.rise * 0.6 + ((D - H) * u), P = (xx: number, y: number, zz: number): V3 => [xx, y, zz];
    for (const sl of [-1, 1]) {
      const xo = x + sl * hw, xi = x + sl * (hw - 0.14), t0 = slope(0) + 0.1, t1 = slope(1) - 0.16;
      m.quad(P(xo, 0, z0), P(xo, 0, z1), P(xo, t1, z1), P(xo, t0, z0), WALL, C, true); m.quad(P(xi, 0, z0), P(xi, 0, z1), P(xi, t1, z1), P(xi, t0, z0), WALL, C, true);
      m.quad(P(xo, 0, z0), P(xi, 0, z0), P(xi, t0, z0), P(xo, t0, z0), WALL, C, true);
      const bx = x + sl * (hw - 0.07), band = (o: number, dy: number): [V3, V3] => [P(bx + o, t0 + dy, z0), P(bx + o, t1 + dy, z1)];
      const [a0, a1] = band(-0.1, -0.12), [b0, b1] = band(0.1, -0.12), [c0, c1] = band(0.1, 0.06), [d0, d1] = band(-0.1, 0.06);
      m.quad(d0, c0, c1, d1, BLUE2, 0, true); m.quad(a0, d0, d1, a1, BLUE, 0, true); m.quad(b0, c0, c1, b1, BLUE, 0, true); m.quad(a0, b0, c0, d0, BLUE, 0, true);
      // Handlauf mit Knieleiste, unten waagerecht ausgezogen
      const n = 6, post = (k: number): V3 => P(bx, t0 + 0.06 + ((t1 - t0) * k) / n, z0 + ((z1 - z0) * k) / n);
      for (let k = 0; k <= n; k++) { const p = post(k); m.rod(p, [p[0], p[1] + 0.82, p[2]], 0.028, BLUE, 5); }
      for (const [dy, r] of [[0.82, 0.036], [0.45, 0.018], [0.2, 0.018]] as const) { const p = post(0), q = post(n); m.rod([p[0], p[1] + dy, p[2]], [q[0], q[1] + dy, q[2]], r, GREY, 6); }
      const p = post(0); m.rod([p[0], p[1] + 0.82, p[2]], [p[0], p[1] + 0.82, p[2] + sd * 0.35], 0.036, GREY, 6);
    }
    m.quad(P(x - hw + 0.1, 0, z1 - sd * 0.05), P(x + hw - 0.1, 0, z1 - sd * 0.05), P(x + hw - 0.1, D - 0.2, z1 - sd * 0.05), P(x - hw + 0.1, D - 0.2, z1 - sd * 0.05), WALL, C, true); // Rückseite unter dem Podest
    m.box(x, H, at(0) + sd * 0.55, FB.width - 0.3, 0.012, 0.6, 0xe6d27a, KIND.paving); // Aufmerksamkeitsfeld
  }
  // Fahrbahnplatte mit Unterseite, Querträgern, Längsgurten
  m.box(x, D - 0.22, z, FB.width - 0.2, 0.22, 2 * L, 0x9b988f, KIND.paving);
  m.quad([x - hw, D - 0.22, z - L], [x + hw, D - 0.22, z - L], [x + hw, D - 0.22, z + L], [x - hw, D - 0.22, z + L], 0x8b9096, KIND.ceiling);
  const bays = Math.round((2 * L) / 2.5), step = (2 * L) / bays;
  for (let k = 0; k <= bays; k++) m.box(x, D - 0.5, z - L + k * step, FB.width - 0.15, 0.28, 0.12, BLUE, 0, 0, true);
  for (const sl of [-1, 1]) {
    const gx = x + sl * (hw - 0.05), Q = (y: number, t: number): V3 => [gx, y, z - L + t * step];
    m.box(gx, D - 0.62, z, 0.16, 0.72, 2 * L, BLUE, 0, 0, true); m.box(gx, ROOF - 0.16, z, 0.14, 0.16, 2 * L, BLUE, 0, 0, true); m.box(gx, D + 1.04, z, 0.1, 0.07, 2 * L, BLUE2, 0, 0, true); // Unter-, Obergurt, Handlauf
    for (let k = 0; k <= bays; k++) m.box(gx, D, z - L + k * step, 0.12, 2.65, 0.12, BLUE);
    for (let k = 0; k < bays; k++) m.rod(Q(D + (k < bays / 2 ? 2.6 : 1.1), k), Q(D + (k < bays / 2 ? 1.1 : 2.6), k + 1), 0.045, BLUE2, 5); // Streben fallen zur Mitte
    m.quad([gx, D + 0.1, z - L], [gx, D + 0.1, z + L], [gx, D + 1.04, z + L], [gx, D + 1.04, z - L], 0xaab2b8, KIND.mesh, true);
  }
  // Tonnendach mit heller Untersicht und Lichtband
  const n = 8, arc: ProfilePoint[] = Array.from({ length: n + 1 }, (_, k) => { const t = (k / n) * 2 - 1; return { s: t * (hw + 0.28), u: ROOF + 0.46 * (1 - t * t) }; }), F = [{ x, y: 0, z: z - L - 0.4, h: 0 }, { x, y: 0, z: z + L + 0.4, h: 0 }];
  m.sweep(F, arc.map((p) => ({ ...p, u: p.u + 0.06 })), 0xc9cfd3, KIND.concrete); m.sweep(F, [...arc].reverse(), 0xd9dde0, KIND.ceiling);
  for (const sl of [-1, 1]) m.box(x + sl * (hw + 0.28), ROOF - 0.06, z, 0.1, 0.12, 2 * L + 0.8, 0x6c7379, 0, 0, true);
  for (const e of [-1, 1]) for (let k = 0; k < n; k++) { const a = arc[k], b = arc[k + 1], ez = z + e * (L + 0.2); m.quad([x + a.s, ROOF, ez], [x + b.s, ROOF, ez], [x + b.s, b.u, ez], [x + a.s, a.u, ez], BLUE, 0, true); }
  for (let t = -L + 2; t < L; t += 2.5) m.rod([x - hw, ROOF, z + t], [x + hw, ROOF, z + t], 0.035, BLUE2, 4);
  // Stützen: Betonsockel, zwei schräge Rohre, Querriegel mit Lagern, Anprallschutz
  for (const sd of [-1, 1]) {
    const pz = z + sd * (ROAD / 2 + 0.35), b = D - 0.95;
    m.box(x, 0, pz, 1.5, 0.75, 0.62, 0xaaa79d, C);
    for (let k = 0; k < 5; k++) m.box(x - 0.6 + k * 0.3, 0.42, pz - sd * 0.315, 0.3, 0.2, 0.012, k % 2 ? 0x1d1f22 : 0xe6b422);
    for (const sl of [-1, 1]) m.rod([x + sl * 0.35, 0.7, pz], [x + sl * (hw - 0.25), b, pz], 0.15, BLUE, 10, 0.12);
    m.box(x, b, pz, FB.width + 0.1, 0.24, 0.42, BLUE, 0, 0, true);
    for (const sl of [-1, 1]) m.box(x + sl * (hw - 0.3), b + 0.24, pz, 0.36, 0.1, 0.36, 0x23272b);
  }
}
