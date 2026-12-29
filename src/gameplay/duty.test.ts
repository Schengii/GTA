import { describe, expect, it } from 'vitest';
import { DutyJob, ESCAPE_DIST, dutyPay, EXTINGUISH_TIME, LOAD_TIME, TOW_LOAD_TIME, GARBAGE_LOAD_TIME, BUS_STOPS, BUS_DWELL, GARBAGE_STOPS, type DutyCtx, type DutyEvent } from './duty';

const HOSP = { x: -500, z: -300 };
const seq = (vals: number[]) => { let i = 0; return () => vals[i++ % vals.length]; };

/** Schritte bis zu einem Ereignis (höchstens n); `move` setzt die Position je Schritt. */
function run(job: DutyJob, c: DutyCtx, n: number, move?: (c: DutyCtx) => void): DutyEvent[] {
  const out: DutyEvent[] = [];
  for (let i = 0; i < n; i++) { move?.(c); const e = job.update(0.1, c); if (e) out.push(e); }
  return out;
}

describe('Einsatzfahrten', () => {
  it('Rettungswagen: Angebot, anhalten, einsteigen, Krankenhaus, Bezahlung, Stufe steigt', () => {
    const job = new DutyJob(HOSP, () => true, seq([0.5, 0.25]));
    const c: DutyCtx = { kind: 'ambulance', x: 0, z: 0, speed: 0 };
    expect(run(job, c, 40).map((e) => e.type)).toEqual(['offer']);
    expect(job.phase).toBe('goto');
    c.x = job.target.x + 3; c.z = job.target.z; c.speed = 10;
    expect(run(job, c, 5)).toEqual([]); // zu schnell
    c.speed = 0.5;
    expect(run(job, c, 1)[0].type).toBe('arrived');
    const ev = run(job, c, Math.ceil(LOAD_TIME / 0.1) + 1);
    expect(ev.map((e) => e.type)).toEqual(['loaded']);
    expect(job.target).toEqual(HOSP);
    c.x = HOSP.x; c.z = HOSP.z;
    const done = run(job, c, 1)[0];
    expect(done.type).toBe('done');
    if (done.type === 'done') { expect(done.level).toBe(1); expect(done.pay).toBeGreaterThan(150); }
    expect(job.level).toBe(2);
  });

  it('Feuerwehr: Löschen dauert, Wegfahren lässt den Fortschritt schwinden', () => {
    const job = new DutyJob(HOSP, () => true, seq([0.3, 0.7]));
    const c: DutyCtx = { kind: 'fire', x: 0, z: 0, speed: 0 };
    run(job, c, 40);
    c.x = job.target.x + 10; c.z = job.target.z;
    run(job, c, 1);
    expect(job.phase).toBe('work');
    run(job, c, 30);
    const p = job.progress;
    c.x += 40; run(job, c, 10);
    expect(job.progress).toBeLessThan(p);
    c.x -= 40;
    const ev = run(job, c, Math.ceil(EXTINGUISH_TIME / 0.1) + 5);
    expect(ev.at(-1)?.type).toBe('done');
  });

  it('Polizei: Rammen bis Schaden stellt den Fluchtwagen; Entkommen setzt die Stufe zurück', () => {
    const job = new DutyJob(HOSP, () => true, seq([0.5, 0.5]));
    job.level = 3;
    const s = { x: 100, z: 0, hp: 100, speed: 15 };
    const c: DutyCtx = { kind: 'police', x: 0, z: 0, speed: 20, suspect: s };
    run(job, c, 40);
    expect(job.phase).toBe('goto');
    s.hp = 40;
    const done = run(job, c, 1)[0];
    expect(done).toEqual({ type: 'done', pay: dutyPay('police', 3), level: 3 });
    // nächster Einsatz: Fluchtwagen entkommt
    s.hp = 100; // neuer Fluchtwagen
    run(job, c, 50);
    s.x = 400;
    expect(run(job, c, 1)[0]).toEqual({ type: 'fail', reason: 'Der Fluchtwagen ist entkommen.' });
    expect(job.level).toBe(1);
  });

  it('Polizei: Der Fluchtwagen startet deutlich näher, als er zum Entkommen braucht', () => {
    let k = 7; const rnd = () => (k = (k * 16807) % 2147483647) / 2147483647;
    for (let n = 0; n < 200; n++) { const job = new DutyJob(HOSP, () => true, rnd), x = rnd() * 300, z = rnd() * 300; run(job, { kind: 'police', x, z, speed: 0 }, 40); expect(job.phase).toBe('goto'); expect(Math.hypot(job.target.x - x, job.target.z - z)).toBeLessThan(ESCAPE_DIST - 40); }
  });

  it('Polizei: anhalten neben dem stehenden Fluchtwagen nimmt fest', () => {
    const job = new DutyJob(HOSP, () => true, seq([0.5, 0.5]));
    const s = { x: 5, z: 0, hp: 100, speed: 0 };
    const c: DutyCtx = { kind: 'police', x: 0, z: 0, speed: 0, suspect: s };
    const ev = run(job, c, 80);
    expect(ev.map((e) => e.type)).toEqual(['offer', 'done']);
  });

  it('Zeit abgelaufen: Fehlschlag; Aussteigen bricht ab; ungültige Orte werden übersprungen', () => {
    let calls = 0;
    const job = new DutyJob(HOSP, () => ++calls > 3, seq([0.5, 0.1]));
    const c: DutyCtx = { kind: 'fire', x: 0, z: 0, speed: 0 };
    run(job, c, 40);
    expect(calls).toBe(4);
    job.timeLeft = 0.05;
    expect(run(job, c, 1)[0]).toEqual({ type: 'fail', reason: 'Zu spät.' });
    run(job, c, 50);
    expect(job.busy).toBe(true);
    expect(run(job, { ...c, kind: null }, 1)[0]).toEqual({ type: 'cancel' });
    expect(job.phase).toBe('off');
  });

  it('Abschleppdienst: Wrack aufladen dauert, dann zum Schrottplatz, Bezahlung nach Strecke', () => {
    const SCRAP = { x: 500, z: 0 };
    const job = new DutyJob(HOSP, () => true, seq([0.5, 0.25]), () => SCRAP);
    const c: DutyCtx = { kind: 'tow', x: 0, z: 0, speed: 0 };
    expect(run(job, c, 40).map((e) => e.type)).toEqual(['offer']);
    expect(job.label).toBe('Wrack aufladen');
    c.x = job.target.x + 3; c.z = job.target.z;
    expect(run(job, c, 1)[0].type).toBe('arrived');
    expect(run(job, c, Math.ceil(TOW_LOAD_TIME / 0.1) - 5)).toEqual([]); // noch nicht fertig
    expect(run(job, c, 10).map((e) => e.type)).toEqual(['loaded']);
    expect(job.target).toEqual(SCRAP);
    expect(job.label).toBe('Zum Schrottplatz bringen');
    c.x = SCRAP.x; c.z = SCRAP.z;
    const done = run(job, c, 1)[0];
    expect(done.type).toBe('done');
    if (done.type === 'done') expect(done.pay).toBeGreaterThan(dutyPay('tow', 1));
  });

  it('Müllabfuhr: drei Haltestellen nacheinander, dann zur Deponie und Bezahlung', () => {
    const DUMP = { x: 600, z: 0 };
    const job = new DutyJob(HOSP, () => true, seq([0.5, 0.25, 0.7, 0.1, 0.3, 0.9]), () => DUMP);
    const c: DutyCtx = { kind: 'garbage', x: 0, z: 0, speed: 0 };
    expect(run(job, c, 40).map((e) => e.type)).toEqual(['offer']);
    expect(job.stopsLeft).toBe(GARBAGE_STOPS);
    const seen: string[] = [];
    for (let k = 0; k < GARBAGE_STOPS; k++) {
      c.x = job.target.x + 2; c.z = job.target.z;
      seen.push(...run(job, c, 1).map((e) => e.type));
      seen.push(...run(job, c, Math.ceil(GARBAGE_LOAD_TIME / 0.1) + 2).map((e) => e.type));
    }
    expect(seen).toEqual(['arrived', 'next', 'arrived', 'next', 'arrived', 'loaded']);
    expect(job.target).toEqual(DUMP);
    c.x = DUMP.x; c.z = DUMP.z;
    const done = run(job, c, 1)[0];
    expect(done.type).toBe('done');
    if (done.type === 'done') expect(done.pay).toBeGreaterThan(dutyPay('garbage', 1));
  });

  it('Buslinie: vier Haltestellen nacheinander, am Ende bezahlt, Streckenzuschlag', () => {
    let n = 0;
    const job = new DutyJob(HOSP, () => true, seq([0.5]), () => null, () => ({ x: 300 * ++n, z: 0 }));
    const c: DutyCtx = { kind: 'bus', x: 0, z: 0, speed: 0 };
    expect(run(job, c, 40).map((e) => e.type)).toEqual(['offer']);
    expect(job.stopsLeft).toBe(BUS_STOPS);
    const seen: string[] = [];
    let last = job.target;
    for (let k = 0; k < BUS_STOPS; k++) {
      c.x = job.target.x + 3; c.z = job.target.z;
      seen.push(...run(job, c, 1).map((e) => e.type));
      const ev = run(job, c, Math.ceil(BUS_DWELL / 0.1) + 2);
      seen.push(...ev.map((e) => e.type));
      const done = ev.find((e) => e.type === 'done');
      if (done && done.type === 'done') expect(done.pay).toBeGreaterThan(dutyPay('bus', 1));
      last = job.target;
    }
    void last;
    expect(seen).toEqual(['arrived', 'next', 'arrived', 'next', 'arrived', 'next', 'arrived', 'done']);
  });

  it('Bezahlung wächst mit der Stufe bis 10', () => {
    expect(dutyPay('fire', 1)).toBe(130);
    expect(dutyPay('fire', 2)).toBe(156);
    expect(dutyPay('fire', 15)).toBe(dutyPay('fire', 10));
    expect(dutyPay('ambulance', 1, 1000)).toBe(450);
  });
});
