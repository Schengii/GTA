import { describe, expect, it } from 'vitest';
import { BusService } from './busService';
import { DWELL_NOM, loopArc, loopPoint, nominalEta, nominalState, V_NOM } from './busLines';
import { HUB_LOOPS } from '../world/hub';
import { generateChunk } from '../world/city';
import { destStop, localLineNo, loopDrivable, stopIndex } from './busLines';

function built() {
  const svc = new BusService();
  for (let i = 0; i < 12 && svc.ensureNear(-62, 190); i++) { /* alle Bahnhofslinien bauen */ }
  return svc;
}

describe('Buslinien und Fahrplan', () => {
  const svc = built();
  it('baut die Bahnhofslinien mit Haltestellen in Fahrtrichtung', () => {
    expect(svc.lines.size).toBeGreaterThanOrEqual(HUB_LOOPS.length);
    for (const h of HUB_LOOPS) expect([...svc.lines.values()].some((l) => l.loop.i0 === h.i0 && l.loop.j0 === h.j0 && l.loop.n === h.n && l.stops.length > 0)).toBe(true);
    for (const line of svc.lines.values()) {
      for (const q of line.stops) { const a = loopArc(line.loop, q.x, q.z); expect(a.lat).toBeLessThan(3); expect(Math.abs(a.s - q.s)).toBeLessThan(3); }
      const s = [...line.stops].map((q) => q.s);
      expect(s).toEqual([...s].sort((a, b) => a - b));
    }
  });
  it('Sollzustand: Bus steht an der Haltestelle, wenn die Abfahrtszeit dort null ist', () => {
    for (const line of svc.lines.values()) {
      if (!line.stops.length) continue;
      for (let k = 0; k < line.stops.length; k++) for (let b = 0; b < line.buses; b++) {
        for (let now = 0; now < line.T; now += 7) {
          const eta = nominalEta(line, k, b, now);
          expect(eta).toBeGreaterThanOrEqual(0);
          expect(eta).toBeLessThan(line.T + 1e-6);
          const st = nominalState(line, b, now + eta + 0.01);
          // zur Ankunftszeit steht der Bus an der Haltestelle
          expect(Math.abs(st.s - line.stops[k].s)).toBeLessThan(V_NOM * 0.2 + 1);
        }
      }
    }
  });
  it('Soll-Lage liegt auf dem Kurs, Haltezeit stimmt', () => {
    const line = [...svc.lines.values()].find((l) => l.stops.length > 0)!;
    for (let now = 0; now < line.T; now += 3) {
      const st = nominalState(line, 0, now), p = loopPoint(line.loop, st.s);
      expect(loopArc(line.loop, p.x, p.z).lat).toBeLessThan(1);
    }
    expect(DWELL_NOM).toBeGreaterThan(0);
  });
  it('Tafel: Abfahrten sortiert, am Busbahnhof stehen Linien', () => {
    const rows = svc.zobRows(100, []);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.map((r) => r.eta)).toEqual([...rows.map((r) => r.eta)].sort((a, b) => a - b));
  });
  it('fehlende Busse: nur in der Spawn-Zone', () => {
    const m = svc.missing(50, -62, 190, []);
    for (const x of m) { const d = Math.hypot(x.p.x + 62, x.p.z - 190); expect(d).toBeGreaterThanOrEqual(45); expect(d).toBeLessThanOrEqual(270); }
  });
  it('Haltestellen im Stadtkern werden bedient, außer an unbefahrbaren Kanten', () => {
    const sv = new BusService();
    for (let x = -300; x <= 300; x += 150) for (let z = -100; z <= 500; z += 150) for (let i = 0; i < 40 && sv.ensureNear(x, z); i++) { /* bauen */ }
    let total = 0; const missed: string[] = [];
    for (let cx = -1; cx <= 0; cx++) for (let cz = 0; cz <= 1; cz++) for (const st of generateChunk(cx, cz).busStops) {
      total++;
      if (![...sv.lines.values()].some((l) => stopIndex(l, st.x, st.z, st.dx, st.dz) >= 0)) missed.push(`${Math.round(st.x)},${Math.round(st.z)} ${st.dx},${st.dz}`);
    }
    expect(total).toBeGreaterThan(5);
    // Haltestellen an Kanten, die in keinem befahrbaren Kurs liegen (Sackgasse, Sperre, Einbahnstraße), bleiben ohne Linie.
    expect(missed.length, missed.join(' ')).toBeLessThanOrEqual(Math.ceil(total * 0.4)); // Stand: 14 von 40 (Stopps an Kanten ohne befahrbaren Kurs mit mindestens zwei Haltestellen)
  });
  it('alle gebauten Ortslinien sind befahrbar und haben Haltestellen', () => {
    const sv = new BusService();
    for (let x = -300; x <= 300; x += 150) for (let z = -100; z <= 500; z += 150) for (let i = 0; i < 40 && sv.ensureNear(x, z); i++) { /* bauen */ }
    for (const l of sv.lines.values()) { expect(loopDrivable(l.loop)).toBe(true); expect(l.stops.length).toBeGreaterThan(0); }
  });
  it('Ortslinien tragen eindeutige Nummern', () => {
    const sv = new BusService();
    for (let x = -600; x <= 600; x += 200) for (let z = -600; z <= 600; z += 200) for (let i = 0; i < 300 && sv.ensureNear(x, z); i++) { /* bauen */ }
    const nos = [...sv.lines.values()].map((l) => l.no);
    expect(new Set(nos).size).toBe(nos.length);
    expect(localLineNo(3, 0, 1, 2)).not.toBe(localLineNo(2, 0, 1, 2));
  });
  it('Ortslinien haben mindestens zwei Haltestellen, das Ziel ist nie die eigene Haltestelle', () => {
    const sv = new BusService();
    for (let x = -300; x <= 300; x += 150) for (let z = -100; z <= 500; z += 150) for (let i = 0; i < 40 && sv.ensureNear(x, z); i++) { /* bauen */ }
    for (const l of sv.lines.values()) {
      if (l.loop.hub) continue;
      expect(l.stops.length).toBeGreaterThanOrEqual(2);
      for (let k = 0; k < l.stops.length; k++) {
        const d = destStop(l, k);
        expect(d).not.toBe(l.stops[k]);
      }
    }
  });
});