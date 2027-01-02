import { describe, expect, it, vi } from 'vitest';
import { createPhoneEnv, type PhoneDeps } from './phoneWiring';
import { FETCH_FEE, taxiFare } from './phone';

function setup(over: Partial<Record<string, unknown>> = {}) {
  const stats = { money: 5000, bank: 1000, health: 50, maxHealth: 200, earn(n: number) { this.money += n; } };
  const wanted = { stars: 0, crime: vi.fn(), atLeast: vi.fn() };
  const log = { taxi: [] as number[][], wp: [] as unknown[], calls: [] as string[], sms: [] as unknown[] };
  const deps = {
    stats, wanted,
    dispatch: { calls: 0, active: false, busy: () => false, call: (k: string) => { log.calls.push(k); return true; }, release: vi.fn(), update: vi.fn() },
    vehicles: [] as unknown[], owned: [] as { v: unknown }[],
    city: { pumpNear: () => ({ x: 100, z: 0 }), stationsNear: () => [], pushOutCircle: () => null },
    missions: { phase: 'idle', forceOffer: vi.fn(), offer: { x: 7, z: 9 } },
    progress: { playSeconds: 1000 },
    jobBoard: { request: () => ({ ok: true, msg: 'Auftrag angenommen', contact: { name: 'X' } }) },
    playerStart: { x: 0, z: 0 },
    home: () => ({ properties: [] }),
    pos: () => ({ x: 0, z: 0 }),
    blocked: () => null, indoors: () => false, driving: () => null, riding: () => false, lastDriven: () => null, questBusy: () => false,
    waypoint: () => null,
    setWaypoint: (w: unknown) => log.wp.push(w),
    taxiRide: (x: number, z: number, f: number) => log.taxi.push([x, z, f]),
    setSmsJob: (c: unknown) => log.sms.push(c),
    photo: () => 'Foto', photoHint: () => '',
    ...over,
  } as unknown as PhoneDeps;
  return { env: createPhoneEnv(deps), stats, wanted, log, deps };
}

describe('Notruf', () => {
  it('Handy gesperrt, drinnen und im Wasser kommt kein Einsatzwagen', () => {
    expect(setup({ blocked: () => 'Handy einkassiert' }).env.emergency('police')).toBe('Handy einkassiert');
    expect(setup({ indoors: () => true }).env.emergency('police')).toMatch(/Drinnen/);
    expect(setup({ pos: () => ({ x: 0, z: 100000 }) }).env.emergency('police')).toMatch(/Wasser|unterwegs|Streife|kein/i);
  });
  it('Polizei rufen bei Fahndung wird zurückverfolgt: Hitze steigt', () => {
    const { env, wanted, log } = setup(); wanted.stars = 2;
    expect(env.emergency('police')).toMatch(/zurückverfolgt/);
    expect(wanted.crime).toHaveBeenCalledWith(2);
    expect(wanted.atLeast).toHaveBeenCalledWith(8);
    expect(log.calls).toEqual([]);
  });
  it('Rettungswagen: nur wenn etwas fehlt und genug Geld da ist', () => {
    const a = setup(); a.stats.health = a.stats.maxHealth;
    expect(a.env.emergency('ambulance')).toBe('Dir fehlt nichts.');
    const b = setup(); b.stats.money = 0;
    expect(b.env.emergency('ambulance')).toMatch(/Zu teuer/);
    const c = setup();
    expect(c.env.emergency('ambulance')).toMatch(/Rettungswagen unterwegs/);
    expect(c.log.calls).toEqual(['ambulance']);
  });
  it('Feuerwehr nur bei brennendem Wrack in 90 m', () => {
    expect(setup().env.emergency('fire')).toBe('Hier brennt nichts.');
    const burning = { wrecked: true, burn: 5, x: 30, z: 0 };
    expect(setup({ vehicles: [burning] }).env.emergency('fire')).toMatch(/unterwegs/);
    expect(setup({ vehicles: [{ ...burning, x: 200 }] }).env.emergency('fire')).toBe('Hier brennt nichts.');
  });
  it('schon laufender Einsatz und fehlendes Fahrzeug werden gemeldet', () => {
    expect(setup({ dispatch: { calls: 0, active: false, busy: () => true, call: () => true, release: vi.fn(), update: vi.fn() } }).env.emergency('police')).toMatch(/schon unterwegs/);
    expect(setup({ dispatch: { calls: 0, active: false, busy: () => false, call: () => false, release: vi.fn(), update: vi.fn() } }).env.emergency('police')).toMatch(/Kein Fahrzeug/);
  });
});

describe('Taxi', () => {
  const wp = { x: 600, z: 0 };
  it('ohne Markierung, im Auto, gesucht oder drinnen gibt es keine Fahrt', () => {
    expect(setup().env.taxiToWaypoint()).toMatch(/Markierung/);
    expect(setup({ waypoint: () => wp, driving: () => ({}) }).env.taxiToWaypoint()).toMatch(/aus/);
    const w = setup({ waypoint: () => wp }); w.wanted.stars = 1;
    expect(w.env.taxiToWaypoint()).toMatch(/gesucht/);
    expect(setup({ waypoint: () => wp, indoors: () => true }).env.taxiToWaypoint()).toMatch(/draußen/);
  });
  it('zu nahes Ziel, zu wenig Geld, sonst Fahrt zum Fahrpreis', () => {
    expect(setup({ waypoint: () => ({ x: 30, z: 0 }) }).env.taxiToWaypoint()).toMatch(/zu nah/);
    const poor = setup({ waypoint: () => wp }); poor.stats.money = 0;
    expect(poor.env.taxiToWaypoint()).toMatch(/Zu teuer/);
    const ok = setup({ waypoint: () => wp });
    expect(ok.env.taxiToWaypoint()).toMatch(/Taxi unterwegs/);
    expect(ok.log.taxi).toEqual([[600, 0, taxiFare(600)]]);
  });
  it('gehört dem Spieler die Taxi-Zentrale, ist die Fahrt gratis', () => {
    const t = setup({ waypoint: () => wp, freeTaxi: () => true }); t.stats.money = 0;
    t.env.taxiToWaypoint();
    expect(t.log.taxi[0][2]).toBe(0);
  });
});

describe('Bank', () => {
  it('einzahlen und abheben bewegen Geld zwischen Hand und Konto, nie ins Minus', () => {
    const { env, stats } = setup();
    expect(env.deposit(1000)).toMatch(/eingezahlt/);
    expect([stats.money, stats.bank]).toEqual([4000, 2000]);
    expect(env.deposit(99999)).toBe('Nicht genug Bargeld.');
    expect(env.deposit(0)).toBe('Nicht genug Bargeld.');
    env.deposit('all'); expect([stats.money, stats.bank]).toEqual([0, 6000]);
    expect(env.withdraw(100000)).toBe('Nicht genug auf dem Konto.');
    env.withdraw('all'); expect([stats.money, stats.bank]).toEqual([6000, 0]);
    expect(env.withdraw('all')).toBe('Nicht genug auf dem Konto.');
  });
});

describe('Wagen holen', () => {
  const car = (o: Record<string, unknown> = {}) => ({ wrecked: false, x: 500, z: 500, heading: 0, vx: 1, vz: 1, spec: { name: 'Limousine' }, group: { position: { y: 0 } }, sync: vi.fn(), ...o });
  it('Fehlerfälle: kein eigener Wagen, schon im Auto, Totalschaden, in der Garage, zu wenig Geld', () => {
    expect(setup().env.fetchCar()).toMatch(/eigenen Wagen/);
    const v = car();
    expect(setup({ lastDriven: () => v, owned: [{ v }], driving: () => ({}), vehicles: [v] }).env.fetchCar()).toMatch(/schon im Auto/);
    const w = car({ wrecked: true });
    expect(setup({ lastDriven: () => w, owned: [{ v: w }], vehicles: [w] }).env.fetchCar()).toMatch(/Totalschaden/);
    expect(setup({ lastDriven: () => v, owned: [{ v }], vehicles: [] }).env.fetchCar()).toMatch(/Garage/);
    const poor = setup({ lastDriven: () => v, owned: [{ v }], vehicles: [v] }); poor.stats.money = 0;
    expect(poor.env.fetchCar()).toMatch(/Zu teuer/);
  });
  it('bringt den Wagen an den Bordstein und kostet die Gebühr', () => {
    const v = car();
    const { env, stats } = setup({ lastDriven: () => v, owned: [{ v }], vehicles: [v] });
    const before = stats.money;
    const r = env.fetchCar();
    expect(r).toMatch(/steht am Bordstein|Parkplatz/);
    if (r.includes('Bordstein')) {
      expect(stats.money).toBe(before - FETCH_FEE);
      expect(v.sync).toHaveBeenCalled();
      expect(Math.hypot(v.x, v.z)).toBeLessThan(200); // in der Nähe des Spielers
      expect([v.vx, v.vz]).toEqual([0, 0]);
    }
  });
});

describe('Navi, Aufträge, Kamera', () => {
  it('Navi-Ziele: nächste zuerst, feste Ziele außerhalb am Ende', () => {
    const t = setup().env.navTargets();
    const labels = t.map((x) => x.label);
    expect(labels[0]).toBe('Tankstelle');
    expect(labels.slice(-3)).toEqual(['Militärbasis (Tor)', 'Flughafen (Terminal)', 'Stadtflughafen (Terminal)']);
  });
  it('Markierung setzen und löschen', () => {
    const { env, log } = setup();
    expect(env.setWaypoint(3, 4, 'Bank')).toMatch(/Navi: Bank/);
    expect(env.clearWaypoint()).toBe('Markierung gelöscht.');
    expect(log.wp).toEqual([{ x: 3, z: 4 }, null]);
  });
  it('Auftrag per SMS: Angebot am Spieler, Markierung am Treffpunkt; abgelehnt: nur Nachricht', () => {
    const a = setup();
    expect(a.env.requestJob('Kai')).toBe('Auftrag angenommen');
    expect(a.deps.missions.forceOffer).toHaveBeenCalledWith(0, 0);
    expect(a.log.wp).toEqual([{ x: 7, z: 9 }]);
    expect(a.log.sms.length).toBe(1);
    const b = setup({ jobBoard: { request: () => ({ ok: false, msg: 'Keine Zeit' }) } });
    expect(b.env.requestJob('Kai')).toBe('Keine Zeit');
    expect(b.log.wp).toEqual([]);
  });
  it('Tierfoto und Angeln: gesperrt, drinnen, im Auto', () => {
    expect(setup().env.photo()).toBe('Foto');
    expect(setup({ indoors: () => true }).env.photo()).toMatch(/Drinnen/);
    expect(setup({ blocked: () => 'gesperrt' }).env.photo()).toBe('gesperrt');
    const f = setup({ fish: () => 'Fisch!', driving: () => ({}) });
    expect(f.env.fish!()).toMatch(/zu Fuß/);
    expect(setup({ fish: () => 'Fisch!' }).env.fish!()).toBe('Fisch!');
    expect(setup().env.fish).toBeUndefined();
  });
});

describe('Garage, Orte und Musik', () => {
  const car = (over = {}) => ({ x: 300, z: 400, hp: 50, wrecked: false, spec: { name: 'Falke' }, ...over });
  it('zeigt Zustand und Ort je Wagen und markiert ihn auf der Karte', () => {
    const here = car(), wreck = car({ wrecked: true }), away = car();
    let wp: unknown = null;
    const { env } = setup({ owned: [{ v: here }, { v: wreck }, { v: away }], vehicles: [here, wreck], waypoint: () => wp, setWaypoint: (w: unknown) => { wp = w; } });
    expect(env.cars!().map((c) => [c.hp, c.dist, c.state])).toEqual([[0.5, 500, 'da'], [0, 500, 'wrack'], [0.5, 500, 'garage']]);
    expect(env.locateCar!(1)).toMatch(/nicht mehr/); expect(env.locateCar!(2)).toMatch(/Garage/); expect(wp).toBeNull();
    expect(env.locateCar!(0)).toMatch(/markiert/);
    expect(env.waypoint!()).toMatchObject({ label: 'Falke', x: 300, z: 400, dist: 500 });
    wp = { x: 10, z: 0 }; // selbst auf der Karte gesetzt
    expect(env.waypoint!()!.label).toBe('Markierung');
    expect(env.fetchCar(2)).toMatch(/Garage/);
  });
  it('Taxi zu festen Orten prüft wie zur Markierung und nennt den Preis vorher', () => {
    const { env, log } = setup();
    const t = env.places!().find((p) => p.label === 'Pier')!;
    const fare = env.taxiPrice!(t.x, t.z);
    expect(env.taxiTo!(t.x, t.z)).toMatch(/Taxi unterwegs/);
    expect(log.taxi).toEqual([[t.x, t.z, fare]]);
    expect(setup({ freeTaxi: () => true }).env.taxiPrice!(t.x, t.z)).toBe(0);
  });
  it('Musik läuft auch zu Fuß; „Radio aus“ wird beim Weiterschalten übersprungen', () => {
    const radio = { index: 0, next() { this.index = (this.index + 1) % 4; }, get stationName() { return 'S' + this.index; } };
    const m = setup({ radio }).env.music!;
    expect(m.on()).toBe(false);
    m.toggle(); expect([m.on(), m.name()]).toEqual([true, 'S1']);
    m.next(); m.next(); m.next(); expect(m.name()).toBe('S1');
    m.toggle(); expect([m.on(), radio.index]).toEqual([false, 0]);
  });
});

describe('Navi in der Hauptstadt', () => {
  const bonn = { pos: () => ({ x: -9905, z: -404 }) };
  it('nennt Bonner Ziele, keine aus der alten Stadt', () => {
    const t = setup(bonn).env.navTargets(), labels = t.map((x) => x.label);
    for (const l of ['Krankenhaus', 'Polizeiwache', 'Bonn Hauptbahnhof']) expect(labels).toContain(l);
    expect(labels.join()).not.toMatch(/FBI|Militär|flughafen/i);
    expect(t.every((x) => x.label === 'Tankstelle' || x.dist < 1500)).toBe(true);
    expect(t.map((x) => x.dist)).toEqual(t.map((x) => x.dist).sort((a, b) => a - b));
  });
  it('alle Orte: die Gruppe der Stadt, in der man steht, kommt zuerst', () => {
    expect(setup(bonn).env.places!()[0].group).toBe('Hauptstadt Bonn');
    const alt = setup().env.places!();
    expect(alt[0].group).toBe('Stadt');
    expect(alt.at(-1)!.group).toBe('Hauptstadt Bonn');
  });
});
