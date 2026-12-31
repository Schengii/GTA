/**
 * Fahrbahnhöhen der Brücken. OpenStreetMap kennt nur die Lage der Brücken; die Höhe steckt in den amtlichen Daten: Die 86 großen stehen
 * als „Bauwerk“ mit Oberseite im Gebäudemodell (Funktion `53001_…`, sie werden deshalb nicht als Haus gezeichnet), alle übrigen sieht
 * man im Oberflächenmodell. Dort liegen auch Bäume, Oberleitungen und fahrende Züge über dem Deck; darum gilt die Parabel, auf der die
 * meisten Punkte der Brücke liegen. An den Enden läuft das Deck auf der anschließenden Straße weiter, bis es das Gelände erreicht.
 */
import { H0, toUtm } from './geo.mjs';
import { BRUECKENHOEHE, MODELLVIADUKT, QUERSCHNITT, ROTE_GELAENDER, handhoehe } from './korrektur.mjs';
import { BIT } from './raster.mjs';
import { isPath, isRoad, isTunnel, isZahn, pathWidth } from './strassen.mjs';

/** Brücken aus dem Gebäudemodell: keine Häuser. */
export const istBruecke = (teil) => /^53001/.test(teil.fn);
/** Höhe eines überdachten Stegs (Dach über dem Boden). */
const DACH = 3.1;
const pk = (p) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`;
const drin = (r, x, z) => { let on = false; for (let i = 0, j = r.length - 3; i < r.length; j = i, i += 3) if (r[i + 2] > z !== r[j + 2] > z && x < ((r[j] - r[i]) * (z - r[i + 2])) / (r[j + 2] - r[i + 2]) + r[i]) on = !on; return on; };
/** Höhe der Ebene eines Vielecks (x, y, z, …) an einer Stelle. */
function ebene(r, x, z) {
  let nx = 0, ny = 0, nz = 0, cx = 0, cy = 0, cz = 0; const n = r.length / 3;
  for (let i = 0, j = n - 1; i < n; j = i++) { const a = j * 3, b = i * 3; nx += (r[a + 1] - r[b + 1]) * (r[a + 2] + r[b + 2]); ny += (r[a + 2] - r[b + 2]) * (r[a] + r[b]); nz += (r[a] - r[b]) * (r[a + 1] + r[b + 1]); cx += r[b] / n; cy += r[b + 1] / n; cz += r[b + 2] / n; }
  return cy - (nx * (x - cx) + nz * (z - cz)) / ny;
}
/** Achse in Schritten von höchstens `s` Metern: `{ p, i }`, `i` ist die Nummer des Kartenpunkts oder -1. */
function schritte(p, s) { const out = [{ p: p[0], i: 0 }]; for (let i = 1; i < p.length; i++) { const [ax, az] = p[i - 1], [bx, bz] = p[i], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / s)); for (let k = 1; k <= n; k++) out.push({ p: [ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n], i: k === n ? i : -1 }); } return out; }
/** Parabel durch drei Punkte (t, y), auf der möglichst viele der übrigen liegen; null, wenn es zu wenige sind. */
function parabel(q, y0, y1) {
  const l = q.at(-1).t || 1, n = q.length, schritt = Math.max(1, Math.floor(n / 16)); let best = null;
  for (let a = 0; a < n; a += schritt) for (let b = a + schritt; b < n; b += schritt) for (let c = b + schritt; c < n; c += schritt) {
    const [A, B, C] = [q[a], q[b], q[c]]; if (C.t - A.t < l * 0.45) continue;
    const k = ((C.y - A.y) / (C.t - A.t) - (B.y - A.y) / (B.t - A.t)) / (C.t - B.t); if (Math.abs(k) > 0.012) continue;
    const m = (B.y - A.y) / (B.t - A.t), f = (t) => A.y + m * (t - A.t) + k * (t - A.t) * (t - B.t); if (Math.max(Math.abs(f(0) - y0), Math.abs(f(l) - y1)) > 9) continue;
    const passt = (a, y) => Math.abs(f(a ? l : 0) - y) < 1.2 || (a ? q.slice(-2) : q.slice(0, 2)).some((o) => Math.abs(f(o.t) - o.y) < 0.6); if (!passt(0, y0) || !passt(1, y1)) continue; // sonst liegt die Parabel auf einem Zug oder in den Kronen
    let s = 0; for (const o of q) { const d = Math.abs(f(o.t) - o.y); s += d < 0.3 ? 1 - d : 0; } if (!best || s > best.s) best = { s, f };
  }
  return best && best.s > n * 0.42 ? best.f : null;
}

/**
 * Durchgehende Linie durch die Messpunkte einer Brücke, deren Verlauf keine Parabel ist (Knicke, Rampen, Kronen darüber): `q` sind Punkte
 * { t, l gemessene Oberfläche oder null, b Gelände }, `steil` die größte Neigung. Gesucht ist der Verlauf mit den wenigsten Widersprüchen: Über dem Deck
 * dürfen Bäume stehen, unter ihm darf nichts zu sehen sein. Wo die Befliegung nur den Boden zeigt, ist nichts gemessen (die Brücke ist neuer).
 */
function verlauf(q, steil) {
  const n = q.length, S = 0.1, unten = Math.min(...q.map((o) => o.b)) - 0.5, hoch = Math.min(260, Math.ceil((Math.max(...q.map((o) => o.b)) + 14 - unten) / S)), frei = (o) => o.l !== null && o.l - o.b > 1;
  let k = new Float64Array(hoch); const her = [];
  for (let i = 0; i < n; i++) {
    const o = q[i], neu = new Float64Array(hoch).fill(1e9), von = new Int16Array(hoch), w = i ? Math.max(1, Math.round((steil * (o.t - q[i - 1].t)) / S)) : 0;
    for (let j = 0; j < hoch; j++) {
      const y = unten + j * S; let c = y < o.b - 0.3 ? 5 : 0; if (o.l === null) c += 0.5; else if (!frei(o)) c += i > 1 && i < n - 2 && Math.abs(y - o.l) < 1.5 ? 0.8 : 0.6; else c += y > o.l + 0.25 ? 2.5 : y < o.l - 0.25 ? 1 : Math.abs(y - o.l) * 0.6;
      if (!i || i === n - 1) c += (o.haus ? 0.02 : 0.3) * Math.abs(y - o.b); if (!i) { neu[j] = c; continue; }
      for (let d = -w; d <= w; d++) { const v = k[j + d]; if (v === undefined) continue; const e = v + c + Math.abs(d) * S * 0.4; if (e < neu[j]) { neu[j] = e; von[j] = j + d; } }
    }
    her.push(von); k = neu;
  }
  let j = 0; for (let i = 1; i < hoch; i++) if (k[i] < k[j]) j = i; const y = []; for (let i = n - 1; i >= 0; i--) { y[i] = unten + j * S; j = her[i][j]; }
  const passt = q.map((o, i) => frei(o) && Math.abs(o.l - y[i]) < 0.3); const anteil = passt.filter(Boolean).length / n; if (anteil < 0.4 || (n < 9 && anteil < 0.75)) return null; // sonst sind es nur Baumkronen
  return { y: y.map((v, i) => (passt[i] ? q[i].l : v)), anteil };
}

const achsmass = (q, [x, z]) => { const a = x - q.um[0], b = z - q.um[1]; return [a * q.achse[0] + b * q.achse[1], -a * q.achse[1] + b * q.achse[0]]; };
/** Rückt die Wege der Rheinbrücken an ihren gemessenen Platz im Querschnitt (`QUERSCHNITT`); an den Enden laufen sie über 14 m auf die Lage der Karte zurück. */
export function querschnitt(wege) {
  for (const q of QUERSCHNITT) {
    const mitte = q.mitte ?? (() => 0), marken = [q.von, q.von + 14, q.bis - 14, q.bis]; for (let s = q.von + 40; s < q.bis - 20 && q.mitte; s += 30) marken.push(s);
    const soll = (v) => { const a = Math.abs(v); for (let i = 1; i < q.quer.length; i++) if (a <= q.quer[i][0]) { const [x0, y0] = q.quer[i - 1], [x1, y1] = q.quer[i]; return Math.sign(v) * (y0 + ((y1 - y0) * (a - x0)) / (x1 - x0)); } return v; };
    for (const w of wege) {
      const sv = w.p.map((p) => achsmass(q, p)), in_ = ([s, v]) => s > q.von - 1 && s < q.bis + 1 && Math.abs(v - mitte(s)) < q.halb; let laengs = 0;
      for (let i = 1; i < sv.length; i++) { const [a, b] = [sv[i - 1], sv[i]], f = (k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; if (Math.abs(b[1] - a[1]) < 0.4 * Math.abs(b[0] - a[0])) for (let k = 0.05; k < 1; k += 0.1) if (in_(f(k))) laengs += Math.abs(b[0] - a[0]) / 10; }
      if (!laengs && !sv.some(in_)) continue; const out = [];
      sv.forEach((b, i) => { if (i && laengs) { const a = sv[i - 1]; for (const m of marken.filter((m) => (m - a[0]) * (m - b[0]) < -0.5).sort((x, y) => (x - y) * (b[0] - a[0]))) out.push([m, a[1] + ((b[1] - a[1]) * (m - a[0])) / (b[0] - a[0])]); } out.push(b); });
      w.p = out.map(([s, v]) => { if (in_([s, v])) { const k = Math.max(0, Math.min(1, (s - q.von) / 14, (q.bis - s) / 14)), m = mitte(s); v += (soll(v - m) + m - v) * k; } return [q.um[0] + q.achse[0] * s - q.achse[1] * v, q.um[1] + q.achse[1] * s + q.achse[0] * v]; });
      if (laengs > 20) { const b = w.t.railway ? q.breit.bahn : isRoad(w.t) ? q.breit.strasse : q.breit.weg; w.breit = b; if (isRoad(w.t)) w.w = b; }
    }
  }
}
/** Leuchten der Rheinbrücken in Spielkoordinaten: [x, z, Höhe über der Fahrbahn]. */
export const BRUECKENLICHT = QUERSCHNITT.flatMap((q) => q.licht.map(([s, w, h]) => { const v = w + (q.mitte?.(s) ?? 0); return [q.um[0] + q.achse[0] * s - q.achse[1] * v, q.um[1] + q.achse[1] * s + q.achse[0] * v, h]; }));
/** Liegt die Stelle auf einem Tragwerk, das ein Modell mitbringt? */
export const getragen = (x, z) => QUERSCHNITT.some((q) => { const [s, v] = achsmass(q, [x, z]); return s > q.trag[0] && s < q.trag[1] && Math.abs(v - (q.mitte?.(s) ?? 0)) < q.halb; });

/** Trägt in jedes Brückenstück `w.d` ein: Punkte `[x, y, z]` des Decks samt Auslauf auf das Gelände. */
export function deckhoehen(deckWege, alleWege, koerper, g, dom, R) {
  const boden = (x, z) => { const q = handhoehe(x, z); if (q !== null) return q; const h = g.at(...toUtm(x, z)); return (h === h ? h : 55) - H0; }, flaechen = koerper.flatMap((p) => p.f.filter((f) => f.t === 'R').map((f) => ({ r: f.r[0], x0: p.x0, x1: p.x1, z0: p.z0, z1: p.z1 })));
  const amt = (x, z, y, oben) => { let b = null; for (const f of flaechen) if (x > f.x0 && x < f.x1 && z > f.z0 && z < f.z1 && drin(f.r, x, z)) { const h = ebene(f.r, x, z); if (b === null || (oben ? h > b : Math.abs(h - y) < Math.abs(b - y))) b = h; } return b; };
  const luft = (x, z) => { const q = handhoehe(x, z); if (q !== null) return q; const [e, n] = toUtm(x, z), h = dom.cell(Math.floor(e), Math.floor(n)); return h === h ? h - H0 : null; };
  const amHaus = (p) => [0, 1, 2, 3, 4, 5, 6, 7].some((i) => R.at(p[0] + 3 * Math.sin(i * 0.785), p[1] + 3 * Math.cos(i * 0.785)) & BIT.haus);
  const grob = netz(deckWege, boden), knoten = new Map(), log = { amtlich: 0, luft: 0, verlauf: 0, geschaetzt: 0, rampen: 0, haengend: [] };
  for (const w of deckWege) {
    const s = schritte(w.p, 3); let t = 0; s.forEach((o, i) => { if (i) t += Math.hypot(o.p[0] - s[i - 1].p[0], o.p[1] - s[i - 1].p[1]); o.t = t; });
    const l = t || 1, y0 = grob.get(pk(w.p[0])).y, y1 = grob.get(pk(w.p.at(-1))).y, gerade = (o) => y0 + ((y1 - y0) * o.t) / l; let n = 0;
    for (const o of s) { o.y = amt(o.p[0], o.p[1], gerade(o) + 2, +w.t.layer > 1); /* über einer anderen Brücke zählt die obere Fläche */ if (o.y !== null) n++; }
    const vor = BRUECKENHOEHE[w.id];
    w.guete = vor || n >= Math.max(2, s.length * 0.3) ? 2 : 0;
    // Das Gebäudemodell hat manche Brückenflächen aus Baumkronen abgeleitet: Widerspricht die Befliegung fast überall, gilt der Verlauf, der zu ihr passt
    const dach = w.t.covered === 'yes' ? DACH : 0, frei = () => (l > 9 && !w.t.railway ? verlauf(s.map((o) => { const h = !dach && R.at(...o.p) & BIT.haus ? null : luft(...o.p); return { t: o.t, l: h === null ? null : h - dach, b: boden(...o.p), haus: amHaus(o.p) }; }), w.t.highway === 'steps' ? 0.8 : isRoad(w.t) ? 0.1 : 0.2) : null);
    const amtlich = !vor && n >= Math.max(2, s.length * 0.3), stimmt = amtlich ? s.filter((o) => o.y !== null && Math.abs(o.y - (luft(...o.p) ?? 1e3)) < 0.5).length / s.length : 1, ueber = s.filter((o) => o.y !== null).map((o) => [(luft(...o.p) ?? 1e3) - o.y, o.y - boden(...o.p)]), mitte = (k) => ueber.map((q) => q[k]).sort((a, b) => a - b)[ueber.length >> 1], ueberdacht = amtlich && mitte(0) > 2.6 && mitte(0) < 4.2 && mitte(1) > 4, fest = getragen(...w.p[w.p.length >> 1]) || w.t.highway === 'steps' || (isPath(w.t) && amtlich && ueber.map((q) => Math.abs(q[0])).sort((a, b) => a - b)[Math.floor(ueber.length * 0.75)] < 1.1), statt = stimmt < 0.6 && !ueberdacht && !fest ? frei() : null; // ein gleichmäßig höheres Dach ist kein Widerspruch; Wege neben einer Fahrbahn bleiben auf deren Höhe
    if (statt && statt.anteil > stimmt + 0.25) { log.verlauf++; w.guete = 1; w.sicher = true; s.forEach((o, i) => { o.y = statt.y[i]; }); }
    else if (vor) for (const o of s) o.y = vor[0].length ? vor.reduce((y, [t, h], i) => (i && o.t > vor[i - 1][0] ? vor[i - 1][1] + ((h - vor[i - 1][1]) * Math.min(1, (o.t - vor[i - 1][0]) / (t - vor[i - 1][0]))) : y), vor[0][1]) : vor[0] + ((vor[1] - vor[0]) * o.t) / l;
    else if (amtlich) { // Lücken zwischen den Bauwerksteilen überbrücken; außerhalb gilt an den Enden das Gelände
      log.amtlich++; const fest = s.filter((o) => o.y !== null);
      for (const o of s) if (o.y === null) { const v = fest.filter((q) => q.t < o.t).at(-1), h = fest.find((q) => q.t > o.t); if (v && h) o.y = v.y + ((h.y - v.y) * (o.t - v.t)) / (h.t - v.t); else { const q = v ?? h, end = v ? s.at(-1) : s[0], e = boden(...end.p), k = Math.min(1, Math.abs(o.t - q.t) / Math.max(0.1, Math.abs(end.t - q.t))); o.y = Math.abs(e - q.y) < 2.5 ? q.y + (e - q.y) * k : q.y; } }
    } else {
      const q = s.map((o) => ({ t: o.t, y: R.at(...o.p) & BIT.haus ? null : luft(...o.p) })).filter((o) => o.y !== null), f = q.length > Math.max(3, s.length * 0.5) && l > 9 ? parabel(q, y0, y1) : null;
      const v = !f || dach ? frei() : null;
      if (v) { log.verlauf++; w.guete = 1; w.sicher = true; s.forEach((o, i) => { o.y = v.y[i]; }); } else if (f) { log.luft++; w.guete = 1; for (const o of s) o.y = f(o.t); } else { log.geschaetzt++; for (const o of s) o.y = o.i >= 0 ? grob.get(pk(w.p[o.i])).y : gerade(o); }
      if (!f && !v) for (let i = 1, v = 0; i < s.length; i++) if (s[i].i >= 0) { for (let k = v + 1; k < i; k++) s[k].y = s[v].y + ((s[i].y - s[v].y) * (s[k].t - s[v].t)) / (s[i].t - s[v].t); v = i; }
    }
    w.s = s; for (const o of s) if (o.i >= 0) { const k = pk(o.p); if (!knoten.has(k)) knoten.set(k, []); knoten.get(k).push({ w, o }); }
  }
  // Gemeinsame Punkte zweier Brückenstücke auf dieselbe Höhe bringen (der Rest folgt über 12 m)
  for (const w of deckWege) if (!w.guete && isPath(w.t)) { // Fußweg am Rand einer gemessenen Brücke: gleiche Höhe
    const nah = w.s.map((o) => { let best = null, d0 = 11; for (const v of deckWege) if (v.guete >= 1 && !isPath(v.t)) for (const q of v.s) { const d = Math.hypot(q.p[0] - o.p[0], q.p[1] - o.p[1]); if (d < d0) { d0 = d; best = q.y; } } const l = luft(...o.p); return best !== null && l !== null && l > best - 1 ? best : null; });
    if (nah.filter((y) => y !== null).length < Math.max(3, nah.length * 0.6)) continue; w.guete = 1; w.s.forEach((o, i) => { for (let k = 0; k < nah.length; k++) { const y = nah[i - k] ?? nah[i + k] ?? null; if (y !== null) { o.y = y; break; } } });
  }
  for (const w of deckWege) if (!w.guete) for (const vorn of [true, false]) { // Ungemessenes Stück an einem gemessenen: von dort aus der Messung folgen, solange sie stetig bleibt
    const s = vorn ? w.s : w.s.slice().reverse(), an = knoten.get(pk(s[0].p)).filter((q) => q.w.guete > 0); if (!an.length || w.guete) continue;
    let y = an.reduce((a, q) => a + q.o.y, 0) / an.length, t = 0; const neu = s.map((o, i) => { const l = luft(...o.p), d = i ? Math.abs(o.t - s[i - 1].t) : 0; t += d; if (l !== null && Math.abs(l - y) < 0.5 + t * (w.t.highway === 'steps' ? 0.7 : 0.15)) { y = l; t = 0; } return y; });
    s.forEach((o, i) => { o.y = neu[i]; }); w.guete = 0.5;
  }
  for (const l of knoten.values()) if (l.length > 1) { const g = Math.max(...l.map((q) => q.w.guete)), f = l.filter((q) => q.w.guete === g), m = f.reduce((a, q) => a + q.o.y, 0) / f.length; for (const { w, o } of l) { o.zug = m - o.y; w.zug = true; } }
  for (const w of deckWege) if (w.zug) { const z = w.s.filter((o) => o.zug); for (const o of w.s) { let d = 0; for (const q of z) { const k = 1 - Math.abs(o.t - q.t) / 12; if (k > 0) d += q.zug * k; } o.neu = o.y + d; } for (const o of w.s) o.y = o.neu; }
  // Enden: Rampen und Widerlager fehlen im Geländemodell. Das Deck folgt dort dem Weg, der weiterführt, in seiner gemessenen Höhe bis zum Gelände.
  const an = new Map(); for (const w of alleWege) if (!w.deck && !isTunnel(w.t)) w.p.forEach((p, i) => { const k = pk(p); if (!an.has(k)) an.set(k, []); an.get(k).push([w, i]); });
  /** Punkte des Wegs, der vom Ende `e` in Richtung dx, dz weiterführt, höchstens `weit` Meter; an Kreuzungen geradeaus. */
  const folge = (e, dx, dz, weit, fuss) => {
    const out = [e], treppe = [false]; let p = e, l = 0, deck = null;
    while (l < weit) {
      let best = null; for (const [v, i] of an.get(pk(p)) ?? []) for (const r of [1, -1]) { const q = v.p[i + r]; if (!q) continue; const n = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, c = ((q[0] - p[0]) * dx + (q[1] - p[1]) * dz) / n; if (c > (best?.c ?? (l ? 0.8 : fuss ? -0.3 : 0.5))) best = { c, q, n, t: v.t.highway === 'steps' }; }
      if (!best || deck) break; deck = knoten.get(pk(best.q)) ?? null;
      dx = (best.q[0] - p[0]) / best.n; dz = (best.q[1] - p[1]) / best.n; p = best.q; l += best.n; out.push(p); treppe.push(best.t);
    }
    return { p: out, treppe, deck };
  };
  const offeneEnden = [], name = (w, e, h) => `${w.id} ${w.t.highway ?? w.t.railway} ${w.t.name ?? ''} (${Math.round(e.p[0])}, ${Math.round(e.p[1])}) ${h.toFixed(1)} m`;
  for (const w of deckWege) for (const vorn of [true, false]) {
    const s = vorn ? w.s : w.s.slice().reverse(), e = s[0]; if (knoten.get(pk(e.p)).length > 1 || w.fertig === pk(e.p)) continue;
    const h = e.y - boden(...e.p); if (Math.abs(h) < 0.12) continue;
    const dx = e.p[0] - s[1].p[0], dz = e.p[1] - s[1].p[1], m = Math.hypot(dx, dz) || 1, weg = folge(e.p, dx / m, dz / m, 170, isPath(w.t)), nahe = weg.p.length < 2 ? [e.p, [e.p[0] + (dx / m) * 9, e.p[1] + (dz / m) * 9]] : weg.p;
    const lauf = schritte(nahe, 2), mehr = []; let t = 0, tief = weg.treppe[1], fest = { t: 0, y: e.y }, ok = false, offen = [];
    for (let i = 1; i < lauf.length; i++) {
      const [x, z] = lauf[i].p, d = Math.hypot(x - lauf[i - 1].p[0], z - lauf[i - 1].p[1]); t += d; if (lauf[i - 1].i >= 0) tief = weg.treppe[lauf[i - 1].i + 1]; const o = { p: [x, z], t, y: null }, b = boden(x, z), l = luft(x, z), steil = tief ? 0.75 : 0.13, spiel = 0.3 + (t - fest.t) * steil; mehr.push(o); offen.push(o);
      if (l !== null && Math.abs(l - fest.y) < spiel) o.y = l; else if (Math.abs(b - fest.y) < spiel * 0.7) o.y = b; else if (t - fest.t > 24) break; else continue;
      for (const q of offen) if (q !== o) q.y = fest.y + ((o.y - fest.y) * (q.t - fest.t)) / (t - fest.t); offen = []; fest = o; if (t > 3.8 && o.y - b < 0.15) { o.y = b + 0.02; ok = true; break; }
    }
    const z = weg.deck?.[0]; if (!ok && z && !offen.length && fest.t === t && Math.abs(fest.y - z.o.y) < 0.8 && z.w !== w) { mehr.at(-1).y = z.o.y; z.w.fertig = pk(z.o.p); ok = true; }
    if (!ok) { if (h > 0.4) offeneEnden.push({ w, vorn, e, h, nahe, mehr: mehr.filter((o) => o.y !== null) }); continue; }
    if (vorn) w.vor = mehr.reverse(); else w.nach = mehr;
  }
  for (const { w, vorn, e, h, nahe, mehr } of offeneEnden) { // endet das Stück neben einem anderen Deck in gleicher Höhe, ist es angeschlossen
    const i = [e, ...mehr].findIndex((q) => deckWege.some((v) => v !== w && [...(v.vor ?? []), ...v.s, ...(v.nach ?? [])].some((o) => Math.abs(o.y - q.y) < 0.8 && Math.hypot(o.p[0] - q.p[0], o.p[1] - q.p[1]) < 8)));
    if (i >= 0) { if (i) { const l = mehr.slice(0, i); if (vorn) w.vor = l.reverse(); else w.nach = l; } continue; }
    const haus = amHaus(e.p), l = w.s.at(-1).t || 1, allein = [w.p[0], w.p.at(-1)].every((p) => knoten.get(pk(p)).length === 1);
    if (haus && h < 8) { if (h > 2) log.haengend.push(name(w, e, h)); continue; } // führt auf ein Stockwerk oder Dach
    if (l < 60 && allein && !w.sicher && (h > 5 || (h > 2 && w.guete === 1))) { w.grob = true; continue; } // kurze Brücke, gemessen wurden die Bäume darüber
    if (h > 0 && ((nahe.length > 2 && isRoad(w.t)) || (w.sicher && h > 1))) { // Straße läuft weiter, der Damm ist abgetragen: Rampe bis zum Gelände, so flach wie möglich
      let t = 0; const r = schritte(nahe, isRoad(w.t) ? 4 : 1.5).map((o, i, a) => ({ p: o.p, t: (t += i ? Math.hypot(o.p[0] - a[i - 1].p[0], o.p[1] - a[i - 1].p[1]) : 0) })).slice(1), z = (isRoad(w.t) ? [0.045, 0.07, 0.1] : [0.12, 0.3, 0.6]).map((s) => r.findIndex((o) => boden(...o.p) > e.y - s * o.t)).find((v) => v > 0);
      if (z) { const q = r[z], b = boden(...q.p); log.rampen++; const m = r.slice(0, z + 1).map((o) => ({ ...o, y: e.y + ((b - e.y) * o.t) / q.t })); if (vorn) w.vor = m.reverse(); else w.nach = m; continue; }
    }
    if (h > 5 && (l > 60 || w.sicher)) log.haengend.push(name(w, e, h)); else for (const o of w.s) o.y -= h * Math.max(0, 1 - Math.abs(o.t - e.t) / Math.min(l, Math.max(12, h / 0.1))); // Rampe oder Treppe fehlt in der Karte: das Ende sanft auf den Boden führen
  }
  for (const w of deckWege) for (const l of [w.vor && [...w.vor, w.s[0]], w.nach && [w.s.at(-1), ...w.nach]]) if (l && !w.grob) for (let n = 0; n < 4; n++) { const y = l.map((o) => o.y); for (let i = 1; i < l.length - 1; i++) l[i].y = (y[i - 1] + 2 * y[i] + y[i + 1]) / 4; } // Messrauschen glätten
  for (const w of deckWege) if (w.grob) { delete w.vor; delete w.nach; log.luft--; log.geschaetzt++; const a = grob.get(pk(w.p[0])).y, b = grob.get(pk(w.p.at(-1))).y, l = w.s.at(-1).t || 1; for (const o of w.s) o.y = a + ((b - a) * o.t) / l; }
  for (const w of deckWege) { // Punkte auf einer Geraden weglassen
    const a = [...(w.vor ?? []), ...w.s, ...(w.nach ?? [])].map((o) => [o.p[0], o.y, o.p[1]]), out = [a[0]]; let v = 0;
    for (let i = 2; i < a.length; i++) { const p = a[v], q = a[i], n = Math.hypot(q[0] - p[0], q[2] - p[2]) || 1; let weit = n > 60; for (let k = v + 1; k < i && !weit; k++) { const f = Math.hypot(a[k][0] - p[0], a[k][2] - p[2]) / n; weit = Math.abs((a[k][0] - p[0]) * (q[2] - p[2]) - (a[k][2] - p[2]) * (q[0] - p[0])) / n > 0.03 || Math.abs(p[1] + (q[1] - p[1]) * f - a[k][1]) > 0.04; } if (weit) { out.push(a[i - 1]); v = i - 1; } }
    out.push(a.at(-1)); w.d = out; delete w.s; delete w.vor; delete w.nach; delete w.zug; delete w.guete; delete w.grob; delete w.fertig; delete w.sicher;
  }
  return log;
}

/** Grobe Höhen: Enden auf dem Gelände, dazwischen gleichmäßig (Netz aus zusammenhängenden Brückenstücken). */
function netz(deckWege, hoehe) {
  const n = new Map();
  for (const w of deckWege) { const p = w.p; for (let i = 0; i < p.length; i++) { const k = pk(p[i]); if (!n.has(k)) n.set(k, { x: p[i][0], z: p[i][1], nb: [], y: 0 }); if (i) { const a = n.get(pk(p[i - 1])), b = n.get(k), d = Math.max(0.1, Math.hypot(a.x - b.x, a.z - b.z)); a.nb.push([b, 1 / d]); b.nb.push([a, 1 / d]); } } }
  for (const o of n.values()) if (o.nb.length === 1) { o.fix = true; o.y = hoehe(o.x, o.z); }
  const free = [...n.values()].filter((o) => !o.fix); for (const o of free) o.y = hoehe(o.x, o.z) + 3;
  for (let it = 0; it < 4000; it++) { let m = 0; for (const o of free) { let s = 0, g = 0; for (const [b, k] of o.nb) { s += b.y * k; g += k; } const y = s / g; m = Math.max(m, Math.abs(y - o.y)); o.y = y; } if (m < 0.002) break; }
  return n;
}

/** Art und Breite eines Decks: 0 Straße, 1 Weg, 2 Bahn, 3 Holz oder Metallrost, 4 Weg mit rotem Geländer, 5 Straßenbahn in der Fahrbahn, 7 Viadukt der Zahnradbahn. */
export function deckart(w) {
  const t = w.t; if (isZahn(t)) return [7, 3.4]; if (t.railway) return [t.railway === 'tram' || t.embedded === 'yes' || t.embedded_rails ? 5 : 2, w.breit ?? 4.4]; if (isRoad(t)) return [0, w.w];
  return [ROTE_GELAENDER.includes(w.id) ? 4 : /^(wood|metal_grid)$/.test(t.surface ?? '') || t['bridge:structure'] === 'floating' ? 3 : 1, w.breit ?? pathWidth(t)];
}
/** Nebeneinander liegende Decks derselben Brücke: ohne Geländer dazwischen (`w.frei`: Bit 0 rechts, Bit 1 links je Abschnitt, Bit 2 Tragwerk aus einem Modell), Lücken bis 4,5 m bekommen einen Streifen (`w.fuell`). */
export function verbinden(deckWege) {
  const feld = new Map(), G = 40;
  for (const w of deckWege) {
    const [art, breit] = deckart(w), d = w.d, f = [d[0]]; w.art = art; w.halb = breit / 2;
    for (let i = 1; i < d.length; i++) { const a = d[i - 1], c = d[i], n = Math.max(1, Math.ceil(Math.hypot(c[0] - a[0], c[2] - a[2]) / 6)); for (let k = 1; k <= n; k++) f.push(a.map((v, j) => v + ((c[j] - v) * k) / n)); }
    w.d = f; w.frei = f.slice(1).map((b, i) => (MODELLVIADUKT.has(w.id) || getragen((b[0] + f[i][0]) / 2, (b[2] + f[i][2]) / 2) ? 4 : 0)); /* Bit 2: Tragwerk aus einem Modell */ w.fuell = [];
    for (let i = 1; i < f.length; i++) { const k = `${Math.floor((f[i][0] + f[i - 1][0]) / 2 / G)},${Math.floor((f[i][2] + f[i - 1][2]) / 2 / G)}`; if (!feld.has(k)) feld.set(k, []); feld.get(k).push([w, f[i - 1], f[i]]); }
  }
  deckWege.forEach((w, nr) => { w.nr = nr; });
  for (const w of deckWege) if (w.art < 3 || w.art === 5) w.d.forEach((q, i) => {
    if (!i) return; const p = w.d[i - 1], x = (p[0] + q[0]) / 2, y = (p[1] + q[1]) / 2, z = (p[2] + q[2]) / 2, l = Math.hypot(q[0] - p[0], q[2] - p[2]); if (l < 0.3) return; const ux = (q[0] - p[0]) / l, uz = (q[2] - p[2]) / l;
    for (const [bit, seite] of [[1, 1], [2, -1]]) {
      let best = null; for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) for (const [v, A, B] of feld.get(`${Math.floor(x / G) + a},${Math.floor(z / G) + c}`) ?? []) {
        if (v === w || (v.art > 2 && v.art !== 5)) continue; const m = Math.hypot(B[0] - A[0], B[2] - A[2]) || 1, vx = (B[0] - A[0]) / m, vz = (B[2] - A[2]) / m, det = -uz * seite * vz - ux * seite * vx; if (Math.abs(ux * vx + uz * vz) < 0.9 || Math.abs(det) < 0.1) continue;
        // Schnitt der Querachse dieses Decks mit der Achse des anderen
        const ex = A[0] - x, ez = A[2] - z, quer = (ex * vz - ez * vx) / det, t = (uz * seite * ez + ux * seite * ex) / det; if (quer < 0.2 || t < -0.02 * m || t > 1.02 * m) continue; const h = A[1] + ((B[1] - A[1]) * t) / m; if (Math.abs(h - y) > 0.8) continue;
        const luecke = quer - w.halb - v.halb; if (luecke < 4.5 && (!best || luecke < best.luecke)) best = { luecke, h, v };
      }
      if (!best) continue; w.frei[i - 1] |= bit; if (best.v.art === 0 || best.v.art === 5) w.neben = true;
      if (best.luecke > 0.04 && w.nr < best.v.nr) { const o = seite * (w.halb + best.luecke / 2), dy = (best.h - y) / 2; w.fuell.push({ w: best.luecke + 0.1, trag: w.frei[i - 1] & 4, pts: [p, q].map((e) => [e[0] - uz * o, e[1] + dy, e[2] + ux * o]) }); }
    }
  });
  for (const w of deckWege) if (w.art === 1 && w.neben) for (const q of w.d) q[1] += 0.12; // Gehweg neben der Fahrbahn
}
