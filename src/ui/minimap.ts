import { HUB, RAIL_I0, RAIL_I1, STATIONS, TRACK_ZS } from '../world/rail';
import { drawGlyph } from './mapSymbols';
import { riverBlocks } from '../world/river';
import { CELL, ROAD } from '../world/city';
import { ROAD_CENTER, roadClosure } from '../traffic/trafficAI';
import { REGION, districtAt, streetName } from '../world/names';
import { AIRPORT, BASE, FIELD, HW_Z, ROAD_OFFSET, SEA_LEVEL, WILD_ROAD_SPACING, highwayDist, isCityChunk, mapColorAt, roadDistance, terrainHeight } from '../world/terrain';
import { CHUNK_SIZE } from '../world/dims';
import { segment, ROAD_WIDTH, type SegType } from '../world/network';
import { RUNWAY, TAXI_Z } from '../world/airport';
import { BASE_RUNWAY } from '../world/military';
import { bonnNah, bonnTown, inBonn } from '../bonn/region';
import { FIELD_PAVED, FIELD_RUNWAY, FIELD_RUNWAY2 } from '../world/airfield';

/** Gebietsnamen des Umlands auf der großen Karte (herausgezoomt); die Lage prüft `minimap.test.ts` gegen das Gelände. */
export const WILD_LABELS: { name: string; x: number; z: number; kind: 'hills' | 'desert' | 'beach' | 'sea' }[] = [
  { name: 'Hügelland', x: -2000, z: -1500, kind: 'hills' },
  { name: 'Wüste', x: 2600, z: -1300, kind: 'desert' },
  { name: 'Strand', x: 700, z: 980, kind: 'beach' },
  { name: 'Meer', x: 500, z: 2300, kind: 'sea' },
  { name: 'E-Werk', x: 1482, z: -15, kind: 'desert' },
];

/** Flughafen (Gelände, Vorfeld, Rollweg, Landebahn) und Militärbasis als Flächen in Weltkoordinaten. */
export function drawSites(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = '#7d7f76'; ctx.fillRect(AIRPORT.x0, AIRPORT.z0, AIRPORT.x1 - AIRPORT.x0, AIRPORT.z1 - AIRPORT.z0);
  ctx.fillStyle = '#5d6066'; ctx.fillRect(AIRPORT.x0 + 30, TAXI_Z - 140, AIRPORT.x1 - AIRPORT.x0 - 60, 140); // Vorfeld
  ctx.fillRect(RUNWAY.x0, TAXI_Z - 5, AIRPORT.x1 - RUNWAY.x0 - 10, 10); // Rollweg
  ctx.fillStyle = '#2b2d31'; ctx.fillRect(RUNWAY.x0, RUNWAY.z - RUNWAY.w / 2, RUNWAY.x1 - RUNWAY.x0, RUNWAY.w); // Landebahn
  ctx.fillStyle = '#e8e8e8'; ctx.fillRect(RUNWAY.x0 + 20, RUNWAY.z - 1, RUNWAY.x1 - RUNWAY.x0 - 40, 2);
  ctx.fillStyle = '#7d7f76'; ctx.fillRect(FIELD.x0, FIELD.z0, FIELD.x1 - FIELD.x0, FIELD.z1 - FIELD.z0);
  ctx.fillStyle = '#44474d'; for (const a of FIELD_PAVED) ctx.fillRect(a.x - a.w / 2, a.z - a.d / 2, a.w, a.d); ctx.fillStyle = '#2b2d31'; for (const r of [FIELD_RUNWAY, FIELD_RUNWAY2]) ctx.fillRect(r.x0, r.z - r.w / 2, r.x1 - r.x0, r.w); ctx.strokeStyle = '#b9b6ae'; ctx.lineWidth = 3; ctx.strokeRect(FIELD.x0, FIELD.z0, FIELD.x1 - FIELD.x0, FIELD.z1 - FIELD.z0);
  ctx.fillStyle = '#56653d'; ctx.fillRect(BASE.x0, BASE.z0, BASE.x1 - BASE.x0, BASE.z1 - BASE.z0);
  ctx.strokeStyle = '#2f3a22'; ctx.lineWidth = 4; ctx.strokeRect(BASE.x0, BASE.z0, BASE.x1 - BASE.x0, BASE.z1 - BASE.z0); ctx.fillStyle = '#2b2d31'; ctx.fillRect(BASE_RUNWAY.x0, BASE_RUNWAY.z - BASE_RUNWAY.w / 2, BASE_RUNWAY.x1 - BASE_RUNWAY.x0, BASE_RUNWAY.w);
}

/** Bezirksnamen der großen Karte: Mitten der Bezirksfelder (nur Stadt) im Ausschnitt, Felder gleichen Namens nebeneinander nur einmal. */
export function districtLabels(x0: number, x1: number, z0: number, z1: number) {
  const F = REGION * CELL, out: { name: string; x: number; z: number }[] = [];
  for (let ri = Math.floor(x0 / F); ri * F <= x1; ri++) {
    for (let rj = Math.floor(z0 / F); rj * F <= z1; rj++) {
      const x = (ri + 0.5) * F, z = (rj + 0.5) * F;
      if (!isCityChunk(Math.floor(x / CHUNK_SIZE), Math.floor(z / CHUNK_SIZE))) continue;
      const name = districtAt(x, z);
      if (name === 'Zentrum') { if (ri === 0 && rj === 0) out.push({ name, x: 0, z: 0 }); continue; } // vier Felder um den Ursprung: ein Name in der Mitte
      if (districtAt(x - F, z) === name && isCityChunk(Math.floor((x - F) / CHUNK_SIZE), Math.floor(z / CHUNK_SIZE)) && ri % 2 !== 0) continue; // Nachbar links gleich: nur jedes zweite Feld
      if (districtAt(x, z - F) === name && isCityChunk(Math.floor(x / CHUNK_SIZE), Math.floor((z - F) / CHUNK_SIZE)) && rj % 2 !== 0) continue;
      out.push({ name, x, z });
    }
  }
  return out;
}
import { TRAM_LENGTH, tramPoint } from '../world/tramRoute';
import { ringLine } from '../world/ringLine';
import { ringSpur } from '../world/ringSpur';

/** Farbe der Straßenbahn (Linie, Haltestellen, Bahnen) auf beiden Karten. */
export const TRAM_COLOR = '#2ec4b6'; // türkis: nicht mit Missionen (gelb) und Schulen verwechseln
/** Streckenpunkte der Straßenbahn alle 6 m (einmal berechnet). */
let tramPath: { x: number; z: number }[] | null = null;
/** Straßenbahn-Ring als gelbe Linie mit dunklem Rand (in die schon transformierte Zeichenfläche). */
export function drawTram(ctx: CanvasRenderingContext2D, k: number, px = 2) {
  if (!tramPath) { tramPath = []; for (let s = 0; s < TRAM_LENGTH; s += 6) tramPath.push(tramPoint(s)); }
  ctx.save();
  ctx.lineJoin = 'round';
  for (const [w, col] of [[px + 2, '#15171a'], [px, TRAM_COLOR]] as const) {
    ctx.strokeStyle = col; ctx.lineWidth = w / k; ctx.beginPath();
    tramPath.forEach((p, i) => (i ? ctx.lineTo(p.x, p.z) : ctx.moveTo(p.x, p.z)));
    ctx.closePath(); ctx.stroke();
  }
  ctx.restore();
}

/** Ringbahn als grüne Linie mit Haltestellen (in die schon transformierte Zeichenfläche). */
export function drawRing(ctx: CanvasRenderingContext2D, k: number, px = 2) {
  const { pts, stations } = ringLine();
  ctx.save();
  ctx.lineJoin = 'round';
  for (const [w, col] of [[px + 2, '#15171a'], [px, '#1f9e6a']] as const) {
    ctx.strokeStyle = col; ctx.lineWidth = w / k; ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.z) : ctx.moveTo(p.x, p.z)));
    ctx.closePath(); ctx.stroke();
  }
  // Abstecher in den Hauptbahnhof (Rampe hinab und zurück) in eigener Farbe, damit er sich vom Ring abhebt
  const spur = ringSpur();
  for (const [w, col] of [[px + 2, '#15171a'], [px, '#e08a1e']] as const) {
    ctx.strokeStyle = col; ctx.lineWidth = w / k;
    for (const path of [spur.out, spur.in]) {
      ctx.beginPath();
      path.pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.z) : ctx.moveTo(p.x, p.z)));
      ctx.stroke();
    }
  }
  ctx.fillStyle = '#ffffff';
  for (const s of stations) { ctx.beginPath(); ctx.arc(s.ex, s.ez, (px + 2) / k, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();
}

/** Stadtfluss als blaue Flächen (in die schon transformierte Zeichenfläche). */
export function drawRiver(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = '#3b86b0';
  for (const b of riverBlocks()) ctx.fillRect(b.x0, b.z0, b.x1 - b.x0, b.z1 - b.z0);
}

/** Bahnstrecke als Linie in Weltkoordinaten (in die schon transformierte Zeichenfläche; `px` = Linienbreite in Pixeln, `k` = Maßstab). */
export function drawRail(ctx: CanvasRenderingContext2D, k: number, px = 3) {
  const x0 = RAIL_I0 * CELL, x1 = (RAIL_I1 + 1) * CELL - ROAD;
  ctx.save();
  ctx.lineCap = 'butt';
  for (const [n, rz] of TRACK_ZS.entries()) {
    const xs = n === 0 ? x0 : STATIONS[HUB].i * CELL; // Gleis 2 (Ringabstecher) beginnt im Hauptbahnhof
    ctx.strokeStyle = '#15171a'; ctx.lineWidth = (px + 2) / k; ctx.beginPath(); ctx.moveTo(xs, rz); ctx.lineTo(x1, rz); ctx.stroke();
    ctx.strokeStyle = '#e8e8f0'; ctx.lineWidth = px / k; ctx.setLineDash([7 / k, 5 / k]); ctx.beginPath(); ctx.moveTo(xs, rz); ctx.lineTo(x1, rz); ctx.stroke();
  }
  ctx.restore();
}

/** Haus-Symbol (Giebeldach) mit Mittelpunkt (x, y) und Halbbreite r. */
export function houseIcon(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string, edge: string, lw: number) {
  ctx.beginPath(); ctx.moveTo(x - r, y - r * 0.1); ctx.lineTo(x, y - r); ctx.lineTo(x + r, y - r * 0.1); ctx.lineTo(x + r * 0.7, y - r * 0.1); ctx.lineTo(x + r * 0.7, y + r * 0.8); ctx.lineTo(x - r * 0.7, y + r * 0.8); ctx.lineTo(x - r * 0.7, y - r * 0.1); ctx.closePath();
  ctx.fillStyle = fill; ctx.strokeStyle = edge; ctx.lineWidth = lw; ctx.fill(); ctx.stroke();
}

/** Beschriftung (Mitte x/y, Breite w, Höhe h) überlappt keine schon gesetzte? Dann wird sie eingetragen. */
export function placeLabel(placed: { x: number; y: number; w: number; h: number }[], x: number, y: number, w: number, h: number): boolean {
  if (placed.some((r) => Math.abs(r.x - x) < (r.w + w) / 2 && Math.abs(r.y - y) < (r.h + h) / 2)) return false;
  placed.push({ x, y, w, h });
  return true;
}

/** Himmelsrichtungen mit Winkel im Uhrzeigersinn ab Norden (Osten = +x). */
const COMPASS: readonly (readonly [string, number])[] = [['N', 0], ['O', Math.PI / 2], ['S', Math.PI], ['W', -Math.PI / 2]];

export interface MapDot { x: number; z: number; color: string; r?: number; label?: string; /** Art (Filter der großen Karte) */ kind?: string; /** Ring um den Punkt (Polizei) */ ring?: string; /** Symbol statt Punkt */ icon?: 'home'; /** Buchstabe(n) im Kreis statt Punkt (Polizei, Krankenhaus, Parkhaus ...) */ glyph?: string }
export interface MapFrame {
  px: number; pz: number;
  /** Kamera-Gierwinkel (Karte dreht sich so, dass "oben" die Blickrichtung ist). */
  yaw: number;
  dots: MapDot[];
  /** Ziele (Story, Mission), am Rand angeklemmt, wenn außerhalb der Reichweite. */
  targets: MapDot[];
  /** Suchzone der Polizei (zuletzt gesehene Position, Radius in Metern). */
  zone?: { x: number; z: number; r: number } | null;
  /** Navi-Weg (Weltkoordinaten, Anfang bei der Figur). */
  route?: readonly { x: number; z: number }[] | null;
}

/** Mittellinien der Straßen (Weltkoordinaten) im Intervall [from, to]. */
export function roadLines(from: number, to: number): number[] {
  const out: number[] = [];
  const first = Math.ceil((from - ROAD_CENTER) / CELL);
  for (let i = first; ROAD_CENTER + i * CELL <= to; i++) out.push(ROAD_CENTER + i * CELL);
  return out;
}

const tileCache = new Map<string, string>();
/** Gelände außerhalb der Stadt (Wasser, Sand, Gras) als Kacheln; Farben werden gemerkt. Landstraßen als graue Streifen. */
export function drawTerrainTiles(ctx: CanvasRenderingContext2D, x0: number, x1: number, z0: number, z1: number, cell: number) {
  if (tileCache.size > 30000) tileCache.clear();
  const i0 = Math.floor(x0 / cell), i1 = Math.floor(x1 / cell), j0 = Math.floor(z0 / cell), j1 = Math.floor(z1 / cell);
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const x = (i + 0.5) * cell, z = (j + 0.5) * cell;
    if (isCityChunk(Math.floor(x / CHUNK_SIZE), Math.floor(z / CHUNK_SIZE)) || (bonnTown.map && inBonn(x, z))) continue;
    const key = `${cell}:${i},${j}`;
    let c = tileCache.get(key);
    if (c === undefined) {
      // grobe Kacheln (weit herausgezoomt): Straßen werden unten als dünne Streifen gezeichnet, nicht als ganze Kachel
      const fine = cell <= 48;
      const road = fine && roadDistance(x, z) < cell * 0.5 && terrainHeight(x, z) > SEA_LEVEL;
      const hw = fine && highwayDist(x, z) < Math.max(11, cell * 0.5) && terrainHeight(x, z) > SEA_LEVEL;
      c = hw ? '#d9a441' : road ? '#6b6e73' : mapColorAt(x, z);
      tileCache.set(key, c);
    }
    ctx.fillStyle = c;
    ctx.fillRect(i * cell, j * cell, cell + 0.6, cell + 0.6);
  }
  if (cell > 48) {
    const w = Math.max(14, cell * 0.14), land = (x: number, z: number, hw = false) => !(hw ? inBonn(x, z) : bonnNah(x, z)) && !isCityChunk(Math.floor(x / CHUNK_SIZE), Math.floor(z / CHUNK_SIZE)) && terrainHeight(x, z) > SEA_LEVEL;
    const S = WILD_ROAD_SPACING;
    ctx.fillStyle = '#6b6e73';
    for (let n = Math.ceil((x0 - ROAD_OFFSET) / S); ROAD_OFFSET + n * S <= x1; n++) {
      const rx = ROAD_OFFSET + n * S;
      for (let j = j0; j <= j1; j++) if (land(rx, (j + 0.5) * cell)) ctx.fillRect(rx - w / 2, j * cell, w, cell + 0.6);
    }
    for (let n = Math.ceil((z0 - ROAD_OFFSET) / S); ROAD_OFFSET + n * S <= z1; n++) {
      const rz = ROAD_OFFSET + n * S;
      for (let i = i0; i <= i1; i++) if (land((i + 0.5) * cell, rz)) ctx.fillRect(i * cell, rz - w / 2, cell + 0.6, w);
    }
    ctx.fillStyle = '#d9a441';
    for (let i = i0; i <= i1; i++) { const x = (i + 0.5) * cell; if (highwayDist(x, HW_Z) < 1 && land(x, HW_Z, true)) ctx.fillRect(i * cell, HW_Z - w * 0.6, cell + 0.6, w * 1.2); }
  }
}

export interface RoadSeg { type: SegType; dir: 1 | -1; axis: 'x' | 'z'; x1: number; z1: number; x2: number; z2: number }

/** Straßenabschnitte (Mitte zu Mitte benachbarter Kreuzungen) im Rechteck, mit Typ aus dem Straßennetz. */
export function roadSegments(x0: number, x1: number, z0: number, z1: number): RoadSeg[] {
  const out: RoadSeg[] = [];
  const i0 = Math.floor((x0 - ROAD_CENTER) / CELL) - 1, i1 = Math.ceil((x1 - ROAD_CENTER) / CELL);
  const j0 = Math.floor((z0 - ROAD_CENTER) / CELL) - 1, j1 = Math.ceil((z1 - ROAD_CENTER) / CELL);
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const cx = ROAD_CENTER + i * CELL, cz = ROAD_CENTER + j * CELL;
    const sx = segment('x', j, i), sz = segment('z', i, j);
    const inCity = (x: number, z: number) => isCityChunk(Math.floor(x / CHUNK_SIZE), Math.floor(z / CHUNK_SIZE));
    if (inCity(cx + CELL / 2, cz)) out.push({ ...sx, axis: 'x', x1: cx, z1: cz, x2: cx + CELL, z2: cz });
    if (inCity(cx, cz + CELL / 2)) out.push({ ...sz, axis: 'z', x1: cx, z1: cz, x2: cx, z2: cz + CELL });
  }
  return out;
}

/** Zeichnet Straßen nach Typ in Weltkoordinaten (Transform muss gesetzt sein). minW = Mindestbreite in Weltmetern. */
export function drawRoads(ctx: CanvasRenderingContext2D, segs: RoadSeg[], minW = 0, lines = true) {
  const COL: Record<SegType, string> = { main: '#5b6068', side: '#555a60', oneway: '#5b6068', deadend: '#555a60', closed: '#3a3f38' };
  for (const sg of segs) {
    const w = Math.max(minW, ROAD_WIDTH[sg.type] || 3);
    let { x1, z1, x2, z2 } = sg;
    if (sg.type === 'deadend') { // endet an der Absperrung kurz vor der Kreuzung
      if (sg.axis === 'x') { if (sg.dir === 1) x2 -= ROAD; else x1 += ROAD; } else if (sg.dir === 1) z2 -= ROAD; else z1 += ROAD;
    }
    ctx.fillStyle = COL[sg.type];
    if (sg.type === 'closed') {
      ctx.save(); ctx.globalAlpha = 0.7;
      if (sg.axis === 'x') ctx.fillRect(x1, z1 - 1.2, x2 - x1, 2.4); else ctx.fillRect(x1 - 1.2, z1, 2.4, z2 - z1);
      ctx.restore();
      continue;
    }
    if (sg.axis === 'x') ctx.fillRect(x1, z1 - w / 2, x2 - x1, w); else ctx.fillRect(x1 - w / 2, z1, w, z2 - z1);
    if (!lines) continue;
    if (sg.type === 'main') {
      ctx.fillStyle = '#e9d27a';
      if (sg.axis === 'x') ctx.fillRect(x1, z1 - 0.4, x2 - x1, 0.8); else ctx.fillRect(x1 - 0.4, z1, 0.8, z2 - z1);
    } else if (sg.type === 'oneway') { // Pfeil in Fahrtrichtung
      ctx.fillStyle = '#d8dde3';
      const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2, a = 4, d = sg.dir;
      ctx.beginPath();
      if (sg.axis === 'x') { ctx.moveTo(mx + d * a, mz); ctx.lineTo(mx - d * a, mz - a * 0.8); ctx.lineTo(mx - d * a, mz + a * 0.8); }
      else { ctx.moveTo(mx, mz + d * a); ctx.lineTo(mx - a * 0.8, mz - d * a); ctx.lineTo(mx + a * 0.8, mz - d * a); }
      ctx.fill();
    }
  }
}

/** Navi-Weg als breite Linie mit dunklem Rand (Koordinaten im aktuellen Zeichensystem, `w` = Breite darin). */
export const NAV_COLOR = '#4aa8ff';
export function drawNavRoute(ctx: CanvasRenderingContext2D, path: readonly { x: number; z: number }[], w: number) {
  ctx.save();
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.beginPath();
  path.forEach((p, i) => (i ? ctx.lineTo(p.x, p.z) : ctx.moveTo(p.x, p.z)));
  ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = w * 1.6; ctx.stroke();
  ctx.strokeStyle = NAV_COLOR; ctx.lineWidth = w; ctx.stroke();
  ctx.restore();
}

/** Vollsperrungen als rot-weiß gestrichelte Linie (Weltkoordinaten, `w` = Breite). */
export function drawClosures(ctx: CanvasRenderingContext2D, w: number) {
  if (!roadClosure.lines.length) return;
  ctx.save();
  ctx.beginPath();
  for (const l of roadClosure.lines) { ctx.moveTo(l.x0, l.z0); ctx.lineTo(l.x1, l.z1); }
  ctx.strokeStyle = '#f4f0e4'; ctx.lineWidth = w; ctx.stroke();
  ctx.strokeStyle = '#e0352b'; ctx.setLineDash([w * 1.4, w * 1.4]); ctx.stroke();
  ctx.restore();
}

/** Runde Minikarte unten links; zeichnet Straßenraster, Läden, Fahrzeuge, Ziele. */
export class Minimap {
  readonly canvas = document.createElement('canvas');
  private ctx: CanvasRenderingContext2D;

  /** `range`: sichtbare Weltmeter vom Zentrum bis zum Rand. */
  constructor(private size = 250, private range = 170) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.className = 'minimap';
    this.canvas.width = this.canvas.height = Math.round(size * dpr);
    Object.assign(this.canvas.style, {
      position: 'fixed', left: '14px', bottom: '46px', width: `min(${size}px, 40vh)`, height: `min(${size}px, 40vh)`, // in niedrigen Fenstern kleiner
      borderRadius: '50%', border: '3px solid #ffffff55', boxShadow: '0 0 0 1px #0008, 0 2px 10px #000a', // heller Rand wie der Tacho
      pointerEvents: 'none', background: '#1d261d',
    });
    this.ctx = this.canvas.getContext('2d')!;
    this.ctx.scale(dpr, dpr);
    document.body.appendChild(this.canvas);
  }

  set visible(v: boolean) { this.canvas.style.display = v ? 'block' : 'none'; }

  draw(f: MapFrame) {
    const { ctx, size, range } = this;
    const c = size / 2, k = c / range;
    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.beginPath(); ctx.arc(c, c, c, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = '#26352a'; ctx.fillRect(0, 0, size, size);

    // Welt-Transform: Spieler im Zentrum, Blickrichtung nach oben
    ctx.translate(c, c); ctx.rotate(f.yaw); ctx.scale(k, k); ctx.translate(-f.px, -f.pz);
    const ext = range * 1.5;
    drawTerrainTiles(ctx, f.px - ext, f.px + ext, f.pz - ext, f.pz + ext, 16);
    if ((Math.abs(f.px - (AIRPORT.x0 + BASE.x1) / 2) < 900 + ext && Math.abs(f.pz - (AIRPORT.z0 + BASE.z1) / 2) < 500 + ext) || (Math.abs(f.px - (FIELD.x0 + FIELD.x1) / 2) < 200 + ext && Math.abs(f.pz - (FIELD.z0 + FIELD.z1) / 2) < 200 + ext)) drawSites(ctx);
    bonnTown.map?.draw(ctx, f.px - ext, f.px + ext, f.pz - ext, f.pz + ext, k, range);
    drawRoads(ctx, roadSegments(f.px - ext, f.px + ext, f.pz - ext, f.pz + ext), 0, true);
    drawRiver(ctx);
    drawRail(ctx, k, 2.5);
    drawTram(ctx, k, 1.8);
    drawRing(ctx, k, 1.8);
    drawClosures(ctx, 5 / k);
    if (f.route) drawNavRoute(ctx, f.route, 3.5 / k);

    if (f.zone) { // Suchzone: blinkender Kreis um die letzte bekannte Position
      const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 260);
      ctx.fillStyle = `rgba(255,60,60,${0.12 + 0.08 * pulse})`; ctx.strokeStyle = `rgba(255,90,90,${0.55 + 0.3 * pulse})`; ctx.lineWidth = 1.6 / k;
      ctx.beginPath(); ctx.arc(f.zone.x, f.zone.z, f.zone.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    const dot = (d: MapDot, rr: number) => {
      if (d.ring) { ctx.strokeStyle = d.ring; ctx.lineWidth = 1.6 / k; ctx.beginPath(); ctx.arc(d.x, d.z, ((d.r ?? rr) + 3.2) / k, 0, Math.PI * 2); ctx.stroke(); }
      if (d.icon === 'home') { houseIcon(ctx, d.x, d.z, (d.r ?? rr) / k, d.color, '#000', 1.2 / k); return; }
      if (d.glyph) { ctx.save(); ctx.translate(d.x, d.z); ctx.rotate(-f.yaw); ctx.scale(1 / k, 1 / k); drawGlyph(ctx, 0, 0, (d.r ?? 5) < 5 ? 5.2 : 6.5, d.glyph, d.color); ctx.restore(); return; }
      ctx.fillStyle = d.color; ctx.beginPath(); ctx.arc(d.x, d.z, (d.r ?? rr) / k, 0, Math.PI * 2); ctx.fill();
    };
    for (const d of f.dots) if (Math.hypot(d.x - f.px, d.z - f.pz) < range * 1.05) dot(d, 2.6);
    ctx.restore();

    // Namen der Hauptstraßen (Bildschirmraum, drehen nicht mit): am Punkt der Straße, der dem Spieler am nächsten liegt
    {
      ctx.save();
      ctx.font = '600 9px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.fillStyle = '#d6dde4';
      const co = Math.cos(f.yaw), si = Math.sin(f.yaw);
      const placed: { x: number; y: number; w: number; h: number }[] = []; // an Kreuzungen nicht übereinander schreiben
      const put = (nm: string, wx: number, wz: number, bonn = false) => {
        if (!bonn && !isCityChunk(Math.floor(wx / CHUNK_SIZE), Math.floor(wz / CHUNK_SIZE))) return; // Stadtnamen nur in der Stadt (Umland: Landstraßen ohne Namen)
        const dx = wx - f.px, dz = wz - f.pz;
        const sx = c + k * (dx * co - dz * si), sy = c + k * (dx * si + dz * co);
        if (Math.hypot(sx - c, sy - c) < c * 0.78 && placeLabel(placed, sx, sy - 8, ctx.measureText(nm).width + 6, 12)) { ctx.strokeText(nm, sx, sy - 8); ctx.fillText(nm, sx, sy - 8); }
      };
      if (bonnTown.map && inBonn(f.px, f.pz)) { const r = range * 0.75, said = new Set<string>(); for (const l of bonnTown.map.labels(f.px - r, f.px + r, f.pz - r, f.pz + r, 5)) { if (said.has(l.name) || placed.length > 6) continue; said.add(l.name); put(l.name, l.x, l.z, true); } }
      else for (const x of roadLines(f.px - range, f.px + range)) { const i = Math.round((x - ROAD_CENTER) / CELL); if (i % 3 === 0) put(streetName('z', i), x, f.pz + range * 0.35); }
      for (const z of roadLines(f.pz - range, f.pz + range)) { const j = Math.round((z - ROAD_CENTER) / CELL); if (j % 3 === 0) put(streetName('x', j), f.px - range * 0.3, z); }
      ctx.restore();
    }

    // Ziele: bei Überschreitung der Reichweite am Rand anklemmen (im Bildschirmraum)
    ctx.save();
    const cos = Math.cos(f.yaw), sin = Math.sin(f.yaw);
    for (const t of f.targets) {
      const dx = (t.x - f.px) * k, dz = (t.z - f.pz) * k;
      let sx = dx * cos - dz * sin, sy = dx * sin + dz * cos;
      const len = Math.hypot(sx, sy), lim = c - 9;
      const edge = len > lim;
      if (edge) { sx *= lim / len; sy *= lim / len; }
      ctx.fillStyle = t.color; ctx.strokeStyle = '#000'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(c + sx, c + sy, edge ? 5 : 6.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    // Spielerpfeil (zeigt immer nach oben)
    ctx.translate(c, c);
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(6, 7); ctx.lineTo(0, 3.5); ctx.lineTo(-6, 7); ctx.closePath(); ctx.fill(); ctx.stroke();
    // Norden-Markierung
    ctx.restore();
    ctx.save();
    ctx.fillStyle = '#fff'; ctx.font = '700 11px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    // Himmelsrichtungen (Norden = Weltrichtung -z) durch dieselbe Rotation in den Bildschirmraum; N hervorgehoben
    for (const [label, a] of COMPASS) {
      const sa = Math.sin(a), ca = Math.cos(a), dx = sin * ca + cos * sa, dy = -(cos * ca - sin * sa);
      ctx.fillStyle = label === 'N' ? '#ff6b5a' : '#fff';
      ctx.font = label === 'N' ? '700 12px sans-serif' : '700 10px sans-serif';
      ctx.fillText(label, c + dx * (c - 8), c + dy * (c - 8));
    }
    ctx.restore();
  }
}
