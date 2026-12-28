/**
 * Parkhäuser und Tiefgaragen für `orte.mjs`. Parkhäuser sind Gebäude mit der Funktion 2461 im Kataster oder `parking=multi-storey` in OpenStreetMap; ihre Wände bekommen Decks.
 * Einfahrten kommen aus den Punkten `amenity=parking_entrance`: an der nächsten Hauswand ein Tor, im Freien eine eingehauste Rampe, wenn der Weg im Boden verschwindet.
 */
import fs from 'node:fs';
import path from 'node:path';
import v8 from 'node:v8';
import { Ground as G, LOW, ThingKind } from '../../src/bonn/format.ts';
import { PARKHAUS } from '../../src/bonn/parkbauten.ts';

const GRUEN = new Set([G.rasen, G.wiese, G.wald, G.beet, G.gebuesch, G.efeu, G.garten, G.acker]);
/** Im Kataster als Parkhaus geführt, tatsächlich aber anders genutzt (Kantine). */
const NICHT = [[-10511, -2245]];
const OFFEN = /^(yes|public|customers|permissive)$/;

export function parken({ D, dir, ringe, belag, hoehe, frei, strasse, setze, naechste, hash, zahl, teil, lokal, um, drin, strecke }) {
  const orte = []; for (const f of fs.readdirSync(dir).filter((q) => /^bau_.*\.v8$/.test(q))) for (const b of v8.deserialize(fs.readFileSync(path.join(dir, f)))) if (b.l?.some((l) => /_2461$/.test(String(l.fn)))) orte.push([b.x, b.z]);
  for (const w of ringe) if (w.t.parking === 'multi-storey') orte.push([w.r.reduce((a, p) => a + p[0], 0) / w.r.length, w.r.reduce((a, p) => a + p[1], 0) / w.r.length]);
  /** Wände eines Hauses in Weltmetern: Mitte, Richtung, Außenrichtung, Länge, Fuß und Oberkante. */
  const waende = (k, h) => h.facades.flatMap((f) => f.polys.map((p) => { let a = 1e9, b = -1e9, y0 = 1e9, y1 = -1e9, F = 0; for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]); b = Math.max(b, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]); const j = (i + 2) % p.length; F += p[i] * p[j + 1] - p[j] * p[i + 1]; } const dx = f.dx / 1e4, dz = f.dz / 1e4, m = (a + b) / 200; return { x: k.ox + f.x / 100 + dx * m, z: k.oz + f.z / 100 + dz * m, dx, dz, nx: -dz, nz: dx, L: (b - a) / 100, y0: y0 / 100, y1: y1 / 100, voll: Math.abs(F / 2) / ((b - a) * (y1 - y0) || 1) }; }));
  const haeuser = new Map(); let n = 0;
  for (const [x, z] of orte) {
    if (NICHT.some(([a, b]) => Math.hypot(a - x, b - z) < 20)) continue;
    for (const k of um(x, z, 5)) for (const h of k.t.houses) { if (haeuser.has(h) || (h.eave - h.base) / 100 < 4.4 || !h.solids.some((s) => { const r = []; for (let i = 0; i < s.ring.length; i += 2) r.push([k.ox + s.ring[i] / 100, k.oz + s.ring[i + 1] / 100]); return drin(r, x, z); })) continue; haeuser.set(h, { k, x, z, waende: waende(k, h) }); }
  }
  for (const [h, q] of haeuser) { // Deckfassaden
    const f0 = h.facades[0]; if (!f0) continue; n++; teil(q.x, q.z); const t = teil(q.k.ox + 1, q.k.oz + 1); t.laeden.push([f0.x, f0.z, PARKHAUS]); const wahl = hash(q.x, q.z, 1), art = wahl < 0.5 ? 'Parkfeld-1' : wahl < 0.82 ? 'Lamellenfeld-1' : 'Rankfeld'; q.vor = art === 'Parkfeld-1' ? 0 : 0.4; // Lamellen und Seile ragen 0,8 m vor, die Einfahrt muss davor stehen
    for (const w of q.waende) if (w.L > 2.4 && w.y1 - w.y0 > 2.2 && w.voll > 0.86) { setze(art, w.x, w.z, Math.atan2(w.nx, w.nz), { y: w.y0, l: w.L, b: w.y1 - w.y0 }); zahl.Deckwaende = (zahl.Deckwaende ?? 0) + 1; }
  }
  zahl.Parkhaeuser = n;
  // Zufahrt eines Parkhauses: die Wand, vor der ein Fahrweg endet oder am nächsten vorbeiführt, möglichst nahe am Einfahrtspunkt der Karte
  const gesetzt = [], nah = (x, z, r) => gesetzt.some(([a, b]) => Math.hypot(a - x, b - z) < r), fahrweg = D.wege.filter((w) => w.t.highway === 'service' && !w.t.tunnel), eins = D.punkte.filter((p) => p.t.amenity === 'parking_entrance');
  const mast = (x, z, nx, nz, name) => { for (const [u, v] of [[4.8, 2.5], [-4.8, 2.5], [4.8, 5], [-4.8, 5], [6.5, 1.5], [-6.5, 1.5]]) { const a = x - nz * u + nx * v, b = z + nx * u + nz * v; if (!strasse(a, b, 0.8) && frei(a, b, 0.75)) { setze(name, a, b, Math.atan2(nx, nz)); return; } } };
  /** Kommt ein Wagen (2 m breit) von hier bis auf eine benannte Straße? Hinter Gleiszäunen und in geschlossenen Höfen nicht. Ein Meter je Feld, jedes Feld nur einmal. */
  const erreicht = new Map(), anStrasse = (x0, z0) => {
    const s = [Math.round(x0), Math.round(z0)], key = (x, z) => `${x}_${z}`; if (erreicht.has(key(...s))) return erreicht.get(key(...s)); const l = [s], da = new Set([key(...s)]); let gut = false;
    for (let i = 0; i < l.length && !gut; i++) { const [x, z] = l[i]; if (strasse(x, z) && um(x, z, 1).some((k) => k.achsen.some((a) => { if (!a.name) return false; for (let j = 2; j < a.p.length; j += 2) if (strecke(a.p[j - 2], a.p[j - 1], a.p[j], a.p[j + 1], x, z) < 2) return true; return false; }))) { gut = true; break; }
      for (const [a, b] of [[x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]]) { const k = key(a, b); if (da.has(k) || Math.hypot(a - s[0], b - s[1]) > 140) continue; if (erreicht.has(k)) { if (erreicht.get(k)) { gut = true; break; } continue; } if (!frei(a, b, 1.05, { neu: false }) || Math.abs(hoehe(a, b) - hoehe(x, z)) > 0.6) continue; da.add(k); l.push([a, b]); } }
    for (const k of da) erreicht.set(k, gut); return gut;
  };
  for (const q of haeuser.values()) {
    const wegpunkte = fahrweg.flatMap((w) => w.p.filter(([a, b]) => Math.hypot(a - q.x, b - q.z) < 90)), tore = eins.filter((p) => Math.hypot(p.x - q.x, p.z - q.z) < 80), wahl = [];
    for (const w of q.waende) if (w.L > 8 && w.y1 - w.y0 > 3.4) for (let u = -w.L / 2 + 4; u <= w.L / 2 - 4 + 0.01; u += Math.max(1, Math.min(2, w.L / 2 - 4))) {
      const x = w.x + w.dx * u, z = w.z + w.dz * u, y = hoehe(x + w.nx * 1.5, z + w.nz * 1.5); if (Math.abs(y - w.y0) > 1.6 || GRUEN.has(belag(x + w.nx * 2, z + w.nz * 2)) || GRUEN.has(belag(x + w.nx * 5, z + w.nz * 5)) || !frei(x + w.nx * 2.6, z + w.nz * 2.6, 1.5, { baum: false })) continue;
      const vor = (l, r) => l.reduce((d, [a, b]) => ((a - x) * w.nx + (b - z) * w.nz > -2 ? Math.min(d, Math.hypot(a - x - w.nx * 2, b - z - w.nz * 2)) : d), r), d = vor(wegpunkte, 40) + 1.5 * vor(tore.map((p) => [p.x, p.z]), 40) + (LOW.has(belag(x + w.nx * 4, z + w.nz * 4)) ? 0 : 6); wahl.push({ d, x, z, y, w });
    }
    wahl.sort((a, b) => a.d - b.d); const best = wahl.find((o) => anStrasse(o.x + o.w.nx * 3, o.z + o.w.nz * 3)) ?? wahl[0]; if (best && best !== wahl[0]) console.log('Parkhaus: nächste Wand nicht erreichbar, Tor versetzt', Math.round(best.x), Math.round(best.z)); else if (best && !anStrasse(best.x + best.w.nx * 3, best.z + best.w.nz * 3)) console.log('Parkhaus: kein Weg zur Straße', Math.round(best.x), Math.round(best.z));
    if (!best) { console.log('Parkhaus ohne Einfahrt', Math.round(q.x), Math.round(q.z)); continue; } const { x, z, y, w } = best; setze('Parkhauseinfahrt', x + w.nx * (q.vor ?? 0), z + w.nz * (q.vor ?? 0), Math.atan2(w.nx, w.nz), { y }); gesetzt.push([x, z]); mast(x, z, w.nx, w.nz, 'Parkmast-Parkhaus');
  }
  // ---- Einfahrten
  const wege = new Map(); for (const w of D.wege) if (w.t.highway) w.p.forEach((p, i) => { for (const j of [i - 1, i + 1]) if (w.p[j]) { const k = `${Math.round(p[0] * 2)}_${Math.round(p[1] * 2)}`; if (!wege.has(k)) wege.set(k, []); wege.get(k).push({ w, zu: w.p[j] }); } });
  const ohne = {}; const fehl = (g) => { ohne[g] = (ohne[g] ?? 0) + 1; };
  const zugeparkt = (x, z) => um(x, z, 3).some((k) => k.t.things.some((o) => o.kind === ThingKind.stellplatz && Math.hypot(k.ox + o.x / 100 - x, k.oz + o.z / 100 - z) < 3.2));
  for (const p of D.punkte) {
    if (p.t.amenity !== 'parking_entrance' || !um(p.x, p.z, 1).length) continue; if (nah(p.x, p.z, 4)) { fehl('doppelt'); continue; }
    const oeff = OFFEN.test(p.t.access ?? '') || (!p.t.access && !!p.t.name), haus = p.t.parking === 'multi-storey', kandidaten = [];
    for (const k of um(p.x, p.z, 9)) for (const h of k.t.houses) for (const w of waende(k, h)) { if (w.L < 3.9 || w.y1 - w.y0 < 2.9) continue; const u = (p.x - w.x) * w.dx + (p.z - w.z) * w.dz, v = (p.x - w.x) * w.nx + (p.z - w.z) * w.nz, a = w.L / 2 - 1.95, c = Math.max(-a, Math.min(a, u)), d = Math.hypot(u - c, v); if (d < (haus ? 9 : 6)) kandidaten.push({ d, w, u: c, h }); }
    kandidaten.sort((a, b) => a.d - b.d); const best = kandidaten[0];
    const schild = (x, z, nx, nz) => { if (oeff) mast(x, z, nx, nz, 'Parkmast-Tiefgarage'); };
    if (best && haeuser.has(best.h)) continue; // hat seine Einfahrt schon
    if (best) { // die nächste Wand, vor der ein Wagen Platz hat: 5 m ohne Hecke, Zaun oder Laterne
      let grund = '', gut = false;
      for (const { w, u } of kandidaten) {
        const breit = oeff && w.L > 7.9, uu = breit ? Math.max(-w.L / 2 + 3.9, Math.min(w.L / 2 - 3.9, u)) : u, x = w.x + w.dx * uu, z = w.z + w.dz * uu, vor = belag(x + w.nx * 1.6, z + w.nz * 1.6), y = hoehe(x + w.nx * 1.2, z + w.nz * 1.2); if (nah(x, z, 5)) { grund = 'doppelt'; break; }
        if (GRUEN.has(vor) || vor < 0) { grund ||= 'Grün vor der Wand'; continue; } if (Math.abs(y - w.y0) > 1.5 || zugeparkt(x + w.nx * 3, z + w.nz * 3) || !frei(x + w.nx * 2.2, z + w.nz * 2.2, breit ? 1.6 : 1.3) || !frei(x + w.nx * 4.2, z + w.nz * 4.2, breit ? 1.6 : 1.3)) { grund ||= 'kein Platz vor der Wand'; continue; }
        setze(breit ? 'Tiefgarageneinfahrt' : oeff ? 'Tiefgarageneinfahrt-1' : hash(x, z, 2) < 0.55 ? 'Tiefgaragentor' : 'Tiefgaragengitter', x, z, Math.atan2(w.nx, w.nz), { y }); gesetzt.push([x, z]); schild(x, z, w.nx, w.nz); gut = true; break;
      }
      if (!gut) fehl(grund); continue;
    }
    // frei stehend: Der Weg führt ab hier unter die Erde
    const l = wege.get(`${Math.round(p.x * 2)}_${Math.round(p.z * 2)}`) ?? [], tief = l.find((q) => q.w.t.tunnel || +(q.w.t.layer ?? 0) < 0), her = l.find((q) => q !== tief && !q.w.t.tunnel); const zu = tief?.zu ?? (her && l.length === 1 ? [2 * p.x - her.zu[0], 2 * p.z - her.zu[1]] : null); if (!zu) { fehl('Richtung unbekannt'); continue; }
    const g = Math.hypot(zu[0] - p.x, zu[1] - p.z) || 1, ix = (zu[0] - p.x) / g, iz = (zu[1] - p.z) / g, platz = [-4, -2.5, -0.5, 2, 4.5, 6].every((o) => frei(p.x + ix * o, p.z + iz * o, o < -1 ? 1.8 : 2.3)) && ![1, 4, 7].some((o) => LOW.has(belag(p.x + ix * o - iz * 2, p.z + iz * o + ix * 2)) && LOW.has(belag(p.x + ix * o + iz * 2, p.z + iz * o - ix * 2)) && (naechste(p.x + ix * o, p.z + iz * o, 12)?.d ?? 99) < 5);
    if (!platz || Math.abs(hoehe(p.x, p.z) - hoehe(p.x + ix * 7, p.z + iz * 7)) > 1.1) { fehl('kein Platz für die Rampe'); continue; }
    setze(oeff ? 'Tiefgaragenrampe-P' : 'Tiefgaragenrampe', p.x, p.z, Math.atan2(-ix, -iz)); gesetzt.push([p.x, p.z]); schild(p.x, p.z, -ix, -iz);
  }
  console.log(`Parkhäuser: ${n}, Einfahrten: ${gesetzt.length}, ausgelassen: ${JSON.stringify(ohne)}`); return [...haeuser.values()];
}
