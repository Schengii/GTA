import { describe, it, expect } from 'vitest';
import { PhoneMenu, taxiFare, type PhoneEnv } from './phone';

function env(over: Partial<PhoneEnv> = {}) {
  const log: string[] = [];
  let money = 500, bank = 1000;
  const e: PhoneEnv = {
    money: () => money, bank: () => bank, stars: () => 0,
    emergency: (k) => { log.push('emergency:' + k); return 'unterwegs'; },
    taxiToWaypoint: () => { log.push('taxi'); return 'Taxi'; },
    fetchCar: () => { log.push('fetch'); return 'Wagen da'; },
    deposit: (a) => { const n = a === 'all' ? money : a; money -= n; bank += n; return `ein ${n}`; },
    withdraw: (a) => { const n = a === 'all' ? bank : a; bank -= n; money += n; return `ab ${n}`; },
    navTargets: () => [{ label: 'Zuhause', x: 1, z: 2, dist: 40 }, { label: 'Tankstelle', x: 3, z: 4, dist: 1500 }],
    setWaypoint: (x, z, l) => { log.push(`wp:${l}:${x},${z}`); return 'Markiert'; },
    clearWaypoint: () => { log.push('clear'); return 'gelöscht'; },
    ...over,
  };
  return { e, log, state: () => ({ money, bank }) };
}

describe('Handy', () => {
  it('Taxipreis: 1 $ je 12 m, mindestens 15 $', () => {
    expect(taxiFare(10)).toBe(15);
    expect(taxiFare(1200)).toBe(100);
  });
  it('öffnen, Startseite hat fünf Einträge, schließen', () => {
    const { e } = env();
    const m = new PhoneMenu(e);
    expect(m.view()).toBeNull();
    m.show();
    expect(m.view()!.items.map((i) => i.label)).toEqual(['Notruf', 'Taxi', 'Wagen holen', 'Bank', 'Navi']);
    m.hide();
    expect(m.open).toBe(false);
  });
  it('Notruf: Unterseite, Auswahl ruft den Dienst, Rücktaste führt zurück', () => {
    const { e, log } = env();
    const m = new PhoneMenu(e); m.show();
    m.choose(1);
    expect(m.view()!.title).toBe('Notruf');
    expect(m.view()!.canGoBack).toBe(true);
    expect(m.choose(2)).toBe('unterwegs');
    expect(log).toEqual(['emergency:ambulance']);
    m.back();
    expect(m.view()!.title).toBe('Handy');
    m.back();
    expect(m.open).toBe(false);
  });
  it('Notruf warnt, wenn man gesucht wird', () => {
    const { e } = env({ stars: () => 2 });
    const m = new PhoneMenu(e); m.show(); m.choose(1);
    expect(m.view()!.items[0].hint).toContain('gesucht');
  });
  it('Bank: Zahlen aktualisieren sich nach dem Einzahlen', () => {
    const { e } = env();
    const m = new PhoneMenu(e); m.show(); m.choose(4);
    expect(m.view()!.title).toContain('Konto $1000');
    m.choose(1);
    expect(m.view()!.title).toContain('Konto $1100');
    expect(m.view()!.title).toContain('Bar $400');
  });
  it('Navi: Ziele mit Entfernung, Auswahl setzt die Markierung', () => {
    const { e, log } = env();
    const m = new PhoneMenu(e); m.show(); m.choose(5);
    const v = m.view()!;
    expect(v.items[0]).toEqual({ label: 'Zuhause', hint: '40 m' });
    expect(v.items[1].hint).toBe('1.5 km');
    m.choose(2);
    expect(log).toContain('wp:Tankstelle:3,4');
    m.choose(3);
    expect(log).toContain('clear');
  });
  it('falsche Auswahl und geschlossenes Handy tun nichts', () => {
    const { e, log } = env();
    const m = new PhoneMenu(e);
    expect(m.choose(1)).toBe('');
    m.show();
    expect(m.choose(9)).toBe('');
    expect(log).toEqual([]);
  });
});
