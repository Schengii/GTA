/** Bodenbeläge einer Kachel: teilt sie lückenlos in Flächen (Fahrbahn, Gehweg, Platz, Rasen …) auf und liefert dazu die Bordsteine. */
import { Ground as G, LineKind, LOW, ZONE } from '../../src/bonn/format.ts';
import * as F from './flaechen.mjs';
import { bahnen, beuel, zonenBelag } from './belag.mjs';
import { hofbelag } from './gaerten.mjs';
import { INNENSTADT } from './leuchtenwahl.mjs';
import { RANK, isBridge, isPassage, isPath, isRoad, isTunnel, pathWidth, surface } from './strassen.mjs';

export const SIZE = 248;
/** Stadtbahngleise mit Efeu daneben (Friedrich-Ebert-Allee): x0, z0, x1, z1. */
const EFEU = [-8330, 2200, -7880, 2930];
const M = 14; // Rand, damit Rundungen an der Kachelkante auf beiden Seiten gleich ausfallen

/** Belag einer Nutzungsfläche aus dem Kataster. */
export function baseKind(n) {
  const { art, bez } = n;
  if (art === 'Straßenverkehr') return bez === 'Begleitfläche Straßenverkehr' ? G.rasen : bez === 'Fußgängerzone' ? G.naturstein : -1; // -1: Straßenland, siehe unten
  if (art === 'Platz') return bez === 'Parkplatz' ? G.pflaster : bez === 'Fußgängerzone' ? G.naturstein : G.platten;
  if (art === 'Weg') return bez ? G.rasen : G.gehasphalt;
  if (art === 'Bahnverkehr') return G.schotter;
  if (art === 'Wald') return G.wald; if (art === 'Gehölz') return G.gebuesch;
  if (art === 'Fließgewässer' || art === 'Stehendes Gewässer') return G.teichgrund;
  if (art === 'Landwirtschaft') return /Acker|Garten|Baumschule/.test(bez) ? G.acker : G.wiese;
  if (art === 'Friedhof') return G.rasen;
  if (art.startsWith('Sport')) return /Garten|Kleingarten/.test(bez) ? G.garten : G.rasen;
  if (art.startsWith('Unland')) return G.wiese;
  if (art.startsWith('Industrie')) return /Lager|Industrie|Entsorgung|Abfall/.test(bez) ? G.beton : G.pflaster;
  if (art.startsWith('Fläche besonderer')) return /Bildung|Gesundheit|Soziales|Regierung|Religi/.test(bez) ? G.rasen : G.pflaster;
  return G.garten; // Wohnen und Mischnutzung
}
/** Belag einer Fläche aus OpenStreetMap; null = ohne Einfluss. Zweiter Wert: Rang (kleiner liegt oben). */
export function osmKind(t) {
  if (t['area:highway']) { const h = t['area:highway']; return h === 'traffic_island' ? null : /footway|pedestrian|cycleway|path|yes|steps/.test(h) ? [surface({ ...t, highway: h === 'yes' ? 'footway' : h }, G), 1] : null; }
  if (t.highway && (t.area === 'yes' || t.highway === 'platform')) return isRoad({ ...t, area: 'no' }) ? null : [surface(t, G), 1];
  if (t.railway === 'platform' || t.public_transport === 'platform') return [G.platten, 1];
  if (t.place === 'square' || t.man_made === 'courtyard' || t.leisure === 'outdoor_seating') return [t.surface ? surface({ ...t, highway: 'footway' }, G) : G.platten, 3];
  if (t.leisure === 'pitch') return [/tennis/.test(t.sport ?? '') ? G.asche : /clay|ash|gravel/.test(t.surface ?? '') ? G.asche : /tartan|plastic|acrylic|rubber/.test(t.surface ?? '') ? G.tartan : /asphalt|concrete|paving/.test(t.surface ?? '') || /basketball|skateboard|table_tennis/.test(t.sport ?? '') ? G.gehasphalt : G.spielfeld, 2];
  if (t.leisure === 'track') return [/clay|ash|cinder/.test(t.surface ?? '') ? G.asche : /sand/.test(t.surface ?? '') || t.sport === 'equestrian' ? G.sand : /gravel|dirt|ground/.test(t.surface ?? '') ? G.kies : t.surface === 'grass' ? G.rasen : G.tartan, 2];
  if (t.leisure === 'playground') return [G.sand, 3];
  if (t.landuse === 'flowerbed') return [G.beet, 2];
  if (t.natural === 'shingle') return [G.steinwurf, 3]; // Böschungen am Rhein
  if (t.natural === 'beach') return [G.kies, 3];
  if (t.natural === 'sand') return [G.sand, 3];
  if (t.natural === 'scrub' || t.natural === 'shrubbery' || t.natural === 'heath') return [G.gebuesch, 3];
  if (t.natural === 'wood' || t.landuse === 'forest') return [G.wald, 5];
  if (t.landuse === 'grass' || t.landuse === 'village_green' || t.leisure === 'park') return [G.rasen, t.leisure === 'park' ? 6 : 4];
  if (t.landuse === 'meadow' || t.natural === 'grassland') return [G.wiese, 4];
  if (t.leisure === 'garden') return [t['garden:type'] ? G.garten : G.rasen, 5];
  if (t.landuse === 'allotments') return [G.garten, 6];
  if (t.landuse === 'farmland' || t.landuse === 'plant_nursery') return [G.acker, 5];
  if (t.landuse === 'construction') return [G.erde, 5];
  return null;
}

/** Rundbahn, die nur als Umriss ohne Loch gezeichnet ist: Belag ist nur der Ring, innen bleibt der Platz. */
function laufring(f) { if (f.t.leisure !== 'track' || f.r.length > 1) return false; let a = 0; const r = f.r[0]; r.forEach(([x, z], i) => { const [p, q] = r[(i + 1) % r.length]; a += (x * q - p * z) / 2; }); return Math.abs(a) > 3000; }
/** `c`: Daten mit Nachschlagewerken (siehe `kacheln.mjs`). */
export function ground(c, cx, cz) {
  const ox = cx * SIZE, oz = cz * SIZE, big = F.rect(F.cm(-M), F.cm(-M), F.cm(SIZE + M), F.cm(SIZE + M)), P = (r) => F.path(r, ox, oz);
  const inBig = (a) => F.cut(a, big), near = (idx, m = M) => idx.near(ox - m, oz - m, ox + SIZE + m, oz + SIZE + m);
  const offen = F.union(near(c.offenI).flatMap((t) => F.evenOdd(t.p.flat().map(P)))), houses = F.minus(F.union(near(c.hausI).flatMap((h) => h.umriss.map(P))), offen);
  // Straßenland und Grundnutzung
  const land = [], base = new Map(), hoefe = { wohn: [], rasen: [], hof: [] }; // Höfe und Gärten, deren Pflaster das Infrarotbild zeigt
  for (const n of near(c.nutzI)) {
    const k = zonenBelag(baseKind(n), ...n.p[0][0][0]), a = n.p.flatMap((rings) => F.evenOdd(rings.map(P)));
    if (k === -1 || n.art === 'Platz' || n.bez === 'Fußgängerzone') land.push(...a);
    if (!base.has(k)) base.set(k, []); base.get(k).push(...a);
    if (n.art === 'Wohnbaufläche' || n.art === 'Fläche gemischter Nutzung') hoefe.wohn.push(...a); else if (/^(Fläche besonderer|Industrie)/.test(n.art)) (k === G.rasen ? hoefe.rasen : hoefe.hof).push(...a);
  }
  const strasse = inBig(F.union(land));
  // Fahrbahnen je Belag, nach Rang geordnet
  const low = [], main = [], nodes = [], drops = [];
  for (const w of near(c.strasseI)) {
    if (isTunnel(w.t) || (isBridge(w.t) && w.deck)) continue;
    const k = RANK[w.t.highway], kind = surface(w.t, G), a = F.offset([P(w.p)], w.w / 2, 'round', 'round');
    let area = a;
    if (k === 7 && !isPassage(w.t)) area = F.minus(area, houses);
    if (w.t.service === 'driveway') { // Einfahrt: der Gehweg läuft durch, der Bordstein ist abgesenkt
      area = F.minus(area, strasse);
      for (let i = 1; i < w.p.length; i++) { const [ax, az] = w.p[i - 1], [bx, bz] = w.p[i], L = Math.hypot(bx - ax, bz - az); for (let t = 0; t < L; t += 1) { const x = ax + (bx - ax) * t / L, z = az + (bz - az) * t / L; if (c.R.at(x, z) & 32 && !(c.R.at(x + (bx - ax) / L, z + (bz - az) / L) & 32)) drops.push([x, z, 3]); } }
    }
    low.push({ kind, k, area }); if (k < 7) main.push(...a);
    for (const i of w.kreuz ?? []) nodes.push(w.p[i]);
  }
  const roads = F.union(low.flatMap((l) => l.area));
  // Ecken an Kreuzungen ausrunden
  const discs = nodes.filter(([x, z]) => x > ox - M && x < ox + SIZE + M && z > oz - M && z < oz + SIZE + M).map(([x, z]) => Array.from({ length: 12 }, (_, i) => ({ X: F.cm(x - ox + 11 * Math.cos(i * Math.PI / 6)), Y: F.cm(z - oz + 11 * Math.sin(i * Math.PI / 6)) })));
  const fillet = discs.length ? F.cut(F.minus(F.offset(F.offset(roads, 4), -4), roads), F.union(discs)) : [];
  // Verkehrsinseln und Mittelstreifen
  const islands = [...near(c.flaecheI).filter((f) => f.t['area:highway'] === 'traffic_island').flatMap((f) => F.evenOdd(f.r.map(P)))];
  const parks = [];
  for (const f of near(c.flaecheI)) if ((f.t.amenity === 'parking' && !/underground|multi-storey|rooftop/.test(f.t.parking ?? '')) || (f.t.amenity === 'parking_space' && f.t.parking !== 'underground')) parks.push(...F.evenOdd(f.r.map(P)));
  const order = []; // [Belag, Fläche], oben zuerst
  if (islands.length) order.push([G.platten, F.union(islands)]);
  for (const f of near(c.flaecheI)) if (f.t.belag) order.push([G[f.t.belag], F.evenOdd(f.r.map(P))]); // Berichtigungen, siehe korrektur.mjs
  const rot = (bahn) => F.union(near(c.rotI, 1).filter((q) => q.bahn === bahn).flatMap((q) => F.offset([P(q.p)], q.b / 2, 'miter', 'butt'))); // aus dem Luftbild: eingefärbte Furten auf der Fahrbahn, gepflasterte Radwege daneben
  order.push([G.radrot, F.cut(rot(true), F.minus(roads, F.union(islands)))]);
  low.sort((a, b) => a.k - b.k || a.kind - b.kind);
  for (const l of low) { const q = order.at(-1); if (q && q[0] === l.kind && LOW.has(l.kind)) q[1].push(...l.area); else order.push([l.kind, [...l.area]]); }
  if (fillet.length) order.push([G.asphalt, fillet]);
  if (parks.length) order.push([G.parkplatz, F.minus(F.union(parks), houses)]);
  // Rheinufer: Steinschüttung auf der Böschung bis unter den Wasserspiegel
  let schuettung = null; const fluss = near(c.nutzI, 40).filter((n) => n.bez === 'Fluss').flatMap((n) => n.p.flatMap((rings) => F.evenOdd(rings.map(P))));
  if (fluss.length) { const u = F.union(fluss); schuettung = F.offset(u, 5); order.push([G.steinwurf, F.minus(u, F.offset(u, -16))]); }
  if (base.has(G.teichgrund)) order.push([G.teichgrund, F.union(base.get(G.teichgrund))]); // vor Parks und Wiesen, die über Gewässer hinweg gezeichnet sind
  // Wege: im Straßenland liegt schon der Gehweg
  const paths = new Map(), gassen = [];
  for (const w of near(c.wegI)) {
    if (isTunnel(w.t) || (isBridge(w.t) && w.deck) || w.t.footway === 'sidewalk' || w.t.footway === 'crossing' || w.t.path === 'crossing') continue;
    bahnen(w.t).forEach(([k, b], i) => gassen.push([i, k, F.offset([P(w.p)], b / 2, 'round', 'round')]));
    const k = zonenBelag(surface(w.t, G), ...w.p[w.p.length >> 1], w.t); if (!paths.has(k)) paths.set(k, []); paths.get(k).push(...F.offset([P(w.p)], pathWidth(w.t) / 2, 'round', 'round'));
  }
  const over = near(c.flaecheI).map((f) => [f, osmKind(f.t)]).filter((q) => q[1]).map(([f, [k, rank]]) => [f, [rank === 1 || rank === 3 ? zonenBelag(k, ...(f.r[0]?.[0] ?? [0, 0]), f.t) : k, rank]]).sort((a, b) => a[1][1] - b[1][1] || a[0].id - b[0].id);
  for (const [, k, a] of gassen.sort((a, b) => a[0] - b[0] || a[1] - b[1])) order.push([k, a]); // Bahnen in der Mitte der Gassen, innere zuerst
  for (const [f, [k, rank]] of over) if (rank === 1) order.push([k, F.evenOdd(f.r.map(P))]);
  for (const [k, a] of [...paths].sort((a, b) => a[0] - b[0])) order.push([k, F.union(a)]);
  if (offen.length) order.push([G.pflaster, offen]); // Durchfahrten und Arkaden unter den Häusern
  for (const [f, [k, rank]] of over) if (rank > 1 && rank < 4) { const a = F.evenOdd(f.r.map(P)); order.push([k, laufring(f) ? F.minus(a, F.offset(a, -6)) : a]); }
  // Gehwege: Straßenland neben Fahrbahnen, der Rest des Straßenlands ist Grünstreifen
  const zone = [...ZONE].map((k) => [k, base.get(k) ?? []]), town = low.filter((l) => l.k >= 2 && l.k < 7).flatMap((l) => l.area);
  for (const [k, a] of zone) if (a.length) order.push([k, F.union(a)]);
  order.push([G.radpflaster, F.cut(rot(false), strasse)]);
  if (town.length) order.push([G.klinker, F.cut(F.cut(strasse, F.offset(F.union(town), 1.7)), beuel(P))]); // Klinkerband am Bordstein
  if (town.length) order.push([G.platten, F.minus(F.cut(strasse, F.offset(F.union(town), 7)), F.union(base.get(G.rasen) ?? []))]);
  order.push([G.platten, F.minus(F.cut(strasse, [P(INNENSTADT)]), F.union(base.get(G.rasen) ?? []))]); // in der Innenstadt gibt es im Straßenland keine Grünstreifen
  if (schuettung) order.push([G.steinwurf, schuettung]);
  if (c.garten) order.push(...hofbelag(c.garten, P, houses, hoefe));
  for (const [f, [k, rank]] of over) if (rank >= 4) order.push([k, F.evenOdd(f.r.map(P))]);
  // Friedrich-Ebert-Allee: Efeu zwischen Gleisen und Fahrbahnen, wie auf Fotos; Straßen, Wege und Bahnsteige liegen schon darüber
  { const [x0, z0, x1, z1] = EFEU, gleis = near(c.linieI).filter((w) => /^(light_rail|tram)$/.test(w.t.railway ?? '') && !isTunnel(w.t)); if (gleis.length && ox < x1 && ox + SIZE > x0 && oz < z1 && oz + SIZE > z0) order.push([G.efeu, F.cut(F.offset(gleis.map((w) => P(w.p)), 9, 'round', 'butt'), [P([[x0, z0], [x1, z0], [x1, z1], [x0, z1]])])]); }
  for (const k of [G.schotter, G.platten, G.gehasphalt, G.pflaster, G.beton, G.wald, G.gebuesch, G.acker, G.wiese, G.rasen, G.garten]) if (base.has(k)) order.push([k, F.union(base.get(k))]);
  if (base.has(-1)) order.push([G.rasen, F.union(base.get(-1))]);
  // Haus an Haus: Höfe in dichter Bebauung sind gepflastert, sonst Garten
  const tile = F.rect(0, 0, F.cm(SIZE), F.cm(SIZE)), out = new Map(); let rest = tile;
  const put = (k, a) => { if (!a.length) return; if (!out.has(k)) out.set(k, []); out.get(k).push(...a); };
  for (const [k, a] of order) { if (!rest.length) break; const u = F.union(a); if (!u.length) continue; put(k, F.cut(rest, u)); rest = F.minus(rest, u); }
  put(G.garten, rest);
  const areas = [], lowAll = [];
  for (const [kind, a] of [...out].sort((p, q) => p[0] - q[0])) {
    const u = F.union(a); if (LOW.has(kind)) lowAll.push(...u);
    for (const g of F.groups(u)) if (Math.abs(F.area(g[0])) > 0.08) areas.push({ kind, rings: g.map((r) => r.flatMap((p) => [p.X, p.Y])) });
  }
  // Bordsteine: Rand aller Fahrbahnflächen, ohne die Kachelkanten
  const lines = [], S = F.cm(SIZE), edge = (p, q) => (p.X === q.X && (p.X === 0 || p.X === S)) || (p.Y === q.Y && (p.Y === 0 || p.Y === S));
  for (const r of F.union(lowAll)) {
    const n = r.length; let s = r.findIndex((p, i) => edge(p, r[(i + 1) % n])), cur = null; const closed = s < 0; if (closed) s = n - 1;
    const flush = () => { if (cur && cur.length > 2) lines.push({ kind: LineKind.bord, a: 0, b: 0, pts: cur }); cur = null; };
    for (let i = 1; i <= n; i++) { const p = r[(s + i) % n], q = r[(s + i + 1) % n]; if (edge(p, q)) { flush(); continue; } cur ??= [p.X, p.Y]; cur.push(q.X, q.Y); }
    flush();
  }
  return { areas, lines, drops, low: F.union(lowAll) };
}
