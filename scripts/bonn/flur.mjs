/**
 * Flurstücke des Katasters (ALKIS vereinfacht, dl-de/zero-2-0) in Spielkoordinaten: Grundlage für Zäune, Hecken und Einfahrten (`gaerten.mjs`).
 * Beim ersten Mal entstehen im Datenordner die Dateien `flur_<km>.v8`, je eine für einen Streifen von 1 km Breite (Spiel-x), wie `bau_<km>.v8` bei den Häusern.
 * Ein Flurstück: `u` = überwiegende Nutzung (siehe `NUTZUNG`), `a` = Fläche in m², `p` = Vielecke, `b` = Umrechteck, `s` = fester Zufall (0..1).
 */
import fs from 'node:fs';
import path from 'node:path';
import v8 from 'node:v8';
import { readAlkis } from './quellen.mjs';
import { toGame, toUtm } from './geo.mjs';
import { GEBIET, istKachel } from '../../src/bonn/gebiet.ts';

/** W Wohnen, S Straße, Weg und Platz, G Gewerbe, O öffentliche Bauten, P Park, Sport und Friedhof, F Feld, H Wald, B Bahn, N Gewässer. */
const NUTZUNG = [[/^(Wohnbau|Fläche gemischter)/, 'W'], [/^(Straßenverkehr|Weg|Platz)/, 'S'], [/^(Industrie|Tagebau|Halde)/, 'G'], [/^Fläche besonderer/, 'O'], [/^(Sport|Friedhof)/, 'P'], [/^(Landwirtschaft|Unland)/, 'F'], [/^(Wald|Gehölz|Heide|Moor|Sumpf)/, 'H'], [/^(Bahn|Flugverkehr|Schiff)/, 'B'], [/^(Fließ|Stehend|Hafen)/, 'N']];
const nutzung = (t) => { let best = '', m = -1; for (const q of (t ?? '').split('|')) { const [n, f] = q.split(';'); if ((+f || 0) > m) { m = +f || 0; best = n; } } return NUTZUNG.find(([re]) => re.test(best))?.[1] ?? 'F'; };
export const RAND = 80;
const S = 248, r2 = (v) => Math.round(v * 100) / 100, name = (dir, k) => path.join(dir, `flur_${k}.v8`);

/** Legt die Streifen an, falls sie fehlen. */
export function flurstuecke(dir, log = () => {}) {
  if (fs.existsSync(name(dir, 'fertig')) || !fs.existsSync(path.join(dir, 'alkis'))) return;
  const [e0, n1] = toUtm(GEBIET.cx0 * S - RAND, GEBIET.cz0 * S - RAND), [e1, n0] = toUtm((GEBIET.cx1 + 1) * S + RAND, (GEBIET.cz1 + 1) * S + RAND), streifen = new Map(); let n = 0;
  const nahe = ({ hull }) => { const [x0, z1] = toGame(hull[0], hull[1]), [x1, z0] = toGame(hull[2], hull[3]); for (let cz = Math.floor((z0 - 20) / S); cz <= Math.floor((z1 + 20) / S); cz++) for (let cx = Math.floor((x0 - 20) / S); cx <= Math.floor((x1 + 20) / S); cx++) if (istKachel(cx, cz)) return true; return false; };
  for (const f of fs.readdirSync(path.join(dir, 'alkis')).filter((q) => q.endsWith('.gpkg')).sort()) for (const r of readAlkis(path.join(dir, 'alkis', f), 'Flurstueck', [e0, n0, e1, n1], nahe)) {
    const p = r.polys.map((q) => q.map((ring) => { const o = ring.map(([e, h]) => { const [x, z] = toGame(e, h); return [r2(x), r2(z)]; }); o.pop(); return o; })), b = [Infinity, Infinity, -Infinity, -Infinity];
    for (const [x, z] of p.flatMap((q) => q[0])) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], z); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], z); }
    const h = Math.sin(p[0][0][0][0] * 12.9898 + p[0][0][0][1] * 78.233) * 43758.5453, o = { u: nutzung(r.tntxt), a: r.flaeche, p, b, s: h - Math.floor(h) }; n++;
    for (let k = Math.floor((b[0] - RAND) / 1000); k <= Math.floor((b[2] + RAND) / 1000); k++) { if (!streifen.has(k)) streifen.set(k, []); streifen.get(k).push(o); }
  }
  for (const [k, l] of streifen) fs.writeFileSync(name(dir, k), v8.serialize(l)); fs.writeFileSync(name(dir, 'fertig'), v8.serialize(n)); log(`${n} Flurstücke`);
}
/** Flurstücke, die das Band `x0` bis `x1` (Spiel-x) berühren. */
export function flurBand(dir, x0, x1) {
  const o = new Map(); for (let k = Math.floor(x0 / 1000); k <= Math.floor(x1 / 1000); k++) if (fs.existsSync(name(dir, k))) for (const q of v8.deserialize(fs.readFileSync(name(dir, k)))) if (q.b[2] >= x0 && q.b[0] <= x1) o.set(`${q.p[0][0][0]},${q.p[0][0][1]},${q.a}`, q); return [...o.values()];
}
