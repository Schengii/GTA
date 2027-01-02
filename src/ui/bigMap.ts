import type { LegendEntry } from './mapLegend';
export { LEGENDE } from './mapLegend';
import { pathLength } from './navRoute';
/** Große Karte (Taste M), nachgeladen; gemeinsame Zeichenroutinen stehen in `minimap.ts`. */
import { labelSpot, type LabelBox } from './labelSpot';
import { esc } from './html';
import { drawGlyph } from './mapSymbols';
import { CELL, ROAD } from '../world/city';
import { ROAD_CENTER } from '../traffic/trafficAI';
import { REGION, streetName } from '../world/names';
import { HW_Z, SEA_LEVEL, isCityChunk, terrainHeight } from '../world/terrain';
import { CHUNK_SIZE } from '../world/dims';
import { bonnDist, bonnTown, inBonn } from '../bonn/region';
import { WILD_LABELS, districtLabels, drawRail, drawRiver, drawRing, drawClosures, drawRoads, drawSites, drawTerrainTiles, drawTram, houseIcon, placeLabel, roadLines, roadSegments, type MapDot, drawNavRoute } from './minimap';

/** Mindestabstand (Pixel) zwischen zwei Beschriftungen derselben Straße auf der großen Karte. */
const LABEL_GAP = 330;
const MAP_FILTERS = ['food', 'gun', 'garage', 'kiosk', 'dealer', 'jewelry', 'barber', 'bank', 'market', 'hotel', 'realtor', 'police', 'civic', 'home', 'house', 'office', 'kinder', 'parking', 'bus', 'tram', 'rail', 'scrap', 'owned', 'stunt'];

export interface BigMapFrame {
  px: number; pz: number;
  /** Blickrichtung der Spielfigur (Heading wie bei Fahrzeugen: Vorwärts = (sin, cos)). */
  heading: number;
  dots: MapDot[];
  targets: MapDot[];
  /** Navi-Weg zur gesetzten Markierung (Weltkoordinaten, Anfang bei der Figur). */
  route?: readonly { x: number; z: number }[] | null;
}

/** Kartenpixel -> Weltposition (Umkehrung von toMap). */
export function fromMap(mx: number, my: number, px: number, pz: number, size: number, range: number) {
  const k = size / 2 / range;
  return { x: px + (mx - size / 2) / k, z: pz + (my - size / 2) / k };
}

export const BIGMAP_RANGE = { min: 250, max: 12000, start: 700 };

/** Halbe Kantenlänge der Karte (Meter) nach einem Zoomschritt; begrenzt auf den erlaubten Bereich. */
export function zoomRange(range: number, dir: 1 | -1): number {
  return Math.max(BIGMAP_RANGE.min, Math.min(BIGMAP_RANGE.max, Math.round(range * (dir > 0 ? 1.25 : 0.8))));
}

/** Weltposition -> Kartenpixel (Norden oben, Spieler in der Mitte). */
/**
 * Dünnt Kartensymbole aus: Von gleichartigen Symbolen (gleiches Zeichen) bleibt innerhalb von `minDist` Pixeln nur eines, größere gewinnen.
 * Liefert die Indizes der zu zeichnenden Einträge (Reihenfolge wie in der Eingabe).
 */
export function thinGlyphs(items: { x: number; y: number; glyph: string; size: number }[], minDist: number): Set<number> {
  const order = items.map((_, i) => i).sort((a, b) => items[b].size - items[a].size || a - b);
  const kept: number[] = [];
  for (const i of order) {
    const it = items[i];
    if (!kept.some((k) => items[k].glyph === it.glyph && Math.hypot(items[k].x - it.x, items[k].y - it.y) < minDist)) kept.push(i);
  }
  return new Set(kept);
}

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
  /** Ausgeblendete Punktarten (Legende anklicken). */
  readonly hidden = new Set<string>();
  /** Klick auf die Karte: Weltposition (für die Markierung). */
  onPick: ((x: number, z: number) => void) | null = null;
  private last = { px: 0, pz: 0 };
  private leg!: HTMLElement;

  constructor(legend: readonly LegendEntry[]) {
    this.root.id = 'bigmap';
    this.root.setAttribute('role', 'dialog'); this.root.setAttribute('aria-modal', 'true'); this.root.setAttribute('aria-label', 'Große Karte');
    this.root.style.display = 'none';
    const title = document.createElement('div');
    title.className = 'bm-title';
    title.textContent = 'Karte';
    const leg = document.createElement('div');
    leg.className = 'bm-legend';
    const presets = document.createElement('div');
    presets.className = 'bm-presets';
    presets.setAttribute('aria-label', 'Kartenfilter');
    for (const [label, hidden] of [['Ziele', MAP_FILTERS], ['Verkehr', MAP_FILTERS.filter((k) => !['bus', 'tram', 'rail', 'parking', 'owned'].includes(k))], ['Alles', []]] as const) {
      const button = document.createElement('button');
      button.type = 'button'; button.textContent = label;
      button.style.cssText = 'background:#26303b;color:#fff;border:1px solid #718092;border-radius:6px;padding:6px 12px;font:700 12px sans-serif;cursor:pointer';
      button.addEventListener('click', () => { this.hidden.clear(); hidden.forEach((key) => this.hidden.add(key)); this.syncFilters(); });
      presets.appendChild(button);
    }
    leg.innerHTML = legend.map((l) => 'heading' in l ? `<span class="bm-head">${esc(l.heading)}</span>` : `<span${l.key ? ` data-key="${esc(l.key)}" class="bm-f"` : ''} data-nur="${esc(l.stadt ? 'stadt' : l.bonn ? 'bonn' : '')}"><i style="background:${esc(l.color)}">${esc(l.glyph ?? '')}</i>${esc(l.label)}</span>`).join('') + '<span class="bm-keys">Mausrad: Zoom · Klick: Markierung setzen oder entfernen · Legende anklicken: ein- und ausblenden · M oder Esc: schließen</span>';
    leg.addEventListener('click', (e) => { const el = (e.target as HTMLElement).closest<HTMLElement>('[data-key]'); if (!el) return; const k = el.dataset.key!; if (this.hidden.has(k)) this.hidden.delete(k); else this.hidden.add(k); for (const s of leg.querySelectorAll<HTMLElement>(`[data-key="${k}"]`)) s.classList.toggle('off', this.hidden.has(k)); });
    this.canvas.addEventListener('click', (e) => { const r = this.canvas.getBoundingClientRect(); const w = fromMap((e.clientX - r.left) * (this.size / r.width), (e.clientY - r.top) * (this.size / r.height), this.last.px, this.last.pz, this.size, this.range); this.onPick?.(w.x, w.z); });
    const main = document.createElement('div');
    main.className = 'bm-main';
    main.append(title, this.canvas);
    this.root.append(main, presets, leg);
    this.leg = leg;
    document.body.appendChild(this.root);
    this.ctx = this.canvas.getContext('2d')!;
    this.root.addEventListener('wheel', (e) => { e.preventDefault(); this.range = zoomRange(this.range, e.deltaY < 0 ? -1 : 1); });
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  get visible() { return this.root.style.display !== 'none'; }
  /** `bonn`: Einträge ausblenden, die es nur in der anderen Stadt gibt. */
  open(bonn = false) { for (const el of this.leg.querySelectorAll<HTMLElement>('[data-nur]')) el.style.display = el.dataset.nur === (bonn ? 'stadt' : 'bonn') ? 'none' : ''; document.body.classList.add('in-map'); this.root.style.display = 'flex'; this.resize(); }
  close() { document.body.classList.remove('in-map'); this.root.style.display = 'none'; }

  private syncFilters() {
    for (const el of this.leg.querySelectorAll<HTMLElement>('[data-key]')) el.classList.toggle('off', this.hidden.has(el.dataset.key!));
  }

  private resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    // Querformat: Legende als Spalte neben der Karte (passt auch bei 1280×720), sonst darunter mit eigener Bildlaufleiste
    const side = innerWidth / innerHeight >= 1.45 && innerWidth >= 1000;
    this.root.classList.toggle('bm-side', side);
    this.size = Math.max(320, Math.floor(side ? Math.min(innerWidth - 560, innerHeight * 0.86) : Math.min(innerWidth * 0.92, innerHeight * 0.68)));
    if (this.leg) this.leg.style.maxHeight = side ? `${Math.floor(innerHeight * 0.9)}px` : `${Math.max(80, innerHeight - this.size - 70)}px`;
    this.canvas.width = this.canvas.height = Math.round(this.size * dpr);
    this.canvas.style.width = this.canvas.style.height = `${this.size}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  draw(f: BigMapFrame) {
    const { ctx, size, range } = this;
    const k = size / 2 / range, c = size / 2;
    this.last = { px: f.px, pz: f.pz };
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
    drawTerrainTiles(ctx, f.px - range, f.px + range, f.pz - range, f.pz + range, range > 5200 ? 384 : range > 2400 ? 192 : range > 1100 ? 96 : range > 450 ? 48 : range > 200 ? 24 : 12);
    const bonn = bonnTown.map; bonn?.draw(ctx, f.px - range, f.px + range, f.pz - range, f.pz + range, k, range);
    drawSites(ctx);
    drawRoads(ctx, roadSegments(f.px - range - ROAD, f.px + range + ROAD, f.pz - range - ROAD, f.pz + range + ROAD), 2.5 / k, ROAD * k > 6);
    drawRiver(ctx);
    drawClosures(ctx, Math.max(6, 4 / k));
    if (!this.hidden.has('rail')) { drawRail(ctx, k, 4); drawRing(ctx, k, 3); }
    if (!this.hidden.has('tram')) drawTram(ctx, k, 3);
    ctx.restore();
    // Bezirksnamen groß und halbdurchsichtig in der Mitte der Bezirksfelder (herausgezoomt, unter den Straßennamen)
    const placed: { x: number; y: number; w: number; h: number }[] = []; // Bezirks- und Gebietsnamen teilen sich den Platz
    if (range >= 300 && range <= 2600) {
      const fs = Math.round(Math.min(30, Math.max(13, REGION * CELL * k * 0.09)));
      ctx.font = `800 ${fs}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.fillStyle = 'rgba(255,255,255,0.32)';
      const list = districtLabels(f.px - range, f.px + range, f.pz - range, f.pz + range)
        .sort((a, b) => (a.name === 'Zentrum' ? -1 : 0) - (b.name === 'Zentrum' ? -1 : 0) || Math.hypot(a.x - f.px, a.z - f.pz) - Math.hypot(b.x - f.px, b.z - f.pz));
      for (const d of list) { // nahe dem Blickpunkt zuerst; was sich überdecken würde, entfällt
        const p = toMap(d.x, d.z, f.px, f.pz, size, range), nm = d.name.toUpperCase(), w = ctx.measureText(nm).width + 24;
        if (!placeLabel(placed, p.x, p.y, w, fs * 2.2)) continue;
        ctx.strokeText(nm, p.x, p.y); ctx.fillText(nm, p.x, p.y);
      }
      ctx.textAlign = 'left';
    }
    if (range >= 900) { // Gebiete des Umlands
      const fs = Math.round(Math.min(34, Math.max(16, 2600 / range * 9)));
      ctx.font = `800 ${fs}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.fillStyle = 'rgba(255,255,255,0.38)';
      for (const l of WILD_LABELS) {
        const p = toMap(l.x, l.z, f.px, f.pz, size, range), nm = l.name.toUpperCase();
        if (p.x < 40 || p.y < 20 || p.x > size - 40 || p.y > size - 20 || !placeLabel(placed, p.x, p.y, ctx.measureText(nm).width + 24, fs * 2.2)) continue;
        ctx.strokeText(nm, p.x, p.y); ctx.fillText(nm, p.x, p.y);
      }
      ctx.textAlign = 'left';
    }
    if (bonn) { // Ortsteile, Sehenswürdigkeiten und Plätze von Bonn
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const write = (nm: string, x: number, z: number, font: string, fill: string, lw: number, gap: number) => { const p = toMap(x, z, f.px, f.pz, size, range); if (p.x < 10 || p.y < 10 || p.x > size - 10 || p.y > size - 10) return; ctx.font = font; if (!placeLabel(placed, p.x, p.y, ctx.measureText(nm).width + 10, gap)) return; ctx.lineWidth = lw; ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.fillStyle = fill; ctx.strokeText(nm, p.x, p.y); ctx.fillText(nm, p.x, p.y); };
      if (range > 2600) write('BONN', -9700, -100, '800 26px sans-serif', 'rgba(255,255,255,0.75)', 4, 40);
      else for (const q of bonn.places(range)) { if (q.big) write(q.name.toUpperCase(), q.x, q.z, `800 ${range > 1400 ? 13 : 18}px sans-serif`, 'rgba(255,255,255,0.42)', 3, 24); else write(q.name, q.x, q.z, '700 11.5px sans-serif', '#ffe3a8', 3, 15); }
      if (range <= 1100) { // Straßennamen entlang der Straße, je Name höchstens alle `LABEL_GAP` Pixel
        const said = new Map<string, { x: number; y: number }[]>(); ctx.font = '600 11px sans-serif'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.fillStyle = '#e4e9ee';
        for (const l of bonn.labels(f.px - range, f.px + range, f.pz - range, f.pz + range, range < 450 ? 6 : range < 800 ? 4 : 3)) {
          const w = ctx.measureText(l.name).width + 6; if (l.len * k < w * 0.8) continue; const p = toMap(l.x, l.z, f.px, f.pz, size, range), old = said.get(l.name) ?? [];
          if (old.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < LABEL_GAP)) continue; const c0 = Math.abs(Math.cos(l.rot)), s0 = Math.abs(Math.sin(l.rot)); if (!placeLabel(placed, p.x, p.y, w * c0 + 12 * s0, w * s0 + 12 * c0)) continue;
          old.push(p); said.set(l.name, old); ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(l.rot); ctx.strokeText(l.name, 0, 0); ctx.fillText(l.name, 0, 0); ctx.restore();
        }
      }
      ctx.textAlign = 'left';
    }
    // Symbole vorab bestimmen: Straßennamen weichen ihnen aus, statt sie zu überdecken
    const shown = f.dots.filter((d) => !(d.kind && this.hidden.has(d.kind)) && !(d.glyph && (d.r ?? 5) < 5 && range > 520)); // weit herausgezoomt: nur die großen Symbole (Wachen, Krankenhaus, Parkhaus), Läden erst ab näherem Zoom
    const gl = shown.map((d) => ({ ...toMap(d.x, d.z, f.px, f.pz, size, range), glyph: d.glyph ?? '', size: d.r ?? 5 }));
    const keep = thinGlyphs(gl.map((g, i) => (shown[i].glyph ? g : { ...g, x: -1e9 - i, y: -1e9 })), 16); // Cluster: gleiche Symbole dicht beieinander nur einmal
    const iconBoxes = gl.flatMap((g, i) => ((shown[i].glyph ? keep.has(i) : shown[i].icon === 'home') ? [{ x: g.x, y: g.y, r: 10 }] : []));
    for (const t of f.targets) { const p = toMap(t.x, t.z, f.px, f.pz, size, range); iconBoxes.push({ x: p.x, y: p.y, r: 10 }); }
    const freeOfIcons = (x: number, y: number, hw: number, hh: number) => !iconBoxes.some((b) => Math.abs(b.x - x) < hw + b.r && Math.abs(b.y - y) < hh + b.r);
    // Straßennamen entlang der Straßen (Hauptstraßen immer, Nebenstraßen ab näherem Zoom), höchstens alle `LABEL_GAP`
    // Pixel wiederholt und je Straße versetzt, damit die Namen nicht in Spalten über jedem Block stehen
    if (ROAD * k > 5) {
      ctx.font = '600 11px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.fillStyle = '#e4e9ee';
      const showSide = range < 420, every = Math.max(1, Math.round(LABEL_GAP / (CELL * k)));
      const pick = (road: number, cross: number) => (((Math.round((cross - ROAD_CENTER) / CELL) + road * 2) % every) + every) % every === 0; // fest je Block, springt nicht beim Verschieben
      const city = (wx: number, wz: number) => isCityChunk(Math.floor(wx / CHUNK_SIZE), Math.floor(wz / CHUNK_SIZE)); // Stadtnamen nur in der Stadt, wie auf der Minikarte
      const label = (nm: string, x: number, y: number, rot: number) => { const w = ctx.measureText(nm).width / 2 + 2; if (!(rot === 0 ? freeOfIcons(x, y, w, 6) : freeOfIcons(x, y, 6, w))) return; ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.strokeText(nm, 0, 0); ctx.fillText(nm, 0, 0); ctx.restore(); };
      for (const z of zs) {
        const j = Math.round((z - ROAD_CENTER) / CELL), main = j % 3 === 0;
        if (!main && !showSide) continue;
        const y = c + (z - f.pz) * k - Math.max(7, ROAD * k * 0.5 + 6) * (main ? 1 : 0.8) * (main ? 1 : 0);
        const nm = streetName('x', j);
        if (y < 10 || y > size - 10) continue;
        for (let n = 0; n < xs.length; n++) { if (!pick(j, xs[n]) || !city(xs[n] + CELL / 2, z)) continue; const x = c + (xs[n] - f.px) * k + CELL * k / 2; if (x > 40 && x < size - 40) label(nm, x, y - (main ? 7 : 5), 0); }
      }
      for (const x of xs) {
        const i = Math.round((x - ROAD_CENTER) / CELL), main = i % 3 === 0;
        if (!main && !showSide) continue;
        const px = c + (x - f.px) * k, nm = streetName('z', i);
        if (px < 10 || px > size - 10) continue;
        for (let n = 0; n < zs.length; n++) { if (!pick(i + 1, zs[n]) || !city(x, zs[n] + CELL / 2)) continue; const y = c + (zs[n] - f.pz) * k + CELL * k / 2; if (y > 40 && y < size - 40) label(nm, px - (main ? 7 : 5), y, -Math.PI / 2); }
      }
      const hy = c + (HW_Z - f.pz) * k; // Autobahn im Umland
      if (hy > 10 && hy < size - 10) for (const x of xs) {
        if (!pick(0, x) || city(x + CELL / 2, HW_Z) || inBonn(x + CELL / 2, HW_Z) || terrainHeight(x + CELL / 2, HW_Z) < SEA_LEVEL) continue;
        const lx = c + (x - f.px) * k + CELL * k / 2;
        if (lx > 40 && lx < size - 40) label('Autobahn A1', lx, hy - 9, 0);
      }
      ctx.textAlign = 'left';
    }
    // Läden und Fahrzeuge
    for (let di = 0; di < shown.length; di++) {
      const d = shown[di];
      if (d.glyph && !keep.has(di)) continue;
      const p = gl[di];
      if (p.x < -6 || p.y < -6 || p.x > size + 6 || p.y > size + 6) continue;
      if (d.icon === 'home') houseIcon(ctx, p.x, p.y, 9, d.color, '#000', 1.8);
      else if (d.glyph) drawGlyph(ctx, p.x, p.y, (d.r ?? 5) < 5 ? 7.5 : 10, d.glyph, d.color); // Läden kleiner als Wachen und Krankenhaus
      else { ctx.fillStyle = d.color; ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(3, (d.r ?? 3) * 1.2), 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
      if (d.ring && !d.glyph) { ctx.strokeStyle = d.ring; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(3, (d.r ?? 3) * 1.2) + 4, 0, Math.PI * 2); ctx.stroke(); }
    }
    // Navi-Weg zur Markierung mit Länge in der Mitte
    if (f.route) {
      const pts = f.route.map((p) => { const m = toMap(p.x, p.z, f.px, f.pz, size, range); return { x: m.x, z: m.y }; });
      drawNavRoute(ctx, pts, 4);
      const d = pathLength(f.route), txt = d >= 1000 ? `${(d / 1000).toFixed(1).replace('.', ',')} km` : `${Math.round(d)} m`;
      const mid = pts[Math.floor(pts.length / 2)], prev = pts[Math.floor(pts.length / 2) - 1] ?? mid;
      const mx = (mid.x + prev.x) / 2, my = (mid.z + prev.z) / 2;
      ctx.save();
      ctx.font = '700 12px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 3; ctx.strokeStyle = '#000'; ctx.fillStyle = '#fff';
      ctx.strokeText(txt, mx, my - 10); ctx.fillText(txt, mx, my - 10);
      ctx.restore();
    }
    // Ziele: am Rand angeklemmt, mit Beschriftung
    ctx.font = '600 12px sans-serif'; ctx.textBaseline = 'middle';
    const placedLabels: LabelBox[] = [];
    for (const t of f.targets) {
      const p = toMap(t.x, t.z, f.px, f.pz, size, range);
      const edge = p.x < 12 || p.y < 12 || p.x > size - 12 || p.y > size - 12;
      const x = Math.max(12, Math.min(size - 12, p.x)), y = Math.max(12, Math.min(size - 12, p.y));
      ctx.fillStyle = t.color; ctx.strokeStyle = '#000'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(x, y, edge ? 6 : 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      if (t.label && !edge) { // rechts, links, unter oder über dem Punkt: nicht abgeschnitten, nicht über anderen Beschriftungen
        const at = labelSpot(x, y, ctx.measureText(t.label).width, size, placedLabels);
        ctx.textAlign = 'left'; ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 3; ctx.strokeText(t.label, at.x, at.y); ctx.fillText(t.label, at.x, at.y);
      }
    }
    // Spieler
    ctx.save();
    ctx.translate(c, c); ctx.rotate(Math.PI - f.heading);
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(8, 9); ctx.lineTo(0, 5); ctx.lineTo(-8, 9); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
    // Norden und Maßstab
    ctx.font = '700 14px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = 3;
    for (const [label, x, y] of [['N', c, 14], ['O', size - 14, c], ['S', c, size - 12], ['W', 14, c]] as const) {
      ctx.fillStyle = label === 'N' ? '#ff6b5a' : '#fff';
      ctx.strokeText(label, x, y); ctx.fillText(label, x, y);
    }
    ctx.textBaseline = 'alphabetic'; ctx.fillStyle = '#fff';
    const meters = [100, 200, 500, 1000, 2000].find((m) => m * k >= 50) ?? 2000, bar = meters * k; // Maßstab: runde Länge, mindestens 50 px
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff'; ctx.fillRect(12, size - 16, bar, 3);
    ctx.font = '600 12px sans-serif'; ctx.fillText(meters >= 1000 ? `${meters / 1000} km` : `${meters} m`, 12, size - 24);
    if (bonn && bonnDist(f.px, f.pz) < range) { // Herkunft der Kartendaten (Lizenz ODbL)
      ctx.textAlign = 'right'; ctx.font = '500 11px sans-serif'; ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fillText('© OpenStreetMap-Mitwirkende · Geobasis NRW', size - 12, size - 12); ctx.textAlign = 'left';
    }
  }
}
