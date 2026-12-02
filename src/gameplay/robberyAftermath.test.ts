import { describe, it, expect } from 'vitest';
import { AFTERMATH_WINDOW, DYE_COLOR, DYE_LOSS, DYE_MARK_TIME, NEWS_DELAY, createRobberyAftermath, type AftermathEnv } from './robberyAftermath';

function setup(roll: number) {
  const log = { banners: [] as string[], alarms: 0, witnesses: 0, cordons: 0, spent: 0, heat: 0, smokes: 0, redSmokes: 0 };
  const env: AftermathEnv = {
    rnd: () => roll,
    banner: (t) => log.banners.push(t),
    alarm: () => { log.alarms++; },
    witness: () => { log.witnesses++; },
    cordon: () => { log.cordons++; },
    spend: (n) => { log.spent += n; },
    holdHeat: (h) => { log.heat = Math.max(log.heat, h); },
    smoke: (_x, _z, _y, c) => { log.smokes++; if (c === DYE_COLOR) log.redSmokes++; },
    placeName: () => 'Hauptstraße',
  };
  return { a: createRobberyAftermath(env), log };
}
const kiosk = { x: 10, z: 20, label: 'Kiosk', loot: 200, bank: false, alarmed: true };

describe('Folgen eines Laden-Überfalls draußen', () => {
  it('beim Verlassen: Passanten fliehen, Zeuge ruft an, Tatort wird abgesperrt, Radiomeldung kommt verzögert', () => {
    const { a, log } = setup(0.99); // kein Farbbeutel
    a.robbed(kiosk);
    expect(a.pending).toBe(true);
    a.exited(10.5, 20.5);
    expect(a.pending).toBe(false);
    expect([log.alarms, log.witnesses, log.cordons]).toEqual([1, 1, 1]);
    expect(log.spent).toBe(0);
    expect(a.marked).toBe(0);
    a.update(NEWS_DELAY - 0.5, 0, 0);
    expect(log.banners.some((b) => b.startsWith('RADIO'))).toBe(false);
    a.update(1, 0, 0);
    expect(log.banners.find((b) => b.startsWith('RADIO'))).toContain('Kiosk, Hauptstraße');
  });

  it('Farbbeutel: Teil der Beute weg, rote Wolke und Spur, Fahndung bleibt, bis die Farbe ab ist', () => {
    const { a, log } = setup(0.1); // Wurf unter der Laden-Wahrscheinlichkeit
    a.robbed(kiosk);
    a.exited(10, 20);
    expect(log.spent).toBe(Math.round(kiosk.loot * DYE_LOSS));
    expect(log.redSmokes).toBeGreaterThanOrEqual(6);
    expect(a.marked).toBe(DYE_MARK_TIME);
    expect(log.heat).toBeGreaterThanOrEqual(8);
    const before = log.redSmokes;
    for (let t = 0; t < 2; t += 0.05) a.update(0.05, 0, 0);
    expect(log.redSmokes - before).toBeGreaterThanOrEqual(6); // Spur etwa alle 0,25 s
    for (let t = 0; t < DYE_MARK_TIME; t += 0.5) a.update(0.5, 0, 0);
    expect(a.marked).toBe(0);
    expect(log.banners).toContain('DIE FARBE IST AB');
  });

  it('andere Tür oder zu spät: keine Folgen; Bank hat öfter Farbbeutel als ein Laden', () => {
    const far = setup(0.99);
    far.a.robbed(kiosk);
    far.a.exited(100, 100);
    expect(far.log.alarms).toBe(0);
    far.a.update(AFTERMATH_WINDOW + 1, 0, 0);
    far.a.exited(10, 20);
    expect(far.log.alarms).toBe(0);
    const bank = setup(0.35);
    bank.a.robbed({ ...kiosk, bank: true, label: 'Bank' }); bank.a.exited(10, 20);
    const shop = setup(0.35);
    shop.a.robbed(kiosk); shop.a.exited(10, 20);
    expect(bank.log.spent).toBeGreaterThan(0);
    expect(shop.log.spent).toBe(0);
  });

  it('reset verwirft Tatort und Markierung', () => {
    const { a, log } = setup(0.1);
    a.robbed(kiosk); a.exited(10, 20);
    a.reset();
    expect(a.marked).toBe(0);
    a.update(NEWS_DELAY + 1, 0, 0);
    expect(log.banners.some((b) => b.startsWith('RADIO'))).toBe(false);
  });
});
