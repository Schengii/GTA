import { describe, it, expect, afterEach } from 'vitest';
import { overpassAxis } from '../world/overpass';
import { MAJOR_FAR, MAJOR_HOLD, MAJOR_INCIDENTS, MAJOR_WINDOW, NORMAL_INCIDENTS, MajorIncident, clusterCenter } from './majorIncident';
import { ACCIDENT_SIGN_BACK, CLOSURE_BACK, closedPieceAt, turnOf, closureCrew, closureDecorSpecs, closurePoint, closureSpots, gateBusy, inPiece } from './closureDecor';
import { LANE, TrafficAI, chooseTurnNet, exitClosed, intersectionCenter, planDetour, roadClosure, DIRS } from './trafficAI';
import { Vehicle, VEHICLE_SPECS } from '../vehicles/vehicle';
import { canEnter, canLeave, exitsFor, segmentFrom } from '../world/network';
import { CELL } from '../world/city';

const wrecksAt = (n: number, x: number, z: number) => Array.from({ length: n }, (_, k) => ({ x: x + k * 6, z }));

describe('Großschadenslage', () => {
  it('zwei zerstörte Einsatzwagen am selben Ort lösen sie aus, mit mehr Einsätzen und Sperrbereich', () => {
    const m = new MajorIncident();
    expect(m.maxIncidents).toBe(NORMAL_INCIDENTS);
    m.lost(100, 100);
    expect(m.update(1, [], 100, 100)).toBeNull();
    m.lost(130, 110);
    expect(m.update(1, [], 100, 100)).toBe('start');
    expect(m.active).toBe(true);
    expect(m.maxIncidents).toBe(MAJOR_INCIDENTS);
    expect(m.nearby(115, 105)).toBe(true);
    expect(m.nearby(800, 105)).toBe(false);
  });

  it('weit auseinander oder lange her zählt nicht', () => {
    const far = new MajorIncident();
    far.lost(0, 0); far.lost(400, 0);
    expect(far.update(1, [], 0, 0)).toBeNull();
    const old = new MajorIncident();
    old.lost(0, 0);
    for (let t = 0; t <= MAJOR_WINDOW; t++) old.update(1, [], 0, 0);
    old.lost(10, 0);
    expect(old.update(1, [], 0, 0)).toBeNull();
  });

  it('fünf Wracks auf engem Raum lösen sie ebenfalls aus, vier nicht', () => {
    const m = new MajorIncident();
    expect(m.update(1, wrecksAt(4, 50, 50), 50, 50)).toBeNull();
    expect(m.update(1, wrecksAt(5, 50, 50), 50, 50)).toBe('start');
    expect(clusterCenter(wrecksAt(5, 50, 50), 5)).toEqual({ x: 62, z: 50 });
  });

  it('endet erst nach einer ruhigen Zeit ohne Wracks, sofort wenn der Spieler weit weg ist', () => {
    const m = new MajorIncident();
    m.update(1, wrecksAt(5, 0, 0), 0, 0);
    for (let t = 0; t < MAJOR_HOLD * 3; t++) expect(m.update(1, wrecksAt(5, 0, 0), 0, 0)).toBeNull(); // Wracks liegen noch: Lage hält
    let ended = -1;
    for (let t = 0; t < MAJOR_HOLD * 3 && ended < 0; t++) if (m.update(1, [], 0, 0) === 'end') ended = t;
    expect(ended).toBeGreaterThanOrEqual(MAJOR_HOLD - 1);
    expect(m.active).toBe(false);
    const f = new MajorIncident();
    f.update(1, wrecksAt(5, 0, 0), 0, 0);
    expect(f.update(1, wrecksAt(5, 0, 0), MAJOR_FAR + 30, 0)).toBe('end');
  });
});

describe('Vollsperrung an der Unfallstelle', () => {
  afterEach(() => { roadClosure.at = null; });
  // Hauptstraße in x-Richtung in Stadtnähe, in beide Richtungen befahrbar
  const main = (() => {
    for (let i = -4; i < 4; i++) for (let j = -4; j < 4; j++) if (segmentFrom(i, j, 1, 0).type === 'main' && canLeave(i, j, 1, 0) && canLeave(i + 1, j, -1, 0) && ![-1, 0, 1, 2].some((k) => overpassAxis(i + k, j))) return { i, j }; // an Überführungen kann niemand abbiegen
    throw new Error('keine Hauptstraße');
  })();
  const c0 = intersectionCenter(main.i, main.j);
  const wreck = { x: c0.x + 31, z: c0.z + 2 }; // mitten auf dem Abschnitt
  const piece = closedPieceAt(wreck.x, wreck.z)!;
  const at = (x: number, z: number) => inPiece(piece, x, z);

  it('gesperrt wird der Abschnitt, auf dem das Wrack liegt, bzw. die Kreuzung', () => {
    expect(piece).toEqual({ kind: 'seg', i: main.i, j: main.j, ax: 'x' });
    expect(closedPieceAt(c0.x + 31, c0.z + 9)).toEqual(piece); // auf dem Gehweg daneben
    expect(closedPieceAt(c0.x + 31, c0.z + 31)).toBeNull(); // mitten im Block
    expect(closedPieceAt(c0.x + 2, c0.z - 3)).toEqual({ kind: 'node', i: main.i, j: main.j });
    expect(at(wreck.x, wreck.z)).toBe(true);
    expect(at(c0.x, c0.z)).toBe(false); // die Kreuzungen an den Enden bleiben befahrbar
    expect(at(c0.x + CELL, c0.z)).toBe(false);
  });

  it('Gitter stehen an beiden Enden des Abschnitts gleich hinter der Kreuzung, nur über der Einfahrtspur', () => {
    const spots = closureSpots([piece]);
    expect(spots.length).toBe(2);
    for (const s of spots) {
      const c = intersectionCenter(s.i, s.j);
      expect(Math.hypot(s.x - c.x, s.z - c.z)).toBe(CLOSURE_BACK);
      expect(at(s.x, s.z)).toBe(true);
      expect(at(c.x, c.z)).toBe(false);
      expect(exitClosed(s.i, s.j, s, at)).toBe(true);
      expect(Math.hypot(s.x - wreck.x, s.z - wreck.z)).toBeLessThan(CELL / 2); // an der Unfallstelle, nicht daneben
      const { gate, fixed } = closureDecorSpecs(s);
      const across = (b: { x: number; z: number }) => (b.x - s.x) * -s.dz + (b.z - s.z) * s.dx;
      const along = (b: { x: number; z: number }) => (b.x - s.x) * s.dx + (b.z - s.z) * s.dz;
      for (const b of gate) { expect(across(b)).toBeGreaterThan(0.3); expect(across(b)).toBeLessThan(s.hw); }
      for (const b of fixed) { expect(across(b)).toBeGreaterThan(-0.3); if (across(b) < s.hw) expect(along(b)).toBeGreaterThan(0); } // Ausfahrtspur frei, nichts auf der Kreuzung
      const crew = closureCrew(s);
      expect(crew.car).not.toBeNull();
      expect(across(crew.car!) - 1.1).toBeGreaterThan(LANE + 1.1); // Einsatzwagen auf der Spur passen vorbei
    }
  });

  it('gesperrte Kreuzung: Gitter auf jedem Zulauf kurz davor, ohne Streifenwagen auf der Kreuzung', () => {
    const node = { kind: 'node' as const, i: main.i, j: main.j };
    const spots = closureSpots([node]);
    expect(spots.length).toBeGreaterThanOrEqual(2);
    for (const s of spots) {
      expect(Math.hypot(s.x - c0.x, s.z - c0.z)).toBeCloseTo(CLOSURE_BACK);
      expect(closureCrew(s).car).toBeNull();
    }
  });

  it('Zivilverkehr biegt nicht in den gesperrten Abschnitt ab, solange es einen anderen Weg gibt', () => {
    const rs = Array.from({ length: 20 }, (_, k) => k / 20);
    let avoided = 0;
    for (let i = main.i - 2; i <= main.i + 3; i++) for (let j = main.j - 2; j <= main.j + 2; j++) for (const d of DIRS) {
      if (!canEnter(i, j, d.dx, d.dz)) continue;
      roadClosure.at = null;
      const normal = rs.map((r) => chooseTurnNet(i, j, d, r)); // ohne Sperre: alle erlaubten Ausfahrten
      roadClosure.at = at;
      const diverted = rs.map((r) => chooseTurnNet(i, j, d, r));
      const open = normal.some((e) => !exitClosed(i, j, e, at));
      if (open) expect(diverted.every((e) => !exitClosed(i, j, e, at))).toBe(true); // nur hinein, wenn es keinen anderen Weg gibt
      if (open && normal.some((e) => exitClosed(i, j, e, at))) avoided++;
    }
    expect(avoided).toBeGreaterThanOrEqual(2);
  });

  it('Umleitung: wer geradeaus in die Sperre will, fährt außen herum und auf seiner Straße hinter der Sperre weiter', () => {
    const e = { dx: 1, dz: 0 };
    const path = planDetour(main.i, main.j, e, at)!;
    expect(path).not.toBeNull();
    expect(path.length).toBeGreaterThanOrEqual(3);
    expect(path[path.length - 1]).toEqual(e); // am Ende wieder in die alte Richtung
    let i = main.i, j = main.j, d = e;
    for (const step of path.slice(0, -1)) {
      expect(exitsFor(i, j, d.dx, d.dz).some(([x, z]) => x === step.dx && z === step.dz)).toBe(true); // erlaubt, ohne Wenden
      expect(exitClosed(i, j, step, at)).toBe(false); // nie durch die Sperre
      i += step.dx; j += step.dz; d = step;
    }
    expect([i, j]).toEqual([main.i + 1, main.j]); // erste offene Kreuzung hinter der Sperre
    expect(planDetour(main.i + 1, main.j, e, at)).toBeNull(); // geradeaus offen: keine Umleitung
  });

  it('KI-Wagen fahren die Umleitung, solange gesperrt ist', () => {
    const e = { dx: 1, dz: 0 }, c = intersectionCenter(main.i, main.j);
    roadClosure.at = at;
    const ai = new TrafficAI(new Vehicle(VEHICLE_SPECS.sedan, c.x - 40, c.z + LANE, Math.PI / 2), c, e);
    expect(ai.detour).toEqual(planDetour(main.i, main.j, e, at)!.slice(1));
    roadClosure.at = null;
    expect(new TrafficAI(new Vehicle(VEHICLE_SPECS.sedan, c.x - 40, c.z + LANE, Math.PI / 2), c, e).detour).toBeNull();
  });

  it('Schilder: „Unfall“ auf jedem Zulauf, „Umleitung“ mit Pfeil der ersten Abbiegung auf dem geradeaus führenden', () => {
    for (const s of closureSpots([piece])) {
      const first = planDetour(s.i, s.j, s, at)![0];
      const { labels } = closureDecorSpecs(s, () => 0, turnOf(s, first));
      const detour = labels.filter((l) => l.style === 'detour');
      expect(detour.length).toBe(1);
      expect(detour[0].text).toBe(turnOf(s, first));
      expect(['l', 'r']).toContain(detour[0].text);
      expect(labels.filter((l) => l.style === 'accident').length).toBeGreaterThanOrEqual(2);
      const c = intersectionCenter(s.i, s.j);
      for (const l of labels.filter((l) => l.style === 'accident')) expect(Math.hypot(l.x - c.x, l.z - c.z)).toBeGreaterThan(ACCIDENT_SIGN_BACK - 1); // vor der Kreuzung, nicht in der Sperre
    }
    expect(turnOf({ dx: 1, dz: 0 }, { dx: 0, dz: -1 })).toBe('l');
    expect(turnOf({ dx: 1, dz: 0 }, { dx: 0, dz: 1 })).toBe('r');
  });

  it('das Gitter öffnet sich nur für fahrende Einsatzwagen und den Spieler', () => {
    const s = closureSpots([piece])[0];
    const car = (along: number, speed: number, aiControlled: boolean, spec: { name: string; style?: string } = VEHICLE_SPECS.sedan) => ({ ...closurePoint(s, along, LANE), speed, aiControlled, spec });
    expect(gateBusy(s, [car(-10, 8, true, VEHICLE_SPECS.firetruck)])).toBe(true);
    expect(gateBusy(s, [car(-40, 8, true, VEHICLE_SPECS.firetruck)])).toBe(false);
    expect(gateBusy(s, [car(-10, 8, false)])).toBe(true); // Spieler
    expect(gateBusy(s, [car(-10, 8, true)])).toBe(false); // Zivilverkehr
    expect(gateBusy(s, [car(-10, 0, true, VEHICLE_SPECS.firetruck)])).toBe(false); // steht am Unfallort
    expect(gateBusy(s, [car(-10, 0, false)])).toBe(false); // geparkt
    expect(gateBusy(s, [car(-1, 0, true)])).toBe(true); // steht im Gitter
  });
});
