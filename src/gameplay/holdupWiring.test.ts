import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createStallRunner, createVanHeistRunner, type StallEnv, type VanHeistEnv } from './holdupWiring';
import { Vehicle } from '../vehicles/vehicle';
import { BANKVAN_SPEC, JEWELVAN_SPEC } from '../traffic/trafficManager';
import { VAN_BREACH_TIME, VAN_SURRENDER_TIME } from './holdup';

function vanEnv(over: Partial<VanHeistEnv> = {}) {
  const scene = new THREE.Scene();
  const vehicles: Vehicle[] = [];
  const log = { earned: [] as number[], crime: [] as number[], released: 0, ejected: 0, hurt: 0, banners: [] as string[], done: 0 };
  const me = { x: 0, y: 0, z: 0, heading: 0 };
  const env: VanHeistEnv = {
    scene, vehicles: () => vehicles, player: () => me,
    onFoot: () => true, outsideVehicle: () => true, canBeShot: () => true, aimKeyDown: () => false,
    releaseTraffic: () => { log.released++; }, spawnEjected: () => { log.ejected++; },
    alarm: () => {}, sfxShot: () => {}, sfxCrash: () => {}, sfxClick: () => {}, sparks: () => {},
    hurt: () => { log.hurt++; }, earn: (n) => { log.earned.push(n); }, holdupDone: () => { log.done++; },
    banner: (t) => { log.banners.push(t); }, crime: (p) => { log.crime.push(p); }, rnd: () => 0,
    ...over,
  };
  return { env, scene, vehicles, log, me, runner: createVanHeistRunner(env) };
}

/** Stellt die Spielfigur ans Heck und lässt die Zeit laufen. */
function standAtRear(t: ReturnType<typeof vanEnv>, van: Vehicle, seconds: number) {
  t.me.x = van.x - Math.sin(van.heading) * (van.spec.length / 2 + 1.2);
  t.me.z = van.z - Math.cos(van.heading) * (van.spec.length / 2 + 1.2);
  for (let s = 0; s < seconds; s += 0.1) t.runner.update(0.1, t.me.x, t.me.z);
}

describe('Transporter-Überfall (Verdrahtung)', () => {
  it('meldet den Beginn genau einmal an Zeugen und Beamte', () => {
    const seen: [number, number][] = [];
    const t = vanEnv({ witnessed: (x, z) => { seen.push([x, z]); } });
    const van = new Vehicle(BANKVAN_SPEC, 100, 100, 0); t.vehicles.push(van);
    t.runner.start(van);
    standAtRear(t, van, VAN_SURRENDER_TIME + VAN_BREACH_TIME + 0.5);
    expect(seen).toEqual([[100, 100]]);
  });

  it('Geldtransporter: Besatzung steigt aus, Wachmann zielt, Heck bricht auf, 7 Beutesäcke', () => {
    const t = vanEnv();
    const van = new Vehicle(BANKVAN_SPEC, 100, 100, 0); t.vehicles.push(van);
    t.runner.start(van);
    expect(t.runner.robbed.has(van)).toBe(true);
    expect(t.log.crime).toEqual([6]);
    expect(t.log.released).toBe(1);
    expect(t.log.ejected).toBe(1);        // nur der Fahrer; der Wachmann steigt separat aus
    expect(t.runner.guard).not.toBeNull();
    expect(t.runner.heist?.phase).toBe('surrender');
    standAtRear(t, van, VAN_SURRENDER_TIME + VAN_BREACH_TIME + 0.5);
    expect(t.runner.heist).toBeNull();     // abgeschlossen und aufgeräumt
    expect(t.runner.guard).toBeNull();     // Wachmann gibt auf und läuft weg
    expect(t.runner.bagCount).toBe(7);
    expect(t.log.hurt).toBeGreaterThan(0); // Wachmann hat geschossen (rnd = 0 trifft immer)
    expect(t.log.earned[0]).toBe(604);     // 40 % sofort: 1500 - 7 * floor(900 / 7)
    expect(t.log.done).toBe(1);
    expect(t.log.ejected).toBe(2);         // plus der aufgebende Wachmann
  });

  it('Schmucktransporter hat keinen Wachmann und bringt Beute in Säcken', () => {
    const t = vanEnv();
    const van = new Vehicle(JEWELVAN_SPEC, 50, 0, 1); t.vehicles.push(van);
    t.runner.start(van);
    expect(t.runner.guard).toBeNull();
    expect(t.log.ejected).toBe(2);         // Fahrer und Beifahrer
    standAtRear(t, van, VAN_SURRENDER_TIME + VAN_BREACH_TIME + 0.5);
    expect(t.runner.bagCount).toBe(7);
    expect(t.log.hurt).toBe(0);
  });

  it('Fortschritt läuft nur am Heck: weit weg bleibt die Tür zu', () => {
    const t = vanEnv();
    const van = new Vehicle(JEWELVAN_SPEC, 0, 0, 0); t.vehicles.push(van);
    t.runner.start(van);
    t.me.x = van.x + 10; t.me.z = van.z + 10;
    for (let s = 0; s < 8; s += 0.1) t.runner.update(0.1, t.me.x, t.me.z);
    expect(t.runner.heist?.phase).toBe('breach');
    expect(t.runner.bagCount).toBe(0);
  });

  it('bricht ab, wenn der Spieler über 70 m weg ist', () => {
    const t = vanEnv();
    const van = new Vehicle(BANKVAN_SPEC, 0, 0, 0); t.vehicles.push(van);
    t.runner.start(van);
    t.runner.update(0.1, 80, 0);
    expect(t.runner.heist).toBeNull();
    expect(t.runner.van).toBeNull();
    expect(t.runner.guard).toBeNull();
  });

  it('Beutesack aufheben bringt Geld und entfernt den Sack', () => {
    const t = vanEnv();
    const van = new Vehicle(JEWELVAN_SPEC, 0, 0, 0); t.vehicles.push(van);
    t.runner.start(van);
    standAtRear(t, van, VAN_SURRENDER_TIME + VAN_BREACH_TIME + 0.5);
    const bag = t.scene.children.find((c) => c instanceof THREE.Mesh);
    expect(bag).toBeDefined();
    const before = t.log.earned.length;
    for (let s = 0; s < 3; s += 0.1) { t.me.x = bag!.position.x; t.me.z = bag!.position.z; t.runner.update(0.1, t.me.x, t.me.z); }
    expect(t.log.earned.length).toBeGreaterThan(before);
    expect(t.runner.bagCount).toBeLessThan(7);
  });

  it('Beutesäcke landen nie in einer Wand, auch wenn sie dorthin fliegen', () => {
    // Wand ab x = 1,5: wer weiter rechts liegt, wird zurückgeschoben
    const wall = (x: number, _z: number, r: number) => (x + r > 1.5 ? { x: 1.5 - (x + r), z: 0 } : null);
    const t = vanEnv({ pushOut: wall, rnd: () => 0.05 }); // Flugrichtung schräg nach hinten +x, direkt in die Wand
    const van = new Vehicle(JEWELVAN_SPEC, 0, 0, 0); t.vehicles.push(van);
    t.runner.start(van);
    standAtRear(t, van, VAN_SURRENDER_TIME + VAN_BREACH_TIME + 0.3);
    for (let s = 0; s < 1; s += 0.1) t.runner.update(0.1, 40, 40); // Spieler weit weg: nichts wird aufgehoben
    const bags = t.scene.children.filter((c) => c instanceof THREE.Mesh);
    expect(bags.length).toBe(7);
    for (const b of bags) expect(b.position.x + 0.4).toBeLessThanOrEqual(1.5 + 0.001);
  });

  it('ohne Wand fliegen die Säcke in die Flugrichtung (Gegenprobe)', () => {
    const t = vanEnv({ rnd: () => 0.05 });
    const van = new Vehicle(JEWELVAN_SPEC, 0, 0, 0); t.vehicles.push(van);
    t.runner.start(van);
    standAtRear(t, van, VAN_SURRENDER_TIME + VAN_BREACH_TIME + 0.3);
    for (let s = 0; s < 1; s += 0.1) t.runner.update(0.1, 40, 40);
    const bags = t.scene.children.filter((c) => c instanceof THREE.Mesh);
    expect(Math.max(...bags.map((b) => b.position.x)) + 0.4).toBeGreaterThan(1.5); // ohne Wand läge mindestens ein Sack hinter der Wandlinie
  });

  it('kein Beutesack landet unter dem Wagen, egal wohin er fliegt', () => {
    for (const roll of [0, 0.25, 0.5, 0.75, 0.999]) {
      const t = vanEnv({ rnd: () => roll });
      const van = new Vehicle(JEWELVAN_SPEC, 0, 0, 0); t.vehicles.push(van); // Wurf 0 zeigt genau nach vorn
      t.runner.start(van);
      standAtRear(t, van, VAN_SURRENDER_TIME + VAN_BREACH_TIME + 0.3);
      for (let s = 0; s < 1; s += 0.1) t.runner.update(0.1, 40, 40);
      for (const b of t.scene.children.filter((c) => c instanceof THREE.Mesh)) {
        const dx = b.position.x - van.x, dz = b.position.z - van.z;
        const along = dx * Math.sin(van.heading) + dz * Math.cos(van.heading), side = dx * Math.cos(van.heading) - dz * Math.sin(van.heading);
        expect(along < -van.spec.length / 2 || Math.abs(side) > van.spec.width / 2, `Wurf ${roll}: Sack bei ${along.toFixed(2)}/${side.toFixed(2)}`).toBe(true);
      }
    }
  });

  it('Zielen aus der Nähe lässt einen Transporter anhalten, ohne Zielen nicht', () => {
    let aim = false;
    const t = vanEnv({ aimKeyDown: () => aim });
    const van = new Vehicle(BANKVAN_SPEC, 0, 10, 0); // vor dem Spieler (Blickrichtung +z)
    expect(t.runner.aimedAt(van)).toBe(false);
    aim = true;
    expect(t.runner.aimedAt(van)).toBe(true);
    t.me.heading = Math.PI; // wegdrehen
    expect(t.runner.aimedAt(van)).toBe(false);
  });
});

function stallEnv() {
  const scene = new THREE.Scene();
  const stalls = [{ x: 10, z: 10 }];
  const log = { earned: [] as number[], crime: [] as number[], police: 0, done: 0, xp: 0, banners: [] as string[] };
  const robbedShops = new Map<string, number>();
  const env: StallEnv = {
    scene, stallsNear: () => stalls, now: () => 123, banner: (t) => { log.banners.push(t); },
    crime: (p) => { log.crime.push(p); }, alarm: () => {}, reportPolice: () => { log.police++; },
    earn: (n) => { log.earned.push(n); }, holdupDone: () => { log.done++; }, gainXp: () => { log.xp++; },
    robbedShops, rnd: () => 0.5,
  };
  return { env, scene, log, robbedShops, runner: createStallRunner(env) };
}

describe('Marktstand-Überfall (Verdrahtung)', () => {
  it('ohne Händler (noch nicht erzeugt) lässt sich der Stand nicht ausrauben', () => {
    const t = stallEnv();
    expect(t.runner.startRob({ x: 10, z: 10 })).toBe(false);
  });

  it('Händler erscheint nahe am Stand und wird nicht doppelt erzeugt', () => {
    const t = stallEnv();
    t.runner.updateVendors(0.1, 12, 12);
    const n = t.scene.children.length;
    expect(n).toBeGreaterThan(0);
    t.runner.updateVendors(0.1, 12, 12);
    expect(t.scene.children.length).toBe(n);
  });

  it('Überfall: Kasse leeren, Beute 40 bis 149, Sperrfrist wird eingetragen', () => {
    const t = stallEnv();
    t.runner.updateVendors(0.1, 11, 11);
    expect(t.runner.startRob({ x: 10, z: 10 })).toBe(true);
    for (let s = 0; s < 10; s += 0.1) t.runner.updateHoldup(0.1, 10, 10, true);
    expect(t.log.earned).toHaveLength(1);
    expect(t.log.earned[0]).toBeGreaterThanOrEqual(40);
    expect(t.log.earned[0]).toBeLessThan(150);
    expect(t.log.done).toBe(1);
    expect(t.log.xp).toBe(1);
    expect(t.robbedShops.get('stall 10,10')).toBe(123);
    expect(t.runner.robbing).toBeNull();
  });

  it('Weggehen bricht den Überfall ab, ohne Beute', () => {
    const t = stallEnv();
    t.runner.updateVendors(0.1, 11, 11);
    t.runner.startRob({ x: 10, z: 10 });
    for (let s = 0; s < 0.5; s += 0.1) t.runner.updateHoldup(0.1, 10, 10, true);
    for (let s = 0; s < 3; s += 0.1) t.runner.updateHoldup(0.1, 50, 50, true);
    expect(t.log.earned).toHaveLength(0);
    expect(t.runner.robbing).toBeNull();
    expect(t.runner.holdup.phase).toBe('idle');
  });

  it('Schüsse in der Nähe merkt sich der Händler ohne Fehler', () => {
    const t = stallEnv();
    t.runner.noteShot(10, 10);
    t.runner.updateVendors(0.1, 11, 11);
    expect(t.scene.children.length).toBeGreaterThan(0);
  });
});
