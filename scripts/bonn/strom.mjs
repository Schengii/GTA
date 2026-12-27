/**
 * Freileitungen: Masten und Seile aus OpenStreetMap (`power=tower`, `power=line`), Höhe jedes Masts aus dem Oberflächenmodell (Geobasis NRW), dazu Umspanner
 * und Sammelschienen der Umspannwerke. Schreibt `src/bonn/stromNetz.ts`. Aufruf: node scripts/bonn/strom.mjs <Datenordner>. Unabhängig von den Kacheln.
 */
import fs from 'node:fs';
import path from 'node:path';
import v8 from 'node:v8';
import { H0, toUtm } from './geo.mjs';
import { dgmReader } from './quellen.mjs';

const dir = process.argv[2], D = v8.deserialize(fs.readFileSync(path.join(dir, 'daten.v8'))), dom = dgmReader(path.join(dir, 'dom'), 9), dgm = dgmReader(path.join(dir, 'dgm'), 9);
const boden = (x, z) => dgm.at(...toUtm(x, z)) - H0, r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100;
/** Höchster Punkt des Oberflächenmodells im Umkreis von 4 m; niedrige Werte (Mast zwischen zwei Rasterpunkten) ersetzt die übliche Höhe. */
const spitze = (x, z, y, sonst) => { let t = 0; for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) if (Math.hypot(i, j) <= 4) { const h = dom.cell(...toUtm(x + i, z + j).map(Math.floor)) - H0 - y; if (h > t) t = h; } return t > sonst * 0.8 && t < sonst * 1.5 ? t : sonst; };
/** Bauart nach Leitung und Angabe am Mast, dazu die übliche Höhe (Median der gemessenen). */
const ART = [['Strommast-Donau', 47], ['Strommast-Tonne', 54], ['Strommast-Doppel', 41], ['Strommast-110', 28]];
const art = (t, w) => /^4511/.test(t.ref ?? '') ? 0 : /^4197/.test(t.ref ?? '') ? 1 : /^1010/.test(t.ref ?? '') ? 2 : /380000/.test(w?.t.voltage ?? '') ? (/;/.test(w.t.voltage) ? 1 : 0) : w?.t.cables === '12' ? 2 : 3;

const tuerme = D.punkte.filter((p) => p.t.power === 'tower'), masten = [], leitungen = [], schienen = [];
const freie = D.wege.filter((w) => w.t.power === 'line'), lang = freie.filter((w) => w.t.line !== 'busbar' && w.t.line !== 'bay' && w.p.some(([x, z]) => tuerme.some((t) => Math.hypot(t.x - x, t.z - z) < 3)) && w.p.length > 4 && w.p.reduce((s, q, i) => s + (i ? Math.hypot(q[0] - w.p[i - 1][0], q[1] - w.p[i - 1][1]) : 0), 0) > 300);
const mast = (x, z, t, w) => { let i = masten.findIndex((m) => Math.hypot(m.x - x, m.z - z) < 3); if (i < 0) { const y = boden(x, z); if (!(y > -20)) return -1; const a = art(t, w); i = masten.push({ a, x, z, y, h: t.aussen ? ART[a][1] : spitze(x, z, y, ART[a][1]), d: [0, 0] }) - 1; } return i; };
for (const w of lang) {
  let zug = [], davor = null; const ende = () => { if (zug.length > 1) leitungen.push(zug); zug = []; };
  for (const [k, [x, z]] of w.p.entries()) {
    if (davor !== null && k < w.p.length - 1 && Math.hypot(x - masten[davor].x, z - masten[davor].z) < 60 && !tuerme.some((q) => Math.hypot(q.x - x, q.z - z) < 3)) continue; // Stützpunkt der Linie, kein Mast
    const t = tuerme.find((q) => Math.hypot(q.x - x, q.z - z) < 3), i = t ? mast(t.x, t.z, t.t, w) : mast(x, z, { aussen: 1 }, w); // Masten jenseits der Karte sind nur Knoten der Leitung
    if (i < 0) { ende(); davor = null; continue; }
    if (davor !== null) { const a = masten[davor], b = masten[i], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, dx = (b.x - a.x) / l, dz = (b.z - a.z) / l; if (l > 900) { ende(); } else for (const m of [a, b]) { m.d[0] += dx; m.d[1] += dz; } }
    zug.push(i); davor = i;
  }
  ende();
}
for (const w of freie) if (!lang.includes(w)) { const p = w.p.map(([x, z]) => [r1(x), r1(z), r2(boden(x, z))]); if (p.every((q) => q[2] === q[2])) schienen.push(p.flat()); }
const umspanner = D.punkte.filter((p) => p.t.power === 'transformer' && /110000/.test((p.t['voltage:primary'] ?? '') + (p.t.voltage ?? '') || '110000')).map((p) => {
  let best = null, bd = 60; for (const s of schienen) for (let i = 3; i < s.length; i += 3) { const d = Math.hypot(s[i] - p.x, s[i + 1] - p.z); if (d < bd) { bd = d; best = Math.atan2(s[i] - s[i - 3], s[i + 1] - s[i - 2]); } } return [r1(p.x), r1(p.z), r2(boden(p.x, p.z)), r2(best ?? 0)];
});
const M = masten.map((m) => [m.a, r1(m.x), r1(m.z), r2(m.y), r1(m.h), r2(Math.atan2(m.d[0], m.d[1]))]), zeile = (l, n = 8) => { const o = []; for (let i = 0; i < l.length; i += n) o.push('  ' + l.slice(i, i + n).map((q) => JSON.stringify(q)).join(', ') + ','); return o.join('\n'); };
fs.writeFileSync(new URL('../../src/bonn/stromNetz.ts', import.meta.url), `/** Erzeugt von \`scripts/bonn/strom.mjs\` aus OpenStreetMap (ODbL) und dem Oberflächenmodell (Geobasis NRW, dl-de/zero-2-0); nicht von Hand ändern. */
/** [Bauart (\`MASTFORM\`), x, z, Boden, Höhe, Drehung der Leitungsrichtung] */
export const MASTEN: readonly (readonly [number, number, number, number, number, number])[] = [\n${zeile(M)}\n];
/** Folgen von Masten, zwischen denen Seile hängen. */
export const LEITUNGEN: readonly (readonly number[])[] = [\n${zeile(leitungen, 1)}\n];
/** Sammelschienen und Abgänge der Umspannwerke: x, z, Boden je Punkt. */
export const SCHIENEN: readonly (readonly number[])[] = [\n${zeile(schienen, 2)}\n];
/** Umspanner: x, z, Boden, Drehung. */
export const UMSPANNER: readonly (readonly [number, number, number, number])[] = [\n${zeile(umspanner)}\n];\n`);
console.log(`${masten.length} Masten (${ART.map(([n], i) => `${masten.filter((m) => m.a === i).length} ${n}`).join(', ')}), ${leitungen.length} Leitungen, ${schienen.length} Schienen, ${umspanner.length} Umspanner`);
