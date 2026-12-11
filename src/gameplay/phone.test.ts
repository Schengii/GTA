import { describe, it, expect } from 'vitest';
import { PhoneMenu, taxiFare, createJobBoard, JOB_CONTACTS, type PhoneEnv } from './phone';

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
    requestJob: (c) => { log.push('job:' + c); return 'Auftrag'; },
    photo: () => { log.push('photo'); return 'Foto'; },
    photoHint: () => 'Tierfotos 0/3',
    ...over,
  };
  return { e, log, state: () => ({ money, bank }) };
}

describe('Handy', () => {
  it('Taxipreis: 1 $ je 12 m, mindestens 15 $', () => {
    expect(taxiFare(10)).toBe(15);
    expect(taxiFare(1200)).toBe(100);
  });
  it('öffnen, Startseite hat sieben Einträge, schließen', () => {
    const { e } = env();
    const m = new PhoneMenu(e);
    expect(m.view()).toBeNull();
    m.show();
    expect(m.view()!.items.map((i) => i.label)).toEqual(['Notruf', 'Taxi', 'Wagen holen', 'Bank', 'Aufträge', 'Navi', 'Kamera']);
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
    expect(m.view()!.title).toContain('Konto $1.000');
    m.choose(1);
    expect(m.view()!.title).toContain('Konto $1.100');
    expect(m.view()!.title).toContain('Bar $400');
  });
  it('Navi: Ziele mit Entfernung, Auswahl setzt die Markierung', () => {
    const { e, log } = env();
    const m = new PhoneMenu(e); m.show(); m.choose(6);
    const v = m.view()!;
    expect(v.items[0]).toEqual({ label: 'Zuhause', hint: '40 m' });
    expect(v.items[1].hint).toBe('1.5 km');
    m.choose(2);
    expect(log).toContain('wp:Tankstelle:3,4');
    m.choose(3);
    expect(log).toContain('clear');
  });
  it('Navi: Militärbasis und Flughafen bleiben auch bei vielen nahen Zielen in der Liste', () => {
    const near = Array.from({ length: 9 }, (_, i) => ({ label: 'Tankstelle ' + i, x: i, z: 0, dist: 100 + i }));
    const { e } = env({ navTargets: () => [...near, { label: 'Militärbasis (Tor)', x: 3038, z: 115, dist: 3000 }, { label: 'Flughafen (Terminal)', x: 2155, z: -566, dist: 2200 }] });
    const m = new PhoneMenu(e); m.show(); m.choose(6);
    const labels = m.view()!.items.map((i) => i.label);
    expect(labels.length).toBe(8); // 7 Ziele + Markierung löschen
    expect(labels).toContain('Militärbasis (Tor)');
    expect(labels).toContain('Flughafen (Terminal)');
  });
  it('falsche Auswahl und geschlossenes Handy tun nichts', () => {
    const { e, log } = env();
    const m = new PhoneMenu(e);
    expect(m.choose(1)).toBe('');
    m.show();
    expect(m.choose(9)).toBe('');
    expect(log).toEqual([]);
  });

  it('Aufträge-Seite listet die Kontakte, Auswahl fragt den Kontakt an', () => {
    const { e, log } = env();
    const m = new PhoneMenu(e);
    m.show();
    m.choose(5); // Aufträge
    expect(m.view()!.items.map((i) => i.label)).toEqual(JOB_CONTACTS.map((c) => c.name + ' (' + c.role + ')'));
    expect(m.choose(3)).toBe('Auftrag');
    expect(log).toContain('job:Vince');
  });
});

describe('Handy-Startseite', () => {
  it('bleibt mit allen Funktionen bei neun Einträgen in drei Gruppen, alles per Ziffer erreichbar', () => {
    const { e, log } = env({ shot: () => 'gespeichert', cycleFilter: () => 'Filter: Sepia', filterName: () => 'Normal', fish: () => 'ausgeworfen', goals: () => [{ label: 'Ziel', hint: '0 / 1' }], achievements: () => [{ label: 'Erfolg', hint: 'offen' }] });
    const m = new PhoneMenu(e); m.show();
    const items = m.view()!.items;
    expect(items.length).toBe(9);
    expect([...new Set(items.map((i) => i.group))].length).toBe(3);
    m.choose(7); // Kamera mit Fotomodus: Unterseite
    expect(m.view()!.items.map((i) => i.label)).toEqual(['Tierfoto', 'Foto speichern', 'Fotofilter wechseln']);
    m.choose(1);
    expect(log).toContain('photo');
    m.back(); m.choose(8); // Ziele
    expect(m.view()!.items.map((i) => i.label)).toEqual(['Tagesziele', 'Erfolge']);
    m.choose(2);
    expect(m.view()!.title).toBe('Erfolge');
    m.back(); m.back();
    expect(m.choose(9)).toBe('ausgeworfen');
  });
});

describe('Auftragsvergabe per SMS', () => {
  it('Kontakt vergibt einen Auftrag mit Bonus und hat danach Wartezeit', () => {
    const b = createJobBoard();
    const r = b.request('Lena', 100, false);
    expect(r.ok).toBe(true);
    expect(r.contact!.bonus).toBe(1.4);
    expect(b.wait('Lena', 100)).toBe(150);
    const again = b.request('Lena', 160, false);
    expect(again.ok).toBe(false);
    expect(again.msg).toContain('noch mal');
    expect(b.request('Lena', 250, false).ok).toBe(true); // Wartezeit vorbei
    expect(b.request('Tony', 100, false).ok).toBe(true); // andere Kontakte unabhängig
  });
  it('bei laufendem Auftrag oder unbekanntem Kontakt kommt nichts', () => {
    const b = createJobBoard();
    expect(b.request('Tony', 0, true).ok).toBe(false);
    expect(b.wait('Tony', 0)).toBe(0); // Wartezeit wurde nicht verbraucht
    expect(b.request('Niemand', 0, false).ok).toBe(false);
  });
  it('heiße Ware gibt Fahndungshitze, höhere Belohnung', () => {
    const v = JOB_CONTACTS.find((c) => c.name === 'Vince')!;
    expect(v.heat).toBeGreaterThan(0);
    expect(v.bonus).toBeGreaterThan(JOB_CONTACTS.find((c) => c.name === 'Tony')!.bonus);
  });
});

describe('Handy-Kamera', () => {
  it('steht im Hauptmenü und macht ein Foto', () => {
    const { e, log } = env();
    const m = new PhoneMenu(e);
    m.show();
    const i = m.view()!.items.findIndex((x) => x.label === 'Kamera');
    expect(i).toBeGreaterThanOrEqual(0);
    m.choose(i + 1);
    expect(log).toContain('photo');
  });
});
