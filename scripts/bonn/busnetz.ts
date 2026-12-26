/** Legt die Buslinien aus `busse.mjs` auf die Fahrstreifen des Verkehrsnetzes (läuft beim Bauen, benutzt denselben Code wie das Spiel). */
import { Writer } from '../../src/bonn/format';
import { inBonn, setBonnBase } from '../../src/bonn/region';
import { BonnTown } from '../../src/bonn/town';
import { TrafficNet, turnOf } from '../../src/bonn/trafficNet';
type P = [number, number] | null;
interface Route { id: number; linie: string; von: string; nach: string; farbe: string; p: P[]; halte: { x: number; z: number; name: string; steig: boolean }[] }
interface Kurs { r: Route; lanes: number[]; lang: number; halte: { i: number; s: number; name: string; x: number; z: number }[] }

/** Umweg (m), den die Wegsuche zwischen zwei Stücken der Linie höchstens nimmt, und Aufschlag für eine Spitzkehre. */
const UMWEG = 700, KEHRE = 250;
const kurz = (s: string) => s.replace(/^(Bonn|Bad Godesberg)[- ](?=\D)/, '').replace(/\s*\(.*\)$/, '').replace(/\bHbf\b.*$/, 'Hauptbahnhof').trim() || s;

export function linien(routen: Route[], basis: Uint8Array, karte: Uint8Array, zeig: boolean) {
  setBonnBase(basis); const town = new BonnTown(karte), net = new TrafficNet(town.drive, town.crossings), g = net.graph, E = g.edges, zeilen: string[] = [];
  const frei = (l: number) => net.bus(l);
  const knick = (a: number, b: number) => Math.abs(turnOf(net.dirEnd(a), net.dirStart(b)));
  const weiter = (l: number) => { const n = net.end(l), out: number[] = []; for (const e of g.nodes[n].e) { if (e === l >> 1) continue; const m = e * 2 + (E[e].a === n ? 0 : 1); if (frei(m)) out.push(m); } return out; };
  /** Kürzester Weg vom Ende von `a` bis einschließlich `b`, null = keiner unter `max` Metern. `gut`: Stücke, die auf der Linie liegen. */
  const suche = (a: number, b: number, max: number, gut: Set<number>): { weg: number[]; m: number } | null => {
    const d = new Map<number, number>([[a, 0]]), vor = new Map<number, number>(), offen: [number, number][] = [[0, a]], fertig = new Set<number>();
    while (offen.length) {
      let k = 0; for (let i = 1; i < offen.length; i++) if (offen[i][0] < offen[k][0]) k = i; const [c, l] = offen.splice(k, 1)[0]; if (fertig.has(l)) continue; fertig.add(l);
      if (l === b && c > 0) { const w: number[] = []; let m = 0; for (let q = b; q !== a || !w.length; q = vor.get(q)!) { w.unshift(q); if (q !== b) m += E[q >> 1].len; if (vor.get(q) === a) break; } return { weg: w, m }; }
      for (const m of weiter(l)) { const t = knick(l, m), n = c + E[m >> 1].len * (gut.has(m) ? 1 : net.good[m] ? 1.25 : 1.8) * (net.rules.shut.has(m) ? 2.5 : 1) + (t > 2.55 ? KEHRE : 1); if ((m === b ? c : n) > max) continue; if (m === a && a !== b) continue; if (n < (d.get(m) ?? Infinity)) { d.set(m, n); vor.set(m, l); offen.push([n, m]); } }
    }
    return null;
  };
  const wo = new Map<string, Set<string>>(), grund = new Map<string, Set<string>>();
  const legen = (r: Route): Kurs[] => {
    // Proben alle 5 m, dazu der passende Fahrstreifen; eine Linie, die das Stadtgebiet verlässt und wiederkommt, ergibt mehrere Stücke
    const roh: { x: number; z: number; l: number }[][] = [[]]; let draussen = 0;
    for (let i = 1; i < r.p.length; i++) {
      const a = r.p[i - 1], b = r.p[i]; if (!a || !b) continue; const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 5)); if (L < 0.05) continue;
      for (let k = 0; k < n; k++) {
        const u = (k + 0.5) / n, x = a[0] + (b[0] - a[0]) * u, z = a[1] + (b[1] - a[1]) * u; if (!inBonn(x, z)) { if (++draussen === 40) roh.push([]); continue; } draussen = 0; let best = 3.2, l = -1;
        for (const e of g.near(x, z, 5)) { const q = g.project(e, x, z); if (q.d > 3) continue; for (const m of [e * 2, e * 2 + 1]) { if (!frei(m)) continue; const t = net.at(m, m & 1 ? E[e].len - q.s : q.s), c = (t.tx * (b[0] - a[0]) + t.tz * (b[1] - a[1])) / L, w = q.d + (1 - c) * 3; if (c > 0.7 && w < best) { best = w; l = m; } } }
        roh[roh.length - 1].push({ x, z, l });
      }
    }
    if (zeig) for (const t of roh) for (const q of t) if (q.l < 0) { // warum fährt dort niemand?
      let best = 4, w = ''; for (const e of g.near(q.x, q.z, 6)) { const o = g.project(e, q.x, q.z); if (o.d < best) { best = o.d; const a = net.way(e * 2), L = [e * 2, e * 2 + 1]; w = `${a.name || 'Weg'} cls${a.cls} w${a.w}-${a.pl}-${a.pr}${L.some((l) => net.rules.shut.has(l)) ? ' gesperrt ' + L.filter((l) => net.rules.shut.has(l)).map((l) => l & 1 ? 'zurück' : 'hin') : ''}${a.flags & 1 ? ' einbahn' : ''}`; } } const k = w || `kein Weg ${Math.round(q.x / 60) * 60},${Math.round(q.z / 60) * 60}`; grund.set(k, (grund.get(k) ?? new Set()).add(r.linie)); }
    return roh.filter((q) => q.length >= 200).flatMap((q) => stuecke(r, q));
  };
  /** Ein Stück der Linie; bleibt eine Lücke im Straßennetz (Kreuzung auf der Stadtgrenze), wird auch daraus je ein eigener Verlauf. */
  const stuecke = (r: Route, pr: { x: number; z: number; l: number }[]): Kurs[] => {
    const folge: { l: number; n: number }[] = []; for (const q of pr) { if (q.l < 0) continue; const o = folge[folge.length - 1]; if (o?.l === q.l) o.n++; else folge.push({ l: q.l, n: 1 }); }
    const sicher = folge.filter((f, i) => (f.n * 5 > E[f.l >> 1].len * 0.45 || f.n > 12) && !(i && folge[i - 1].l === (f.l ^ 1))), gut = new Set(folge.map((f) => f.l)); if (sicher.length < 10) return [];
    const teile: number[][] = [[sicher[0].l]]; let t = teile[0], luecken = 0, weg0 = 0;
    for (let i = 1; i < sicher.length; i++) {
      const a = t[t.length - 1]; if (sicher[i].l === a) continue; let da = null as { weg: number[]; m: number; k: number } | null;
      for (let k = i; k < Math.min(sicher.length, i + 6); k++) { if (sicher[k].l === a) continue; const w = suche(a, sicher[k].l, UMWEG, gut); if (w && (!da || w.m + (k - i) * 60 < da.m + (da.k - i) * 60)) da = { ...w, k }; if (da && da.m < 1) break; }
      if (!da && t.length > 1 && E[a >> 1].len < 40 && weg0 < 3) { t.pop(); weg0++; i--; continue; } weg0 = 0; // Stummel am Wendeplatz: zurück auf die Schleife
      if (!da) { luecken++; if (zeig) { const p = net.at(a, E[a >> 1].len), q = net.at(sicher[i].l, 0), n = `${Math.round(p.x)},${Math.round(p.z)} (${net.way(a).name || 'Weg'}) → ${Math.round(q.x)},${Math.round(q.z)} (${net.way(sicher[i].l).name || 'Weg'})`; wo.set(n, (wo.get(n) ?? new Set()).add(r.linie)); } t = [sicher[i].l]; teile.push(t); continue; } t.push(...da.weg); i = da.k;
    }
    return teile.flatMap((q) => { const lang = q.reduce((s, l) => s + E[l >> 1].len, 0); return lang < 1500 ? [] : verlauf(r, q, lang, luecken, gut); });
  };
  const verlauf = (r: Route, lanes: number[], lang: number, luecken: number, gut: Set<number>): Kurs[] => {
    // Halte: Steig vor Haltepunkt; der Reihe nach auf den Weg gelegt, der Steig liegt rechts
    const h: Route['halte'] = []; for (const q of r.halte) { const o = h[h.length - 1]; if (o && Math.hypot(o.x - q.x, o.z - q.z) < 45 && (o.name === q.name || o.steig !== q.steig)) { if (q.steig && !o.steig) h[h.length - 1] = q; } else h.push(q); }
    const start: number[] = []; let weit = 0; for (const l of lanes) { start.push(weit); weit += E[l >> 1].len; }
    type Ort = { i: number; s: number; m: number; d: number }; const orte = h.filter((q) => inBonn(q.x, q.z)).map((q) => { const k: Ort[] = []; for (const e of new Set(g.near(q.x, q.z, 24))) { const o = g.project(e, q.x, q.z); if (o.d > 22) continue; for (const l of [e * 2, e * 2 + 1]) { const s = l & 1 ? E[e].len - o.s : o.s, p = net.at(l, s), d = o.d + ((q.x - p.x) * -p.tz + (q.z - p.z) * p.tx > -1.5 ? 0 : 14); if (d < 24) for (let i = lanes.indexOf(l); i >= 0; i = lanes.indexOf(l, i + 1)) k.push({ i, s, m: start[i] + s, d }); } } return { q, k }; });
    /** Möglichst viele Halte in der Reihenfolge der Karte, jeder mindestens 25 m hinter dem vorigen, dabei nah am Steig. */
    const ordnen = (l: typeof orte) => { type Z = { o: Ort; q: Route['halte'][0]; w: number; vor: Z | null }; const alle: Z[] = []; for (const { q, k } of l) { const neu = k.map((o) => { let vor: Z | null = null; for (const z of alle) if (z.o.m <= o.m - 25 && (!vor || z.w > vor.w)) vor = z; return { o, q, w: (vor?.w ?? 0) + 100 - o.d, vor }; }); alle.push(...neu); } const out: Z[] = []; for (let z = alle.reduce<Z | null>((a, b) => (!a || b.w > a.w ? b : a), null); z; z = z.vor) out.unshift(z); return out; };
    const da = orte.filter((o) => o.k.length); let folgeH = ordnen(da); if (folgeH.length < da.length / 2) { const am = (o: (typeof da)[0]) => o.k.reduce((a, b) => (b.d < a.d ? b : a)).m, neu = ordnen([...da].sort((a, b) => am(a) - am(b))); if (neu.length > folgeH.length) folgeH = neu; } // manche Linien führen ihre Halte ungeordnet
    const halte: Kurs['halte'] = folgeH.map(({ o, q }) => ({ i: o.i, s: o.s, name: kurz(q.name), x: q.x, z: q.z })), fern = da.length - halte.length;
    if (zeig) { let neu = 0; for (const l of lanes) if (!gut.has(l)) neu += E[l >> 1].len; zeilen.push(`${r.linie} ${kurz(r.von)}>${kurz(r.nach)}: Weg ${(lang / 1000).toFixed(1)} km, abseits ${neu.toFixed(0)} m, Lücken ${luecken}, Halte ${halte.length} (${fern} ohne Weg)`); }
    return halte.length < 3 ? [] : [{ r, lanes, lang, halte }];
  };
  // Je Linie die längsten Verläufe; ein weiterer kommt dazu, wenn mindestens ein Viertel seiner Halte neu ist (Gegenrichtung, Äste)
  const kurse: Kurs[] = []; const je = new Map<string, Route[]>(); for (const r of routen) (je.get(r.linie) ?? je.set(r.linie, []).get(r.linie)!).push(r);
  for (const [, l] of [...je].sort((a, b) => a[0].localeCompare(b[0], 'de', { numeric: true }))) {
    const da = new Set<string>(), k = l.flatMap(legen).sort((a, b) => b.lang - a.lang), key = (h: Kurs['halte'][0]) => `${Math.round(h.x / 6)},${Math.round(h.z / 6)}`;
    for (const q of k) { const neu = q.halte.filter((h) => !da.has(key(h))).length; if (neu < Math.max(3, q.halte.length / 4)) continue; kurse.push(q); for (const h of q.halte) da.add(key(h)); }
  }
  const w = new Writer(); w.u8(1); w.u(E.length); w.u(kurse.length);
  for (const k of kurse) {
    w.text(k.r.linie); w.text(kurz(k.r.von)); w.text(kurz(k.r.nach)); w.u(parseInt((/^#[0-9a-f]{6}$/i.test(k.r.farbe) ? k.r.farbe : k.r.linie.startsWith('N') ? '#1c2a55' : '#2f6fb5').slice(1), 16)); w.u(k.lanes.length); let v = 0; for (const l of k.lanes) { w.i(l - v); v = l; }
    w.u(k.halte.length); let i = 0; for (const h of k.halte) { w.u(h.i - i); i = h.i; w.u(Math.round(h.s * 10)); w.text(h.name); w.i(Math.round(h.x * 10)); w.i(Math.round(h.z * 10)); }
  }
  zeilen.push(...[...wo].sort((a, b) => b[1].size - a[1].size).map(([n, l]) => `Lücke ${n}: ${[...l].join(' ')}`), ...[...grund].filter(([k]) => /gesperrt|kein|einbahn| w[12]\d-|w3/.test(k)).sort((a, b) => b[1].size - a[1].size).map(([n, l]) => `Grund ${n}: ${[...l].join(' ')}`)); return { info: zeilen.join('\n') + `\n${kurse.length} Verläufe, ${(kurse.reduce((s, k) => s + k.lang, 0) / 1000).toFixed(0)} km, ${kurse.reduce((s, k) => s + k.halte.length, 0)} Halte: ${kurse.map((k) => `${k.r.linie}→${kurz(k.r.nach)}`).join(', ')}`, bytes: w.done() };
}
