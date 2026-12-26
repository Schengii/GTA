/**
 * Fußgängerbrücke über die B9 an der Friedrich-Ebert-Allee (`scripts/blender/bonn_steg.py` → `steg.bin`): ein Bogen von 57 m Halbmesser, 7,3 m über der Straße, auf schlanken
 * Rundstützen, mit gläsernem Geländer; an beiden Enden ein Aufzugturm aus mattem Glas und eine Treppe mit Zwischenpodesten. Bogen und Grundrisse aus dem amtlichen Luftbild,
 * Höhen aus dem Oberflächenmodell. Maß: x nach Osten, z nach Süden, Mitte bei `ORT`. Das Deck der Karte entfällt (`MODELLSTEGE` in `scripts/bonn/korrektur.mjs`).
 */
import type { Landmark } from './landmarks.ts';
import { type Solid, rund } from './aue.ts';

type P = readonly [number, number];
export const ORT = [-8048, 2675, 13.9] as const;
/** Kreisbogen der Gehbahn: Mitte, Halbmesser, Winkel an beiden Enden (Grad), Höhe der Gehbahn dort, Breite. */
export const BOGEN = { mitte: [38.5, 23.75], r: 56.6, von: -116.6, bis: -183.1, y: [6.62, 7.46], breit: 3.4 } as const;
/**
 * Die beiden Enden, Maße als [längs, quer] mit den Achsen `u` (vom Turm zum Podest) und `q` (von der Brücke zum Turm): Podest [u0, u1, q0, q1] 1,5 m unter der Gehbahn, darauf
 * der obere Lauf und daneben der untere, der unter der Brücke hindurch bis auf den Gehweg führt; Betonscheibe und Aufzugturm.
 */
export const ENDEN = [
  { u: [0.4782, 0.8783], q: [0.8783, -0.4782], boden: -0.4, winkel: -121, podest: [-13, -11.4, 19.8, 23], oben: [19.9, 21.3], unten: [21.5, 22.9], scheibe: [-18.6, -14.6, 23.25, 23.6], turm: [-17, 25.9] },
  { u: [1, 0], q: [0, 1], boden: 0.17, winkel: -181.4, podest: [-14.2, -12.6, 22.2, 25.9], oben: [24.2, 25.7], unten: [22.4, 23.9], scheibe: [-19.7, -16.3, 26.1, 26.45], turm: [-18.1, 28.4] },
] as const;
/** Winkel der Stützen: Grünstreifen neben der Nebenfahrbahn, beide Ränder des Mittelstreifens mit den Gleisen, Hecke im Südwesten, vor der Treppe. */
export const STUETZEN = [-125.7, -135.3, -148.7, -160, -175.2] as const;
export const [STUFE, AUFTRITT, ABSATZ, TURM] = [0.169, 0.28, 1.2, 11.3] as const;

const RAD = Math.PI / 180;
export const bogenpunkt = (w: number, r: number = BOGEN.r): P => [BOGEN.mitte[0] + r * Math.cos(w * RAD), BOGEN.mitte[1] + r * Math.sin(w * RAD)];
export const gehhoehe = (w: number) => BOGEN.y[0] + ((BOGEN.y[1] - BOGEN.y[0]) * (w - BOGEN.von)) / (BOGEN.bis - BOGEN.von);
type Ende = (typeof ENDEN)[number];
/** Punkt eines Endes aus [längs, quer]. */
const lage = (e: Ende, s: number, q: number): P => [e.u[0] * s + e.q[0] * q, e.u[1] * s + e.q[1] * q];
const viereck = (e: Ende, s0: number, s1: number, q0: number, q1: number, top: number, unten?: number): Solid => ({ top, unten, ring: [...lage(e, s0, q0), ...lage(e, s1, q0), ...lage(e, s1, q1), ...lage(e, s0, q1)] });
/** Unterer Lauf: [längs, Höhe] vom Podest über den Zwischenabsatz bis auf den Gehweg. */
export function lauf(e: Ende): P[] {
  const y = gehhoehe(e.winkel) - 1.5, n = Math.round((y - e.boden) / STUFE), h = (y - e.boden) / n, m = n >> 1, a = e.podest[0], b = a - (m - 1) * AUFTRITT, c = b - ABSATZ; return [[a, y], [b, y - m * h], [c, y - m * h], [c - (n - m - 1) * AUFTRITT, e.boden]];
}
const STUECK = 1.5;
function steg(): Landmark {
  const solids: Solid[] = [], decks: { w: number; pts: number[] }[] = [], n = Math.round((BOGEN.von - BOGEN.bis) / STUECK), w = (i: number) => BOGEN.von + ((BOGEN.bis - BOGEN.von) * i) / n, halb = BOGEN.breit / 2;
  decks.push({ w: BOGEN.breit - 0.3, pts: Array.from({ length: n + 1 }, (_, i) => { const [x, z] = bogenpunkt(w(i)); return [x, gehhoehe(w(i)), z]; }).flat() });
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) { // Geländer, an der oberen Treppe offen
    const [ax, az] = bogenpunkt(w(i), BOGEN.r + s * halb), [bx, bz] = bogenpunkt(w(i + 1), BOGEN.r + s * halb), y = gehhoehe(w(i + 0.5)); if (s < 0 && zugang((ax + bx) / 2, (az + bz) / 2)) continue;
    const l = Math.hypot(bx - ax, bz - az), nx = (-(bz - az) / l) * 0.05, nz = ((bx - ax) / l) * 0.05; solids.push({ top: y + 1.1, unten: y - 0.4, ring: [ax + nx, az + nz, bx + nx, bz + nz, bx - nx, bz - nz, ax - nx, az - nz] });
  }
  for (const e of ENDEN) {
    const g = gehhoehe(e.winkel), y = g - 1.5, [s0, s1, q0, q1] = e.podest, m = (q0 + q1) / 2, [o0, o1] = e.oben, [u0, u1] = e.unten, oben = s0 - 8 * AUFTRITT, l = lauf(e), P3 = (s: number, h: number, q: number) => { const [x, z] = lage(e, s, q); return [x, h, z]; };
    decks.push({ w: q1 - q0, pts: [...P3(s0 - 0.05, y, m), ...P3(s1, y, m)] }, { w: o1 - o0, pts: [...P3(oben - 1.4, g, (o0 + o1) / 2), ...P3(oben, g, (o0 + o1) / 2), ...P3(s0, y, (o0 + o1) / 2)] }, { w: u1 - u0, pts: l.flatMap(([s, h]) => P3(s, h, (u0 + u1) / 2)) });
    solids.push(viereck(e, s1 - 0.05, s1 + 0.05, q0, q1, y + 1.1, y - 0.3), viereck(e, s0, s1, q0 - 0.05, q0 + 0.05, y + 1.1, y - 0.3), viereck(e, s0, s1, q1 - 0.05, q1 + 0.05, y + 1.1, y - 0.3));
    for (let i = 0; i < 4; i++) { const a = oben + ((s0 - oben) * i) / 4, b = oben + ((s0 - oben) * (i + 1)) / 4, h = g - (1.5 * i) / 4; for (const q of [o0, o1]) solids.push(viereck(e, a, b, q - 0.04, q + 0.04, h + 1, h - 1.1)); }
    for (let i = 1; i < l.length; i++) { // unterer Lauf: Wangen mit Geländer, darunter gesperrt, solange niemand aufrecht hindurchpasst
      const [as, ah] = l[i - 1], [bs, bh] = l[i], k = Math.max(1, Math.ceil(Math.abs(bs - as) / 0.56)); for (let j = 0; j < k; j++) { const p = as + ((bs - as) * j) / k, q = as + ((bs - as) * (j + 1)) / k, hp = ah + ((bh - ah) * j) / k, hq = ah + ((bh - ah) * (j + 1)) / k; for (const v of [u0, u1]) solids.push(viereck(e, q, p, v - 0.04, v + 0.04, hp + 1, hq > 2.4 ? hq - 0.35 : undefined)); if (hq > e.boden + 0.45) solids.push(viereck(e, q, p, u0, u1, hq - 0.3, hq > 2.4 ? hq - 0.4 : undefined)); }
    }
    const [a, b, c, d] = e.scheibe, [t, v] = e.turm; solids.push(viereck(e, a, b, c, d, g - 0.5), viereck(e, t - 1.5, t + 1.5, v - 1.5, v + 1.5, e.boden + TURM));
  }
  solids.push(...rund(0.2, ...STUETZEN.map((v) => [...bogenpunkt(v), gehhoehe(v) - 0.6] as [number, number, number])));
  return { model: 'Steg-B9', file: 'steg', a: [ORT[0] - 1, ORT[1]], b: [ORT[0] + 1, ORT[1]], y: ORT[2], over: [], reach: 700, solids, decks, clear: [[11.5, -23.4, 4, 2], [8.8, -29.4, 2.6, 2], [-14.4, 24.3, 3.2, 2], [-20.6, 23.1, 3.6, 2]] };
}
/** Liegt ein Punkt am Innenrand der Gehbahn dort, wo der obere Treppenlauf anschließt? */
export function zugang(x: number, z: number): boolean {
  return ENDEN.some((e) => { const s = x * e.u[0] + z * e.u[1], q = x * e.q[0] + z * e.q[1]; return q > e.oben[0] - 0.75 && q < e.oben[1] + 0.75 && Math.abs(s - e.podest[0] + 2.4) < 1.6; });
}
export const STEG_B9 = steg();
