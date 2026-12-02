import { describe, expect, it } from 'vitest';
import { TaxiJob, type TaxiCtx } from './taxi';

const ctx = (o: Partial<TaxiCtx> = {}): TaxiCtx => ({ active: true, x: 55, z: 55, speed: 0, hp: 100, ...o });
let seed = 7;
const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

/** Simuliert Zeit und gibt alle Ereignisse zurück. */
function run(job: TaxiJob, seconds: number, c: TaxiCtx) {
  const out: string[] = [];
  for (let t = 0; t < seconds; t += 0.1) {
    const e = job.update(0.1, c);
    if (e) out.push(e.type);
  }
  return out;
}

describe('Taxi-Fahrten', () => {
  it('bietet erst nach kurzer Wartezeit einen Fahrgast an', () => {
    const job = new TaxiJob(rand);
    expect(run(job, 2, ctx())).toEqual([]);
    expect(run(job, 3, ctx())).toEqual(['offer']);
    expect(job.phase).toBe('pickup');
    expect(job.target?.label).toBe('Fahrgast abholen');
  });

  it('Abholen braucht Nähe und langsames Tempo, danach läuft die Fahrt mit Zeitlimit', () => {
    const job = new TaxiJob(rand);
    run(job, 5, ctx());
    expect(run(job, 1, ctx({ x: job.pickup.x, z: job.pickup.z, speed: 12 }))).toEqual([]);
    expect(run(job, 0.2, ctx({ x: job.pickup.x, z: job.pickup.z, speed: 1 }))).toEqual(['pickup']);
    expect(job.phase).toBe('ride');
    expect(job.timeLeft).toBeGreaterThan(25);
  });

  it('Ankunft zahlt Fahrpreis, sanfte Fahrt gibt Trinkgeld, harte nicht', () => {
    for (const [hp, tipped] of [[100, true], [60, false]] as const) {
      const job = new TaxiJob(rand);
      run(job, 5, ctx());
      run(job, 0.2, ctx({ x: job.pickup.x, z: job.pickup.z }));
      let ev: ReturnType<TaxiJob['update']> = null;
      for (let i = 0; i < 3 && !ev; i++) ev = job.update(0.1, ctx({ x: job.dest.x, z: job.dest.z, hp }));
      expect(ev?.type).toBe('done');
      if (ev?.type === 'done') {
        expect(ev.pay).toBeGreaterThan(40);
        expect(ev.tip > 0).toBe(tipped);
      }
      expect(job.fares).toBe(1);
    }
  });

  it('Zeitüberschreitung beendet die Fahrt ohne Lohn, Aussteigen bricht ab', () => {
    const job = new TaxiJob(rand);
    run(job, 5, ctx());
    run(job, 0.2, ctx({ x: job.pickup.x, z: job.pickup.z }));
    expect(run(job, 600, ctx())).toContain('fail');
    expect(job.fares).toBe(0);
    run(job, 6, ctx());
    expect(job.phase).toBe('pickup');
    expect(run(job, 0.1, ctx({ active: false }))).toEqual(['cancel']);
    expect(job.phase).toBe('off');
  });
});
