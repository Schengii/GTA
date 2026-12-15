import { describe, expect, it } from 'vitest';
import { DutyJob, ARRIVE_DIST, STOP_SPEED, type DutyCtx, type DutyKind } from './duty';
import { CELL } from '../world/dims';

/**
 * Balance-Messung der Dienste: Ein idealer Fahrer fährt jede Etappe in der Luftlinie mit Stadttempo (Umweg über die Straßen
 * eingerechnet), hält am Ziel an und wartet die Arbeitszeit ab. Gemessen wird der Verdienst je Spielminute (Stufe 1). Die Streife ist nicht simulierbar (Fluchtwagen), dort gilt eine angenommene Dauer.
 */
const TEMPO = 9; // m/s netto durch die Stadt (Spitze 22 m/s, Kreuzungen, Kurven, Umwege)
const HOSP = { x: -3.5 * CELL, z: -1.5 * CELL }, DUMP = { x: 5 * CELL, z: -1.5 * CELL };
const seeded = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };

function measure(kind: DutyKind, jobs: number, rand: () => number) {
  const busStop = (x: number, z: number) => { const a = rand() * Math.PI * 2, r = 150 + rand() * 370; return { x: x + Math.cos(a) * r, z: z + Math.sin(a) * r }; };
  const job = new DutyJob(HOSP, () => true, rand, () => DUMP, busStop);
  const c: DutyCtx = { kind, x: rand() * 2000 - 1000, z: rand() * 2000 - 1000, speed: 0 };
  let t = 0, money = 0, done = 0, firstPay = 0, firstTime = 0, levelPay = 0;
  const dt = 0.1;
  for (let step = 0; step < 400000 && done < jobs; step++) {
    const ev = job.update(dt, c);
    t += dt;
    if (ev?.type === 'done') { money += ev.pay; done++; if (done === 1) { firstPay = ev.pay; firstTime = t; } if (done <= 6) levelPay += ev.pay; job.level = 1; } // Stufe 1 festhalten: verglichen wird der Grundverdienst
    if (ev?.type === 'fail') { console.log('FAIL', kind, ev.reason, done, Math.round(t), job.phase, JSON.stringify(job.target), c.x | 0, c.z | 0); return null; }
    if (!job.busy) { c.speed = 0; continue; }
    const need = job.phase === 'deliver' ? 10 : ARRIVE_DIST[kind] - 1.5, d = Math.hypot(job.target.x - c.x, job.target.z - c.z);
    if (d > need + 0.05) { const s = Math.min(TEMPO * dt, d - need); c.x += ((job.target.x - c.x) / d) * s; c.z += ((job.target.z - c.z) / d) * s; c.speed = TEMPO; }
    else c.speed = Math.min(c.speed, STOP_SPEED - 1);
  }
  return { perMin: money / (t / 60), firstPerMin: firstPay / (firstTime / 60), jobs: done, seconds: t / done, levelPay };
}

describe('Balance der Dienste (Verdienst je Spielminute)', () => {
  it('Tabelle und grobe Spanne', () => {
    const rows: Record<string, unknown> = {}, per: number[] = [];
    for (const kind of ['ambulance', 'fire', 'tow', 'garbage', 'bus'] as const) {
      const m = measure(kind, 60, seeded(7));
      expect(m, kind).not.toBeNull();
      rows[kind] = { 'Sek/Einsatz': Math.round(m!.seconds), 'Stufe 1 $/min': Math.round(m!.perMin) };
      per.push(m!.perMin);
    }
    console.log('BALANCE', JSON.stringify(rows));
    expect(Math.max(...per) / Math.min(...per)).toBeLessThan(1.2); // kein Dienst zahlt je Minute mehr als das 1,2-fache eines anderen
  });
});
