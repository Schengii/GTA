/**
 * Unterführungen: Trogwände mit Abdeckung und Geländer, Portale, Wände, Decke und Leuchten unter der Decke. Umriss, Bodenprofil und Portale misst
 * `scripts/bonn/tunnel.mjs` aus dem Geländemodell; den Boden selbst baut `buildGround.ts`. Reine Rechnung, läuft im Hintergrund.
 */
import { CHUNK_SIZE } from '../world/dims';
import type { BonnTile, Cut } from './format';
import { type Kit, Part } from './buildParts';
import { split } from './buildGround';
import { triangulate } from './mesh';
import { GANGFARBEN } from './unterwege';
import { profile } from './region';

type Hoehe = (x: number, z: number) => number;
type C3 = [number, number, number];
const BETON: C3 = [158, 154, 146], KAPPE: C3 = [178, 175, 167], STAHL: C3 = [86, 92, 96], INNEN: C3 = [196, 193, 184], DECKE: C3 = [134, 131, 125], SCHWARZ: C3 = [5, 5, 6], LICHT: C3 = [255, 240, 206];
/** Wände mit mehr als dieser Höhe (m) bekommen ein Geländer. */
const GELAENDER = 1.1;
/** Ab dieser halben Breite (cm) ist es ein Bahntunnel (`halb` steht dort auf 99 m, damit es keinen Gehweg gibt). */
const GLEIS = 9000;
/** Fußgängertunnel (`unterwege.ts`): `halb` = 9700 + Nummer der Wandfarbe; Stirnwände und Geländer bringen dort die Modelle der Treppen mit. */
const GANG = 9700, gang = (c: Cut) => (c.halb >= GANG && c.halb < GANG + GANGFARBEN.length ? GANGFARBEN[c.halb - GANG] : null);

interface Kante { a: [number, number]; b: [number, number]; /** Einheitsvektor aus dem Umriss heraus */ nx: number; nz: number }
/** Abstand (m) eines Punkts zu einer Strecke. */
const abstand = (t: readonly number[], x: number, z: number) => { const dx = t[2] - t[0], dz = t[3] - t[1], k = Math.max(0, Math.min(1, ((x - t[0]) * dx + (z - t[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(t[0] + dx * k - x, t[1] + dz * k - z); };
const meter = (r: readonly number[]) => r.map((v) => v / 100);
/** Entfernung zum nächsten Portal als Byte (0 = im Freien, 1 = am Portal, je Meter 8): damit rechnet der Shader das Tageslicht. */
export const tiefe = (tore: readonly (readonly number[])[]) => (x: number, z: number) => 1 + Math.min(254, Math.round(Math.min(...tore.map((t) => abstand(t, x, z))) * 8));

const imUmriss = (r: readonly number[], x: number, z: number) => { let on = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > z !== r[j + 1] > z && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) on = !on; return on; };
/** Geschlossener Umriss in Stücken von höchstens 3 m; Stücke, die nur zum Teil an einer Röhre daneben (`neben`) liegen, alle 25 cm geteilt. */
function umriss(c: Cut, neben: readonly number[][] = []): number[] {
  const r = meter(c.ring), p = split([...r, r[0], r[1]], 3); if (!neben.length) return p; const o = [p[0], p[1]];
  for (let i = 2; i < p.length; i += 2) {
    const ax = p[i - 2], az = p[i - 1], bx = p[i], bz = p[i + 1], l = Math.hypot(bx - ax, bz - az) || 1, an = (k: number) => [0.1, -0.1].some((v) => neben.some((q) => imUmriss(q, ax + (bx - ax) * k - ((bz - az) / l) * v, az + (bz - az) * k + ((bx - ax) / l) * v))), z = [0.02, 0.25, 0.5, 0.75, 0.98].filter(an).length;
    o.push(...(z > 0 && z < 5 ? split([ax, az, bx, bz], 0.25).slice(2) : [bx, bz]));
  }
  return o;
}
/**
 * Tauscht Diagonalen, bis die Dreiecke möglichst gleichmäßig sind (Delaunay). Die Zerlegung eines langen Umrisses verbindet sonst Punkte, die in der Röhre
 * weit auseinanderliegen, und die Decke schneidet die Senke dazwischen ab.
 */
export function gleichmaessig<T extends { pts: ArrayLike<number>; tris: number[] }>(m: T): T {
  const { pts: p, tris: t } = m, kreuz = (a: number, b: number, c: number) => (p[2 * b] - p[2 * a]) * (p[2 * c + 1] - p[2 * a + 1]) - (p[2 * b + 1] - p[2 * a + 1]) * (p[2 * c] - p[2 * a]);
  const cos = (a: number, b: number, c: number) => { const ux = p[2 * a] - p[2 * c], uz = p[2 * a + 1] - p[2 * c + 1], vx = p[2 * b] - p[2 * c], vz = p[2 * b + 1] - p[2 * c + 1]; return (ux * vx + uz * vz) / (Math.hypot(ux, uz) * Math.hypot(vx, vz) || 1); };
  for (let lauf = 0, neu = true; neu && lauf < 60; lauf++) {
    neu = false; const an = new Map<string, number>();
    for (let i = 0; i < t.length; i++) { const f = i - (i % 3), a = t[i], b = t[f + ((i + 1) % 3)]; an.set(`${a},${b}`, i); }
    const fertig = new Set<number>();
    for (const [k, i] of an) {
      const [a, b] = k.split(',').map(Number), j = an.get(`${b},${a}`); if (j === undefined || a > b) continue; const f = Math.floor(i / 3), g = Math.floor(j / 3); if (fertig.has(f) || fertig.has(g)) continue;
      const c = t[f * 3 + ((i + 2) % 3)], d = t[g * 3 + ((j + 2) % 3)]; if (cos(a, b, c) + cos(a, b, d) > -1e-6) continue; // Winkelsumme gegenüber der Kante unter 180°
      const s = Math.sign(kreuz(a, b, c)); if (kreuz(a, d, c) * s < 1e-4 || kreuz(d, b, c) * s < 1e-4) continue;
      t.splice(f * 3, 3, a, d, c); t.splice(g * 3, 3, d, b, c); fertig.add(f).add(g); neu = true;
    }
  }
  return m;
}
/**
 * Seiten eines Umrisses als zusammenhängende Züge, ohne Portale, Enden und Kachelränder, in Stücken von höchstens 3 m. `ende` bekommt die Stücke am oberen Ende eines Trogs.
 * (Auch zwischen Trog und Röhre, wenn die Böden gleich hoch liegen: Der Trog einer Fahrbahn endet oft neben der Röhre der anderen.)
 * Wo gleich daneben ein zweiter Trog liegt (`alle`: Richtungsfahrbahnen in einem gemeinsamen Einschnitt) oder eine Röhre auf derselben Höhe abzweigt, steht keine Wand;
 * `sturz` bekommt dort die Stücke samt dem Höhenunterschied zur Decke der anderen Röhre.
 */
function seiten(c: Cut, alle: readonly Cut[], ende?: Kante[], sturz?: { k: Kante; um: number }[]): Kante[][] {
  const e = CHUNK_SIZE - 0.02, tore = c.tore.map(meter), neben = alle.filter((o) => o !== c && o.art && !(c.art === 2 && c.halb > GLEIS) && (o.art === c.art || o.halb < GLEIS)).map((o) => ({ art: o.art,  r: meter(o.ring), l: meter(o.line), dach: o.dach / 100 })), eigen = meter(c.line), weit = c.art === 1 ? 0.4 : 0.1, p = umriss(c, c.art === 2 ? neben.map((o) => o.r) : []); let fl = 0; for (let i = 2; i < p.length; i += 2) fl += p[i - 2] * p[i + 1] - p[i] * p[i - 1];
  const s = fl > 0 ? 1 : -1, zuege: Kante[][] = []; let zug: Kante[] = [];
  for (let i = 2; i < p.length; i += 2) {
    const ax = p[i - 2], az = p[i - 1], bx = p[i], bz = p[i + 1], l = Math.hypot(bx - ax, bz - az); if (l < 0.01) continue;
    const k: Kante = { a: [ax, az], b: [bx, bz], nx: ((bz - az) / l) * s, nz: (-(bx - ax) / l) * s }, rand = (ax < 0.02 && bx < 0.02) || (az < 0.02 && bz < 0.02) || (ax > e && bx > e) || (az > e && bz > e), t = tore.findIndex((q) => abstand(q, ax, az) < 0.12 && abstand(q, bx, bz) < 0.12);
    const mx = (ax + bx) / 2, mz = (az + bz) / 2, o = rand || t >= 0 ? undefined : neben.find((o) => imUmriss(o.r, mx + k.nx * weit, mz + k.nz * weit) && ((c.art === 1 && o.art === 1) || Math.abs(profile(o.l, mx, mz) - profile(eigen, mx, mz)) < 1));
    if (o && c.art === 2 && o.art === 2) { const um = profile(o.l, mx, mz) + o.dach - profile(eigen, mx, mz) - c.dach / 100; sturz?.push({ k, um }); }
    if (rand || t >= 0 || o) { if (zug.length) zuege.push(zug); zug = []; if (!rand && t === 1) ende?.push(k); continue; }
    zug.push(k);
  }
  if (zug.length) zuege.push(zug); return zuege;
}
/** Oberkante der Trogwand: Gelände knapp dahinter. */
const oberkante = (Y: Hoehe, k: Kante, q: readonly [number, number]) => Y(q[0] + k.nx * 0.12, q[1] + k.nz * 0.12);
/** Mauerkrone je Ecke eines Zugs: gleichmäßiger Verlauf, der nirgends unter dem Gelände dahinter liegt (das Höhenraster darunter ist grob und wellig). */
export function kronen(Y: Hoehe, zug: readonly Kante[]): number[] {
  const roh = [...zug.map((e) => oberkante(Y, e, e.a)), oberkante(Y, zug[zug.length - 1], zug[zug.length - 1].b)], s = [0]; zug.forEach((e, i) => s.push(s[i] + Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1])));
  const nah = (i: number, r: number, f: (k: number) => void) => { for (let k = i; k >= 0 && s[i] - s[k] <= r; k--) f(k); for (let k = i + 1; k < roh.length && s[k] - s[i] <= r; k++) f(k); };
  const max = roh.map((_, i) => { let m = -Infinity; nah(i, 5, (k) => { m = Math.max(m, roh[k]); }); return m; });
  return max.map((_, i) => { let a = 0, n = 0; nah(i, 5, (k) => { a += max[k]; n++; }); const rand = Math.min(1, s[i] / 6, (s[s.length - 1] - s[i]) / 6); return roh[i] + (Math.max(a / n, roh[i]) - roh[i]) * rand; }); // an den Enden wie das Gelände: Dort schließt die Nachbarkachel oder die Rampe an
}
/** Portal in dieser Kachel: Strecke, Richtung ins Freie, Höhe von Decke und Gelände darüber. */
function portale(c: Cut, Y: Hoehe) {
  const line = meter(c.line), r = meter(c.ring); let mx = 0, mz = 0; for (let i = 0; i < r.length; i += 2) { mx += r[i] / (r.length / 2); mz += r[i + 1] / (r.length / 2); }
  return c.tore.map(meter).flatMap((t, i) => {
    const x = (t[0] + t[2]) / 2, z = (t[1] + t[3]) / 2; if (x < 0 || z < 0 || x >= CHUNK_SIZE || z >= CHUNK_SIZE) return [];
    const o = c.tore.length > 1 ? meter(c.tore[1 - i]) : null, l = Math.hypot(t[2] - t[0], t[3] - t[1]) || 1; let nx = (t[3] - t[1]) / l, nz = -(t[2] - t[0]) / l; const ix = (o ? (o[0] + o[2]) / 2 : mx) - x, iz = (o ? (o[1] + o[3]) / 2 : mz) - z; if (nx * ix + nz * iz > 0) { nx = -nx; nz = -nz; }
    const hinten = (px: number, pz: number) => Y(Math.max(0, Math.min(CHUNK_SIZE, px - nx * 1.2)), Math.max(0, Math.min(CHUNK_SIZE, pz - nz * 1.2))), boden = profile(line, x, z); return [{ t, x, z, l, nx, nz, boden, decke: boden + c.dach / 100, oben: Math.max(hinten(t[0], t[1]), hinten(t[2], t[3]), hinten(x, z)) }];
  });
}

export function buildTunnel(k: Kit, t: BonnTile, Y: Hoehe, ox: number, oz: number) {
  for (const c of t.cuts) {
    if (!c.art) continue; const line = meter(c.line), F = (x: number, z: number) => profile(line, x, z);
    if (c.art === 1) {
      const ende: Kante[] = [], zuege = seiten(c, t.cuts, ende), v = (q: readonly [number, number], h: number): C3 => [ox + q[0], h, oz + q[1]];
      for (const e of ende) { const [fa, fb] = [F(...e.a), F(...e.b)], [ya, yb] = [oberkante(Y, e, e.a), oberkante(Y, e, e.b)]; k.quad(v(e.a, Math.min(fa, ya) - 0.05), v(e.b, Math.min(fb, yb) - 0.05), v(e.b, Math.max(fb, yb)), v(e.a, Math.max(fa, ya)), [-e.nx, 0, -e.nz], [128, 125, 119], Part.beton, [0, 0, 1, 1]); } // Fuge zum Gelände
      for (const zug of zuege) {
        let s = 0; const p: number[] = [], y: number[] = [], krone = kronen(Y, zug); let hoch = false;
        const zu = () => { // Abdeckung und Geländer über einem Stück Wand; +quer zeigt bei `sweep` nach links der Laufrichtung
          if (p.length > 2) { const l = zug[0], r = -(l.b[1] - l.a[1]) * l.nx + (l.b[0] - l.a[0]) * l.nz > 0 ? 1 : -1, q = (a: number, h: number): [number, number] => [a * r, h];
            k.sweep(p, y, [{ o: q(-0.07, 0.02), q: q(-0.07, 0.24), n: [-r, 0], col: KAPPE, kind: Part.beton }, { o: q(-0.07, 0.24), q: q(0.34, 0.24), n: [0, 1], col: KAPPE, kind: Part.beton, v: [0, 0.41] }, { o: q(0.34, 0.24), q: q(0.34, -0.1), n: [r, 0], col: KAPPE, kind: Part.beton }, { o: q(-0.07, 0.02), q: q(0, 0.02), n: [0, -1], col: KAPPE, kind: Part.beton }, ...(hoch ? [{ o: q(0.13, 0.24), q: q(0.13, 1.24), n: [r, 0] as [number, number], col: STAHL, kind: Part.stabzaun, k: 40, v: [0, 1] as [number, number] }] : [])]); }
          p.length = 0; y.length = 0; };
        for (let i = 0; i < zug.length; i++) {
          const e = zug[i], l = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]), ya = krone[i], yb = krone[i + 1], fa = F(...e.a), fb = F(...e.b), h = (ya + yb - fa - fb) / 2; if (h < 0.12) { zu(); s += l; continue; }
          const ta = Math.max(ya, fa), tb = Math.max(yb, fb); k.quad(v(e.a, fa - 0.25), v(e.b, fb - 0.25), v(e.b, tb + 0.03), v(e.a, ta + 0.03), [-e.nx, 0, -e.nz], BETON, Part.trogwand, [s, -0.25, s + l, h + 0.03], Math.min(255, Math.round(h * 20)));
          if (h > GELAENDER !== hoch) { zu(); hoch = h > GELAENDER; } if (!p.length) { p.push(ox + e.a[0], oz + e.a[1]); y.push(ta); } p.push(ox + e.b[0], oz + e.b[1]); y.push(tb); s += l;
        }
        zu();
      }
      continue;
    }
    const farbe = gang(c), tief = tiefe(c.tore.map(meter)), dach = c.dach / 100, n = line.length, hinten = c.tore.length === 1 && c.halb > GLEIS && !farbe ? [line[n - 3] - line[n - 6], line[n - 1] - line[n - 4]] : null; // nur ein Portal: Bahntunnel, der dahinter weiterginge
    const blind = (e: Kante) => !!hinten && (e.nx * hinten[0] + e.nz * hinten[1]) / (Math.hypot(hinten[0], hinten[1]) || 1) > 0.8;
    const sturz: { k: Kante; um: number }[] = [], zuege = seiten(c, t.cuts, undefined, sturz);
    for (const { k: e, um } of sturz) { const [ya, yb] = [F(...e.a) + dach, F(...e.b) + dach], v = (q: readonly [number, number], y: number): C3 => [ox + q[0], y, oz + q[1]], h = Math.max(0, um) + 0.004, aus = (q: readonly [number, number]): [number, number] => [q[0] + e.nx * 0.2, q[1] + e.nz * 0.2], td = (): [number, number, number, number] => [tief(...e.a), tief(...e.b), tief(...e.b), tief(...e.a)];
      if (um > 0.03) k.quad(v(e.a, ya), v(e.b, yb), v(e.b, yb + um), v(e.a, ya + um), [e.nx, 0, e.nz], DECKE, Part.tunnel, [0, 0, 1, um], 0, td());
      k.quad(v(e.a, ya + h), v(e.b, yb + h), v(aus(e.b), yb + h), v(aus(e.a), ya + h), [0, -1, 0], DECKE, Part.tunnel, [0, 0, 1, 0.2], 0, td()); } // Streifen über der Fuge zur Decke nebenan
    for (const zug of zuege) {
      let s = 0; for (const e of zug) {
        if (blind(e)) { const [fa, fb] = [F(...e.a), F(...e.b)], v = (q: readonly [number, number], y: number): C3 => [ox + q[0], y, oz + q[1]]; k.quad(v(e.a, fa - 0.1), v(e.b, fb - 0.1), v(e.b, fb + dach), v(e.a, fa + dach), [-e.nx, 0, -e.nz], SCHWARZ, Part.glatt, [0, 0, 1, 1]); continue; }
        const l = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]), fa = F(...e.a), fb = F(...e.b), v = (q: readonly [number, number], y: number): C3 => [ox + q[0], y, oz + q[1]]; k.quad(v(e.a, fa - 0.1), v(e.b, fb - 0.1), v(e.b, fb + dach), v(e.a, fa + dach), [-e.nx, 0, -e.nz], (farbe as C3 | null) ?? INNEN, Part.tunnel, [s, -0.1, s + l, dach], 0, [tief(...e.a), tief(...e.b), tief(...e.b), tief(...e.a)]);
        for (let q = Math.ceil(s / 5) * 5; q < s + l; q += 5) { const m = (q - s) / l, x = e.a[0] + (e.b[0] - e.a[0]) * m - e.nx * 0.12, z = e.a[1] + (e.b[1] - e.a[1]) * m - e.nz * 0.12; k.box(ox + x, F(x, z) + dach - 0.42, oz + z, 0.75, 0.14, 0.09, -e.nz, e.nx, LICHT, Part.leuchte); }
        s += l;
      }
    }
    const { pts, tris } = gleichmaessig(triangulate([umriss(c).slice(0, -2)])), id: number[] = []; for (let i = 0; i < pts.length; i += 2) id.push(k.m.vert(ox + pts[i], F(pts[i], pts[i + 1]) + dach, oz + pts[i + 1], 0, -1, 0, ...DECKE, Part.tunnel, 0, 0, tief(pts[i], pts[i + 1]), pts[i], 9)); for (let i = 0; i < tris.length; i += 3) k.m.tri(id[tris[i]], id[tris[i + 1]], id[tris[i + 2]]);
    if (!farbe) for (const q of portale(c, Y)) { // Stirnwand über der Öffnung
      const dx = (q.t[2] - q.t[0]) / q.l, dz = (q.t[3] - q.t[1]) / q.l, h = q.oben + 0.1 - q.decke; if (h < 0.15) continue;
      k.box(ox + q.x - q.nx * 0.18, q.decke, oz + q.z - q.nz * 0.18, q.l / 2 + 0.3, h, 0.3, dx, dz, BETON, Part.trogwand); k.box(ox + q.x - q.nx * 0.14, q.oben + 0.1, oz + q.z - q.nz * 0.14, q.l / 2 + 0.36, 0.2, 0.36, dx, dz, KAPPE, Part.beton);
      if (q.oben - q.boden > 2) { const a: C3 = [ox + q.t[0] - q.nx * 0.14, q.oben + 0.3, oz + q.t[1] - q.nz * 0.14], b: C3 = [ox + q.t[2] - q.nx * 0.14, q.oben + 0.3, oz + q.t[3] - q.nz * 0.14]; k.quad(a, b, [b[0], b[1] + 1, b[2]], [a[0], a[1] + 1, a[2]], [q.nx, 0, q.nz], STAHL, Part.stabzaun, [0, 0, q.l, 1], 40); }
    }
  }
}

/** Trog- und Tunnelwände als Hindernisse (cm ab der Kachelecke, wie bei den Wahrzeichen). */
export function tunnelSolids(t: BonnTile, Y: Hoehe): { base: number; top: number; ring: number[] }[] {
  const out: { base: number; top: number; ring: number[] }[] = [], cm = (v: number) => Math.round(v * 100);
  const wand = (e: Kante, d: number, base: number, top: number) => out.push({ base: cm(base), top: cm(top), ring: [e.a[0], e.a[1], e.b[0], e.b[1], e.b[0] + e.nx * d, e.b[1] + e.nz * d, e.a[0] + e.nx * d, e.a[1] + e.nz * d].map(cm) });
  for (const c of t.cuts) {
    if (!c.art) continue; const line = meter(c.line);
    for (const e of seiten(c, t.cuts).flat()) { const x = (e.a[0] + e.b[0]) / 2, z = (e.a[1] + e.b[1]) / 2, f = profile(line, x, z), o = oberkante(Y, e, [x, z]); if (c.art === 2) { wand(e, 0.4, f, Math.min(f + c.dach / 100, o - 0.4)); continue; } if (o - f > 0.5) wand(e, 0.3, f, o + (o - f > GELAENDER ? 1.2 : 0)); }
    if (c.art === 2 && !gang(c)) for (const q of portale(c, Y)) if (q.oben - q.boden > 4.2) out.push({ base: cm(q.oben + 1), top: cm(q.oben + 1.3), ring: [q.t[0], q.t[1], q.t[2], q.t[3], q.t[2] - q.nx * 0.3, q.t[3] - q.nz * 0.3, q.t[0] - q.nx * 0.3, q.t[1] - q.nz * 0.3].map(cm) });
  }
  return out;
}
