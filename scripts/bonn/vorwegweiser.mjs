/**
 * Gelbe Vorwegweiser, blaue Tafeln an Autobahnauffahrten und Schilderbrücken nach den Zielangaben der Karte (`destination…`, je Weg oder je Fahrspur).
 * Ergebnis wie bei `zeichen.mjs`: { x, z, dx, dz, t }; Aufbau der Texte in `src/bonn/zeichen.ts` (`weis`, `portal`). Firmen und Marken bleiben weg.
 */
import { along, length } from './dinge.mjs';
import { RANK, isBridge, isTunnel } from './strassen.mjs';
import { BIT } from './raster.mjs';
import { weiserMass } from '../../src/bonn/zeichen.ts';

/** Schreibfehler der Karte und Namen von Firmen; leer = nicht anzeigen. */
const NAMEN = { Niederkasssel: 'Niederkassel', Alfer: 'Alfter', 'Poppelsdorfer Schloß': 'Poppelsdorfer Schloss', 'Bonn-Holtdorf': 'Bonn-Holtorf', 'Wold Conference Center Bonn': 'World Conference Center', 'World Conference Center Bonn': 'World Conference Center', 'Conference Center': 'World Conference Center',
  'Sea Life Centre': 'Aquarium', 'Sea Life Center': 'Aquarium', 'Bonn-Grau-Rheindorf': 'Bonn-Graurheindorf', 'Bonn -Ramdersdorf': 'Bonn-Ramersdorf', Beethovenhallee: 'Beethovenhalle', 'Bhm.-Hersel': 'Bornheim-Hersel', 'Janker-Klinik': 'Klinik', Dissenbach: 'Dissenbachtal', 'Alma-Einkaufspark': 'Einkaufspark',
  'Telekom-Dome / Hardtberghalle': 'Hardtberghalle', 'Telekom Dome / Hardtberghalle': 'Hardtberghalle', 'Telekom-Dome': 'Hardtberghalle', 'Telekom Dome': 'Hardtberghalle', 'Helios Kliniken': 'Klinikum', 'Helios Klinikum': 'Klinikum', Helios: 'Klinikum', 'Johanniter Krankenhaus': 'Krankenhaus', Malteser: 'Krankenhaus', 'BN-Drandorf': 'BN-Dransdorf', Koblemz: 'Koblenz',
  Dottenforf: 'Dottendorf', '-Dottenforf': '-Dottendorf', Stildorf: 'Stieldorf', 'Vilich-Mülldorf': 'Vilich-Müldorf', 'Bonn-Villich': 'Bonn-Vilich', 'Köln/Bonn': 'Flughafen', 'Flughafen Köln/Bonn': 'Flughafen', 'Bundesministerium der Verteidigung': 'Verteidigungsministerium', 'BM für wirtschaftliche Zusammenarbeit': 'Ministerium BMZ', 'Presse- und Informationsamt der Bundesregierung': 'Bundespresseamt',
  'Sankt Marien-Hospital Kinderkrankenhaus': 'Marien-Hospital', 'Autobahnkreuz Bonn-Ost': 'Kreuz Bonn-Ost', 'Gewerbegebiet Großmarkthallen': 'Großmarkthallen', 'LVR-LandesMuseum Bonn': 'LandesMuseum', 'Rheinisches Landesmuseum': 'LandesMuseum', 'Koblenz Köln': 'Koblenz / Köln', TÜV: '', Fraunhofer: '', Hofeinfahrt: '', 'ner Straße': '', none: '', '–': '' };
const nummer = (r) => (!r || r === 'none' || r === '–' ? '' : r.replace(/^([ABL])(\d)/, '$1 $2'));
const FARBE = { white: 'w', blue: 'b', yellow: 'g', brown: 'w' };
const teile = (v, z) => (v ?? '').split(z).map((q) => q.trim());
/** Zeilen aus parallelen Listen (Ziele, Nummern, Farben); die Autobahn steht immer blau. */
function zeilen(ziele, refs, farben, grund) {
  const z = ziele.map((q) => NAMEN[q] ?? q), r = refs.map(nummer), n = r.length === 1 && z.length > 1 ? 1 : Math.max(z.length, r.length), out = []; if (n === 1 && z.length > 1) while (r.length < z.length) r.push('');
  for (let i = 0; i < Math.max(z.length, r.length); i++) { const ref = r[i] ?? '', ziel = (z[i] ?? '').replace(/[|:;~^@]/g, ' '); if (!ref && !ziel) continue; let f = /^A/.test(ref) ? 'b' : FARBE[farben[i]] ?? '-'; if (f === grund) f = '-'; out.push(`${f}${ref}^${ziel}`); }
  return out;
}
const PFEIL = { left: 'l', sharp_left: 'l', slight_left: 'L', right: 'r', sharp_right: 'r', slight_right: 'R' };

export function vorwegweiser({ strassen, R }, zeichen) {
  const out = [], knoten = new Map(), pk = (p) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`, klasse = (w) => RANK[w.t.highway], oben = strassen.filter((w) => !isTunnel(w.t) && !w.rest && w.p.length > 1 && w.t.highway !== 'construction');
  for (const w of oben) w.p.forEach((p, i) => { const k = pk(p); if (!knoten.has(k)) knoten.set(k, []); knoten.get(k).push({ w, i }); });
  const auto = (w) => /^motorway/.test(w.t.highway) || w.t.motorroad === 'yes', einbahn = (w) => w.t.oneway === 'yes' || w.t.junction === 'roundabout' || /^motorway/.test(w.t.highway);
  const nahe = (x, z, dx, dz, r, f = () => true) => out.some((q) => Math.hypot(q.x - x, q.z - z) < r && q.dx * dx + q.dz * dz > 0.5 && f(q));
  /** Tafel am rechten Rand, nahe bei `s` Metern des Wegs in Fahrtrichtung `dir`. */
  const stelle = (w, s, dir, t) => {
    const L = length(w.p), hb = weiserMass(t.slice(5)).w / 2;
    for (const ds of [0, 5, 10, -4, 16, 22]) { if (s + ds < 1 || s + ds > L - 1) continue; const [x, z, ux, uz] = along(w.p, dir > 0 ? s + ds : L - s - ds), dx = ux * dir, dz = uz * dir; if (nahe(x, z, dx, dz, 45) || nahe(x, z, dx, dz, 260, (q) => q.t === t)) return false;
      for (const o of [0.45, 0.8, 1.2, 1.7, 2.4]) { const q = w.w / 2 + o + hb, a = x - dz * q, b = z + dx * q, frei = [-hb - 0.25, -hb / 2, 0, hb / 2, hb + 0.25].every((v) => !(R.at(a - dz * v, b + dx * v) & (BIT.fahrbahn | BIT.haus | BIT.dach | BIT.wasser | BIT.bahn))); if (!frei || [...zeichen, ...out].some((v) => Math.hypot(v.x - a, v.z - b) < hb + 0.4)) continue; out.push({ x: a, z: b, dx, dz, t }); return true; } }
    return false;
  };
  /** Liegt die Stelle auf einer anderen Fahrbahn? Auch auf einer Brücke, die im Bodenraster fehlt. */
  const aufStrasse = (x, z, w) => strassen.some((v) => v !== w && v.p.some((q, i) => { if (!i) return false; const [ax, az] = v.p[i - 1], ex = q[0] - ax, ez = q[1] - az, u = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))); return Math.hypot(ax + ex * u - x, az + ez * u - z) < v.w / 2 + 0.5; }));
  /** Platz für eine Schilderbrücke: Beide Pfosten (`q` rechts, `ql` links der Mitte) stehen neben allen Fahrbahnen, auch neben einem Ast, der hier dazustößt. */
  const brueckenort = (w, L, dir) => {
    for (const ds of [0, 10, -10, 20, -20, 35, 50, 70]) { const s = Math.min(30, L / 2) + ds; if (s < 3 || s > L - 3) continue; const [x, z, ux, uz] = along(w.p, dir > 0 ? s : L - s), dx = ux * dir, dz = uz * dir;
      const rand = (r) => [1.1, 0.8, 1.5, 2, 2.6, 3.3, 4].map((o) => w.w / 2 + o).find((v) => [[0, 0], [0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]].every(([a, b]) => !(R.at(x - dz * v * r + a, z + dx * v * r + b) & (BIT.fahrbahn | BIT.haus | BIT.dach | BIT.wasser | BIT.bahn))) && !aufStrasse(x - dz * v * r, z + dx * v * r, w)), q = rand(1), ql = rand(-1); if (q && ql) return { x, z, dx, dz, q, ql }; }
    return null;
  };
  for (const w of oben) {
    const L = length(w.p), grund = auto(w) ? 'b' : klasse(w) >= 5 && !w.t['destination:ref'] ? 'w' : 'g';
    for (const [suf, dir] of [['', 1], [':forward', 1], [':backward', -1]]) {
      const g = (k) => w.t[`destination${k}${suf}`], spuren = g(':lanes') ?? g(':ref:lanes');
      if (spuren && !isBridge(w.t) && L > 6) { // Ziele je Fahrspur: Vorwegweiser, an Autobahnen eine Schilderbrücke
        const n = spuren.split('|').length, je = (k) => teile(g(k), '|'), [zi, re, fa, pf, zt, rt, ft] = [':lanes', ':ref:lanes', ':colour:lanes', ':arrow:lanes', ':to:lanes', ':ref:to:lanes', ':colour:to:lanes'].map(je), turn = teile(w.t[`turn:lanes${suf}`] ?? w.t['turn:lanes'], '|');
        const spur = Array.from({ length: n }, (_, i) => {
          const p = teile(pf[i], ';'), std = teile(turn[i], ';')[0], block = new Map(), rein = (ziele, refs, farben) => { const z = zeilen(ziele, refs, farben, grund); z.forEach((q, k) => { const a = p[k] && p[k] !== 'none' ? p[k] : std; if (a === 'dummy' || a === 'reverse') return; const c = PFEIL[a] ?? 's'; if (!block.has(c)) block.set(c, []); block.get(c).push(q); }); };
          if (zt[i] || rt[i]) rein(teile(zt[i], ';'), teile(rt[i], ';'), teile(ft[i], ';')); rein(teile(zi[i], ';'), teile(re[i], ';'), teile(fa[i], ';')); return block;
        });
        const tafel = (l) => { const b = new Map(); for (const m of l) for (const [c, z] of m) for (const q of z) { if (!b.has(c)) b.set(c, []); const da = b.get(c); if (da.some((v) => v === q || (q.split('^')[1] && v.split('^')[1] === q.split('^')[1])) || da.length > 4) continue; da.push(q); } return [...b].sort((p, q) => 'sLlRr'.indexOf(p[0]) - 'sLlRr'.indexOf(q[0])).map(([c, z]) => `${c}~${z.join('~')}`).join(';'); };
        if (auto(w) && L > 20) {
          const ort = brueckenort(w, L, dir); if (!ort || nahe(ort.x, ort.z, ort.dx, ort.dz, 160)) continue; const { x, z, dx, dz, q, ql } = ort, lw = w.w / n;
          const l = []; for (let i = 0; i < n; ) { const t = tafel([spur[i]]); let k = i + 1; while (k < n && tafel([spur[k]]) === t) k++; if (t) { const m = weiserMass(`b;${t}`), f = Math.min(1.75, ((k - i) * lw + 0.25) / m.w); l.push(`weis:b;${t};@${Math.round((((i + k) / 2) * lw - w.w / 2 - q) * 10)},${Math.round(f * 100)}`); } i = k; }
          if (l.length) out.push({ x: x - dz * q, z: z + dx * q, dx, dz, t: `portal:${Math.round((q + ql) * 10)}|${l.join('|')}`, insel: true }); continue;
        }
        const t = tafel(spur); if (t) stelle(w, Math.min(6, L / 3), dir, `weis:${grund};${t}`);
      } else if ((g('') || g(':ref')) && !isBridge(w.t)) { // Ziel eines Asts: Tafel an seinem Anfang, der Pfeil nach dem Knick gegenüber der Zufahrt
        const p0 = dir > 0 ? w.p[0] : w.p.at(-1), [, , ax, az] = along(w.p, dir > 0 ? Math.min(14, L * 0.7) : L - Math.min(14, L * 0.7)), ox = ax * dir, oz = az * dir; let ein = null, aeste = 0;
        for (const { w: v, i } of knoten.get(pk(p0)) ?? []) { if (v === w || klasse(v) > 6) continue; aeste++; for (const [j, d] of [[i - 1, 1], [i + 1, -1]]) { const q = v.p[j]; if (!q || (d < 0 && einbahn(v))) continue; const l = Math.hypot(p0[0] - q[0], p0[1] - q[1]) || 1, ix = (p0[0] - q[0]) / l, iz = (p0[1] - q[1]) / l, wert = ix * ox + iz * oz - klasse(v) * 0.1; if (ix * ox + iz * oz > -0.6 && (!ein || wert > ein.wert)) ein = { ix, iz, wert, v }; } }
        if (!ein || (aeste < 2 && !knoten.get(pk(p0)).some(({ w: v, i }) => v !== w && i > 0 && i < v.p.length - 1))) continue; const a = Math.atan2(-ox * ein.iz + oz * ein.ix, ox * ein.ix + oz * ein.iz) * 57.3, blau = auto(w) && auto(ein.v), b = blau ? 'b' : grund === 'b' ? 'g' : grund;
        const c = Math.abs(a) > 50 ? (a > 0 ? 'r' : 'l') : /_link/.test(w.t.highway) || Math.abs(a) > 14 ? (a > 0 ? 'R' : 'L') : 's', z = [...zeilen(teile(g(':to'), ';'), teile(g(':ref:to'), ';'), teile(g(':colour:to'), ';'), b), ...zeilen(teile(g(''), ';'), teile(g(':ref'), ';'), teile(g(':colour'), ';'), b)].slice(0, 5); if (z.length) stelle(w, Math.min(5, L / 3), dir, `weis:${b};${c}~${z.join('~')}`);
      }
    }
  }
  return out;
}
