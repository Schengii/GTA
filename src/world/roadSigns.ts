import type { ChunkData } from './city';
import type { LabelStyle } from '../render/labels';
import { BLOCK, CELL, CHUNK_CELLS, CHUNK_SIZE, ROAD } from './dims';
import { canLeave, isMainLine, laneOfType, nodeKind, segmentFrom } from './network';
import { withModel, type PartBox } from './playground';
import { hashCoords } from './rng';
import { overpassHeight } from './overpass';
import { footbridgeHeight } from './footbridge';
import { inCityRiver } from './river';
import { RAIL_J } from './rail';
import { HUB_CENTER } from './hub';
import { tramDistance } from './tramRoute';
import { AIRPORT, PIER_X } from './terrain';

/**
 * Beschilderung der Stadt (rein, ohne Zufallsstrom): Verkehrszeichen stehen dort, wo sie für den Fahrer etwas bedeuten, und folgen
 * dem Straßennetz (`network.ts`). Hinter jeder Kreuzung am rechten Rand: Einbahnstraße, Einfahrt verboten, Sackgasse, Tempo-30-Zone,
 * Spielstraße oder Tempo 50; vor Ampelkreuzungen Wegweiser über der Fahrspur.
 */
const H = 0.25; // Gehweg-Oberkante wie SIDEWALK_H in city.ts
const GALV = 0x8c9299; // verzinkter Mast
const RC = BLOCK + ROAD / 2;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

/** Tafel an einem Mast: Stil, Text, Höhe der Mitte über dem Fuß, Breite und Höhe (m). */
export type Plate = readonly [style: LabelStyle, text: string, y: number, w?: number, h?: number];

/** Nächste freie Kennung eines Schildermasts (`Collider.sign`), eindeutig im Chunk. */
export const nextSign = (data: Pick<ChunkData, 'colliders'>) => data.colliders.reduce((m, c) => Math.max(m, c.sign ?? -1), -1) + 1;

/** Umfahrbarer Mast bei (x, z) mit Tafeln, die in Richtung `ry` schauen (knapp vor dem Mast, damit er nicht durch die Tafel sticht). */
export function signPost(data: ChunkData, x: number, z: number, ry: number, plates: readonly Plate[], y0 = H) {
  const dia = 0.08, h = Math.max(...plates.map(([, , y, , ph = 0.75]) => y + ph / 2)) + 0.04;
  const n0 = data.props.length, sign = nextSign(data), [, , , w0 = 0.75, h0 = 0.75] = plates[0];
  const pole = (box: PartBox) => box(0, 0, 0, dia, h, dia, GALV, 'cyl');
  if (Math.abs(h - 2.8) < 0.16) withModel(data, 'Schildmast', x, y0, z, ry, pole); else data.props.push({ x, y: y0, z, w: dia, h, d: dia, color: GALV, shape: 'cyl' });
  data.colliders.push({ x, z, r: 0.1, h, br: [n0, n0 + 1], soft: 'sign', plate: [0xe9ecef, w0, h0], sign });
  const off = dia / 2 + 0.025;
  for (const [style, text, y, w = 0.75, ph = 0.75] of plates) data.labels.push({ x: x + Math.sin(ry) * off, y: y0 + y, z: z + Math.cos(ry) * off, ry, w, h: ph, text, style, sign });
}

/**
 * Absperrschranke quer über die Straße (Straßenmitte `x`, `z`; `axis` = Verlauf der Straße): zwei rot-weiße Tafeln auf Pfosten mit
 * Fußplatten, fünf rote Warnleuchten (Vollsperrung) und nach beiden Seiten „Verbot für Fahrzeuge“ mit Zusatzzeichen. Ohne Hindernisse.
 */
export function roadBarrier(data: ChunkData, x: number, z: number, axis: 'x' | 'z', half = 7) {
  const at = (along: number, across: number) => (axis === 'x' ? { x: x + along, z: z + across } : { x: x + across, z: z + along });
  const box = (across: number, y: number, dAlong: number, dAcross: number, h: number, color: number) => data.props.push({ ...at(0, across), y, w: axis === 'x' ? dAlong : dAcross, h, d: axis === 'x' ? dAcross : dAlong, color });
  const faces = axis === 'x' ? [Math.PI / 2, -Math.PI / 2] : [0, Math.PI];
  const n = 5, len = (2 * half - 0.2) / n;
  for (const y of [0.45, 0.85]) {
    box(0, y, 0.04, 2 * half - 0.2, 0.25, 0xb9bcbe);
    faces.forEach((ry, s) => { for (let k = 0; k < n; k++) data.labels.push({ ...at(s ? -0.024 : 0.024, -half + 0.1 + len * (k + 0.5)), y: y + 0.125, ry, w: len, h: 0.25, text: '', style: 'barrier' }); });
  }
  for (let k = 0; k < n; k++) {
    const a = -half + 0.5 + (k * (2 * half - 1)) / (n - 1);
    box(a, 0, 0.06, 0.06, 1.14, 0x7c8288); box(a, 0, 0.8, 0.3, 0.1, 0x1f2022); box(a, 1.14, 0.13, 0.17, 0.05, 0x24262a);
    data.glows.push({ ...at(0, a), y: 1.19, w: 0.15, h: 0.17, d: 0.15, color: 0xff3018 });
  }
  data.props.push({ ...at(0, 1.4), y: 0, w: 0.08, h: 2.8, d: 0.08, color: GALV, shape: 'cyl' });
  faces.forEach((ry, s) => {
    const q = at(s ? -0.07 : 0.07, 1.4);
    data.labels.push({ ...q, y: 2.35, ry, w: 0.8, h: 0.8, text: '', style: 'nocars' }, { ...q, y: 1.76, ry, w: 0.84, h: 0.28, text: 'Straße gesperrt', style: 'plate' });
  });
}

/** Anteil der Ampelkreuzungen, an denen ein Ausleger mit zweitem Signalkopf über der Spur hängt. */
export const ARM_SHARE = 0.6;
/** Ausleger an Ampeln setzen: nicht unter Brücken und nicht über der Straßenbahn (Fahrleitung). */
export function hangSignals(data: ChunkData) {
  for (const s of data.signals) {
    const cx = s.x + s.dx * 9.5 + s.dz * 7.5, cz = s.z + s.dz * 9.5 - s.dx * 7.5, over = [0, 2.2, 4.6].map((t) => [s.x + s.dz * t, s.z - s.dx * t]); // Kreuzungsmitte, Punkte unter dem Arm
    if (hashCoords(Math.round(cx), Math.round(cz), 773) % 100 >= ARM_SHARE * 100) continue;
    if (tramDistance(cx, cz) > 16 && over.every(([x, z]) => overpassHeight(x, z) <= 0 && footbridgeHeight(x, z) <= 0)) s.arm = true;
  }
}

/** Ziele der Wegweiser; `far` = außerhalb der Innenstadt (höchstens eines je Tafel). Lagen von Krankenhaus und Wache wie in city.ts. */
export const GUIDE_TARGETS: readonly { name: string; x: number; z: number; far?: boolean }[] = [
  { name: 'Zentrum', x: 24, z: 24 }, { name: 'Hauptbahnhof', ...HUB_CENTER },
  { name: 'Krankenhaus', x: -3 * CELL + BLOCK / 2, z: -2 * CELL + BLOCK / 2 }, { name: 'Polizei', x: 2 * CELL + BLOCK / 2, z: -2 * CELL + BLOCK / 2 },
  { name: 'Flughafen', x: (AIRPORT.x0 + AIRPORT.x1) / 2, z: (AIRPORT.z0 + AIRPORT.z1) / 2, far: true }, { name: 'Flugplatz', x: -1215, z: 11, far: true }, { name: 'Strand', x: PIER_X, z: 1700, far: true },
];
/** Richtung (l/s/r) zum Ziel an einer Kreuzung bei Fahrtrichtung (dx, dz); null, wenn das Ziel hinter dem Fahrer oder gleich hier liegt. */
export function guideTurn(x: number, z: number, dx: number, dz: number, to: { x: number; z: number }): 'l' | 's' | 'r' | null {
  const vx = to.x - x, vz = to.z - z, fwd = vx * dx + vz * dz, right = -vx * dz + vz * dx;
  if (Math.hypot(vx, vz) < 45) return null;
  if (fwd > 0 && fwd >= Math.abs(right)) return 's';
  return Math.abs(right) > CELL / 2 ? (right > 0 ? 'r' : 'l') : null;
}
/** Zeilen eines Wegweisers: die zwei nächsten Ziele der Innenstadt und das nächste außerhalb, geradeaus zuerst. */
export function guideRows(x: number, z: number, dx: number, dz: number): string[] {
  const hits = GUIDE_TARGETS.map((t) => ({ t, turn: guideTurn(x, z, dx, dz, t), d: Math.hypot(t.x - x, t.z - z) })).filter((r) => r.turn).sort((a, b) => a.d - b.d);
  return [...hits.filter((r) => !r.t.far).slice(0, 2), ...hits.filter((r) => r.t.far).slice(0, 1)]
    .sort((a, b) => 'slr'.indexOf(a.turn!) - 'slr'.indexOf(b.turn!)).map((r) => `${r.turn}:${r.t.name}`);
}

/**
 * Abstand (m) der Wegweiser vor der Kreuzungsmitte und der Zeichen hinter ihr (erste freie Stelle). Zwischen 11 und 17 m steht nichts:
 * Dort schneiden Busse beim Rechtsabbiegen (`TURN_RADIUS` in traffic/trafficAI.ts) die Gehwegecke und blieben an den Masten hängen.
 */
export const GUIDE_BACK = 25, ENTRY_AT = [10.2, 18, 19.5, 21, 22.5] as const;

export function addRoadSigns(data: ChunkData, cx: number, cz: number) {
  const x0 = cx * CHUNK_SIZE, z0 = cz * CHUNK_SIZE;
  const inside = (x: number, z: number) => x >= x0 && x < x0 + CHUNK_SIZE && z >= z0 && z < z0 + CHUNK_SIZE;
  const bridged = (x: number, z: number) => overpassHeight(x, z) > 0 || footbridgeHeight(x, z) > 0;
  const free = (x: number, z: number) => inside(x, z) && Math.floor(z / CELL) !== RAIL_J && !bridged(x, z) && !inCityRiver(x, z)
    && !data.colliders.some((c) => c.r > 0 && Math.hypot(c.x - x, c.z - z) < c.r + 0.6) && !data.lamps.some((l) => Math.hypot(l.x - x, l.z - z) < 1.2)
    && !data.trees.some((t) => Math.hypot(t.x - x, t.z - z) < 1.6) && !data.shops.some((s) => Math.hypot(s.x - x, s.z - z) < 2.5) && !data.busStops.some((s) => Math.hypot(s.x - x, s.z - z) < 9);
  for (const s of data.shops) if ((s.kind === 'school' || s.kind === 'kinder') && s.nz > 0) { // Achtung Kinder vor Schule und Kindergarten, Schriftzug auf der Spur davor
    const edge = Math.floor(s.z / CELL) * CELL + BLOCK, x = s.x + 13;
    if (free(x, edge - 0.6)) signPost(data, x, edge - 0.6, Math.PI / 2, [['children', '', 2.4], ['plate', s.kind === 'school' ? 'Schule' : 'Kindergarten', 1.88, 0.66, 0.24]]);
    if (inside(x - 4, edge + 3.5) && !bridged(x - 4, edge + 3.5)) data.labels.push({ x: x - 4, y: 0.03, z: edge + 3.5, ry: Math.PI / 2, w: 2.6, h: 2.6, text: s.kind === 'school' ? 'mark:SCHULE' : 'mark:KINDER', style: 'ground' });
  }
  for (let a = -1; a <= CHUNK_CELLS; a++) for (let b = -1; b <= CHUNK_CELLS; b++) { // auch Kreuzungen der Nachbarchunks: ihre Schilder reichen herüber
    const i = cx * CHUNK_CELLS + a, j = cz * CHUNK_CELLS + b, x = i * CELL + RC, z = j * CELL + RC;
    for (const [dx, dz] of DIRS) {
      const seg = segmentFrom(i, j, dx, dz), face = Math.atan2(-dx, -dz); // dem Fahrer zugewandt, der hier hineinfährt
      const pt = (along: number, right: number) => ({ x: x + dx * along - dz * right, z: z + dz * along + dx * right });
      const entry = (plates: readonly Plate[], ry = face) => { for (const t of ENTRY_AT) { const p = pt(t, ROAD / 2 + 0.6); if (free(p.x, p.z)) { signPost(data, p.x, p.z, ry, plates); return; } } };
      const mid = pt(CELL / 2, 0);
      if (seg.type === 'oneway') {
        if (canLeave(i, j, dx, dz)) entry([['oneway', 'l', 2.35, 1.05, 0.35]], Math.atan2(dz, -dx)); // längs zur Straße, Pfeil in Fahrtrichtung
        else entry([['closed', '', 2.4]]);
      } else if (seg.type === 'deadend') { if (canLeave(i, j, dx, dz)) entry([['dead', '', 2.4, 0.7, 0.7]]); }
      else if (seg.type === 'side') {
        if (data.pavings?.some((p) => p.kind === 1 && Math.abs(p.x - mid.x) < 2 && Math.abs(p.z - mid.z) < 2)) {
          entry([['living', '', 2.4, 1.05, 0.7]]);
          if (dx + dz > 0) for (const t of [CELL / 2 - 9, CELL / 2 + 9]) { // je Abschnitt einmal: zwei Bremsschwellen quer über beide Spuren
            for (const o of [-1.55, 1.55]) { const p = pt(t, o); if (inside(p.x, p.z) && !bridged(p.x, p.z)) withModel(data, 'Bremsschwelle', p.x, 0.014, p.z, dx ? Math.PI / 2 : 0, (box) => box(0, 0, 0, dx ? 0.35 : 3, 0.045, dx ? 3 : 0.35, 0x5a4a10)); }
          }
        }
        else if (isMainLine(dx ? i : j)) { // von der Hauptstraße ins Viertel
          entry([['zone', '30', 2.4, 0.8, 0.8]]);
          const p = pt(21, laneOfType(seg.type)); // Tempo 30 auch auf der Fahrbahn
          if (inside(p.x, p.z) && !bridged(p.x, p.z) && Math.floor(p.z / CELL) !== RAIL_J) data.labels.push({ x: p.x, y: 0.03, z: p.z, ry: face, w: 1.7, h: 3.2, text: 'mark:30', style: 'ground' });
        }
      } else if (seg.type === 'main' && hashCoords(i * 3 + dx, j * 3 + dz, 771) % 5 < 2) entry([['speed', '50', 2.4]]);
      if (seg.type === 'main' && hashCoords(i * 3 + dx, j * 3 + dz, 775) % 4 === 0) { // Haltverbot neben der Blockmitte (dort liegen Tore und Einfahrten), wo keine Stellplätze sind
        const p = pt(CELL / 2 + 11, ROAD / 2 + 0.6);
        if (free(p.x, p.z) && !data.parking.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 16)) signPost(data, p.x, p.z, face, [[hashCoords(i, j, 777) % 2 ? 'nostop' : 'noparking', '', 2.4, 0.7, 0.7]]);
      }

      // Wegweiser: Kragarm über der Fahrspur vor der Ampelkreuzung (Fahrtrichtung dx, dz auf die Kreuzung zu)
      if (nodeKind(i, j) !== 'signal') continue;
      const side = ROAD / 2 + 0.75, lane = 3.7, m = pt(-GUIDE_BACK, side), c = pt(-GUIDE_BACK, lane), rows = guideRows(x, z, dx, dz);
      if (!rows.length || !free(m.x, m.z) || !inside(c.x, c.z) || tramDistance(c.x, c.z) < 9) continue;
      if ([-8, 0, 8].some((s) => { const q = pt(-GUIDE_BACK + s, lane); return bridged(q.x, q.z); })) continue;
      const n0 = data.props.length, sign = nextSign(data), rowH = 0.46, bh = rows.length * rowH + 0.06, top = 6.1, W = 2.95, arm = side - 2.3;
      const across = (right: number, y: number, dAlong: number, dAcross: number, h: number, color: number) => { const p = pt(-GUIDE_BACK, right); data.props.push({ x: p.x, y, z: p.z, w: dx ? dAlong : dAcross, h, d: dx ? dAcross : dAlong, color }); };
      data.props.push({ x: m.x, y: H, z: m.z, w: 0.2, h: top, d: 0.2, color: GALV, shape: 'cyl' });
      across(side - arm / 2, top - 0.1, 0.13, arm, 0.13, GALV);
      across(lane, top - bh - 0.1, 0.06, W + 0.06, bh, 0x4a4e53);
      data.colliders.push({ x: m.x, z: m.z, r: 0.16, h: top, br: [n0, data.props.length], soft: 'sign', plate: [0xe9ecef, W, bh], sign });
      const f = pt(-GUIDE_BACK - 0.05, lane);
      rows.forEach((text, k) => data.labels.push({ x: f.x, y: top - 0.13 - rowH * (k + 0.5), z: f.z, ry: face, w: W, h: rowH - 0.02, text, style: 'guide', sign }));
    }
  }
}

/** Nach allen Räumschritten: Tafeln entfernen, deren Mast weg ist (Bahn, Fluss, Straßenbahn). */
export function dropOrphanSigns(data: ChunkData) {
  const alive = new Set(data.colliders.filter((c) => c.sign !== undefined && c.br).map((c) => c.sign));
  data.labels = data.labels.filter((l) => l.sign === undefined || alive.has(l.sign));
}
