import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { COOLDOWN_MIN, FIRST_EVENT, MUG_NOTICE, MUG_TIME, REPAIR_TIME, createStreetEvents, type StreetEnv } from './streetEvents';
import type { Vehicle } from '../vehicles/vehicle';

function setup(over: Partial<StreetEnv> = {}) {
  const player = { x: 0, z: 0 }, log: string[] = [], vehicles: Vehicle[] = [];
  let money = 0, use = false;
  const env: StreetEnv = {
    scene: new THREE.Scene(), vehicles, isPlayerCar: () => false, player: () => player, onFoot: () => true, allowed: () => true,
    inCity: () => true, groundHeight: () => 0, blocked: () => false, sidewalk: (x, z) => ({ x, z }),
    parking: (x, z) => ({ x, z, heading: 0 }), holdingUse: () => use, banner: (s) => log.push(s), earn: (n) => { money += n; },
    xp: () => {}, alarm: () => {}, rnd: () => 0.5, targets: [], goalLine: () => {}, ...over,
  };
  const ev = createStreetEvents(env);
  return { ev, env, player, log, vehicles, money: () => money, setUse: (v: boolean) => { use = v; } };
}

describe('Zufallsereignisse', () => {
  it('beginnt erst nach der Wartezeit und nur, wenn erlaubt', () => {
    let ok = false;
    const s = setup({ allowed: () => ok });
    s.ev.update(FIRST_EVENT + 1);
    expect(s.ev.current).toBeNull();
    ok = true;
    s.ev.update(FIRST_EVENT + 1);
    expect(s.ev.current).not.toBeNull();
  });

  it('Dieb läuft weg, lässt sich einholen, die Tasche bringt die Belohnung', () => {
    const s = setup();
    expect(s.ev.start('thief')).toBe(true);
    const thief = s.ev.current!.thief!.group.position, d0 = Math.hypot(thief.x, thief.z);
    s.ev.update(1);
    expect(Math.hypot(thief.x, thief.z)).toBeGreaterThan(d0);
    s.player.x = thief.x; s.player.z = thief.z;
    s.ev.update(0.01);
    expect(s.ev.current!.phase).toBe('return');
    expect(s.ev.foes()).toEqual([]);
    const reward = s.ev.current!.reward, victim = s.ev.current!.person.group.position;
    s.player.x = victim.x; s.player.z = victim.z;
    s.ev.update(0.1);
    expect(s.money()).toBe(reward);
    expect(s.ev.current).toBeNull();
    s.ev.update(COOLDOWN_MIN - 1);
    expect(s.ev.current).toBeNull();
  });

  it('Treffer stellt den Dieb, zu weit weg entkommt er', () => {
    const s = setup();
    s.ev.start('thief');
    s.ev.foes()[0].hit();
    expect(s.ev.current!.phase).toBe('return');
    s.ev.clear();
    s.ev.start('thief');
    s.player.x = 500;
    s.ev.update(0.1);
    expect(s.ev.current).toBeNull();
    expect(s.log).toContain('DER DIEB IST ENTKOMMEN');
  });

  it('Überfall: der Räuber flieht, wenn man näher kommt oder die Zeit um ist', () => {
    const s = setup();
    expect(s.ev.start('mugging')).toBe(true);
    s.ev.update(1);
    expect(s.ev.current!.phase).toBe('threat');
    expect(s.ev.foes().length).toBe(1);
    const t = s.ev.current!.thief!.group.position;
    s.player.x = t.x + MUG_NOTICE - 1; s.player.z = t.z;
    s.ev.update(0.1);
    expect(s.ev.current!.phase).toBe('chase');
    expect(s.ev.current!.kind).toBe('thief');
    s.ev.clear();
    s.player.x = 0; s.player.z = 0;
    s.ev.start('mugging');
    s.ev.update(MUG_TIME + 1);
    expect(s.ev.current!.phase).toBe('chase');
  });

  it('Überfall: ein Treffer stellt den Räuber sofort', () => {
    const s = setup();
    s.ev.start('mugging');
    s.ev.foes()[0].hit();
    expect(s.ev.current!.phase).toBe('return');
  });

  it('Verfolgung: wer den Flüchtigen abfängt, bekommt die Belohnung; Schüsse zählen nicht als Notwehr', () => {
    const s = setup();
    expect(s.ev.start('pursuit')).toBe(true);
    expect(s.ev.foes()).toEqual([]);
    const t = s.ev.current!.thief!.group.position, reward = s.ev.current!.reward;
    expect(s.ev.selfDefense(t.x, t.z)).toBe(false);
    s.player.x = t.x; s.player.z = t.z;
    s.ev.update(0.01);
    expect(s.money()).toBe(reward);
    expect(s.ev.current!.phase).toBe('arrest');
    s.ev.update(20);
    expect(s.ev.current).toBeNull();
  });

  it('Verfolgung: ohne Hilfe fasst der Beamte den Flüchtigen selbst, ohne Belohnung', () => {
    const s = setup({ rnd: () => 0.1 });
    s.ev.start('pursuit');
    const t = s.ev.current!.thief!.group.position;
    for (let i = 0; i < 1200 && s.ev.current?.phase === 'chase'; i++) { s.player.x = t.x; s.player.z = t.z - 30; s.ev.update(0.05); } // folgt mit Abstand
    expect(s.ev.current!.phase).toBe('arrest');
    expect(s.money()).toBe(0);
  });

  it('Panne: E gedrückt halten behebt sie, Loslassen weit weg setzt zurück', () => {
    const s = setup();
    expect(s.ev.start('breakdown')).toBe(true);
    const car = s.ev.current!.car!;
    s.player.x = car.x + 2; s.player.z = car.z;
    s.ev.update(0.1);
    expect(s.ev.hint).toContain('E halten');
    s.setUse(true);
    s.ev.update(REPAIR_TIME / 2);
    s.player.x = car.x + 20;
    s.ev.update(0.1);
    expect(s.ev.current!.progress).toBe(0);
    s.player.x = car.x + 2;
    s.ev.update(REPAIR_TIME + 0.1);
    expect(s.money()).toBeGreaterThan(0);
    expect(s.ev.current!.phase).toBe('leave');
    s.player.x = car.x + 100;
    s.ev.update(20);
    expect(s.ev.current).toBeNull();
    expect(s.vehicles).not.toContain(car);
  });
});
