import { describe, it, expect } from 'vitest';
import { createNews, STATEMENT_GAP } from './phoneNews';
import { Inbox, PhoneMenu, taxiFare, createJobBoard, JOB_CONTACTS, type PhoneEnv } from './phone';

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
  it('Taxipreis: 1 € je 12 m, mindestens 15 €', () => {
    expect(taxiFare(10)).toBe(15);
    expect(taxiFare(1200)).toBe(100);
  });
  it('öffnen, Startseite hat neun Apps, schließen', () => {
    const { e } = env();
    const m = new PhoneMenu(e);
    expect(m.view()).toBeNull();
    m.show();
    expect(m.view()!.items.map((i) => i.label)).toEqual(['Notruf', 'Taxi', 'Garage', 'Bank', 'Nachrichten', 'Navi', 'Kamera', 'Ziele', 'Mehr']);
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
    expect(m.view()!.hero).toMatchObject({ kind: 'bank', bank: '1.000 €' });
    m.choose(1);
    expect(m.view()!.hero).toMatchObject({ bank: '1.100 €', cash: '400 €' });
    expect((m.view()!.hero as { log: { amount: number }[] }).log[0].amount).toBe(100); // Kontoauszug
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
    expect(m.choose(12)).toBe('');
    expect(log).toEqual([]);
  });

  it('Nachrichten listen die Kontakte; im Verlauf fragt man nach einem Auftrag', () => {
    const { e, log } = env();
    const m = new PhoneMenu(e);
    m.show();
    m.choose(5); // Nachrichten
    expect(m.view()!.items.map((i) => i.label)).toEqual(JOB_CONTACTS.map((c) => c.name + ' (' + c.role + ')'));
    m.choose(3);
    expect(m.view()!.title).toBe('Vince');
    expect(m.choose(1)).toBe('Auftrag');
    expect(log).toContain('job:Vince');
    const chat = m.view()!.hero as { msgs: { mine?: boolean; text: string }[] };
    expect(chat.msgs.map((q) => !!q.mine)).toEqual([true, false]);
  });
});

describe('Handy-Startseite', () => {
  it('bleibt mit allen Funktionen bei neun Apps, alles per Ziffer erreichbar', () => {
    const { e, log } = env({ shot: () => 'gespeichert', cycleFilter: () => 'Filter: Sepia', filterName: () => 'Normal', fish: () => 'ausgeworfen', goals: () => [{ label: 'Ziel', hint: '1 / 4 · 50 €' }], achievements: () => [{ label: '✓ Erster', hint: 'x' }, { label: 'Zweiter', hint: 'y (1/2)' }] });
    const m = new PhoneMenu(e); m.show();
    expect(m.view()!.items.length).toBe(9);
    m.choose(7); // Kamera mit Fotomodus: Unterseite mit Sucher
    expect(m.view()!.hero!.kind).toBe('camera');
    expect(m.view()!.items.map((i) => i.label)).toEqual(['Tierfoto', 'Foto speichern', 'Fotofilter wechseln']);
    m.choose(1);
    expect(log).toContain('photo');
    m.back(); m.choose(8); // Ziele
    expect(m.view()!.items.map((i) => i.label)).toEqual(['Ziel', 'Erfolge']);
    expect(m.view()!.items[0].bar).toBe(0.25);
    expect(m.view()!.items[1].hint).toBe('1 von 2 geschafft');
    m.choose(2);
    expect(m.view()!.title).toBe('Erfolge');
    m.home(); m.choose(9); // Mehr
    expect(m.choose(1)).toBe('ausgeworfen');
  });

  it('lange Listen: „Weiter“ liegt immer auf der 9 und führt am Ende zum Anfang', () => {
    const { e } = env({ stats: () => Array.from({ length: 20 }, (_, i) => ['Zeile ' + i, String(i)] as [string, string]) });
    const m = new PhoneMenu(e); m.show(); m.choose(8); m.choose(1);
    const labels = () => m.view()!.items.map((i) => i.label);
    expect(labels().slice(0, 2)).toEqual(['Zeile 0', 'Zeile 1']); expect(labels()[8]).toBe('Weiter');
    m.choose(9); expect(labels()[0]).toBe('Zeile 8');
    m.choose(9); expect(labels()[3]).toBe('Zeile 19'); expect(labels()[8]).toBe('Zum Anfang');
    expect(m.choose(6)).toBe(''); // leerer Platz tut nichts
    m.choose(9); expect(labels()[0]).toBe('Zeile 0');
  });

  it('Taxi: feste Ziele mit Fahrpreis, Orte nach Gruppen', () => {
    const rides: number[][] = [];
    const { e } = env({ taxiTo: (x, z) => { rides.push([x, z]); return 'los'; }, taxiPrice: () => 70, places: () => [{ group: 'Stadt', label: 'Turm', x: 9, z: 9, dist: 900 }, { group: 'Stadt', label: 'Markt', x: 5, z: 5, dist: 300 }, { group: 'Ausflug', label: 'Strand', x: 7, z: 7, dist: 2000 }] });
    const m = new PhoneMenu(e); m.show(); m.choose(2);
    expect(m.view()!.items.map((i) => i.label)).toEqual(['Zur Markierung', 'Tankstelle', 'Weitere Ziele']); // 40 m sind zu nah
    expect(m.view()!.items[1].hint).toContain('70 €');
    m.choose(3); expect(m.view()!.items.map((i) => i.label)).toEqual(['Stadt', 'Ausflug']);
    m.choose(1); expect(m.view()!.items.map((i) => i.label)).toEqual(['Markt', 'Turm']);
    expect(m.choose(1)).toBe('los');
    expect(rides).toEqual([[5, 5]]);
  });

  it('Garage: Zustand und Ort je Wagen, einzeln holen oder markieren', () => {
    const got: (number | undefined)[] = [];
    const { e } = env({ fetchCar: (i) => { got.push(i); return 'kommt'; }, locateCar: (i) => 'Karte ' + i, cars: () => [{ name: 'Falke', hp: 0.5, dist: 120, state: 'da' }, { name: 'Bison', hp: 0, dist: 3, state: 'wrack' }] });
    const m = new PhoneMenu(e); m.show(); m.choose(3);
    expect(m.view()!.items.slice(1).map((i) => [i.label, i.hint, i.bar])).toEqual([['Falke', '120 m entfernt', 0.5], ['Bison', 'Totalschaden', 0]]);
    m.choose(2); m.choose(1); expect(m.choose(2)).toBe('Karte 0');
    m.back(); m.choose(1);
    expect(got).toEqual([0, undefined]);
  });

  it('Musik und Wetter unter „Mehr“', () => {
    let on = false, n = 0;
    const { e } = env({ weather: () => ({ rain: 1, fog: 0, dust: 0, day: 0.5, next: 50 }), music: { name: () => 'Sender ' + n, on: () => on, toggle: () => { on = !on; }, next: () => { n++; on = true; } } });
    const m = new PhoneMenu(e); m.show(); m.choose(9);
    expect(m.view()!.items[0].hint).toContain('Starker Regen');
    m.choose(1); expect(m.view()!.hero).toMatchObject({ kind: 'weather', next: 'Neue Wetterlage in rund 2 Stunden' });
    m.back(); m.choose(2); expect(m.choose(1)).toBe('Läuft: Sender 0'); expect(m.choose(2)).toBe('Läuft: Sender 1');
    expect(m.view()!.hero).toMatchObject({ kind: 'music', on: true });
  });
});

describe('Nachrichten', () => {
  it('zählen als ungelesen, bis der Verlauf offen ist', () => {
    const { e } = env(), inbox = new Inbox(() => '12:00'), seen: string[] = [];
    inbox.onNew = (q) => seen.push(q.from);
    const m = new PhoneMenu(e, inbox);
    inbox.add('Tony', 'Moin'); inbox.add('Bank', 'Geld');
    expect(seen).toEqual(['Tony', 'Bank']);
    m.show(); expect(m.view()!.items[4].badge).toBe(2);
    m.choose(5); expect(m.view()!.items.at(-1)).toMatchObject({ label: 'Bank', badge: 1, group: 'Dienste' });
    m.choose(1); m.view(); m.home();
    expect(m.view()!.items[4].badge).toBe(1);
  });

  it('Neuigkeiten: Kontakt ist wieder frei, Totalschaden, Unwetter, Einnahmen; beim Start kommt nichts Altes', () => {
    const inbox = new Inbox(() => ''), got: string[] = [], state = { wait: 0, wreck: true, rain: 0, earned: 500, goals: ['A'] };
    inbox.onNew = (q) => got.push(q.from);
    const news = createNews(inbox, {
      playSeconds: () => 5000, jobWait: (c) => (c === 'Lena' ? state.wait : 0), earned: () => state.earned,
      goals: () => state.goals.map((label) => ({ label, hint: '0 / 1' })), achievements: () => [{ label: '✓ Alt', hint: '' }],
      cars: () => [{ name: 'Falke', hp: 1, dist: 0, state: state.wreck ? 'wrack' : 'da' }], weather: () => ({ rain: state.rain, fog: 0, dust: 0, day: 0.5, next: 10 }),
    });
    const run = (s: number) => { for (let i = 0; i < s; i++) news.update(1); };
    run(5); expect(got).toEqual([]);
    state.wait = 30; run(2); state.wait = 0; run(2); expect(got).toEqual(['Lena']);
    state.wreck = false; run(1); state.wreck = true; run(3); expect(got.at(-1)).toBe('Versicherung');
    state.rain = 1; run(3); expect(got.at(-1)).toBe('Wetterdienst');
    state.earned = 900; run(3); expect(got.at(-1)).toBe('Wetterdienst'); run(STATEMENT_GAP); expect(got.at(-1)).toBe('Bank');
    state.goals = ['B']; run(1); expect(got.at(-1)).toBe('Tagesziele');
    expect(got.length).toBe(5);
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
