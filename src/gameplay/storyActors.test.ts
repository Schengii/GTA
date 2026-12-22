import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { AMBUSH_MULT, ENGAGE, SIGHT, STOP_HP, alertRate, carGap, createStoryActors, inCone, type ActorEnv } from './storyActors';
import type { ActorDef, GangMember } from './story';
import type { Vehicle } from '../vehicles/vehicle';
import { seedRandom } from '../testUtil';

let restore: () => void;
beforeEach(() => { restore = seedRandom(7); });
afterEach(() => restore());

function setup(over: Partial<ActorEnv> = {}) {
  const me = { x: 500, y: 0.25, z: 500 }, log = { hurt: 0, shots: 0, xp: 0, banners: [] as string[], over: 0 }, vehicles: Vehicle[] = [], scene = new THREE.Scene();
  const flags = { crouch: false, car: null as Vehicle | null, sees: true };
  const env: ActorEnv = {
    scene, vehicles, world: null, player: () => (flags.car ? { x: flags.car.x, y: 0, z: flags.car.z } : me), playerCar: () => flags.car, crouched: () => flags.crouch,
    groundHeight: () => 0.25, blocked: () => false, sees: () => flags.sees, canBeShot: () => true,
    hurt: (n) => { log.hurt += n; }, shot: () => { log.shots++; }, sparks: () => {}, banner: (t) => { log.banners.push(t); }, xp: (n) => { log.xp += n; }, ranOver: () => { log.over++; }, rnd: Math.random, ...over,
  };
  const a = createStoryActors(env), step = (s: number, dt = 0.05) => { for (let t = 0; t < s - 1e-9; t += dt) a.update(dt); };
  const at = (x: number, z: number) => { me.x = x; me.z = z; a.update(0); };
  return { a, env, me, log, vehicles, scene, flags, step, at };
}
const gang = (list: GangMember[], mood: 'guard' | 'hostile' | 'meeting' = 'guard'): ActorDef => ({ kind: 'gang', mood, list });
const car = (mode: 'tail' | 'escort' | 'flee', to: { x: number; z: number } | null, raiders = 0): ActorDef => ({ kind: 'car', mode, spec: 'sedan', x: 55, z: 55, to, raiders });

describe('Sichtkegel', () => {
  it('sieht nach vorn, nicht nach hinten, ganz nah in jede Richtung', () => {
    expect(inCone(0, 10, 0, SIGHT)).toBe(true);
    expect(inCone(0, -10, 0, SIGHT)).toBe(false);
    expect(inCone(10, 0, 0, SIGHT)).toBe(false);
    expect(inCone(0, -1.5, 0, SIGHT)).toBe(true);
    expect(inCone(0, SIGHT + 1, 0, SIGHT)).toBe(false);
    expect(inCone(0, -10, Math.PI * 3, SIGHT)).toBe(true); // Winkel über 180°
  });
  it('nah geht es schneller als am Rand des Blickfelds', () => {
    expect(alertRate(3, SIGHT)).toBeGreaterThan(alertRate(15, SIGHT) * 2);
  });
});

describe('Wachen', () => {
  const G: GangMember[] = [{ x: 0, z: 0, face: 0 }];
  it('entdecken, wer im Blickfeld steht, und greifen dann an', () => {
    const t = setup(); t.a.start('g', gang(G)); t.at(0, 9);
    t.step(0.4);
    expect(t.a.state('g')!.alert).toBeGreaterThan(0.05);
    expect(t.a.state('g')!.alert).toBeLessThan(1);
    t.step(3);
    expect(t.a.state('g')!.alert).toBe(1);
    t.step(6);
    expect(t.log.shots).toBeGreaterThan(0);
  });
  it('sehen nicht nach hinten und nicht durch Wände; Verdacht legt sich wieder', () => {
    const t = setup(); t.a.start('g', gang(G)); t.at(0, -9); t.step(6);
    expect(t.a.state('g')!.alert).toBe(0);
    const w = setup(); w.flags.sees = false; w.a.start('g', gang(G)); w.at(0, 9); w.step(6);
    expect(w.a.state('g')!.alert).toBe(0);
    w.flags.sees = true; w.step(0.6); const seen = w.a.state('g')!.alert;
    expect(seen).toBeGreaterThan(0);
    w.at(400, 400); w.step(8);
    expect(w.a.state('g')!.alert).toBe(0);
  });
  it('geduckt bleibt man auf mittlere Entfernung unbemerkt, stehend nicht', () => {
    const t = setup(); t.flags.crouch = true; t.a.start('g', gang(G)); t.at(0, 12); t.step(5);
    expect(t.a.state('g')!.alert).toBe(0);
    t.flags.crouch = false; t.step(5);
    expect(t.a.state('g')!.alert).toBe(1);
  });
  it('hören Rennen und Schüsse, mit Schalldämpfer nur nahe', () => {
    const t = setup(); t.a.start('g', gang(G)); t.at(0, -20);
    t.a.noise(0, -20, true); expect(t.a.state('g')!.alert).toBeLessThan(1);
    t.a.noise(0, -20, false); expect(t.a.state('g')!.alert).toBe(1);
  });
  it('laufen ihren Rundgang ab', () => {
    const t = setup(); t.a.start('g', gang([{ x: 0, z: 0, walk: [{ x: 6, z: 0 }, { x: 0, z: 0 }] }])); t.at(300, 300);
    let far = 0, back = false;
    for (let i = 0; i < 600; i++) { t.step(0.05); const x = t.a.state('g')!.x; far = Math.max(far, x); if (far > 5 && x < 1) back = true; }
    expect(far).toBeGreaterThan(5);
    expect(back).toBe(true);
  });
  it('ahnungslose Wachen fallen leise, eine gefundene Leiche weckt die anderen', () => {
    const t = setup(); t.a.start('g', gang([{ x: 0, z: 0, face: 0 }, { x: 0, z: -8, face: 0 }])); t.at(0, -30);
    const front = t.a.foes().find((f) => f.z === 0)!;
    expect(front.hit(80 / AMBUSH_MULT + 1)).toBe('killed');
    expect(t.a.state('g')!.alive).toBe(1);
    expect(t.a.state('g')!.alert).toBeLessThan(1);
    t.step(8);
    expect(t.a.state('g')!.alert).toBe(1);
  });
});

describe('Schusswechsel', () => {
  it('Gegner treffen, sind aber zu überleben; außer Reichweite bleiben sie am Platz', () => {
    const t = setup(); t.a.start('g', gang([{ x: 0, z: 0 }, { x: 4, z: 0 }], 'hostile')); t.at(0, ENGAGE + 30); t.step(5);
    expect(t.a.state('g')!.z).toBe(0);
    expect(t.log.shots).toBe(0);
    t.at(0, 14); t.step(10);
    expect(t.log.hurt).toBeGreaterThan(0);
    expect(t.log.hurt).toBeLessThan(150);
  });
  it('viele Schützen sind nicht beliebig tödlich', () => {
    const list = Array.from({ length: 9 }, (_, i): GangMember => ({ x: i * 2 - 8, z: 0, weapon: 'smg' })), few = setup(), many = setup();
    few.a.start('g', gang(list.slice(3, 6), 'hostile')); many.a.start('g', gang(list, 'hostile'));
    for (const t of [few, many]) { t.at(0, 12); t.step(30); }
    expect(many.log.hurt).toBeLessThan(few.log.hurt * 2.2);
  });
  it('Anführer ruft Verstärkung und beendet mit seiner Aufgabe den Kampf', () => {
    const t = setup(); t.a.start('g', gang([{ x: 0, z: 0, boss: 'Dante', hp: 400 }, { x: 3, z: 0 }, { x: -20, z: 0, wave: 1 }, { x: 20, z: 0, wave: 2 }], 'hostile')); t.at(0, 60);
    expect(t.a.state('g')).toMatchObject({ alive: 4, boss: { name: 'Dante', k: 1 } });
    const boss = () => t.a.foes().find((f) => Math.abs(f.x) < 2.5)!;
    expect(t.a.foes().length).toBe(2);
    boss().hit(150); t.step(0.1); expect(t.a.foes().length).toBe(3);
    boss().hit(130); t.step(0.1); expect(t.a.foes().length).toBe(4);
    expect(t.log.banners).toEqual(['DANTE RUFT VERSTÄRKUNG', 'DANTE RUFT VERSTÄRKUNG']);
    expect(boss().hit(500)).toBe('killed');
    expect(t.a.state('g')!.alive).toBe(0);
    const { shots, hurt } = t.log; t.at(0, 12); t.step(10); // die übrigen werfen die Waffen weg, niemand rückt nach
    expect(t.log.shots).toBe(shots);
    expect(t.log.hurt).toBe(hurt);
    expect(t.a.foes().length).toBe(3);
    expect(t.a.foes().every((f) => !f.threat)).toBe(true);
    expect(t.a.selfDefense(0, 0)).toBe(false);
  });
  it('fällt der Anführer sofort, kommt keine Verstärkung mehr', () => {
    const t = setup(); t.a.start('g', gang([{ x: 0, z: 0, boss: 'Salko', hp: 100 }, { x: 3, z: 0 }, { x: 5, z: 0 }, { x: 9, z: 0, wave: 1 }], 'hostile')); t.at(0, 60);
    t.a.foes()[0].hit(999); t.step(1);
    expect(t.a.foes().length).toBe(2);
    expect(t.log.banners).toEqual([]);
  });
  it('ohne Anführer kommt die Verstärkung, wenn kaum noch einer steht', () => {
    const t = setup(); t.a.start('g', gang([{ x: 0, z: 0 }, { x: 3, z: 0 }, { x: 9, z: 0, wave: 1 }], 'hostile')); t.at(0, 60);
    t.step(0.2); expect(t.a.foes().length).toBe(2);
    t.a.foes()[0].hit(999); t.step(0.1);
    expect(t.a.foes().length).toBe(2);
    expect(t.a.state('g')!.alive).toBe(2);
  });
  it('Wachen einer Gruppe werden beim Kampf übernommen, nicht doppelt aufgestellt', () => {
    const t = setup(), list = [{ x: 0, z: 0 }, { x: 3, z: 0 }]; t.a.start('g', gang(list)); t.a.foes()[0].hit(999);
    t.a.start('g', gang(list, 'hostile'));
    expect(t.a.foes().length).toBe(1);
    expect(t.a.foes()[0].threat).toBe(true);
  });
  it('niemand läuft durch einen abgestellten Wagen, alle kommen trotzdem voran', () => {
    const t = setup(); t.a.start('g', { kind: 'gang', mood: 'hostile', list: [{ x: 0, z: 0 }, { x: 1.5, z: -1 }, { x: -2, z: 0 }], cars: [{ spec: 'limo', x: 0, z: 6, h: Math.PI / 2 }] });
    t.at(0, 40);
    const v = t.vehicles[0]; let least = 9, far = 0;
    for (let i = 0; i < 600; i++) { t.step(0.05); for (const f of t.a.foes()) { least = Math.min(least, carGap(v, f.x, f.z)); far = Math.max(far, f.z); } }
    expect(least).toBeGreaterThan(0.2);
    expect(far).toBeGreaterThan(12);
  });
  it('eine wartende Gruppe (Foto) bleibt friedlich', () => {
    const t = setup(); t.a.start('g', gang([{ x: 0, z: 0 }, { x: 2, z: 0, boss: 'Dante' }], 'meeting')); t.at(0, 6); t.a.noise(0, 5, false); t.step(5);
    expect(t.log.shots).toBe(0);
    expect(t.a.foes().every((f) => !f.threat)).toBe(true);
  });
  it('Notwehr nur im Umkreis eines laufenden Auftrags', () => {
    const t = setup(); t.a.start('g', gang([{ x: 0, z: 0 }], 'hostile'));
    expect(t.a.selfDefense(20, 0)).toBe(true);
    expect(t.a.selfDefense(300, 0)).toBe(false);
    t.a.clear();
    expect(t.a.selfDefense(20, 0)).toBe(false);
  });
});

describe('Fahrende Ziele', () => {
  it('der beschattete Wagen wartet auf den Spieler, fährt dann los und kommt an', () => {
    const t = setup(); t.a.start('k', car('tail', { x: 179, z: 55 })); const v = t.vehicles[0], x0 = v.x;
    t.at(500, 500); t.step(4);
    expect(Math.abs(v.x - x0)).toBeLessThan(0.5);
    expect(t.a.state('k')!.waiting).toBe(true);
    let arrived = false, top = 0;
    for (let i = 0; i < 1200 && !arrived; i++) { t.me.x = v.x - 30; t.me.z = v.z; t.step(0.05); top = Math.max(top, v.speed); arrived = t.a.state('k')!.arrived; }
    expect(arrived).toBe(true);
    expect(top).toBeLessThan(15);
    expect(Math.hypot(v.x - 179, v.z - 55)).toBeLessThan(18);
  });
  it('rammen fällt auf', () => {
    const t = setup(); t.a.start('k', car('tail', { x: 303, z: 55 })); const v = t.vehicles[0]; t.at(v.x - 20, v.z); t.step(1);
    expect(t.a.state('k')!.alert).toBe(0);
    v.damage(30); t.step(0.05);
    expect(t.a.state('k')!.alert).toBe(1);
  });
  it('die Flucht endet mit beschädigtem Motor: Fahrer steigt aus und hebt die Hände', () => {
    const t = setup(); t.a.start('r', car('flee', null)); const v = t.vehicles[0]; t.at(v.x - 20, v.z); t.step(4);
    expect(Math.hypot(v.x - 55, v.z - 55)).toBeGreaterThan(8);
    expect(t.a.state('r')!.out).toBe(false);
    const n = t.scene.children.length;
    v.hp = STOP_HP - 5; t.step(8);
    expect(t.a.state('r')!.out).toBe(true);
    expect(t.scene.children.length).toBe(n + 1); // der Fahrer
    expect(v.speed).toBeLessThan(1.2);
    t.a.drop('r', false);
    expect(t.scene.children.length).toBe(n - 1); // Wagen und Fahrer weg
    expect(t.vehicles.length).toBe(0);
  });
  it('eingekeilt und langsam: er gibt auf', () => {
    const t = setup(); t.a.start('r', car('flee', null)); const v = t.vehicles[0]; t.at(v.x - 6, v.z); t.step(1);
    for (let i = 0; i < 200 && !t.a.state('r')!.out; i++) { v.vx = v.vz = 0; t.me.x = v.x - 5; t.me.z = v.z; t.step(0.05); }
    expect(t.a.state('r')!.out).toBe(true);
  });
  it('Geleit: wartet auf den Spieler, Verfolger kommen über die Strecke verteilt und geben beschädigt auf', () => {
    const t = setup(); t.a.start('g', car('escort', { x: 427, z: 55 }, 3)); const v = t.vehicles[0];
    t.at(v.x - 15, v.z); t.step(2);
    t.at(v.x - 200, v.z); t.step(3);
    expect(t.a.state('g')!.waiting).toBe(true);
    let most = 0;
    for (let i = 0; i < 2400 && !t.a.state('g')!.arrived && !t.a.state('g')!.out; i++) {
      t.me.x = v.x - 15; t.me.z = v.z; t.step(0.05); most = Math.max(most, t.a.state('g')!.alive);
      for (const r of t.vehicles.slice(1)) if (Math.hypot(r.x - v.x, r.z - v.z) < 25) r.hp = Math.min(r.hp, 20); // Spieler hält sie ab
    }
    expect(t.log.banners.filter((b) => b === 'VERFOLGER!').length).toBe(3);
    expect(most).toBeGreaterThan(0);
    expect(t.a.state('g')!.arrived).toBe(true);
    t.a.drop('g', true); // Erfolg: Wagen bleiben stehen und dürfen später verschwinden
    expect(t.vehicles.length).toBe(4);
    expect(t.vehicles.every((r) => r.disposable && !r.aiControlled)).toBe(true);
  });
  it('steigt der Spieler in den gestellten Wagen, bleibt er beim Aufräumen erhalten', () => {
    const t = setup(); t.a.start('r', car('flee', null)); const v = t.vehicles[0]; t.flags.car = v; t.step(0.1);
    expect(t.a.state('r')!.out).toBe(true);
    t.a.drop('r', false);
    expect(t.vehicles).toContain(v);
  });
});

describe('Aufräumen', () => {
  it('nach dem Erfolg verschwinden Figuren, sobald der Spieler weg ist', () => {
    const t = setup(), n = t.scene.children.length; t.a.start('g', gang([{ x: 0, z: 0 }, { x: 2, z: 0 }], 'hostile')); t.at(0, 20);
    expect(t.scene.children.length).toBe(n + 2);
    t.a.drop('g', true); t.step(0.1);
    expect(t.scene.children.length).toBe(n + 2);
    t.at(0, 200); t.step(0.1);
    expect(t.scene.children.length).toBe(n);
    expect(t.a.state('g')).toBeNull();
  });
  it('Deckungswagen gehören dem Auftrag und verschwinden beim Scheitern', () => {
    const t = setup(); t.a.start('g', { kind: 'gang', mood: 'hostile', list: [{ x: 0, z: 0 }], cars: [{ spec: 'limo', x: 5, z: 5, h: 1 }] });
    expect(t.vehicles.length).toBe(1);
    t.a.drop('g', false);
    expect(t.vehicles.length).toBe(0);
  });
  it('Minikarte: Wachen gelb, Gegner rot, wartende Gruppen gar nicht', () => {
    const t = setup(); t.a.start('a', gang([{ x: 0, z: 0 }])); t.a.start('b', gang([{ x: 50, z: 0 }], 'hostile')); t.a.start('c', gang([{ x: 90, z: 0 }], 'meeting'));
    const dots: Parameters<typeof t.a.dots>[0] = []; t.a.dots(dots);
    expect(dots.map((d) => d.color)).toEqual(['#ffb84a', '#ff4a3a']);
  });
});
