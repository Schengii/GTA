import { CELL, ROAD } from '../world/city';
import { ROAD_CENTER } from '../traffic/trafficAI';
import { streetName } from '../world/names';
import { SEA_LEVEL, isCityChunk, mapColorAt, roadDistance, terrainHeight } from '../world/terrain';
import { CHUNK_SIZE } from '../world/dims';
import { segment, ROAD_WIDTH, type SegType } from '../world/network';

export interface MapDot { x: number; z: number; color: string; r?: number; label?: string }
export interface MapFrame {
  px: number; pz: number;
  /** Kamera-Gierwinkel (Karte dreht sich so, dass "oben" die Blickrichtung ist). */
  yaw: number;
  dots: MapDot[];
  /** Ziele (Story, Mission), am Rand angeklemmt, wenn außerhalb der Reichweite. */
  targets: MapDot[];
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
    if (isCityChunk(Math.floor(x / CHUNK_SIZE), Math.floor(z / CHUNK_SIZE))) continue;
    const key = `${cell}:${i},${j}`;
    let c = tileCache.get(key);
    if (c === undefined) {
      const road = roadDistance(x, z) < cell * 0.5 && terrainHeight(x, z) > SEA_LEVEL;
      c = road ? '#6b6e73' : mapColorAt(x, z);
      tileCache.set(key, c);
    }
    ctx.fillStyle = c;
    ctx.fillRect(i * cell, j * cell, cell + 0.6, cell + 0.6);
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

/** Runde Minikarte unten links; zeichnet Straßenraster, Läden, Fahrzeuge, Ziele. */
export class Minimap {
  readonly canvas = document.createElement('canvas');
  private ctx: CanvasRenderingContext2D;

  /** `range`: sichtbare Weltmeter vom Zentrum bis zum Rand. */
  constructor(private size = 170, private range = 150) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = this.canvas.height = Math.round(size * dpr);
    Object.assign(this.canvas.style, {
      position: 'fixed', left: '16px', bottom: '52px', width: `${size}px`, height: `${size}px`,
      borderRadius: '50%', border: '3px solid #ffffffcc', boxShadow: '0 2px 10px #000a',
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
    drawRoads(ctx, roadSegments(f.px - ext, f.px + ext, f.pz - ext, f.pz + ext), 0, true);

    const dot = (d: MapDot, rr: number) => { ctx.fillStyle = d.color; ctx.beginPath(); ctx.arc(d.x, d.z, (d.r ?? rr) / k, 0, Math.PI * 2); ctx.fill(); };
    for (const d of f.dots) if (Math.hypot(d.x - f.px, d.z - f.pz) < range * 1.05) dot(d, 2.6);
    ctx.restore();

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
    // Norden (Weltrichtung -z) durch dieselbe Rotation in den Bildschirmraum
    const nxs = c + sin * (c - 8), nys = c - cos * (c - 8);
    ctx.fillText('N', nxs, nys);
    ctx.restore();
  }
}


export interface BigMapFrame {
  px: number; pz: number;
  /** Blickrichtung der Spielfigur (Heading wie bei Fahrzeugen: Vorwärts = (sin, cos)). */
  heading: number;
  dots: MapDot[];
  targets: MapDot[];
}

export const BIGMAP_RANGE = { min: 250, max: 1800, start: 700 };

/** Halbe Kantenlänge der Karte (Meter) nach einem Zoomschritt; begrenzt auf den erlaubten Bereich. */
export function zoomRange(range: number, dir: 1 | -1): number {
  return Math.max(BIGMAP_RANGE.min, Math.min(BIGMAP_RANGE.max, Math.round(range * (dir > 0 ? 1.25 : 0.8))));
}

/** Weltposition -> Kartenpixel (Norden oben, Spieler in der Mitte). */
export function toMap(x: number, z: number, px: number, pz: number, size: number, range: number) {
  const k = size / 2 / range;
  return { x: size / 2 + (x - px) * k, y: size / 2 + (z - pz) * k };
}

/** Große Kartenansicht (Taste M): Vollbild-Overlay, Norden oben, zoombar, mit Legende. */
export class BigMap {
  readonly root = document.createElement('div');
  private canvas = document.createElement('canvas');
  private ctx: CanvasRenderingContext2D;
  range = BIGMAP_RANGE.start;
  private size = 600;

  constructor(legend: { color: string; label: string }[]) {
    this.root.id = 'bigmap';
    this.root.style.display = 'none';
    const title = document.createElement('div');
    title.className = 'bm-title';
    title.textContent = 'Karte';
    const leg = document.createElement('div');
    leg.className = 'bm-legend';
    leg.innerHTML = legend.map((l) => `<span><i style="background:${l.color}"></i>${l.label}</span>`).join('') + '<span class="bm-keys">Mausrad: Zoom · M oder Esc: schließen</span>';
    this.root.append(title, this.canvas, leg);
    document.body.appendChild(this.root);
    this.ctx = this.canvas.getContext('2d')!;
    this.root.addEventListener('wheel', (e) => { e.preventDefault(); this.range = zoomRange(this.range, e.deltaY < 0 ? -1 : 1); });
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  get visible() { return this.root.style.display !== 'none'; }
  open() { this.root.style.display = 'flex'; this.resize(); }
  close() { this.root.style.display = 'none'; }

  private resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.size = Math.max(320, Math.floor(Math.min(innerWidth * 0.92, innerHeight * 0.8)));
    this.canvas.width = this.canvas.height = Math.round(this.size * dpr);
    this.canvas.style.width = this.canvas.style.height = `${this.size}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  draw(f: BigMapFrame) {
    const { ctx, size, range } = this;
    const k = size / 2 / range, c = size / 2;
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#26352a'; ctx.fillRect(0, 0, size, size);
    const xs = roadLines(f.px - range - ROAD, f.px + range + ROAD), zs = roadLines(f.pz - range - ROAD, f.pz + range + ROAD);
    // Häuserblöcke zwischen den Straßen
    ctx.fillStyle = '#35443a';
    for (let i = 0; i + 1 < xs.length; i++) {
      for (let j = 0; j + 1 < zs.length; j++) {
        const a = toMap(xs[i] + ROAD / 2, zs[j] + ROAD / 2, f.px, f.pz, size, range);
        ctx.fillRect(a.x, a.y, (CELL - ROAD) * k, (CELL - ROAD) * k);
      }
    }
    // Straßen nach Typ (Weltkoordinaten, Norden oben)
    ctx.save();
    ctx.translate(c, c); ctx.scale(k, k); ctx.translate(-f.px, -f.pz);
    drawTerrainTiles(ctx, f.px - range, f.px + range, f.pz - range, f.pz + range, range > 450 ? 48 : range > 200 ? 24 : 12);
    drawRoads(ctx, roadSegments(f.px - range - ROAD, f.px + range + ROAD, f.pz - range - ROAD, f.pz + range + ROAD), 2.5 / k, ROAD * k > 6);
    ctx.restore();
    // Straßennamen der Hauptstraßen am Kartenrand
    if (ROAD * k > 6) {
      ctx.font = '600 11px sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#c9d1d9'; ctx.strokeStyle = '#000'; ctx.lineWidth = 3;
      for (const z of zs) {
        const j = Math.round((z - ROAD_CENTER) / CELL);
        if (j % 3 !== 0) continue;
        const y = c + (z - f.pz) * k, nm = streetName('x', j);
        if (y > 14 && y < size - 14) { ctx.strokeText(nm, 8, y - 9); ctx.fillText(nm, 8, y - 9); }
      }
      for (const x of xs) {
        const i = Math.round((x - ROAD_CENTER) / CELL);
        if (i % 3 !== 0) continue;
        const px = c + (x - f.px) * k, nm = streetName('z', i);
        if (px > 14 && px < size - 14) { ctx.save(); ctx.translate(px - 9, size - 8); ctx.rotate(-Math.PI / 2); ctx.strokeText(nm, 0, 0); ctx.fillText(nm, 0, 0); ctx.restore(); }
      }
    }
    // Läden und Fahrzeuge
    for (const d of f.dots) {
      const p = toMap(d.x, d.z, f.px, f.pz, size, range);
      if (p.x < -6 || p.y < -6 || p.x > size + 6 || p.y > size + 6) continue;
      ctx.fillStyle = d.color; ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(3, (d.r ?? 3) * 1.2), 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    // Ziele: am Rand angeklemmt, mit Beschriftung
    ctx.font = '600 12px sans-serif'; ctx.textBaseline = 'middle';
    for (const t of f.targets) {
      const p = toMap(t.x, t.z, f.px, f.pz, size, range);
      const edge = p.x < 12 || p.y < 12 || p.x > size - 12 || p.y > size - 12;
      const x = Math.max(12, Math.min(size - 12, p.x)), y = Math.max(12, Math.min(size - 12, p.y));
      ctx.fillStyle = t.color; ctx.strokeStyle = '#000'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(x, y, edge ? 6 : 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      if (t.label && !edge) { ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 3; ctx.strokeText(t.label, x + 12, y); ctx.fillText(t.label, x + 12, y); }
    }
    // Spieler
    ctx.save();
    ctx.translate(c, c); ctx.rotate(Math.PI - f.heading);
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(8, 9); ctx.lineTo(0, 5); ctx.lineTo(-8, 9); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
    // Norden und Maßstab
    ctx.fillStyle = '#fff'; ctx.font = '700 14px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('N', c, 14);
    const bar = 100 * k;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff'; ctx.fillRect(12, size - 16, bar, 3);
    ctx.font = '600 12px sans-serif'; ctx.fillText('100 m', 12, size - 24);
  }
}
