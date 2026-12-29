/** Fahrbahnbreiten, Belag und Linien der Straßen aus OpenStreetMap und Kataster. */
import { BIT } from './raster.mjs';

/** Klasse einer Fahrbahn: 0 Autobahn … 7 Zufahrt; -1 keine Fahrbahn für Autos. */
export const RANK = { motorway: 0, motorway_link: 1, trunk: 1, trunk_link: 1, primary: 2, primary_link: 2, secondary: 3, secondary_link: 3, tertiary: 4, tertiary_link: 4, unclassified: 5, residential: 5, living_street: 6, service: 7 };
/** Übliche Breite je Fahrstreifen (m). */
const LANE = [3.6, 3.5, 3.4, 3.3, 3.2, 2.9, 2.8, 2.9];
const num = (s) => { const v = parseFloat(String(s ?? '').replace(',', '.')); return v === v ? v : 0; };
export const isRoad = (t) => RANK[t.highway] !== undefined && t.area !== 'yes';
/** Fuß- und Radwege, die eine eigene Fläche bekommen. */
export const isPath = (t) => ['footway', 'path', 'cycleway', 'pedestrian', 'steps', 'track', 'bridleway', 'corridor'].includes(t.highway) && t.area !== 'yes';

/** Streifen zum Parken laut Karte: zusätzliche Breite links und rechts (m). */
export function parkWidth(t) {
  const one = (side) => {
    const v = t[`parking:${side}`] ?? t['parking:both'] ?? t[`parking:lane:${side}`] ?? t['parking:lane:both'], o = t[`parking:${side}:orientation`] ?? t['parking:both:orientation'] ?? v;
    if (!v || /^(no|separate|street_side|on_kerb|half_on_kerb|no_parking|no_stopping)$/.test(v)) return 0;
    return /perpendicular/.test(o) ? 5 : /diagonal/.test(o) ? 4.4 : 2;
  };
  return [one('left'), one('right')];
}
/** Zwischen zwei Parkstreifen muss ein Bus oder Lkw durchkommen (m). Bleibt weniger, steht in Wirklichkeit eine Reihe halb auf dem Gehweg, wenn nötig beide. */
const DURCH = 3.2;
export function parkreihen(strassen) {
  const neu = []; for (const w of strassen) {
    const k = RANK[w.t.highway]; if (k < 2 || k > 6 || w.w <= 5) continue; const p = parkWidth(w.t); if (w.w - p[0] - p[1] >= DURCH) continue; const t = { ...w.t };
    for (const i of [0, 1]) if (p[i] && w.w - p[0] - p[1] < DURCH) { t[`parking:${['left', 'right'][i]}`] = 'half_on_kerb'; p[i] = 0; } w.t = t; neu.push(w); }
  return neu;
}
/** Breite der Fahrbahn (m); `land` = Breite des Straßenlands an dieser Straße (Median, 0 = unbekannt). */
export function roadWidth(t, land) {
  const k = RANK[t.highway], w = num(t.width); if (w > 2 && w < 40) return w;
  const one = t.oneway === 'yes' || t.junction === 'roundabout', lanes = num(t.lanes) || (k === 0 ? 2 : one ? 1 : 2), [l, r] = parkWidth(t);
  if (k === 0) return lanes * 3.65 + 3; // mit Standstreifen
  if (k === 1) return lanes * 3.5 + 1.5;
  if (k === 7) return t.service === 'driveway' || t.service === 'parking_aisle' ? (num(t.lanes) > 1 ? 5.5 : t.service === 'driveway' ? 3.2 : 5) : t.service === 'alley' ? 3.2 : 4;
  const want = lanes * LANE[k] + l + r;
  if (land > 4 && k >= 4) { // Straßenland begrenzt: beidseits bleibt ein Gehweg
    const walk = land < 7 ? 1.4 : land < 10 ? 2.6 : Math.min(7, land * 0.34), room = land - walk;
    return Math.max(3, num(t.lanes) || l + r ? Math.min(want, land - 1.6) : Math.min(one ? (k === 4 ? 6.4 : 6) : k === 4 ? 10 : 8.4, Math.max(room, 3)));
  }
  return want;
}
/** Median der Breite des Straßenlands quer zur Achse. */
export function landWidth(way, R) {
  const s = [], test = (b) => !(b & BIT.strasse);
  for (let i = 1; i < way.p.length; i++) {
    const [ax, az] = way.p[i - 1], [bx, bz] = way.p[i], L = Math.hypot(bx - ax, bz - az); if (L < 3) continue;
    const dx = (bx - ax) / L, dz = (bz - az) / L;
    for (let t = Math.min(8, L / 2); t < L; t += 9) { const x = ax + dx * t, z = az + dz * t; if (!(R.at(x, z) & BIT.strasse)) continue; s.push(R.ray(x, z, -dz, dx, 25, test) + R.ray(x, z, dz, -dx, 25, test)); }
  }
  if (!s.length) return 0; s.sort((a, b) => a - b); return s[s.length >> 1];
}
/** Belag einer Fahrbahn bzw. eines Wegs (Nummern aus `src/bonn/format.ts`). */
export function surface(t, G) {
  const s = t.surface ?? '', road = isRoad(t);
  if (/sett|cobble|unhewn/.test(s)) return road ? G.kopfstein : G.kleinpflaster;
  if (/paving_stones|concrete:plates|grass_paver|metal_grid|tiles/.test(s)) return road ? G.fahrpflaster : /tiles/.test(s) ? G.naturstein : G.platten;
  if (road) return G.asphalt;
  if (/asphalt|^concrete$|paved/.test(s)) return G.gehasphalt;
  if (/gravel|compacted|pebble/.test(s)) return G.kies;
  if (/sand/.test(s)) return G.sand;
  if (/dirt|ground|unpaved|earth|soil|wood|mud|clay/.test(s)) return G.erde;
  if (/grass/.test(s)) return G.wiese;
  return t.highway === 'path' || t.highway === 'track' ? G.erde : t.highway === 'cycleway' ? G.gehasphalt : t.highway === 'pedestrian' ? G.naturstein : G.platten;
}
export function pathWidth(t) {
  const w = num(t.width); if (w > 0.5 && w < 15) return w;
  return { footway: 2, path: 1.5, cycleway: 2.5, pedestrian: 5, steps: 2.5, track: 2.8, bridleway: 2, corridor: 2 }[t.highway] ?? 2;
}
/** Führt der Weg über eine Brücke, durch einen Tunnel oder ein Haus? */
export const isBridge = (t) => !!t.bridge && t.bridge !== 'no';
/** Gleise, auf denen Züge fahren. */
export const isRail = (t) => /^(rail|light_rail|tram|subway)$/.test(t.railway ?? '') || isZahn(t);
/** Zahnradbahn auf den Drachenfels (Meterspur, Zahnstange in der Mitte). */
export const isZahn = (t) => t.railway === 'narrow_gauge' && !!t.rack;
/** Gleise und Bahnsteige mit negativer Ebene, aber ohne `tunnel` liegen im offenen Einschnitt (Tannenbusch). */
export const isTunnel = (t) => (t.tunnel && t.tunnel !== 'no' && t.tunnel !== 'building_passage') || (num(t.layer) < 0 && !/;/.test(t.layer) && !isRail(t) && t.railway !== 'platform') || t.location === 'underground' || t.indoor === 'yes';
export const isPassage = (t) => t.tunnel === 'building_passage' || !!t.covered && t.covered !== 'no';
