import { BLOCK, CELL, ROAD } from './dims';

/**
 * Strecke der Straßenbahn (rein, deterministisch): Ring über die Hauptstraßen i = -6 … 0 und j = -9 … 3 (je die
 * Straßenmitte, dort ist zwischen den Fahrspuren 3,5 m Platz), Ecken als Bögen mit Radius 7 m in der Kreuzung.
 * Kein Fluss, keine Bahn, keine Überführung auf dem Weg. Auf der Strecke räumt `carveTram` (city.ts) Mittelstreifen
 * und Verkehrsinseln ab, die Bahn fährt dort auf einem Rasengleis.
 */
export const TRAM_LINES = { i0: -6, i1: 0, j0: -9, j1: 3 } as const;
export const TRAM_R = 7;
/** Halbe Breite des Gleiskörpers (Rasengleis), halbe Breite der Bahn. */
export const TRACK_HALF = 1.45, TRAM_HALF_W = 1.15;
const RC = BLOCK + ROAD / 2;
/** Straßenmitte der Linie n (x-Wert einer Nord-Süd-Linie i bzw. z-Wert einer Ost-West-Linie j). */
export const lineCoord = (n: number) => n * CELL + RC;

export type Axis = 'x' | 'z';
interface LineSeg { kind: 'line'; s0: number; len: number; ax: number; az: number; dx: number; dz: number; axis: Axis }
interface ArcSeg { kind: 'arc'; s0: number; len: number; cx: number; cz: number; a0: number; sweep: number; axis: Axis }
export type TramSeg = LineSeg | ArcSeg;

/** Punkt auf der Strecke: Lage und Fahrtrichtung (heading wie bei Fahrzeugen: atan2(dx, dz)). */
export interface TramPoint { x: number; z: number; heading: number }

function build() {
  const { i0, i1, j0, j1 } = TRAM_LINES;
  const P = [[lineCoord(i0), lineCoord(j0)], [lineCoord(i1), lineCoord(j0)], [lineCoord(i1), lineCoord(j1)], [lineCoord(i0), lineCoord(j1)]];
  const segs: TramSeg[] = [];
  let s = 0;
  for (let k = 0; k < 4; k++) {
    const a = P[k], b = P[(k + 1) % 4], c = P[(k + 2) % 4];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L;
    const L2 = Math.hypot(c[0] - b[0], c[1] - b[1]), ex = (c[0] - b[0]) / L2, ez = (c[1] - b[1]) / L2;
    const axis: Axis = Math.abs(dx) > 0.5 ? 'x' : 'z';
    const len = L - 2 * TRAM_R;
    segs.push({ kind: 'line', s0: s, len, ax: a[0] + dx * TRAM_R, az: a[1] + dz * TRAM_R, dx, dz, axis });
    s += len;
    // Bogen an Ecke b: vom Ende der Geraden zum Anfang der nächsten
    const cx = b[0] - dx * TRAM_R + ex * TRAM_R, cz = b[1] - dz * TRAM_R + ez * TRAM_R;
    const sx = b[0] - dx * TRAM_R, sz = b[1] - dz * TRAM_R, fx = b[0] + ex * TRAM_R, fz = b[1] + ez * TRAM_R;
    const a0 = Math.atan2(sz - cz, sx - cx), a1 = Math.atan2(fz - cz, fx - cx);
    const sweep = Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0));
    segs.push({ kind: 'arc', s0: s, len: Math.abs(sweep) * TRAM_R, cx, cz, a0, sweep, axis });
    s += Math.abs(sweep) * TRAM_R;
  }
  return { segs, length: s };
}
const BUILT = build();
export const TRAM_SEGS: readonly TramSeg[] = BUILT.segs;
export const TRAM_LENGTH = BUILT.length;

const wrap = (s: number) => ((s % TRAM_LENGTH) + TRAM_LENGTH) % TRAM_LENGTH;
export function segAt(s: number): TramSeg {
  const r = wrap(s);
  for (const g of TRAM_SEGS) if (r < g.s0 + g.len) return g;
  return TRAM_SEGS[TRAM_SEGS.length - 1];
}
/** Punkt und Fahrtrichtung bei Bogenlänge s (läuft im Kreis). */
export function tramPoint(s: number): TramPoint {
  const r = wrap(s), g = segAt(r), t = r - g.s0;
  if (g.kind === 'line') return { x: g.ax + g.dx * t, z: g.az + g.dz * t, heading: Math.atan2(g.dx, g.dz) };
  const a = g.a0 + g.sweep * (t / g.len), sg = Math.sign(g.sweep);
  return { x: g.cx + Math.cos(a) * TRAM_R, z: g.cz + Math.sin(a) * TRAM_R, heading: Math.atan2(-Math.sin(a) * sg, Math.cos(a) * sg) };
}

const { i0: TI0, i1: TI1, j0: TJ0, j1: TJ1 } = TRAM_LINES, X0 = Math.min(lineCoord(TI0), lineCoord(TI1)), X1 = Math.max(lineCoord(TI0), lineCoord(TI1)), Z0 = Math.min(lineCoord(TJ0), lineCoord(TJ1)), Z1 = Math.max(lineCoord(TJ0), lineCoord(TJ1));
/** Kann das Gleis im Umkreis `r` liegen? Schnelle Vorprüfung (Rahmen um das Streckenrechteck), nie fälschlich nein. */
export const nearTram = (x: number, z: number, r: number) => {
  const i = r + TRAM_R;
  return x > X0 - r && x < X1 + r && z > Z0 - r && z < Z1 + r && !(x > X0 + i && x < X1 - i && z > Z0 + i && z < Z1 - i);
};

/** Abstand zur Gleismitte (für Gleiskörper, Abräumen und Kollision), Infinity weit weg. */
export function tramDistance(x: number, z: number): number {
  let best = Infinity;
  for (const g of TRAM_SEGS) {
    if (g.kind === 'line') {
      const px = x - g.ax, pz = z - g.az, t = px * g.dx + pz * g.dz;
      if (t < -0.5 || t > g.len + 0.5) continue;
      best = Math.min(best, Math.abs(px * g.dz - pz * g.dx));
    } else {
      const px = x - g.cx, pz = z - g.cz, off = Math.abs(Math.hypot(px, pz) - TRAM_R);
      if (off >= best) continue; // ein näheres Segment steht schon fest: Winkel sparen (läuft je Prop und je Fahrzeug)
      let da = Math.atan2(pz, px) - g.a0; da = Math.atan2(Math.sin(da), Math.cos(da));
      if (da * Math.sign(g.sweep) < -0.05 || da * Math.sign(g.sweep) > Math.abs(g.sweep) + 0.05) continue;
      best = off;
    }
  }
  return best;
}
/** Nächster Punkt der Strecke: Bogenlänge s und Abstand d zur Gleismitte (d = Infinity weit weg). */
export function tramArc(x: number, z: number): { s: number; d: number } {
  const best = { s: 0, d: Infinity };
  for (const g of TRAM_SEGS) {
    let s: number, d: number;
    if (g.kind === 'line') {
      const px = x - g.ax, pz = z - g.az, t = px * g.dx + pz * g.dz;
      if (t < 0 || t > g.len) continue;
      s = g.s0 + t; d = Math.abs(px * g.dz - pz * g.dx);
    } else {
      const px = x - g.cx, pz = z - g.cz;
      d = Math.abs(Math.hypot(px, pz) - TRAM_R);
      if (d >= best.d) continue;
      const da = Math.atan2(pz, px) - g.a0, t = Math.atan2(Math.sin(da), Math.cos(da)) / g.sweep;
      if (t < 0 || t > 1) continue;
      s = g.s0 + t * g.len;
    }
    if (d < best.d) { best.s = s; best.d = d; }
  }
  return best;
}
/** Fahrende Bahnen (Bogenlänge der Spitze, Tempo), je Bild von `TramSystem` gesetzt: der Verkehr gewährt ihnen Vorfahrt. */
export const tramState: { list: { s: number; speed: number }[] } = { list: [] };
/**
 * Muss ein Wagen vor dem Gleispunkt bei Bogenlänge `s` warten? Ja, wenn dort gerade eine Bahn fährt oder eine in weniger als `time` s
 * ankommt. Stehende Bahnen (Haltestelle, Rot) halten niemanden auf.
 */
export function tramComing(s: number, time: number): boolean {
  return tramState.list.some((t) => {
    const before = wrap(s - t.s), under = wrap(t.s - s) < TRAM_TOTAL + 2;
    return under || (t.speed > 1 && before < t.speed * time + 3);
  });
}
export const inTramCorridor = (x: number, z: number, pad = 0) => tramDistance(x, z) < TRACK_HALF + pad;

/** Haltelinien vor Ampelkreuzungen (Hauptstraße × Hauptstraße): Bogenlänge der Haltelinie, Fahrachse. */
export const TRAM_SIGNALS: readonly { s: number; axis: Axis }[] = (() => {
  const out: { s: number; axis: Axis }[] = [];
  for (const g of TRAM_SEGS) {
    if (g.kind === 'arc') { out.push({ s: wrap(g.s0 - 4), axis: g.axis }); continue; } // Ecke: Haltelinie 11 m vor der Kreuzungsmitte
    // Ampelkreuzungen mitten auf der Geraden (jede dritte Linie)
    for (let t = 3 * CELL - TRAM_R; t < g.len - 1; t += 3 * CELL) out.push({ s: g.s0 + t - 11, axis: g.axis });
  }
  return out.sort((a, b) => a.s - b.s);
})();

/** Haltestellen: Blockmitte zwischen den beiden Nebenstraßen jeder Dreiergruppe (weit weg von den Ampeln). */
export const TRAM_STOPS: readonly { s: number }[] = (() => {
  const out: { s: number }[] = [];
  for (const g of TRAM_SEGS) {
    if (g.kind !== 'line') continue;
    for (let t = 1.5 * CELL - TRAM_R; t < g.len - 10; t += 3 * CELL) out.push({ s: g.s0 + t });
  }
  return out;
})();

/** Längen der drei Wagenteile der Straßenbahn und Abstand im Gelenk (m); Gesamtlänge (hier, damit Kamera und Karte `trains/tram.ts` nicht statisch laden). */
export const TRAM_SECTIONS: readonly number[] = [9.5, 6.5, 9.5], TRAM_JOINT = 0.7;
export const TRAM_TOTAL = TRAM_SECTIONS.reduce((a, b) => a + b, 0) + TRAM_JOINT * (TRAM_SECTIONS.length - 1);
/** Abstand des Haltestellenschilds von der Gleismitte (rechter Gehweg, Türseite). */
export const TRAM_STOP_SIDE = 7.6;
/** Lage der Haltestellenschilder (Index wie `TRAM_STOPS`), Blickrichtung der Fahrtrichtung. */
export const TRAM_STOP_SPOTS: readonly { x: number; z: number; heading: number }[] = TRAM_STOPS.map((st) => {
  const p = tramPoint(st.s);
  return { x: p.x - Math.cos(p.heading) * TRAM_STOP_SIDE, z: p.z + Math.sin(p.heading) * TRAM_STOP_SIDE, heading: p.heading };
});

/** Abstand der Fahrleitungsmasten von der Gleismitte (rechter Gehweg) und ihre Lage zwischen zwei Kreuzungsmitten (m). */
export const TRAM_MAST_SIDE = 7.75, TRAM_MAST_AT = [15.5, CELL - 15.5] as const;
/** Punkt seitlich der Strecke: `right` Meter rechts der Fahrtrichtung. */
export function tramBeside(s: number, right: number): TramPoint {
  const p = tramPoint(s);
  return { x: p.x - Math.cos(p.heading) * right, z: p.z + Math.sin(p.heading) * right, heading: p.heading };
}
/** Masten, die sonst vor einer Ladentür stünden (Juwelier): um so viele Meter versetzt. */
const MAST_SHIFT: Readonly<Record<number, number>> = { 30: 2.7 };
/** Fahrleitungsmasten auf den Geraden: Bogenlänge je Mast (zwei je Block). */
export const TRAM_MASTS: readonly number[] = TRAM_SEGS.flatMap((g) => {
  if (g.kind !== 'line') return [];
  const out: number[] = [];
  for (let c = 0; c * CELL < g.len + 2 * TRAM_R - 1; c++) for (const t of TRAM_MAST_AT) out.push(g.s0 + c * CELL + t - TRAM_R);
  return out;
}).map((s, k) => s + (MAST_SHIFT[k] ?? 0));
/** Eckmasten an den Außenecken der Bögen. */
export const TRAM_CORNER_MASTS: readonly { x: number; z: number; seg: TramSeg }[] = TRAM_SEGS.flatMap((g) => {
  if (g.kind !== 'arc') return [];
  const m = tramPoint(g.s0 + g.len / 2), dx = m.x - g.cx, dz = m.z - g.cz, d = Math.hypot(dx, dz);
  return [{ x: g.cx + (dx / d) * 22.2, z: g.cz + (dz / d) * 22.2, seg: g }];
});
