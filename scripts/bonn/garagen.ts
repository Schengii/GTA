/**
 * Passt in jede öffentliche Einfahrt (`Parkhauseinfahrt`, `Tiefgarageneinfahrt`, `Tiefgaragenrampe-P` aus `orte.bin`) eine Halle ein: im Parkhaus das größte Rechteck im echten Grundriss, unter
 * der Erde das größte aus einer Liste, das unter dem Gelände bleibt und weder Stationen, Tunnel, Unterführungen, Gewässer noch eine andere Garage trifft.
 */
import fs from 'node:fs';
import zlib from 'node:zlib';
import { FREIZEIT, readOrte } from '../../src/bonn/freizeit';
import { type BonnTile, readTile } from '../../src/bonn/format';
import { readBahn } from '../../src/bonn/bahnNetz';
import { drin, planeStationen } from '../../src/bonn/stationsplan';
import wege from '../../src/bonn/stationswege.json';
import { type Anlage, TORHOEHE, plane, welt } from '../../src/bonn/garagenplan';

const K = 248, datei = (f: string) => { const b = fs.readFileSync(`public/bonn/${f}.bin`); return new Uint8Array(b[0] === 0x1f ? zlib.gunzipSync(b) : b); };
const kacheln = new Map<string, BonnTile | null>(), kachel = (cx: number, cz: number) => { const k = `${cx}_${cz}`; if (!kacheln.has(k)) kacheln.set(k, fs.existsSync(`public/bonn/${k}.bin`) ? readTile(datei(k)) : null); return kacheln.get(k)!; };
const boden = (x: number, z: number) => {
  const cx = Math.floor(x / K), cz = Math.floor(z / K), t = kachel(cx, cz); if (!t) return -99; const u = (x - cx * K) / 3.875 + 1, w = (z - cz * K) / 3.875 + 1, i = Math.floor(u), j = Math.floor(w), a = u - i, b = w - j, h = (p: number, r: number) => t.heights[r * 67 + p] / 100;
  return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b;
};
const imRing = (r: readonly number[], x: number, z: number) => { let on = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > z !== r[j + 1] > z && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) on = !on; return on; };
/** Einschnitt, Unterführung oder Wasser an dieser Stelle? */
const offen = (x: number, z: number) => { const cx = Math.floor(x / K), cz = Math.floor(z / K), t = kachel(cx, cz); if (!t) return true; const a = (x - cx * K) * 100, b = (z - cz * K) * 100; return t.cuts.some((c) => imRing(c.ring, a, b)) || t.water.some((w) => imRing(w.rings[0], a, b)); };
const r1 = (v: number) => Math.round(v * 100) / 100;

export function einpassen() {
  const liste: (Anlage & { plaetze: number })[] = [], zu: Pick<Anlage, 'x' | 'z' | 'y' | 'ry' | 'tor'>[] = [], ohne: string[] = [], kurse = readBahn(datei('bahn')).kurse, stationen = planeStationen(kurse, wege as never);
  const gleise: [number, number][] = []; for (const k of kurse) for (let i = 0; i < k.x.length; i++) if (k.y[i] < boden(k.x[i], k.z[i]) - 1.2) gleise.push([k.x[i], k.z[i]]);
  for (const [key, o] of readOrte(datei('orte'))) for (const e of o.orte) {
    const name = FREIZEIT[e.n].name, tor = name === 'Tiefgaragenrampe-P' ? 'rampe' : name === 'Tiefgarageneinfahrt-1' ? 'eng' : name === 'Parkhauseinfahrt' || name === 'Tiefgarageneinfahrt' ? 'breit' : null; if (!tor) continue;
    const [cx, cz] = key.split('_').map(Number), x = r1(cx * K + e.x / 100), z = r1(cz * K + e.z / 100), ry = r1((e.ry / 128) * Math.PI), s = Math.sin(ry), c = Math.cos(ry), y = r1(e.y === null ? boden(x + s, z + c) : e.y / 100), W = (u: number, w: number): [number, number] => [x + u * c - w * s, z - u * s - w * c];
    const grund = { x, z, y, ry, tor } as const; let best: (Anlage & { plaetze: number }) | null = null, warum = '';
    // das Haus hinter dem Tor
    let teile: { ring: number[]; top: number }[] = []; const [hx, hz] = W(0, 3); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const h of kachel(cx + a, cz + b)?.houses ?? []) { const l = h.solids.map((q) => ({ top: q.top / 100, ring: q.ring.map((v, i) => v / 100 + (i % 2 ? cz + b : cx + a) * K) })); if (l.some((q) => imRing(q.ring, hx, hz))) teile = teile.concat(l); }
    const imHaus = (u: number, w: number, top: number) => { const [a, b] = W(u, w); return teile.some((q) => q.top >= top && imRing(q.ring, a, b)); };
    if (name === 'Parkhauseinfahrt') {
      warum = 'Grundriss zu klein'; const w0 = 0.8;
      for (let n = 1; n <= 5; n++) { // je mehr Ebenen, desto höher muss das Haus an jeder Stelle sein
        let lo = -45, hi = 45; for (let w = w0; w < 72; w += 0.5) {
          for (let u = 0; u >= lo; u -= 0.5) if (!imHaus(u, w, y + n * 2.7 - 0.2)) { lo = u + 0.5; break; } for (let u = 0; u <= hi; u += 0.5) if (!imHaus(u, w, y + n * 2.7 - 0.2)) { hi = u - 0.5; break; } if (lo > -3 || hi < 3) break;
          const u0 = Math.min(-3.35, lo + 0.1), u1 = Math.max(3.35, hi - 0.1), w1 = w - 0.1; if (Math.min(u1 - u0, w1 - w0) < 10.5) continue;
          for (const [a, b] of [[u0, u1], [Math.max(u0, -16.5), Math.min(u1, Math.max(u0, -16.5) + 33)], [Math.max(u0, Math.min(-3.35, u1 - 33)), u1], [u0, Math.min(u1, u0 + 17)], [Math.max(u0, u1 - 17), u1]]) for (const t of [w1, Math.min(w1, w0 + 33), Math.min(w1, w0 + 17)]) {
            const U = b - a, L = t - w0, B = Math.min(U, L); if (a > -3.35 || b < 3.35 || B < 10.5 || (B > 17.6 && B < 27.5) || B > 33.1) continue;
            const v: Anlage = { ...grund, art: 'haus', u0: r1(a), u1: r1(b), w0, w1: r1(t), n, h: 2.8, unten: y }, p = plane(v); if (p.n < n) continue; if (!best || p.plaetze.length > best.plaetze) best = { ...v, plaetze: p.plaetze.length };
          }
        }
      }
    } else {
      warum = 'Haus zu schmal für die Rampe'; let haus = tor === 'rampe'; for (const g of tor === 'rampe' ? [0.3] : [0.17, 0.2, 0.23]) if (!haus && [1, 4, 7, 10, 13].filter((w) => w < (TORHOEHE + 0.1) / g).every((w) => imHaus(0, w, y + 2))) haus = true;
      if (haus) { warum = 'kein Platz unter der Erde';
        for (const n of [2, 1]) for (const tief of [3.4, 4.2, 5.2]) for (const [B, L] of [[33, 50], [33, 42], [27.6, 42], [33, 34]].slice(Math.floor(Math.abs(x * 7.3 + z * 3.1)) % 3).concat([[ 17, 50], [17, 42], [17, 34], [17, 27]])) for (const v of [8, B - 8, B / 2, 5, B - 5]) {
          const steigt = tor === 'rampe' ? 0.3 : [0.17, 0.2, 0.23].find((g) => [1, 4, 7, 10, 13].filter((w) => w < (TORHOEHE + 0.1) / g).every((w) => imHaus(0, w, y + 2)))!, w0 = tief / steigt, a: Anlage = { ...grund, art: 'tief', u0: r1(-v), u1: r1(B - v), w0: r1(w0), w1: r1(w0 + L), n, h: 2.8, unten: r1(y - tief - (n - 1) * 2.8) }, p = plane(a); if (p.n < n || (best && best.plaetze >= p.plaetze.length)) continue;
          let gut = true; const stelle = (u: number, w: number, decke: number) => { const [X, Z] = welt(p, u, w); if (decke > boden(X, Z) - 0.25 || offen(X, Z) || stationen.some((q) => Math.hypot(X - q.o[0], Z - q.o[1]) < q.kreis + 4 && q.flaechen.some((f) => drin(f.p, X, Z, 2))) || liste.some((q) => q.art === 'tief' && Math.hypot(q.x - X, q.z - Z) < 90 && imKasten(q, X, Z))) gut = false; };
          for (let w = p.w0; w <= p.w1 && gut; w += 2.5) for (let u = p.u0 - 1; u <= p.u1 + 1 && gut; u += 2.5) stelle(u, w, p.oben); for (let w = Math.max(3, (TORHOEHE + 0.4) / steigt); w < p.w0 && gut; w += 2) for (const u of [-p.tb - 0.5, 0, p.tb + 0.5]) stelle(u, w, y - w * steigt + TORHOEHE);
          if (gut && gleise.some(([X, Z]) => Math.hypot(X - x, Z - z) < 90 && imKasten(a, X, Z))) gut = false; if (gut) best = { ...a, plaetze: p.plaetze.length };
        } }
    }
    if (best) liste.push(best); else { zu.push({ x, z, y, ry, tor }); ohne.push(`${name} ${Math.round(x)},${Math.round(z)} (${warum})`); }
  }
  return { liste, zu, ohne };
}
/** Liegt der Punkt in (oder 4 m neben) der Halle oder ihrer Zufahrt? */
function imKasten(a: Anlage, X: number, Z: number) { const s = Math.sin(a.ry), c = Math.cos(a.ry), p = X - a.x, q = Z - a.z, u = p * c - q * s, w = -(p * s + q * c); return (u > a.u0 - 4 && u < a.u1 + 4 && w > a.w0 - 4 && w < a.w1 + 4) || (Math.abs(u) < 7 && w > 0 && w < a.w0); }
