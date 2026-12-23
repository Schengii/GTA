import { KIND, Mesher, straightX, type Frame, type Kind, type ProfilePoint } from '../render/mesher';
import type { NearItem } from './nearSwap';
import { BLOCK, CELL, ROAD } from './dims';
import {
  DECK_HALF, DECK_RAMP, DECK_SIDE, DECK_WALK, HUB, MAST_DZ, PLAT_BACK, PLAT_EDGE, PLAT_H, PLAT_HALF, PLAT_ISLAND, PLAT_STAIR, PLAT_STEPS, RAIL2_DZ, RAIL_H, RAIL_I0, RAIL_I1, RAIL_TOP, RAIL_Z,
  ROOF_Y, SLEEPER_TOP, STATIONS, STOP_LINE, XOVER_I, XOVER_X0, XOVER_X1, blockTracks, crossingTracks, deckHeight, fenceLines, gapX, platformAxis, platformItems, platformStairs, wireSupports, xoverAt,
  type PlatformItem, type WireSupport,
} from './rail';

/**
 * Bauteile der Bahnanlage (rein, ohne DOM): Gleis mit Schienenprofil, Schwellen, Weichen, Oberleitung, Bahnübergang, Zaun und Bahnsteig.
 * `world/railScene.ts` setzt daraus je Block ein Netz zusammen, `trains/ringTrain.ts` nutzt Schiene und Oberleitung für die Hochbahn.
 */
const RUST = 0x6a4c3a, RUST_D = 0x4c382d, HEAD = 0xc6ccd2, SLEEPER = 0x8d8a83, STEEL = 0x8a9299, STEEL_D = 0x59616a, WIRE = 0x23272b, INSUL = 0x6b3524, CONCRETE = 0xa19e96, BLUE = 0x24549a;
/** Halbe Spurweite (Mitte Schienenkopf) und Teilung der Schwellen: 82 je Block, damit das Muster über die Blöcke durchläuft (Shader `patchRailMaterial`). */
export const GAUGE = 0.72, SLEEPER_STEP = CELL / 82;
/** Fahrdraht und Tragseil über `RAIL_H`, Durchhang, Zickzack. */
export const WIRE_Y = 5.5, MESSENGER_Y = 6.5, SAG = 0.45, ZIGZAG = 0.2;
const H = RAIL_H, EAST = Math.PI / 2;
type P3 = readonly [number, number, number];

/** Vignolschiene: Fuß, Steg, blanker Kopf. `o` = Seitenlage, `top` = Oberkante über der Bezugshöhe, `foot` = Unterkante. */
export function railProfile(o: number, top: number, foot: number): ProfilePoint[] {
  const h = top - foot, at = (s: number, u: number, color = RUST): ProfilePoint => ({ s: o + s, u: foot + u * h, color });
  return [at(-0.075, 0, RUST_D), at(-0.075, 0.14), at(-0.014, 0.28, RUST_D), at(-0.014, 0.7), at(-0.038, 0.78, 0x7d6a5e), at(-0.034, 1, HEAD), at(0.034, 1, 0x7d6a5e), at(0.038, 0.78), at(0.014, 0.7, RUST_D), at(0.014, 0.28), at(0.075, 0.14, RUST_D), at(0.075, 0)];
}
/** Beide Schienen eines Gleises entlang der Strecke. */
export function rails(m: Mesher, frames: readonly Frame[], top = RAIL_TOP, foot = SLEEPER_TOP) {
  for (const o of [-GAUGE, GAUGE]) m.sweep(frames, railProfile(o, top, foot), RUST);
}
/** Schotterbett: flache Krone mit Böschung; in der Mitte etwas dunkler (Bremsstaub). */
export function ballast(m: Mesher, frames: readonly Frame[], kind: Kind = KIND.striped) {
  m.sweep(frames, [
    { s: -2.7, u: 0, color: 0x77716a, kind: KIND.ballast }, { s: -1.75, u: 0.14, color: 0x807a72, kind: KIND.ballast }, { s: -1.3, u: 0.14, color: 0x716a62, kind },
    { s: 1.3, u: 0.14, color: 0x807a72, kind: KIND.ballast }, { s: 1.75, u: 0.14, color: 0x77716a, kind: KIND.ballast }, { s: 2.7, u: 0 },
  ], 0x77716a);
}
/** Spannbetonschwelle mit Schienenbefestigung. */
export function sleeper(m: Mesher, x: number, y: number, z: number, ry = 0, half = 1.3) {
  m.box(x, y + 0.08, z, 0.26, SLEEPER_TOP - 0.08, half * 2, SLEEPER, KIND.concrete, ry);
  const s = Math.sin(ry), c = Math.cos(ry);
  for (const o of [-GAUGE, GAUGE]) m.box(x + s * o, y + SLEEPER_TOP, z + c * o, 0.17, 0.022, 0.3, 0x4a4038, 0, ry);
}

/** Freie Gleisabschnitte eines Blocks: vom Belag des linken bis zum Belag des rechten Übergangs (am Stadtrand bis zum Blockende). */
export function trackSpan(i: number, tz: number): [number, number] {
  const bx = i * CELL, left = crossingTracks(i - 1).includes(tz), right = crossingTracks(i).includes(tz);
  return [left ? bx + DECK_SIDE : bx + 1, right ? bx + BLOCK - DECK_SIDE : bx + BLOCK - 1];
}
/** Ein Gleis eines Blocks ohne Schwellen; die Schienen laufen über den Übergang rechts durch. */
export function blockTrack(m: Mesher, i: number, tz: number) {
  const [x0, x1] = trackSpan(i, tz), right = crossingTracks(i).includes(tz);
  ballast(m, straightX(x0, x1, H, tz));
  rails(m, straightX(x0, right ? (i + 1) * CELL + DECK_SIDE : x1, H, tz));
}

/** Lage des Verbindungsgleises als Strecke (Bezugshöhe wie die Hauptgleise). */
export function xoverFrames(x0 = XOVER_X0, x1 = XOVER_X1, n = 26): Frame[] {
  return Array.from({ length: n + 1 }, (_, k) => { const x = x0 + ((x1 - x0) * k) / n, p = xoverAt(x); return { x, y: H, z: RAIL_Z + p.dz, h: EAST - Math.atan(p.slope) }; });
}
/** Ort, an dem das Verbindungsgleis `dz` neben Gleis 1 liegt. */
export function xoverX(dz: number): number {
  const L = XOVER_X1 - XOVER_X0;
  return dz <= RAIL2_DZ / 2 ? XOVER_X0 + L * Math.sqrt(dz / (2 * RAIL2_DZ)) : XOVER_X1 - L * Math.sqrt((RAIL2_DZ - dz) / (2 * RAIL2_DZ));
}
/**
 * Verbindungsgleis mit zwei Weichen: Zungen, Herzstück, Radlenker, lange Weichenschwellen, Stellantrieb mit Gestänge, Grenzzeichen.
 * Liegt in den Blöcken `XOVER_I` (Weiche an Gleis 1) und `XOVER_I + 1` (an Gleis 2) und im Übergang dazwischen; `part` wählt den Block.
 */
export function turnout(m: Mesher, part: 0 | 1) {
  const bx = (XOVER_I + part) * CELL, a = part ? bx + DECK_SIDE : XOVER_X0, b = part ? XOVER_X1 : bx + BLOCK - DECK_SIDE;
  const fr = xoverFrames(a, b, 18), main = part ? RAIL_Z + RAIL2_DZ : RAIL_Z, tip = part ? XOVER_X1 : XOVER_X0, dir = part ? -1 : 1, top = H + SLEEPER_TOP;
  ballast(m, fr.map((f) => ({ ...f, y: f.y - 0.004 })), KIND.ballast);
  rails(m, fr, RAIL_TOP - 0.002);
  if (!part) { // im Belag des Übergangs: Spurrillen und Schienenköpfe bündig eingelassen
    const deck = xoverFrames(b, bx + CELL + DECK_SIDE, 10);
    for (const o of [-GAUGE, GAUGE]) {
      m.sweep(deck, [{ s: o - 0.1, u: RAIL_TOP + 0.005 }, { s: o + 0.1, u: RAIL_TOP + 0.005 }], 0x1d1b1a);
      m.sweep(deck, [{ s: o - 0.036, u: RAIL_TOP + 0.012 }, { s: o + 0.036, u: RAIL_TOP + 0.012 }], HEAD);
    }
  }
  // Zungen: blanke, zugespitzte Schienen dicht an der Backenschiene, auf geschmierten Gleitstühlen
  for (const o of [-GAUGE, GAUGE]) {
    const z0 = main + o - Math.sign(o) * 0.07, ends = [{ x: tip, y: H, z: z0, h: EAST }, { x: tip + dir * 9, y: H, z: z0 - Math.sign(o) * 0.05, h: EAST }].sort((p, q) => p.x - q.x);
    m.sweep(ends, [{ s: -0.03, u: 0.18, color: STEEL_D }, { s: -0.015, u: RAIL_TOP - 0.008, color: 0xdfe4e8 }, { s: 0.015, u: RAIL_TOP - 0.008, color: STEEL_D }, { s: 0.03, u: 0.18 }], STEEL);
    m.box(tip + dir * 1.8, top, z0, 3.6, 0.03, 0.34, 0x3a3230);
  }
  // Herzstück: dort kreuzt die innere Zweigschiene die Hauptschiene (Versatz = Spurweite); Radlenker gegenüber
  const fx = part ? xoverX(RAIL2_DZ - GAUGE * 2) : xoverX(GAUGE * 2), th = Math.atan(xoverAt(fx).slope), rh = RAIL_TOP - SLEEPER_TOP;
  m.box(fx + dir * 0.9, top, main + dir * (GAUGE + 0.05), 2.6, rh + 0.004, 0.2, 0xb2b9bf, 0, -th / 2);
  m.box(fx, top, main - dir * (GAUGE - 0.1), 4.2, rh + 0.02, 0.05, STEEL_D);
  m.box(fx, top, RAIL_Z + xoverAt(fx).dz + dir * (GAUGE - 0.1), 4.2, rh + 0.02, 0.05, STEEL_D, 0, -th);
  // Schwellen: lang, solange beide Gleise auf einer liegen, danach eigene des Zweiggleises
  for (let n = Math.ceil(a / SLEEPER_STEP); (n + 0.5) * SLEEPER_STEP < b; n++) {
    const x = (n + 0.5) * SLEEPER_STEP, p = xoverAt(x), off = part ? RAIL2_DZ - p.dz : p.dz;
    if (off < 2.5) m.box(x, H + 0.085, main + (dir * off) / 2, 0.27, SLEEPER_TOP - 0.083, 2.6 + off, 0x6d5a48); // Holzschwellen der Weiche
    else sleeper(m, x, H, RAIL_Z + p.dz, -Math.atan(p.slope));
  }
  // Stellantrieb mit Gestänge und Schaltkasten, Grenzzeichen (rot-weiß) dort, wo die Gleise 3,4 m auseinanderliegen
  const mz = main - dir * 2.15, mx = tip + dir * 0.6, kx = tip - dir * 1.6, kz = main - dir * 3.0;
  m.box(mx, H + 0.05, mz, 0.9, 0.36, 0.5, 0xc9a227); m.box(mx, H + 0.41, mz, 0.96, 0.05, 0.56, 0x4a4f55);
  for (const o of [-0.18, 0.18]) m.box(mx + o, top + 0.02, main - dir * 0.6, 0.05, 0.05, 2.9, STEEL);
  m.box(kx, H, kz, 0.7, 1.1, 0.4, 0x8f959b); m.box(kx, H + 1.1, kz, 0.78, 0.06, 0.48, 0x5f656b);
  m.rod([kx, H + 0.2, kz], [mx, H + 0.2, mz], 0.03, 0x2a2d31);
  const gx = part ? xoverX(RAIL2_DZ - 3.4) : xoverX(3.4), gz = (main + RAIL_Z + xoverAt(gx).dz) / 2;
  if (Math.abs(gx - gapX(XOVER_I)) > ROAD / 2 + DECK_SIDE) for (let k = 0; k < 3; k++) m.box(gx + (k - 1) * 0.28, top, gz, 0.28, 0.09, 0.16, k === 1 ? 0xc4281c : 0xf2f2ee);
}

/** Ausleger vom Mastpunkt `a` zum Gleis `b` (Bezugshöhen): Spitzenrohr, Auslegerrohr, Stützrohr, Seitenhalter, Isolatoren. `zig` = Versatz des Drahts zum Mast hin. */
export function bracket(m: Mesher, a: P3, b: P3, zig: number) {
  const L = Math.hypot(b[0] - a[0], b[2] - a[2]), ux = (b[0] - a[0]) / L, uz = (b[2] - a[2]) / L;
  const at = (d: number, u: number): P3 => [a[0] + ux * d, a[1] + u, a[2] + uz * d];
  m.rod(at(0.45, 6.95), at(L, MESSENGER_Y + 0.06), 0.035, STEEL, 5);
  m.rod(at(0.45, 5.55), at(L - 0.25, MESSENGER_Y + 0.05), 0.04, STEEL, 5);
  m.rod(at(L * 0.45, 6.02), at(L + 0.55, 5.86), 0.028, STEEL, 4);
  m.rod(at(L + 0.5, 5.86), at(L - zig, WIRE_Y + 0.03), 0.018, STEEL, 3);
  for (const u of [6.95, 5.55]) { // Isolatoren mit Tellern
    m.rod(at(0, u), at(0.45, u), 0.04, INSUL, 5);
    for (const d of [0.12, 0.22, 0.32]) m.rod(at(d, u), at(d + 0.035, u), 0.085, INSUL, 7);
  }
}
/** Auslegermast: Doppel-T-Träger auf Betonfundament mit Ausleger zur Gleismitte `tz` (Gleis entlang x). */
export function catenaryMast(m: Mesher, x: number, y: number, z: number, tz: number, zig: number, base = true) {
  const s = Math.sign(z - tz), top = 7.4;
  if (base) m.box(x, y, z, 0.8, 0.3, 0.8, CONCRETE, KIND.concrete);
  for (const f of [-0.12, 0.12]) m.box(x + f, y, z, 0.025, top, 0.24, STEEL_D);
  m.box(x, y, z, 0.24, top, 0.025, STEEL);
  m.box(x, y + top, z, 0.3, 0.05, 0.3, STEEL_D);
  bracket(m, [x, y, z - s * 0.12], [x, y, tz], zig);
  m.box(x, y + 1.9, z + s * 0.14, 0.34, 0.24, 0.02, 0xf2f2ee); // Mastnummer
}
/** Fahrdraht, durchhängendes Tragseil und Hänger zwischen zwei Stützpunkten (Bezugshöhe y); `oa`, `ob` = Seitenlage des Drahts in +z bei Fahrt nach Osten. */
export function wireSpan(m: Mesher, a: P3, b: P3, oa: number, ob: number) {
  const n = 8, L = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, qx = -(b[2] - a[2]) / L, qz = (b[0] - a[0]) / L;
  const at = (u: number, y: number, o: number): P3 => [a[0] + (b[0] - a[0]) * u + qx * o, a[1] + (b[1] - a[1]) * u + y, a[2] + (b[2] - a[2]) * u + qz * o];
  const off = (u: number) => oa * (1 - u) + ob * u, sag = (u: number) => MESSENGER_Y - SAG * (1 - (2 * u - 1) ** 2) * Math.min(1, L / 30);
  m.rod(at(0, WIRE_Y, oa), at(1, WIRE_Y, ob), 0.016, WIRE, 3);
  for (let k = 0; k < n; k++) {
    const u = k / n, v = (k + 1) / n;
    m.rod(at(u, sag(u), off(u) * 0.3), at(v, sag(v), off(v) * 0.3), 0.016, WIRE, 3);
    if (k) m.rod(at(u, WIRE_Y, off(u)), at(u, sag(u), off(u) * 0.3), 0.007, WIRE, 3);
  }
}

/** Seitenlage (z) des Fahrdrahts am n-ten Stützpunkt. */
const zigOf = (n: number) => (n % 2 ? ZIGZAG : -ZIGZAG);
/** Oberleitung eines Blocks: Masten im Block und die Felder, die hier beginnen; an den Streckenenden Abspannmast mit Gewichten. */
export function blockCatenary(m: Mesher, i: number, track: number) {
  const sup = wireSupports(track), tz = RAIL_Z + track * RAIL2_DZ, bx = i * CELL, here = (w: WireSupport) => w.x >= bx && w.x < bx + CELL, st = STATIONS.some((s) => s.i === i);
  sup.forEach((w, n) => {
    if (!here(w)) return;
    const zig = zigOf(n) * w.side;
    if (w.hall) { // unter den Bindern der Bahnhofshalle hängt der Ausleger an einem Rohr
      const z = tz + w.side * 1.9;
      m.rod([w.x, H + 9.2, z], [w.x, H + 5.4, z], 0.06, STEEL_D, 6);
      bracket(m, [w.x, H, z], [w.x, H, tz], zig);
    } else catenaryMast(m, w.x, H, tz + w.side * MAST_DZ, tz, zig, !st || track > 0);
    const q = sup[n + 1];
    if (q) wireSpan(m, [w.x, H, tz], [q.x, H, tz], zigOf(n), zigOf(n + 1));
  });
  // Endabspannung: Draht zum Ankermast, Betongewichte an der Kette
  const ends: [number, number, 1 | -1][] = track ? [[STATIONS[HUB].i, 0, -1]] : [[RAIL_I0, 0, -1], [RAIL_I1, sup.length - 1, 1]];
  for (const [ei, n, e] of ends) if (ei === i) {
    const sx = sup[n].x, mx = e < 0 ? bx + (track ? 2.6 : 4) : bx + BLOCK - 4, mz = tz + (track ? 2.4 : -MAST_DZ);
    for (const f of [-0.12, 0.12]) m.box(mx + f, H, mz, 0.025, 7.2, 0.24, STEEL_D);
    m.box(mx, H, mz, 0.24, 7.2, 0.025, STEEL);
    m.rod([sx, H + WIRE_Y, tz + zigOf(n)], [mx, H + WIRE_Y + 0.1, mz], 0.016, WIRE, 3); m.rod([sx, H + MESSENGER_Y, tz], [mx, H + MESSENGER_Y, mz], 0.016, WIRE, 3);
    m.rod([mx - 0.06, H + 6.3, mz + 0.3], [mx + 0.06, H + 6.3, mz + 0.3], 0.34, STEEL_D, 12); // Spannrad
    m.rod([mx, H + 6.0, mz + 0.55], [mx, H + 3.0, mz + 0.55], 0.012, WIRE, 3);
    for (let k = 0; k < 9; k++) m.box(mx, H + 1.35 + k * 0.18, mz + 0.55, 0.36, 0.165, 0.36, k % 2 ? 0x8f8c85 : 0x9f9c95, KIND.concrete);
  }
  // Verbindungsgleis: eigener Fahrdraht über der S-Kurve
  if (!track && (i === XOVER_I || i === XOVER_I + 1)) {
    const fr = i === XOVER_I ? xoverFrames(XOVER_X0, bx + BLOCK, 8) : xoverFrames(bx - ROAD, XOVER_X1, 8);
    for (let k = 0; k + 1 < fr.length; k++) m.rod([fr[k].x, H + WIRE_Y, fr[k].z], [fr[k + 1].x, H + WIRE_Y, fr[k + 1].z], 0.016, WIRE, 3);
  }
}

/** Prellbock: Bock mit Streben, rot-weiße Pufferbohle mit zwei Puffern, Schutzhalt-Tafel. `e` = Richtung zum Gleisende (x). */
export function bufferStop(m: Mesher, x: number, tz: number, e: 1 | -1) {
  const y = H + RAIL_TOP;
  for (const o of [-GAUGE, GAUGE]) {
    m.box(x, y, tz + o, 0.16, 1.05, 0.14, 0xb02a20);
    m.rod([x, y + 0.95, tz + o], [x + e * 1.4, y, tz + o], 0.06, 0xb02a20, 4);
    m.rod([x, y + 0.3, tz + o], [x - e * 0.9, y, tz + o], 0.05, 0xb02a20, 4);
  }
  for (let k = 0; k < 8; k++) m.box(x - e * 0.1, y + 0.62, tz - 1.4 + 0.175 + k * 0.35, 0.16, 0.4, 0.35, k % 2 ? 0xf4f0e4 : 0xc4281c);
  for (const o of [-0.88, 0.88]) { m.rod([x - e * 0.18, y + 0.82, tz + o], [x - e * 0.6, y + 0.82, tz + o], 0.08, 0x2a2d31, 8); m.box(x - e * 0.62, y + 0.64, tz + o, 0.05, 0.36, 0.4, 0x3a3e44); }
  m.box(x, y + 1.02, tz, 0.08, 0.2, 0.6, 0x23262a); m.box(x - e * 0.045, y + 1.09, tz, 0.01, 0.07, 0.5, 0xf4f0e4); // Signal Sh 2 unter dem Warnlicht
}

/** Maschendrahtzaun mit Betonsockel, Pfosten und Spannrohr; Kies bis zu den Gleisen, dahinter Gras; Kabelkanal, Schaltschrank, Hektometerstein. */
export function fence(m: Mesher, i: number) {
  const bx = i * CELL, x0 = bx + 2.5, x1 = bx + BLOCK - 2.5, xm = (x0 + x1) / 2, w = x1 - x0, lines = fenceLines(i), z0 = lines[0][0], z1 = lines[1][0];
  m.box(xm, H, (z0 + z1) / 2, w, 0.02, z1 - z0, 0x7b766c, KIND.ballast);
  for (const [z] of lines) {
    m.box(xm, H, z, w, 0.14, 0.12, CONCRETE, KIND.concrete);
    m.quad([x0, H + 0.14, z], [x1, H + 0.14, z], [x1, H + 1.6, z], [x0, H + 1.6, z], 0x8b9298, KIND.mesh, true);
    m.rod([x0, H + 1.62, z], [x1, H + 1.62, z], 0.028, STEEL, 4);
    for (let k = 0; k <= 15; k++) m.rod([x0 + (w * k) / 15, H, z], [x0 + (w * k) / 15, H + 1.68, z], 0.035, STEEL_D, 5);
  }
  if (i !== 6) for (const [a, b] of [[RAIL_Z - 21.2, z0 - 1.2], [z1 + 1.2, RAIL_Z + 21.2]]) m.box(bx + BLOCK / 2, H, (a + b) / 2, BLOCK - 6, 0.035, b - a, 0x587f45, KIND.grass); // Block 6: Stadtfluss
  m.box(xm, H + 0.02, RAIL_Z - 4.7, w, 0.16, 0.42, 0x9a978f, KIND.concrete);
  if (i % 2 === 0) { m.box(bx + 26, H, RAIL_Z - 5.0, 1.5, 1.35, 0.5, 0x8f969b); m.box(bx + 26, H + 1.35, RAIL_Z - 5.0, 1.6, 0.06, 0.6, 0x6b7177); m.box(bx + 26, H + 0.1, RAIL_Z - 4.745, 0.02, 1.15, 0.01, 0x565c61); }
  else { m.box(bx + 40, H, RAIL_Z - 3.1, 0.2, 0.75, 0.2, 0xe9e6dc, KIND.concrete); m.box(bx + 40, H + 0.75, RAIL_Z - 3.1, 0.22, 0.1, 0.22, 0x23262a); }
}

/** Belag des Bahnübergangs rechts von Block `k`: Anrampung, Platten zwischen den Schienen, Spurrillen, Haltelinien, Mittellinie. */
export function crossingDeck(m: Mesher, k: number) {
  const ts = crossingTracks(k);
  if (!ts.length) return;
  const gx = gapX(k), lo = ts[0], hi = ts[ts.length - 1], top = H + RAIL_TOP, groove = 0.075;
  /** Fläche von Norden (zn, Höhe yn) nach Süden (zs, ys). */
  const strip = (x0: number, x1: number, zn: number, yn: number, zs: number, ys: number, c: number, kind: Kind) => m.quad([x0, ys, zs], [x1, ys, zs], [x1, yn, zn], [x0, yn, zn], c, kind);
  for (const road of [true, false]) {
    const parts: [number, number][] = road ? [[gx - ROAD / 2, gx + ROAD / 2]] : [[gx - ROAD / 2 - DECK_SIDE, gx - ROAD / 2], [gx + ROAD / 2, gx + ROAD / 2 + DECK_SIDE]];
    const len = road ? DECK_RAMP : DECK_WALK, base = road ? 0.025 : H, c = road ? 0x565a61 : 0xa4a49f, kd = road ? KIND.asphalt : KIND.paving;
    for (const [x0, x1] of parts) {
      strip(x0, x1, lo - DECK_HALF - len, base, lo - DECK_HALF, top, c, kd);
      strip(x0, x1, hi + DECK_HALF, top, hi + DECK_HALF + len, base, c, kd);
      const cuts: number[] = [lo - DECK_HALF];
      for (const t of ts) for (const o of [-GAUGE, GAUGE]) cuts.push(t + o - groove, t + o + groove);
      cuts.push(hi + DECK_HALF);
      for (let q = 0; q < cuts.length; q += 2) {
        const a = cuts[q], b = cuts[q + 1], slab = b - a < 2.2; // das breite Feld zwischen den Gleisen ist normaler Asphalt
        strip(x0, x1, a, top, b, top, slab ? 0x3c3f43 : c, slab ? KIND.concrete : kd);
        if (slab) for (let x = x0 + 1.75; x < x1 - 0.2; x += 1.75) m.box(x, top, (a + b) / 2, 0.03, 0.003, b - a, 0x24262a); // Plattenfugen
      }
      for (const t of ts) for (const o of [-GAUGE, GAUGE]) strip(x0, x1, t + o - groove, top - 0.09, t + o + groove, top - 0.09, 0x1d1b1a, 0); // Spurrille
    }
  }
  // Wangen: die Fahrbahn liegt auf der Anrampung teils höher als der Gehweg, der Gehwegbelag höher als das Gleisbett daneben
  for (const x of [gx - ROAD / 2, gx + ROAD / 2]) for (const [z, d] of [[lo - DECK_HALF, -1], [hi + DECK_HALF, 1]] as const)
    m.quad([x, 0, z], [x, 0, z + d * DECK_RAMP], [x, 0.025, z + d * DECK_RAMP], [x, top, z], 0x8f8e89, KIND.concrete, true);
  for (const x of [gx - ROAD / 2 - DECK_SIDE, gx + ROAD / 2 + DECK_SIDE]) m.quad([x, H, lo - DECK_HALF - DECK_WALK], [x, H, hi + DECK_HALF + DECK_WALK], [x, top, hi + DECK_HALF], [x, top, lo - DECK_HALF], 0x8f8e89, KIND.concrete, true);
  // Markierung liegt auf der Schräge: Haltelinie der ankommenden Spur, durchgezogene Mittellinie, Randlinien
  for (const north of [true, false]) {
    const decal = (x0: number, x1: number, near: number, far: number, c: number) => {
      const y = (d: number) => Math.max(0.025, deckHeight(d, true)) + 0.02;
      if (north) strip(x0, x1, lo - far, y(far), lo - near, y(near), c, KIND.asphalt); else strip(x0, x1, hi + near, y(near), hi + far, y(far), c, KIND.asphalt);
    };
    decal(gx + (north ? -ROAD / 2 + 0.4 : 0.35), gx + (north ? -0.35 : ROAD / 2 - 0.4), STOP_LINE, STOP_LINE + 0.5, 0xf0f0ec);
    decal(gx - 0.08, gx + 0.08, DECK_HALF, DECK_HALF + DECK_RAMP - 0.1, 0xe8e2b0);
    for (const e of [-1, 1]) decal(gx + e * (ROAD / 2 - 0.22) - 0.06, gx + e * (ROAD / 2 - 0.22) + 0.06, DECK_HALF, DECK_HALF + DECK_RAMP - 0.1, 0xf0f0ec);
  }
}

/** Ein Bahnsteig: Körper mit Kante, Leitstreifen, Treppen, Dach auf Stützen, Möbel und Geländer. */
export function platform(m: Mesher, i: number, s: 1 | -1, items?: NearItem[]) {
  const cx = i * CELL + BLOCK / 2, island = i === STATIONS[HUB].i && s > 0, top = H + PLAT_H;
  const za = RAIL_Z + s * PLAT_EDGE, zb = RAIL_Z + s * (island ? PLAT_ISLAND : PLAT_BACK), zm = (za + zb) / 2, dz = Math.abs(zb - za), L = PLAT_HALF * 2, axis = platformAxis(i, s);
  // Körper leicht zurückgesetzt, darüber die auskragende Kante
  m.box(cx, H, zm, L - 0.1, PLAT_H - 0.16, dz - 0.36, 0x8c8a84, KIND.concrete);
  m.box(cx, top - 0.16, zm, L, 0.16, dz, 0xb9b6ae, KIND.paving, 0, true);
  for (const [z, o] of [[za, s], ...(island ? [[zb, -s]] : [])] as [number, number][]) { // Gleisseiten: weiße Kante, Rillenplatten als Leitstreifen
    m.box(cx, top, z + o * 0.09, L, 0.006, 0.16, 0xf2f2ee);
    m.box(cx, top, z + o * 0.75, L, 0.012, 0.34, 0xe9e4d2);
    for (let x = cx - PLAT_HALF + 0.3; x < cx + PLAT_HALF; x += 0.6) m.box(x, top + 0.012, z + o * 0.75, 0.12, 0.006, 0.3, 0xc2bca6);
  }
  // Treppen an den Enden (fünf Stufen) und auf ganzer Länge an der Rückseite
  const N = 5, tread = (k: number) => PLAT_H * (1 - (k + 1) / (N + 1)), stone = (k: number) => (k % 2 ? 0xaaa79f : 0xb3b0a8);
  for (const e of [-1, 1]) for (let k = 0; k < N; k++) m.box(cx + e * (PLAT_HALF + ((k + 0.5) * PLAT_STEPS) / N), H, zm, PLAT_STEPS / N, tread(k), dz, stone(k), KIND.concrete);
  if (platformStairs(i, s)) for (let k = 0; k < N; k++) m.box(cx, H, zb + s * (((k + 0.5) * PLAT_STAIR) / N), L, tread(k), PLAT_STAIR / N, stone(k), KIND.concrete);
  else if (!island) { // Geländer zu Gleis 2 dahinter
    const z = zb - s * 0.12;
    for (let k = 0; k <= 16; k++) { const x = cx - PLAT_HALF + (L * k) / 16; m.rod([x, top, z], [x, top + 1.1, z], 0.025, STEEL_D, 5); }
    for (const u of [0.4, 0.75, 1.1]) m.rod([cx - PLAT_HALF, top + u, z], [cx + PLAT_HALF, top + u, z], 0.022, STEEL, 4);
  }
  for (const e of [-1, 1]) {
    const x0 = cx + e * PLAT_HALF, x1 = cx + e * (PLAT_HALF + PLAT_STEPS), z = island ? zm : zb - s * 0.15; // Handlauf der Endtreppe
    m.rod([x0, top + 0.95, z], [x1, H + 0.95, z], 0.025, STEEL, 5); m.rod([x0, top, z], [x0, top + 0.95, z], 0.025, STEEL, 5); m.rod([x1, H, z], [x1, H + 0.95, z], 0.025, STEEL, 5);
    const hx = cx + e * (PLAT_HALF - 0.5), hz = za + s * 0.45; // Haltetafel „H“
    m.rod([hx, top, hz], [hx, top + 2.5, hz], 0.03, STEEL_D, 5); m.box(hx, top + 2.0, hz, 0.03, 0.5, 0.4, 0xf4f4f0);
    for (const f of [-0.018, 0.018]) { for (const o of [-0.1, 0.1]) m.box(hx + f, top + 2.08, hz + o, 0.006, 0.34, 0.06, 0x15181b); m.box(hx + f, top + 2.22, hz, 0.006, 0.06, 0.2, 0x15181b); }
  }
  // Dach: flacher Schmetterling mit heller Unterseite und blauer Blende
  const rw = island ? 2.55 : 2.2, r = ROOF_Y, x0 = cx - PLAT_HALF + 0.4, x1 = cx + PLAT_HALF - 0.4;
  m.sweep(straightX(x0, x1, 0, axis), [{ s: -rw, u: r + 0.42, color: 0x6f7880 }, { s: 0, u: r + 0.16, color: 0x6f7880 }, { s: rw, u: r + 0.42 }, { s: rw, u: r + 0.14, color: 0xc9ced2, kind: KIND.ceiling }, { s: 0, u: r, color: 0xc9ced2, kind: KIND.ceiling }, { s: -rw, u: r + 0.14 }, { s: -rw, u: r + 0.42 }], BLUE);
  for (const x of [x0, x1]) for (const e of [-1, 1]) m.quad([x, r, axis], [x, r + 0.14, axis + e * rw], [x, r + 0.42, axis + e * rw], [x, r + 0.16, axis], BLUE, 0, true);
  const own = platformItems(i).filter((it) => it.s === s), fine = own.filter((it) => it.kind in FINE), from = m.tris * 3;
  for (const it of fine) furniture(m, it.kind, it.x, top, it.z, rw);
  items?.push({ x: cx, z: axis, r: 6, from, to: m.tris * 3, near: (k) => { for (const it of fine) k.put(FINE[it.kind]!, it.x, top, it.z, 0, undefined, it.kind === 'column' ? [1, 1, (rw - 0.5) / 1.7] : 1); } });
  for (const it of own) if (!(it.kind in FINE)) furniture(m, it.kind, it.x, top, it.z, rw);
}

/** Modelle der Bahnsteigmöbel (`scripts/blender/halte.py`), die in der Nähe an die Stelle der einfachen Teile treten. */
const FINE: Partial<Record<PlatformItem['kind'], string>> = { column: 'Bahnsteigstuetze', bench: 'Bahnsteigbank', machine: 'Bahnsteigautomat', case: 'Fahrplanvitrine', bin: 'Trennmuell' };
function furniture(m: Mesher, kind: PlatformItem['kind'], x: number, y: number, z: number, rw: number) {
  switch (kind) {
    case 'column': // Rundstütze mit Y-Armen
      m.rod([x, y, z], [x, ROOF_Y - 0.55, z], 0.13, 0x3f4a55, 8); m.box(x, y, z, 0.4, 0.06, 0.4, 0x3f4a55);
      for (const o of [-1, 1]) m.rod([x, ROOF_Y - 0.65, z], [x, ROOF_Y + 0.08, z + o * (rw - 0.5)], 0.07, 0x3f4a55, 5, 0.05);
      m.rod([x, ROOF_Y - 0.6, z], [x, ROOF_Y + 0.02, z], 0.09, 0x3f4a55, 6);
      break;
    case 'bench': // Bank mit Mittellehne, beidseitig nutzbar
      for (const o of [-0.7, 0.7]) { m.box(x + o, y, z, 0.06, 0.42, 0.5, STEEL_D); m.box(x + o, y + 0.42, z, 0.06, 0.45, 0.06, STEEL_D); }
      for (const o of [-0.34, -0.2, 0.2, 0.34]) m.box(x, y + 0.42, z + o, 1.75, 0.045, 0.11, 0x9a6a3c);
      for (const u of [0.58, 0.76]) m.box(x, y + u, z, 1.75, 0.1, 0.045, 0x9a6a3c);
      break;
    case 'machine': // Fahrkartenautomat mit Bildschirm, Tastenfeld und Ausgabe
      m.box(x, y, z, 0.8, 1.75, 0.55, 0xc4281c); m.box(x, y + 1.75, z, 0.86, 0.1, 0.62, 0x2a2d31); m.box(x, y, z, 0.84, 0.1, 0.6, 0x2a2d31);
      for (const f of [-1, 1]) {
        const a = z + f * 0.28, b = z + f * 0.289;
        m.box(x, y + 0.25, a, 0.68, 1.36, 0.01, 0xe8eaec); m.box(x - 0.1, y + 1.08, b, 0.4, 0.34, 0.01, 0x6ec3f2, KIND.glow);
        m.box(x + 0.22, y + 1.12, b, 0.14, 0.22, 0.01, 0x3a3e44); m.box(x, y + 0.4, b, 0.46, 0.2, 0.01, 0x23262a); m.box(x, y + 1.5, b, 0.6, 0.07, 0.01, 0xffd24a, KIND.glow);
      }
      break;
    case 'case': // Fahrplanvitrine auf zwei Beinen: Aushang mit Zeilen und kleinem Liniennetz
      for (const o of [-0.5, 0.5]) m.box(x + o, y, z, 0.06, 2.05, 0.06, STEEL_D);
      m.box(x, y + 0.75, z, 1.1, 1.25, 0.08, BLUE);
      for (const f of [-1, 1]) {
        const a = z + f * 0.042, b = z + f * 0.047;
        m.box(x, y + 0.82, a, 0.98, 1.0, 0.006, 0xf4f4ee); m.box(x, y + 1.87, a, 0.98, 0.08, 0.006, 0xf4f4ee);
        for (let k = 0; k < 6; k++) m.box(x - 0.2, y + 0.92 + k * 0.14, b, 0.46 - (k % 3) * 0.06, 0.035, 0.004, k === 5 ? 0xc4281c : 0x8a8f96);
        m.box(x + 0.28, y + 1.0, b, 0.26, 0.6, 0.004, 0x9cc7a4);
      }
      break;
    case 'bin': // Trennmülleimer: drei Farben
      for (const [k, c] of [[-1, 0x2f7a46], [0, BLUE], [1, 0xd9b01c]] as const) { m.box(x + k * 0.27, y + 0.12, z, 0.25, 0.78, 0.36, 0x9aa1a7); m.box(x + k * 0.27, y + 0.9, z, 0.26, 0.1, 0.38, c); }
      m.box(x, y, z, 0.7, 0.12, 0.26, STEEL_D);
      break;
    case 'clock': // Aufhängung; das Zifferblatt malt world/stationFixtures.ts
      m.rod([x, ROOF_Y + 0.1, z], [x, ROOF_Y - 0.2, z], 0.03, STEEL_D, 5);
      break;
  }
}

/** Alles eines Blocks, was immer zu sehen ist (ohne Einzelschwellen). */
export function buildBlock(i: number, items?: NearItem[]): Mesher {
  const m = new Mesher();
  for (const [n, tz] of blockTracks(i).entries()) { blockTrack(m, i, tz); blockCatenary(m, i, n); }
  if (i === XOVER_I) turnout(m, 0);
  if (i === XOVER_I + 1) turnout(m, 1);
  crossingDeck(m, i);
  if (STATIONS.some((s) => s.i === i)) { platform(m, i, -1, items); platform(m, i, 1, items); } else fence(m, i);
  if (i === RAIL_I0) bufferStop(m, i * CELL + 1.75, RAIL_Z, -1);
  if (i === RAIL_I1) bufferStop(m, i * CELL + BLOCK - 1.75, RAIL_Z, 1);
  if (i === STATIONS[HUB].i) bufferStop(m, i * CELL + 1.75, RAIL_Z + RAIL2_DZ, -1);
  return m;
}

/** Schwellen eines Blocks für die Nahansicht (in der Ferne malt sie der Shader). */
export function buildSleepers(i: number): Mesher {
  const m = new Mesher();
  for (const tz of blockTracks(i)) {
    const [x0, x1] = trackSpan(i, tz);
    for (let n = Math.ceil(x0 / SLEEPER_STEP); (n + 0.5) * SLEEPER_STEP < x1 - 0.1; n++) {
      const x = (n + 0.5) * SLEEPER_STEP, p = xoverAt(x), off = x > XOVER_X0 && x < XOVER_X1 ? (tz === RAIL_Z ? p.dz : RAIL2_DZ - p.dz) : 9;
      if (off >= 2.5) sleeper(m, x, H, tz); // im Weichenbereich liegen dort die langen Weichenschwellen
    }
  }
  return m;
}
