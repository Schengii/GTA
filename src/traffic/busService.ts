import { CHUNK_SIZE } from '../world/city';
import { chunkBrief, chunkFeed, hasBrief, orderBrief } from '../world/chunkFeed';
import { HUB_CENTER, HUB_LOOPS } from '../world/hub';
import { ZOB_BUS_STOPS } from '../world/busStation';
import { isCityChunk } from '../world/terrain';
import { CELL } from '../world/dims';
import { busLoopDir, intersectionCenter, type BusLoop } from './trafficAI';
import { stopsOnLoop, destStop, liveEta, localLineNo, loopArc, loopDrivable, loopKey, loopPoint, makeLine, nominalEta, nominalState, stopEdge, stopIndex, type BusLine, type RawStop } from './busLines';

/**
 * Linienverkehr der Busse (Verwaltung): baut die Linien aus den Haltestellen der Straßenabschnitte, liefert die Abfahrten für
 * die Anzeigetafeln und sagt dem Verkehr, welche Busse nach Fahrplan gerade fehlen. Haltestellen kommen aus `generateChunk`
 * (deterministisch), nicht aus den geladenen Chunks: Die Tafeln stimmen so auch dann, wenn ein Abschnitt weit weg liegt.
 */

/** Das braucht der Service von einem fahrenden Linienbus. */
export interface LineRunner { run?: { key: string; b: number }; dwell: number; vehicle: { x: number; z: number } }

export interface BusRow { no: string; dest: string; eta: number; color: number; stop: string; live: boolean }

/** Umkreis, in dem Linienbusse nach Fahrplan erscheinen (m): nicht im Bild, aber nah genug zum Fahren. */
export const LINE_SPAWN_MIN = 75, LINE_SPAWN_MAX = 270;
/** Kleine Runden (Platz, Busbahnhof) liegen ganz in der Nähe: dort darf der Bus schon ab 45 m einfahren, sonst käme er nie. */
const LINE_SPAWN_NEAR = 45;
const HUB_REACH = 460;
const PATIENCE = 20;
/** Rechteckformen der Ersatzkurse (Breite x Höhe in Abschnitten). */
const RECTS: [number, number][] = [[2, 1], [1, 2], [3, 1], [1, 3], [3, 2], [2, 3], [4, 2], [2, 4]];
const LINE_COLORS = [0x2f6fb5, 0x3c8d4f, 0x8a4fb0];

export class BusService {
  readonly lines = new Map<string, BusLine>();
  private chunkCache = new Map<string, RawStop[]>();
  /** Kurse, die nicht befahrbar sind oder keine Haltestelle haben: werden nie gebaut. */
  private rejected = new Set<string>();

  private chunkStops(cx: number, cz: number): RawStop[] {
    const k = `${cx},${cz}`;
    let v = this.chunkCache.get(k);
    if (!v) { v = chunkBrief(cx, cz).busStops.map((s) => ({ x: s.x, z: s.z, dx: s.dx, dz: s.dz })); this.chunkCache.set(k, v); }
    return v;
  }

  private chunksOf(L: BusLoop) {
    const a = intersectionCenter(L.i0, L.j0), b = intersectionCenter(L.i0 + L.n, L.j0 + (L.h ?? L.n)), out: [number, number][] = [];
    for (let cx = Math.floor((a.x - 8) / CHUNK_SIZE); cx <= Math.floor((b.x + 8) / CHUNK_SIZE); cx++)
      for (let cz = Math.floor((a.z - 8) / CHUNK_SIZE); cz <= Math.floor((b.z + 8) / CHUNK_SIZE); cz++) out.push([cx, cz]);
    return out;
  }

  /** Alle Haltestellen in den Chunks, die den Kurs überdecken. */
  private stopsAround(L: BusLoop): RawStop[] { return this.chunksOf(L).flatMap(([cx, cz]) => this.chunkStops(cx, cz)); }

  /** Schrittweise bauen: je Aufruf von `ensureNear` höchstens einen Chunk erzeugen (mehrere auf einmal hielten das Bild bis 250 ms an). */
  private stepwise = false;
  /** Haltestellen im Web Worker besorgen statt selbst zu rechnen (`main.ts`; in Tests mit `?manual` aus, damit der Ablauf fest bleibt). */
  background = false;
  /** So oft wurde schon auf den Worker gewartet (nach `PATIENCE` Aufrufen, rund 3 s, wird doch selbst gerechnet). */
  private waited = 0;
  /** Fehlt für den Kurs noch ein Chunk, genau einen erzeugen (oder alle im Hintergrund bestellen) und true liefern (der Kurs kommt dann bei einem späteren Aufruf dran). */
  private prepare(L: BusLoop): boolean {
    if (!this.stepwise) return false;
    const open = this.chunksOf(L).filter(([cx, cz]) => !this.chunkCache.has(`${cx},${cz}`) && !hasBrief(cx, cz));
    if (!open.length) { this.waited = 0; return false; }
    if (this.background && chunkFeed.alive && this.waited++ < PATIENCE) { for (const [cx, cz] of open) orderBrief(cx, cz); return true; }
    this.waited = 0;
    this.chunkStops(...open[0]);
    return true;
  }

  private usedNos = new Set<string>();
  /** Liniennummer, die noch keine andere Linie trägt (bei seltener Doppelung mit Buchstaben b, c, ...). */
  private freeNo(no: string) {
    let out = no;
    for (let k = 0; this.usedNos.has(out); k++) out = no + String.fromCharCode(98 + k);
    this.usedNos.add(out);
    return out;
  }

  private add(L: BusLoop, meta: Parameters<typeof makeLine>[2]) {
    const line = makeLine(L, this.stopsAround(L), meta);
    this.lines.set(line.key, line);
    return line;
  }

  /** Eine fehlende Linie in der Nähe des Spielers bauen (höchstens eine je Aufruf); `stepwise`: je Aufruf höchstens einen Chunk erzeugen. True = noch nicht fertig. */
  ensureNear(px: number, pz: number, stepwise = false): boolean {
    this.stepwise = stepwise;
    if (Math.hypot(px - HUB_CENTER.x, pz - HUB_CENTER.z) < HUB_REACH) {
      for (let k = 0; k < HUB_LOOPS.length; k++) {
        const h = HUB_LOOPS[k], L: BusLoop = { i0: h.i0, j0: h.j0, n: h.n, hub: true };
        if (!this.lines.has(loopKey(L))) { if (this.prepare(L)) return true; this.add(L, { no: String(k + 1), color: h.color, model: h.bus }); return true; }
      }
    }
    // Ortslinien: drei um je einen Abschnitt versetzte Kachelungen aus 3x3-Rundkursen. Zusammen decken sie jeden Abschnitt in
    // beiden Richtungen ab (eine Kachelung nur die Ränder), also wird jede Haltestelle von mindestens einer Linie bedient.
    const RC = intersectionCenter(0, 0).x, ci = Math.round((px - RC) / CELL), cj = Math.round((pz - RC) / CELL);
    // Zuerst 3x3-Runden; wo sie wegen einer unbefahrbaren Kante ausfallen, fahren 2x2-Runden (ebenfalls versetzt) dieselben Straßen.
    for (const n of [3, 2, 4]) for (let o = 0; o < n; o++) for (let da = -1; da <= 1; da++) for (let db = -1; db <= 1; db++) {
      const a = Math.floor((ci - o) / n) + da, b = Math.floor((cj - o) / n) + db, L: BusLoop = { i0: a * n + o, j0: b * n + o, n };
      const key = loopKey(L);
      if (this.lines.has(key) || this.rejected.has(key)) continue;
      const c = intersectionCenter(L.i0 + n / 2, L.j0 + n / 2);
      if (!isCityChunk(Math.floor(c.x / CHUNK_SIZE), Math.floor(c.z / CHUNK_SIZE))) continue;
      if (!loopDrivable(L)) { this.rejected.add(key); continue; }
      if (this.prepare(L)) return true;
      const made = this.add(L, { no: this.freeNo(localLineNo(n, o, a, b)), color: LINE_COLORS[o % LINE_COLORS.length], model: 'bus' });
      if (made.stops.length < 2) { this.usedNos.delete(made.no); this.lines.delete(key); this.rejected.add(key); continue; }
      return true;
    }
    return this.buildGapFiller(ci, cj);
  }

  /**
   * Letzte Stufe: Rechteck-Kurse nur dort, wo Haltestellen von keiner Quadrat-Linie bedient werden (eine Quadrat-Runde fällt
   * oft an einer einzigen unbefahrbaren Kante aus). Gebaut wird ein Rechteck nur, wenn es mindestens eine solche Haltestelle bedient.
   */
  private buildGapFiller(ci: number, cj: number): boolean {
    for (const [w, h] of RECTS) for (let ox = 0; ox < w; ox++) for (let oz = 0; oz < h; oz++) for (let da = -1; da <= 1; da++) for (let db = -1; db <= 1; db++) {
      const a = Math.floor((ci - ox) / w) + da, b = Math.floor((cj - oz) / h) + db, L: BusLoop = { i0: a * w + ox, j0: b * h + oz, n: w, h };
      const key = loopKey(L);
      if (this.lines.has(key) || this.rejected.has(key)) continue;
      const c = intersectionCenter(L.i0 + w / 2, L.j0 + h / 2);
      if (!isCityChunk(Math.floor(c.x / CHUNK_SIZE), Math.floor(c.z / CHUNK_SIZE))) continue;
      if (!loopDrivable(L)) { this.rejected.add(key); continue; }
      if (this.prepare(L)) return true;
      const stops = stopsOnLoop(L, this.stopsAround(L));
      if (stops.length < 2 || !stops.some((q) => ![...this.lines.values()].some((l) => stopIndex(l, q.x, q.z, q.dx, q.dz) >= 0))) { this.rejected.add(key); continue; }
      this.add(L, { no: this.freeNo(`9${(((a + ox) % 10) + 10) % 10}${(((b + oz) % 10) + 10) % 10}`), color: LINE_COLORS[(ox + oz) % LINE_COLORS.length], model: 'bus' });
      return true;
    }
    return false;
  }

  private liveBus(line: BusLine, b: number, ais: readonly LineRunner[]) { return ais.find((a) => a.run && a.run.key === line.key && a.run.b === b); }

  /** Fahrplanbusse, die nach Fahrplan gerade in der Spawn-Zone liegen, aber nicht fahren. */
  missing(now: number, px: number, pz: number, ais: readonly LineRunner[]) {
    const out: { line: BusLine; b: number; s: number; p: ReturnType<typeof loopPoint>; terminal: boolean }[] = [];
    for (const line of this.lines.values()) {
      if (!line.stops.length) continue;
      for (let b = 0; b < line.buses; b++) {
        if (this.liveBus(line, b, ais)) continue;
        const st = nominalState(line, b, now), s = st.s, p = loopPoint(line.loop, s), d = Math.hypot(p.x - px, p.z - pz);
        const terminal = line.terminal !== undefined && st.atStop && Math.abs(s - line.stops[line.terminal].s) < 1; // steht nach Fahrplan am Steig des Busbahnhofs
        if (d >= (terminal ? 14 : line.length < 400 ? LINE_SPAWN_NEAR : LINE_SPAWN_MIN) && d <= LINE_SPAWN_MAX && isCityChunk(Math.floor(p.x / CHUNK_SIZE), Math.floor(p.z / CHUNK_SIZE))) out.push({ line, b, s, p, terminal });
      }
    }
    return out;
  }

  /** Abfahrten an der Haltestelle (x, z) in Richtung (dx, dz): nächste Busse aller Linien, früheste zuerst. */
  rows(st: RawStop, now: number, ais: readonly LineRunner[], max = 3): BusRow[] {
    const out: BusRow[] = [];
    for (const line of this.lines.values()) {
      const k = stopIndex(line, st.x, st.z, st.dx, st.dz);
      if (k < 0) continue;
      const dest = destStop(line, k).name;
      for (let b = 0; b < line.buses; b++) {
        const live = this.liveBus(line, b, ais);
        const eta = live ? liveEta(line, k, loopArc(line.loop, live.vehicle.x, live.vehicle.z).s, live.dwell > 0) : nominalEta(line, k, b, now);
        for (let lap = 0; lap < 2; lap++) out.push({ no: line.no, dest, eta: eta + lap * line.T, color: line.color, stop: line.stops[k].name, live: !!live && lap === 0 }); // der Bus selbst und seine nächste Runde
      }
    }
    return out.sort((a, b) => a.eta - b.eta).slice(0, max);
  }

  /** Abfahrten am Busbahnhof über alle seine Haltestellen (Steig = Himmelsrichtung der Haltestelle). */
  zobRows(now: number, ais: readonly LineRunner[], max = 8): (BusRow & { bay: string })[] {
    const names = ['Nord', 'Süd', 'West'];
    return ZOB_BUS_STOPS.flatMap((z, i) => this.rows(z, now, ais, max).map((r) => ({ ...r, bay: names[i] }))).sort((a, b) => a.eta - b.eta).slice(0, max);
  }

  /** Gibt es einen Kurs, der diese Haltestelle bedient? (Tafel: „Kein Linienverkehr“, wenn nicht.) */
  serves(st: RawStop): boolean {
    const e = stopEdge(st);
    for (const line of this.lines.values()) if (stopIndex(line, st.x, st.z, st.dx, st.dz) >= 0) return true;
    // Linie vielleicht noch nicht gebaut: kommt ein Kurs über diesen Abschnitt in Frage?
    return [3, 2, 4].some((n) => Array.from({ length: n }, (_, o) => o).some((o) => [-1, 0].some((da) => [-1, 0].some((db) => {
      const a = Math.floor((e.i - o) / n) + da, b = Math.floor((e.j - o) / n) + db, L: BusLoop = { i0: a * n + o, j0: b * n + o, n };
      const d = busLoopDir(e.i, e.j, L);
      return !!d && d.dx === st.dx && d.dz === st.dz && !this.lines.has(loopKey(L)) && !this.rejected.has(loopKey(L)) && loopDrivable(L);
    }))));
  }
}
