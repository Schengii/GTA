import type { Collider } from './city';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Mesher, straightX } from '../render/mesher';
import { BLOCK, CELL, ROAD } from './dims';
import { generateChunk, groundHeight } from './city';
import {
  DECK_HALF, HUB, PLAT_EDGE, PLAT_H, PLAT_HALF, RAIL2_DZ, RAIL_H, RAIL_I0, RAIL_I1, RAIL_TOP, RAIL_Z, STATIONS, STOP_LINE, XOVER_X0, XOVER_X1, blockTracks, crossingTracks, gapX, inCrossing,
  platformItems, railGround, railState, railStopDistance, stationX, wireSupports, xoverAt,
} from './rail';
import { buildBlock, buildSleepers, xoverX } from './railGeo';
import { RAIL_REACH, RailScene } from './railScene';
import { railSignals, signalAspect, type SignalTrain } from './railSignals';
import { GATE_LEN, GATE_OPEN, CrossingGate } from '../trains/crossing';

/** Höchster Punkt eines Netzes über der Schienenoberkante im Lichtraum des Zuges (Fahrdraht und Stromabnehmer ausgenommen). */
function inClearance(geo: THREE.BufferGeometry, tz: number, x0: number, x1: number) {
  const p = geo.getAttribute('position'), bad: string[] = [];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i) - RAIL_H - RAIL_TOP, z = Math.abs(p.getZ(i) - tz);
    if (x > x0 && x < x1 && z < 1.6 && y > 0.06 && y < 4.4) bad.push(`${x.toFixed(1)}/${y.toFixed(2)}/${z.toFixed(2)}`);
  }
  return bad.slice(0, 5);
}

describe('Bahnanlage (Geometrie)', () => {
  it('jeder Block lässt sich bauen, ohne ungültige Zahlen, und bleibt im Rahmen', () => {
    for (let i = RAIL_I0; i <= RAIL_I1; i++) {
      const m = buildBlock(i), tris = m.tris, g = m.build(), p = g.getAttribute('position').array;
      expect(tris).toBeLessThan(16000);
      expect(p.every(Number.isFinite)).toBe(true);
      expect(g.getAttribute('aKind').count).toBe(g.getAttribute('position').count);
      expect(buildSleepers(i).tris).toBeLessThan(8000);
    }
  });
  it('nichts ragt in den Lichtraum der Züge, auf beiden Gleisen und über den Übergängen', () => {
    for (let i = RAIL_I0; i <= RAIL_I1; i++) {
      const g = buildBlock(i).build(), end = i === RAIL_I0 || i === RAIL_I1 ? 4 : 0;
      expect(inClearance(g, RAIL_Z, i * CELL + (i === RAIL_I0 ? end : 0), (i + 1) * CELL - (i === RAIL_I1 ? end + ROAD : 0)), `Block ${i} Gleis 1`).toEqual([]);
      if (blockTracks(i).length > 1) expect(inClearance(g, RAIL_Z + RAIL2_DZ, i * CELL + (i === STATIONS[HUB].i ? 4 : 0), (i + 1) * CELL), `Block ${i} Gleis 2`).toEqual([]);
    }
  });
  it('Flächen eines gezogenen Querschnitts zeigen nach oben', () => {
    const g = new Mesher().sweep(straightX(0, 10, 0, 0), [{ s: -1, u: 0 }, { s: 1, u: 0 }], 0xffffff).build();
    expect(g.getAttribute('normal').getY(0)).toBeCloseTo(1);
  });
  it('das Verbindungsgleis führt ohne Knick von Gleis 1 auf Gleis 2', () => {
    expect(xoverAt(XOVER_X0).dz).toBeCloseTo(0); expect(xoverAt(XOVER_X1).dz).toBeCloseTo(RAIL2_DZ);
    expect(xoverAt(XOVER_X0).slope).toBeCloseTo(0); expect(xoverAt(XOVER_X1).slope).toBeCloseTo(0);
    for (const dz of [0.5, 2, 4.5, 7, 8.6]) expect(xoverAt(xoverX(dz)).dz).toBeCloseTo(dz);
  });
  it('Oberleitungsstützen stehen nie auf der Straße und höchstens 50 m auseinander (echte Anlagen bis rund 65 m)', () => {
    for (const t of [0, 1]) {
      const sup = wireSupports(t);
      sup.forEach((w, n) => {
        const k = Math.floor(w.x / CELL);
        expect(w.x - k * CELL, `x=${w.x}`).toBeLessThan(BLOCK);
        if (n) expect(w.x - sup[n - 1].x).toBeLessThanOrEqual(50);
      });
    }
  });
  it('die Szene baut höchstens ein Netz je Bild und zeichnet nur in Sichtweite', () => {
    const s = new RailScene(new THREE.Scene());
    s.update(0, RAIL_Z);
    expect(s.group.children.length).toBe(1);
    for (let n = 0; n < 60; n++) s.update(0, RAIL_Z);
    const built = s.group.children.length;
    expect(built).toBeGreaterThan(10);
    s.update(0, RAIL_Z + RAIL_REACH + 50);
    expect(s.group.children.every((c) => !c.visible)).toBe(true);
    expect(s.group.children.length).toBe(built);
  });
});

describe('Bahnübergang', () => {
  it('die Fahrbahn steigt ohne Stufe auf Schienenhöhe', () => {
    const x = gapX(2);
    expect(groundHeight(x, RAIL_Z, 1)).toBeCloseTo(RAIL_H + RAIL_TOP);
    let last = groundHeight(x, RAIL_Z - 20, 1);
    for (let z = RAIL_Z - 20; z < RAIL_Z + 34; z += 0.25) { const h = groundHeight(x, z, 1); expect(Math.abs(h - last)).toBeLessThan(0.06); last = h; }
  });
  it('westlich des Hauptbahnhofs kreuzt ein Gleis, danach zwei, am Stadtrand nur Gleis 2', () => {
    expect(crossingTracks(-5)).toEqual([RAIL_Z]);
    expect(crossingTracks(3)).toEqual([RAIL_Z, RAIL_Z + RAIL2_DZ]);
    expect(crossingTracks(RAIL_I1)).toEqual([RAIL_Z + RAIL2_DZ]);
    expect(crossingTracks(RAIL_I1 + 1)).toEqual([]);
  });
  it('Autos halten vor der Haltelinie des ersten Gleises, das sie erreichen', () => {
    railState.closed.add(-5); railState.closed.add(3);
    expect(railStopDistance(gapX(-5), RAIL_Z + 30, 0, -1)).toBeCloseTo(30 - STOP_LINE, 0);
    expect(railStopDistance(gapX(3), RAIL_Z + RAIL2_DZ + 30, 0, -1)).toBeCloseTo(30 - STOP_LINE, 0);
    railState.closed.clear();
  });
  it('auf keinem Übergang steht etwas: keine Möbel, Bäume, Parkplätze, Schilder', () => {
    const cz = Math.floor(RAIL_Z / (CELL * 4)), bad: string[] = [];
    for (let cx = Math.floor(RAIL_I0 / 4); cx <= Math.floor(RAIL_I1 / 4); cx++) {
      const d = generateChunk(cx, cz), hit = (kind: string, x: number, z: number, y = 0) => {
        const k = Math.floor(x / CELL), ts = crossingTracks(k);
        if (ts.length && y < 4 && Math.abs(x - gapX(k)) < ROAD / 2 + 2 && z > ts[0] - DECK_HALF && z < ts[ts.length - 1] + DECK_HALF) bad.push(`${kind} ${x.toFixed(1)},${z.toFixed(1)}`);
      };
      for (const p of d.props) hit('Möbel', p.x, p.z, p.y);
      for (const t of d.trees) hit('Baum', t.x, t.z);
      for (const p of d.parking ?? []) hit('Parkplatz', p.x, p.z);
      for (const l of d.labels) if (l.style !== 'ground') hit('Schild', l.x, l.z, l.y);
      for (const c of d.colliders) if (c.r > 0) hit('Hindernis', c.x, c.z, c.y);
    }
    expect(bad).toEqual([]);
    expect(inCrossing(gapX(1), RAIL_Z)).toBe(true);
  });
  it('vier Schranken decken beide Fahrspuren auf beiden Seiten, blinken zuerst und senken sich dann', () => {
    expect(GATE_LEN).toBeGreaterThan(ROAD / 2 - 0.3);
    const g = new CrossingGate(3, new THREE.Scene());
    expect(g.arms.length).toBe(4);
    expect(g.angle).toBe(GATE_OPEN);
    g.update(0.5, true, 0);
    expect(g.angle).toBe(GATE_OPEN);
    for (let n = 0; n < 200; n++) g.update(0.05, true, n * 0.05);
    expect(g.angle).toBe(0); expect(g.exitAngle).toBe(0);
    g.group.updateMatrixWorld(true);
    const tip = g.arms.map((a) => a.localToWorld(new THREE.Vector3(GATE_LEN, 0, 0)));
    for (const t of tip) { expect(t.x).toBeGreaterThan(gapX(3) - 1); expect(t.x).toBeLessThan(gapX(3) + 1); } // jeder Baum reicht bis zur Straßenmitte
    expect(tip[0].z).toBeLessThan(RAIL_Z); expect(tip[1].z).toBeLessThan(RAIL_Z);
    expect(tip[2].z).toBeGreaterThan(RAIL_Z + RAIL2_DZ); expect(tip[3].z).toBeGreaterThan(RAIL_Z + RAIL2_DZ);
    expect(new Set(tip.map((t) => `${Math.round(t.x)},${Math.sign(t.z - RAIL_Z)}`)).size).toBeGreaterThanOrEqual(2);
    for (let n = 0; n < 100; n++) g.update(0.05, false, 0);
    expect(g.angle).toBe(GATE_OPEN); expect(g.exitAngle).toBe(GATE_OPEN);
  });

  it('die Bäume haben eine Hitbox, nur wenn sie gesenkt sind; die Ausfahrt schließt nie über einem Fahrzeug', () => {
    const extra: Collider[] = [], g = new CrossingGate(3, new THREE.Scene(), extra);
    const active = () => extra.filter((c) => c.r > 0).length;
    expect(extra.length).toBeGreaterThan(8); expect(active()).toBe(0);
    for (let n = 0; n < 200; n++) g.update(0.05, true, n * 0.05, true); // Fahrzeug im Übergang
    expect(g.angle).toBe(0); expect(g.exitAngle).toBe(GATE_OPEN);
    expect(active()).toBeGreaterThan(0); expect(active()).toBeLessThan(extra.length); // nur die zwei Einfahrt-Bäume
    for (let n = 0; n < 100; n++) g.update(0.05, true, n * 0.05, false);
    expect(g.exitAngle).toBe(0); expect(active()).toBe(extra.length);
    for (let n = 0; n < 100; n++) g.update(0.05, false, 0, false);
    expect(active()).toBe(0);
    g.dispose(); expect(extra.length).toBe(0);
  });
});

describe('Bahnsteig', () => {
  it('liegt auf Wagenbodenhöhe und ist über Treppen mit kleinen Stufen erreichbar', () => {
    for (const st of STATIONS) {
      const cx = stationX(st), z = RAIL_Z - PLAT_EDGE - 2;
      expect(railGround(cx, z)).toBeCloseTo(RAIL_H + PLAT_H);
      for (let d = 0, last = railGround(cx + PLAT_HALF - 1, z); d < 3; d += 0.05) { const h = Math.max(railGround(cx + PLAT_HALF - 1 + d, z), RAIL_H); expect(Math.abs(h - last)).toBeLessThan(0.3); last = h; }
    }
  });
  it('Möbel halten die Kante frei', () => {
    for (const st of STATIONS) for (const it of platformItems(st.i)) for (const tz of blockTracks(st.i)) expect(Math.abs(it.z - tz)).toBeGreaterThan(PLAT_EDGE + 0.7);
  });
});

describe('Signale', () => {
  const list = railSignals(), train = (front: number, o: Partial<SignalTrain> = {}): SignalTrain => ({ track: 0, dir: 1, front, rear: front - 45.2, stopAt: -1, dwell: 0, ...o });
  it('stehen rechts vom Gleis und nie auf einer Straße', () => {
    expect(list.length).toBeGreaterThan(15);
    for (const s of list) {
      expect(Math.sign(s.z - RAIL_Z - s.track * RAIL2_DZ)).toBe(s.dir);
      const k = Math.floor(s.x / CELL);
      expect(s.x - k * CELL, `x=${s.x}`).toBeGreaterThan(0.3); expect(s.x - k * CELL, `x=${s.x}`).toBeLessThan(BLOCK - 0.3);
    }
  });
  it('Grundstellung ist Fahrt; Rot, solange ein Zug oder ein Hindernis im Abschnitt ist', () => {
    const s = list.find((q) => q.kind === 'entry' && q.dir === 1 && q.station === 3)!;
    expect(signalAspect(s, [])).toBe('fahrt');
    expect(signalAspect(s, [train(s.x - 100)])).toBe('fahrt');
    expect(signalAspect(s, [train(s.x + 5)])).toBe('halt');
    expect(signalAspect(s, [train(s.end + 60)])).toBe('fahrt'); // Zugschluss hat den Abschnitt verlassen
    expect(signalAspect(s, [], [{ track: 0, x: s.x + 20 }])).toBe('halt');
    expect(signalAspect(s, [], [{ track: 1, x: s.x + 20 }])).toBe('fahrt');
    expect(signalAspect(s, [], [{ track: 0, x: s.x - 20 }])).toBe('fahrt');
  });
  it('Ausfahrt wird erst kurz vor der Abfahrt frei', () => {
    const s = list.find((q) => q.kind === 'exit' && q.dir === 1 && q.station === 3)!;
    expect(signalAspect(s, [train(s.x - 1, { stopAt: 3, dwell: 20 })])).toBe('halt');
    expect(signalAspect(s, [train(s.x - 1, { stopAt: 3, dwell: 2 })])).toBe('fahrt');
    expect(signalAspect(s, [train(s.x - 1, { stopAt: 3, dwell: 2 })], [{ track: 0, x: s.x + 10 }])).toBe('halt');
  });
  it('die Abschnitte schließen lückenlos aneinander', () => {
    for (const s of list) {
      expect((s.end - s.x) * s.dir, `${s.kind} ${s.station}`).toBeGreaterThan(10);
      const next = list.filter((o) => o.track === s.track && o.dir === s.dir && (o.x - s.x) * s.dir > 1).sort((a, b) => (a.x - b.x) * s.dir)[0];
      if (next) expect(s.end).toBe(next.x);
    }
  });
});
