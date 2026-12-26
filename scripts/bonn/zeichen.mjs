/**
 * Verkehrszeichen aus den Angaben der Karte: Vorfahrt, Tempo-30-Zonen und Geschwindigkeiten, Einbahnstraßen, Fußgängerzonen, Radwege, Überwege, Kreisel,
 * Sackgassen, Haltverbote, Höhen, Ortstafeln. Jedes Schild steht rechts neben der Fahrbahn und schaut dem Verkehr entgegen, für den es gilt.
 * Ergebnis: { x, z, dx, dz (Fahrtrichtung, für die es gilt), t } mit `t` = Tafeln von oben nach unten, `art` oder `art:Aufschrift`, getrennt durch `|`
 * (Zeichnungen: `src/render/trafficSigns.ts`).
 */
import { along, length } from './dinge.mjs';
import { RANK, isBridge, isTunnel, pathWidth } from './strassen.mjs';
import { BIT } from './raster.mjs';
import { HaltKind } from '../../src/bonn/mapFormat.ts';

const pk = (p) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`;
const ZONE = /zone:?\s?30|DE:30$/i;
/** Tempo, Zone und Vorrang einer Straße: 'zone30', 'zone20' …, 'spiel', 'rad' oder die erlaubte Geschwindigkeit. */
function regel(t) {
  if (t.highway === 'living_street') return 'spiel'; if (t.bicycle_road === 'yes') return 'rad'; const v = t.maxspeed === 'walk' ? 7 : parseInt(t.maxspeed, 10) || 0, q = `${t['source:maxspeed'] ?? ''};${t['maxspeed:type'] ?? ''};${t['zone:traffic'] ?? ''};${t['zone:maxspeed'] ?? ''}`;
  if (v === 30 && (ZONE.test(q) || RANK[t.highway] >= 5)) return 'zone30'; if ((v === 20 || v === 10) && (/zone/i.test(q) || RANK[t.highway] >= 5)) return `zone${v}`; return v || (RANK[t.highway] >= 5 ? 50 : 0);
}
const ZUSATZ = { rad: 'plus:Radverkehr|plus:frei' };

/** `lage` = Ampeln und Vorfahrtpunkte [x, z] mit Richtung aus `prepare`; `verkehr` = Inhalt von verkehr.json. */
export function verkehrszeichen({ strassen, wege, D, R, ampeln, halte, verkehr }) {
  const out = [], feld = new Map(), fk = (x, z) => `${Math.floor(x / 20)},${Math.floor(z / 20)}`;
  const nah = (x, z, r, f) => { for (let i = Math.floor((x - r) / 20); i <= Math.floor((x + r) / 20); i++) for (let j = Math.floor((z - r) / 20); j <= Math.floor((z + r) / 20); j++) for (const q of feld.get(`${i},${j}`) ?? []) if (Math.hypot(q.x - x, q.z - z) < r && f(q)) return q; return null; };
  /** Stellt ein Schild neben Punkt `s` (m) des Wegs, gültig für die Fahrt in Richtung `dir` (1 = mit dem Weg). `seite` 1 = rechts, -1 = links. */
  const setze = (w, s, dir, t, seite = 1, breit = w.w) => {
    const L = length(w.p); if (L < 3) return false; const [x, z, ux, uz] = along(w.p, Math.max(0.5, Math.min(L - 0.5, s))), dx = ux * dir, dz = uz * dir; let fuer = null;
    for (const o of [0.65, 0.9, 1.2, 1.6, 2.2]) { const a = x - dz * (breit / 2 + o) * seite, b = z + dx * (breit / 2 + o) * seite; if (R.at(a, b) & (BIT.fahrbahn | BIT.haus | BIT.dach | BIT.wasser | BIT.bahn)) continue; if ([[0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]].some(([i, j]) => R.at(a + i, b + j) & (BIT.haus | BIT.fahrbahn))) { fuer ??= [a, b]; continue; } fuer = [a, b]; break; }
    if (!fuer) return false; if (/^zone(end)?:/.test(t) && nah(fuer[0], fuer[1], 16, (q) => q.dx * dx + q.dz * dz > 0.6 && q.t.split('|').some((v) => /^zone(end)?:/.test(v) && v.split(':')[1] === t.split(':')[1]))) return false; /* Ende und Anfang derselben Zone an einer Stelle */ const [a, b] = fuer, art = t.split('|')[0].split(':')[0], da = nah(a, b, 14, (q) => q.dx * dx + q.dz * dz > 0.6 && q.t.split('|')[0] === t.split('|')[0]); if (da) return false;
    const mast = nah(a, b, 2.2, (q) => q.dx * dx + q.dz * dz > 0.8 && q.t.split('|').length < 3 && t.split('|').length < 3); // dieselbe Stelle, dieselbe Richtung: ein Mast für beide
    if (mast) { mast.t = /^(yield|stop)/.test(t) ? `${mast.t}|${t}` : `${t}|${mast.t}`; return true; } if (nah(a, b, 0.7, () => true)) return false;
    const q = { x: a, z: b, dx, dz, t, art }; out.push(q); const k = fk(a, b); if (!feld.has(k)) feld.set(k, []); feld.get(k).push(q); return true;
  };
  const oben = strassen.filter((w) => !isTunnel(w.t) && !w.rest && length(w.p) > 4), knoten = new Map(); for (const w of oben) w.p.forEach((p, i) => { const k = pk(p); if (!knoten.has(k)) knoten.set(k, []); knoten.get(k).push({ w, i, ende: i === 0 || i === w.p.length - 1 }); });
  const at = (w, i) => { let s = 0; for (let k = 1; k <= i; k++) s += Math.hypot(w.p[k][0] - w.p[k - 1][0], w.p[k][1] - w.p[k - 1][1]); return s; }, klasse = (w) => RANK[w.t.highway], einbahn = (w) => w.t.oneway === 'yes' || w.t.junction === 'roundabout';
  const ampelNah = (x, z, r) => ampeln.some((a) => Math.abs(a.mx - x) < r && Math.abs(a.mz - z) < r);
  /** Äste einer Kreuzung außer Zufahrten. */
  const aeste = (p) => (knoten.get(pk(p)) ?? []).filter((q) => klasse(q.w) < 7);

  // Vorfahrt achten und Halt: an ihren Punkten der Karte, sonst an jeder Einmündung in eine wichtigere Straße
  for (const h of halte) if (h.kind === HaltKind.vorfahrt || h.kind === HaltKind.halt) { const o = (knoten.get(pk([h.x, h.z])) ?? [])[0]; if (!o) continue; const s = at(o.w, o.i), [, , ux, uz] = along(o.w.p, s), dir = ux * h.dx + uz * h.dz > 0 ? 1 : -1; setze(o.w, s, dir, h.kind === HaltKind.halt ? 'stop' : 'yield'); }
  for (const w of oben) {
    const k = klasse(w), L = length(w.p); if (k > 6) continue;
    for (const [i, dir] of [[w.p.length - 1, 1], [0, -1]]) {
      if (einbahn(w) && dir < 0) continue; const p = w.p[i], l = aeste(p).filter((q) => q.w !== w), haupt = l.filter((q) => klasse(q.w) < k && klasse(q.w) <= 4 && q.w.t.name !== w.t.name), kreis = l.some((q) => q.w.t.junction === 'roundabout'); if (w.t.junction === 'roundabout') continue;
      const r = Math.max(0, ...l.map((q) => q.w.w)) / 2, s = dir > 0 ? L - r - 1.6 : r + 1.6; if (s < 1 || s > L - 1) continue;
      if (kreis) { setze(w, s, dir, 'roundabout|yield'); continue; } if (!haupt.length || k < 3 && haupt.length < 2 || haupt.every((q) => klasse(q.w) < 2)) continue; const [x, z] = p; if (ampelNah(x, z, 30) || nah(x, z, 26, (q) => /yield|stop/.test(q.t) && q.dx * (x - q.x) + q.dz * (z - q.z) > 0)) continue; setze(w, s, dir, 'yield');
    }
  }
  // Vorfahrtstraße: an Hauptstraßen hinter größeren Kreuzungen, höchstens alle 280 m
  for (const w of oben) { const k = klasse(w), L = length(w.p); if (k < 2 || k > 4 || L < 45 || /_link/.test(w.t.highway) || w.t.junction || regel(w.t) === 'zone30') continue; for (const dir of einbahn(w) ? [1] : [1, -1]) { const s = dir > 0 ? Math.min(L * 0.4, 22) : L - Math.min(L * 0.4, 22), [x, z, ux, uz] = along(w.p, s); if (nah(x, z, 280, (q) => /priority/.test(q.t) && q.dx * ux * dir + q.dz * uz * dir > 0.4)) continue; setze(w, s, dir, 'priority'); } }

  // Zonen und Geschwindigkeiten: wo eine Straße mit anderer Regel beginnt
  const REIN = { zone30: 'zone:30', zone20: 'zone:20', zone10: 'zone:10', spiel: 'living', rad: 'bikeroad|plus:Kfz frei' }, RAUS = { zone30: 'zoneend:30', zone20: 'zoneend:20', zone10: 'zoneend:10', spiel: 'livingend', rad: 'bikeroadend' };
  for (const w of oben) {
    const k = klasse(w), r = regel(w.t), L = length(w.p); if (k > 6 || w.t.junction === 'roundabout' || !r) continue;
    for (const [i, dir] of [[0, 1], [w.p.length - 1, -1]]) {
      const l = aeste(w.p[i]).filter((q) => q.w !== w), rand = Math.max(0, ...l.map((q) => q.w.w)) / 2 + 5, s = Math.min(L * 0.45, rand), an = dir > 0 ? s : L - s, hinein = !(einbahn(w) && dir < 0), heraus = !(einbahn(w) && dir > 0); if (!l.length) continue;
      const andere = l.map((q) => regel(q.w.t)).filter(Boolean), fremd = andere.filter((q) => q !== r);
      if (REIN[r]) { if (!fremd.length || andere.filter((q) => q === r).length > fremd.length) continue; if (hinein) setze(w, an, dir, REIN[r]); if (heraus && fremd.every((q) => typeof q === 'number' || q !== 'zone30' || r !== 'zone30')) setze(w, an, -dir, RAUS[r]); continue; }
      const gleich = l.find((q) => q.w.t.name === w.t.name && q.ende && typeof regel(q.w.t) === 'number' && klasse(q.w) <= 4); if (hinein && k < 5 && gleich && regel(gleich.w.t) !== r && typeof r === 'number' && r < 130) setze(w, Math.min(6, L / 2) * (dir > 0 ? 1 : -1) + (dir > 0 ? 0 : L), dir, `speed:${r}`);
    }
  }
  // Zwischendurch an langen Straßen wiederholt
  for (const w of oben) { const k = klasse(w), r = regel(w.t), L = length(w.p); if (typeof r !== 'number' || r === 50 || r >= 130 || k > 4 || L < 160) continue; for (const dir of einbahn(w) ? [1] : [1, -1]) setze(w, L / 2 - dir * 12, dir, `speed:${r}`); }

  // Einbahnstraßen: Tafel am Anfang, „Einfahrt verboten“ am Ende; Richtungsfahrbahnen getrennter Straßen bleiben ohne
  const radFrei = (t) => t['oneway:bicycle'] === 'no' || /opposite/.test(t.cycleway ?? '');
  const gegen = (w) => { const m = along(w.p, length(w.p) / 2); return oben.some((q) => q !== w && einbahn(q) && klasse(q) === klasse(w) && Math.abs(q.p[0][0] - m[0]) < 400 && Math.abs(q.p[0][1] - m[1]) < 400 && q.p.some((p, i) => { if (!i) return false; const [ax, az] = q.p[i - 1], dx = p[0] - ax, dz = p[1] - az, l = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((m[0] - ax) * dx + (m[1] - az) * dz) / l)); return Math.hypot(ax + dx * t - m[0], az + dz * t - m[1]) < 26 && (dx * m[2] + dz * m[3]) / Math.sqrt(l) < -0.8; })); };
  for (const w of oben) {
    const k = klasse(w), L = length(w.p); if (w.t.oneway !== 'yes' || k < 3 || k > 6 || w.t.junction || /_link/.test(w.t.highway) || L < 12 || (k < 5 && gegen(w))) continue; const vor = aeste(w.p[0]).filter((q) => q.w !== w), nach = aeste(w.p.at(-1)).filter((q) => q.w !== w);
    const setzt = (l) => l.some((q) => q.w.t.name === w.t.name && q.w.t.oneway === 'yes'); const plus = radFrei(w.t) ? '|plus:Radverkehr|plus:frei' : '';
    if (vor.length && !setzt(vor)) setze(w, Math.min(L * 0.4, Math.max(...vor.map((q) => q.w.w)) / 2 + 3), 1, 'oneway:s'); if (nach.length && !setzt(nach)) { const s = L - Math.min(L * 0.4, Math.max(...nach.map((q) => q.w.w)) / 2 + 2.5); setze(w, s, -1, `closed${plus.replace('|plus:Radverkehr|plus:frei', '|plus:Rad frei')}`); if (w.w > 4.5) setze(w, s, -1, 'closed', -1); }
  }
  // Sackgassen: einzige Einfahrt aus dem übrigen Netz
  const wende = new Set(D.punkte.filter((p) => /^turning_/.test(p.t.highway ?? '') || p.t.noexit === 'yes').map((p) => pk([p.x, p.z])));
  for (const w of oben) { const k = klasse(w), L = length(w.p); if (k < 5 || k > 6 || L < 50) continue; for (const [i, j, dir] of [[0, w.p.length - 1, 1], [w.p.length - 1, 0, -1]]) { const l = knoten.get(pk(w.p[j])) ?? [], ein = aeste(w.p[i]).filter((q) => q.w !== w); if (l.length !== 1 && !wende.has(pk(w.p[j])) || !ein.length || l.length > 1 || w.p.some((p, m) => m !== i && aeste(p).some((q) => q.w !== w))) continue; setze(w, dir > 0 ? Math.min(L / 3, ein[0].w.w / 2 + 3) : L - Math.min(L / 3, ein[0].w.w / 2 + 3), dir, 'dead'); } }

  // Fußgängerüberwege: beidseits, mit dem Zebrastreifen auf einer Höhe
  for (const p of D.punkte) { if (p.t.highway !== 'crossing' || !/zebra/.test(`${p.t['crossing:markings']}${p.t.crossing}${p.t.crossing_ref}`)) continue; const o = (knoten.get(pk([p.x, p.z])) ?? []).find((q) => klasse(q.w) < 7); if (!o) continue; const s = at(o.w, o.i); for (const dir of einbahn(o.w) ? [1] : [1, -1]) { setze(o.w, s - dir * 2.6, dir, 'crossing'); if (o.w.w > 8) setze(o.w, s - dir * 2.6, dir, 'crossing', -1); } }
  // Höhen und Gewichte
  for (const w of oben) { const h = parseFloat(w.t.maxheight), g = parseFloat(w.t.maxweight), L = length(w.p); if (klasse(w) > 6) continue; const t = h > 1.5 && h < 4.5 ? `height:${h.toFixed(1).replace('.', ',')} m` : g > 1 && g < 30 ? `weight:${String(g).replace('.', ',')} t` : /^(no|delivery|destination)$/.test(w.t.hgv ?? '') && klasse(w) > 3 ? (w.t.hgv === 'no' ? 'notruck' : 'notruck|plus:Anlieger frei') : ''; if (t) for (const dir of einbahn(w) ? [1] : [1, -1]) setze(w, dir > 0 ? Math.min(3, L / 3) : L - Math.min(3, L / 3), dir, t); }
  // Haltverbote laut Karte, alle 55 m
  for (const w of oben) { const k = klasse(w), L = length(w.p); if (k < 2 || k > 6 || L < 24) continue; for (const [seite, dir] of [['right', 1], ['left', -1]]) { const v = w.t[`parking:${seite}:restriction`] ?? w.t['parking:both:restriction'] ?? w.t[`parking:condition:${seite}`] ?? w.t['parking:condition:both']; const t = v === 'no_stopping' ? 'nostop' : v === 'no_parking' || v === 'loading_only' ? 'noparking' : ''; if (!t || (einbahn(w) && dir < 0)) continue; for (let s = 14; s < L - 8; s += 55) setze(w, dir > 0 ? s : L - s, dir, t); } }
  // Kinder: vor Schulen und Kindergärten an der nächsten Straße
  const orte = [...D.punkte.map((p) => ({ t: p.t, x: p.x, z: p.z })), ...D.wege.filter((w) => w.zu).map((w) => ({ t: w.t, x: w.p.reduce((s, q) => s + q[0], 0) / w.p.length, z: w.p.reduce((s, q) => s + q[1], 0) / w.p.length }))].filter((o) => /^(school|kindergarten)$/.test(o.t.amenity ?? ''));
  for (const o of orte) { let b = null, d = 90; for (const w of oben) { if (klasse(w) > 5 || klasse(w) < 3 || length(w.p) < 50) continue; const [mx, mz] = w.p[w.p.length >> 1]; if (Math.abs(mx - o.x) > 200 || Math.abs(mz - o.z) > 200) continue; const L = length(w.p); for (let s = 10; s < L; s += 12) { const [x, z] = along(w.p, s), e = Math.hypot(x - o.x, z - o.z); if (e < d) { d = e; b = [w, s, L]; } } } if (b) for (const dir of einbahn(b[0]) ? [1] : [1, -1]) { const s = b[1] - dir * 32; if (s > 4 && s < b[2] - 4) setze(b[0], s, dir, 'children'); } }

  // Fußgängerzonen, Geh- und Radwege am Anfang des Wegs
  const wk = new Map(); for (const w of wege) if (!isTunnel(w.t) && !isBridge(w.t)) for (const i of [0, w.p.length - 1]) { const k = pk(w.p[i]); if (!wk.has(k)) wk.set(k, []); wk.get(k).push(w); }
  for (const w of wege) {
    if (isTunnel(w.t) || isBridge(w.t) || w.t.footway === 'crossing' || w.t.cycleway === 'crossing' || w.t.path === 'crossing' || length(w.p) < 25) continue; const ts = w.t.traffic_sign ?? '', zone = w.t.highway === 'pedestrian' && !w.zu;
    const t = zone ? 'pedzone' : /DE:240|^240/.test(ts) || (w.t.segregated === 'no' && w.t.bicycle === 'designated' && w.t.foot === 'designated') ? 'shared' : /DE:241/.test(ts) || (w.t.segregated === 'yes' && w.t.bicycle === 'designated') ? 'separate' : /DE:237/.test(ts) || (w.t.highway === 'cycleway' && w.t.foot === 'no') ? 'bikepath' : /DE:239/.test(ts) ? 'footpath' : ''; if (!t) continue;
    const L = length(w.p), b = pathWidth(w.t), plus = zone ? (w.t.bicycle === 'yes' ? '|plus:Lieferverkehr|plus:und Rad frei' : '|plus:Lieferverkehr|plus:6 - 11 h') : /1022-10/.test(ts) ? '|plus:Rad frei' : '';
    for (const [i, dir] of [[0, 1], [w.p.length - 1, -1]]) { if (!(knoten.get(pk(w.p[i])) ?? []).some((q) => klasse(q.w) < 7 && q.w.t.highway !== 'pedestrian')) continue; if (w.t.oneway === 'yes' && dir < 0) continue; const s = Math.min(L * 0.3, 5); const g = { ...w, w: b }; setze(g, dir > 0 ? s : L - s, dir, t + plus); if (zone) setze(g, dir > 0 ? s : L - s, -dir, 'pedzoneend'); }
  }
  // Parkplätze mit Namen oder Gebühr: am nächsten Straßenrand
  for (const f of [...D.wege.filter((w) => w.zu && w.t.amenity === 'parking').map((w) => ({ t: w.t, p: w.p })), ...D.flaechen.filter((q) => q.t.amenity === 'parking').map((q) => ({ t: q.t, p: q.aussen[0] }))]) {
    if (/^(private|no|permit)$/.test(f.t.access ?? '') || !(f.t.name || f.t.fee || +f.t.capacity > 30) || f.t.parking === 'street_side') continue; const cx = f.p.reduce((s, q) => s + q[0], 0) / f.p.length, cz = f.p.reduce((s, q) => s + q[1], 0) / f.p.length; let b = null, d = 70;
    for (const w of oben) { if (klasse(w) > 5 || klasse(w) < 2) continue; if (!w.p.some((q) => Math.abs(q[0] - cx) < 160 && Math.abs(q[1] - cz) < 160)) continue; const L = length(w.p); for (let s = 4; s < L; s += 6) { const [x, z] = along(w.p, s), e = Math.hypot(x - cx, z - cz); if (e < d) { d = e; b = [w, s]; } } } if (b) setze(b[0], b[1], 1, 'parking');
  }
  // Ortstafeln und einzeln erfasste Zeichen
  for (const q of verkehr.zeichen) {
    if (q.art !== 'city_limit') continue; let b = null, d = 14; for (const w of oben) { if (klasse(w) > 6) continue; if (!w.p.some((p) => Math.abs(p[0] - q.x) < 300 && Math.abs(p[1] - q.z) < 300)) continue; const L = length(w.p); for (let s = 0; s < L; s += 1.5) { const [x, z] = along(w.p, s), e = Math.hypot(x - q.x, z - q.z); if (e < d) { d = e; b = [w, s]; } } } if (!b) continue;
    const dir = q.richtung === 'backward' ? -1 : 1, ort = !q.name || /Bonn$/.test(q.name) ? 'Bonn' : q.name.split(/[;/]/)[0]; setze(b[0], b[1], dir, `town:${ort}`); if (!einbahn(b[0])) setze(b[0], b[1], -dir, `townend:${ort}`);
  }
  return out;
}
