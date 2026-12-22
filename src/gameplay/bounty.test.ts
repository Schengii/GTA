import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Bounty, BOUNTY_CAP, BOUNTY_PER_COP, BOUNTY_TIME } from './bounty';
import { createBounty, officeDoor, HUNT_GAP, type BountyEnv } from './bountyWiring';
import { ARRIVE_DELAY, DRIVE_LIMIT, WORK_TIME } from '../npc/taskForce';
import { KNOCK_TIME } from '../npc/underWheels';
import type { Vehicle } from '../vehicles/vehicle';

describe('Kopfgeld (rein)', () => {
  it('steigt je Beamtem bis zur Obergrenze und verfällt nach der Laufzeit', () => {
    const b = new Bounty();
    b.add();
    expect(b.amount).toBe(BOUNTY_PER_COP);
    for (let i = 0; i < 30; i++) b.add();
    expect(b.amount).toBe(BOUNTY_CAP);
    expect(b.update(BOUNTY_TIME - 1)).toBe(false);
    expect(b.update(2)).toBe(true);
    expect(b.active).toBe(false);
  });

  it('übersteht das Speichern und verwirft Unsinn', () => {
    const b = new Bounty();
    b.add(); b.update(100);
    expect(Bounty.parse(b.toJSON()).amount).toBe(BOUNTY_PER_COP);
    expect(Bounty.parse(b.toJSON()).left).toBe(BOUNTY_TIME - 100);
    expect(Bounty.parse({ amount: -5, left: 10 }).active).toBe(false);
    expect(Bounty.parse('x').active).toBe(false);
    expect(new Bounty().toJSON()).toBeUndefined();
  });
});

function setup() {
  const log: string[] = [];
  let money = 100000, stars = 0;
  const witness = { x: 8, z: 3 };
  let asked = false;
  const env: BountyEnv = {
    scene: new THREE.Scene(), vehicles: [], world: null, groundHeight: () => 0,
    witnesses: {
      witnessesAt: () => (asked ? [] : [witness]),
      question: (_w, _at, done) => { if (done) { asked = true; log.push('aussage'); } },
      makeWitnesses: () => log.push('zeugen'),
    },
    player: () => ({ x: 0, z: 40 }), isPlayerCar: (v) => !!(v as unknown as { mine?: boolean }).mine,
    banner: (t) => log.push(t),
    stars: () => stars, canBeShot: () => true, hurt: (d) => log.push(`treffer ${d}`), shot: () => {},
    blocked: () => false, money: () => money, pay: (n) => { money -= n; }, earn: (n) => { money += n; }, xp: () => {},
    copKilled: () => log.push('agent tot'),
    choose: (_t, _s, options, onPick) => { log.push(options.map((o) => o.label).join('|')); onPick(0); },
    closeChoice: () => {}, targets: [], goalLine: () => {}, rnd: () => 0.5,
  };
  const run = createBounty(env);
  const step = (sec: number) => { for (let t = 0; t < sec; t += 0.1) run.update(0.1); };
  return { run, env, log, step, money: () => money, setStars: (s: number) => { stars = s; } };
}

describe('Sonderkommission und Kopfgeldbüro', () => {
  it('rückt an, befragt Zeugen, setzt das Kopfgeld aus und rückt wieder ab', () => {
    const { run, env, log, step } = setup();
    run.officerKilled(0, 0);
    step(ARRIVE_DELAY + 1);
    expect(run.taskForce.current?.phase).toBe('drive');
    expect(env.vehicles.length).toBe(2);
    for (let t = 0; t < DRIVE_LIMIT + 2 && run.taskForce.current?.phase === 'drive'; t++) step(1); // Ankunft ist je nach Weg verschieden
    expect(run.taskForce.current?.phase).toBe('work');
    expect(run.taskForce.current?.crew.length).toBe(4);
    step(WORK_TIME * 0.8);
    expect(log).toContain('aussage');
    expect(log.some((l) => l.startsWith('KOPFGELD AUSGESETZT'))).toBe(true);
    expect(run.taskForce.current?.markers).toBeGreaterThan(2);
    step(WORK_TIME + 60);
    expect(run.taskForce.current).toBeNull();
    expect(env.vehicles.length).toBe(0);
  });

  it('läuft der Zeuge weg, spricht der Befrager neue Passanten an', () => {
    const { run, env, log, step } = setup();
    const passer = { x: 8, z: 3 };
    let there = false, calls = 0, told = 0;
    env.witnesses.witnessesAt = () => (there ? [passer] : []);
    env.witnesses.makeWitnesses = () => { if (++calls === 3) there = true; }; // erst beim dritten Versuch kommt jemand vorbei
    env.witnesses.question = (_w, _at, done) => { if (done) { there = false; told++; } };
    run.officerKilled(0, 0);
    step(ARRIVE_DELAY + 1);
    for (let t = 0; t < DRIVE_LIMIT + 2 && run.taskForce.current?.phase === 'drive'; t++) step(1);
    step(WORK_TIME * 0.8);
    expect(calls).toBeGreaterThanOrEqual(3);
    expect(told).toBe(1);
    expect(run.taskForce.current?.asked ?? 0).toBe(1);
    expect(log).toContain('FBI-SONDERKOMMISSION AM TATORT');
  });

  it('schickt Kopfgeldjäger nur ohne Fahndung', () => {
    const { run, env, log, step, setStars } = setup();
    env.rnd = () => 0.2; // unter der Trefferchance
    run.officerKilled(0, 0);
    setStars(3);
    step(HUNT_GAP * 2);
    expect(run.gunmen.length).toBe(0);
    setStars(0);
    step(HUNT_GAP + 20);
    expect(log).toContain('KOPFGELDJÄGER!');
    expect(log.some((l) => l.startsWith('treffer'))).toBe(true);
    expect(run.selfDefense(0, 40)).toBe(true);
  });

  it('Freikauf streicht das Kopfgeld, Festnahme auch', () => {
    const { run, money } = setup();
    run.officerKilled(0, 0);
    run.openOffice();
    expect(run.bounty.active).toBe(false);
    expect(money()).toBe(100000 - BOUNTY_PER_COP * 1.5);
    run.officerKilled(0, 0);
    run.caught();
    expect(run.bounty.active).toBe(false);
    expect(run.taskForce.current).toBeNull();
  });

  it('Auftrag: Gesuchten stellen bringt die Prämie', () => {
    const { run, money } = setup();
    run.openOffice();
    const target = run.gunmen.find((m) => m.target)!;
    expect(target).toBeDefined();
    const foe = run.foes().find((f) => f.x === target.x)!;
    while (foe.hit(50) !== 'killed');
    expect(money()).toBeGreaterThan(100000);
  });

  it('das Büro liegt an einer Polizeiwache', () => {
    expect(officeDoor()).not.toBeNull();
  });
});

/** Wagen, der gerade über (x, z) fährt. */
const carAt = (x: number, z: number, speed: number, mine = true) => ({ x, z, speed, mine, heading: 0, wrecked: false, group: { position: { y: 0 } }, spec: { width: 2, length: 4.5 } }) as unknown as Vehicle;

describe('Kopfgeldjäger und Agenten lassen sich überfahren', () => {
  it('langsam: der Jäger fällt und steht wieder auf; schnell: er ist tot und es gibt die Prämie', () => {
    const { run, env, step, money } = setup();
    let hits = 0;
    env.ranOver = () => { hits++; };
    run.ambush();
    const [m, other] = run.gunmen;
    other.x += 30; // sonst stehen beide auf demselben Punkt
    env.vehicles.push(carAt(m.x, m.z, 5));
    step(0.1);
    env.vehicles.length = 0;
    expect(hits).toBe(1);
    expect(m.hp).toBe(40);
    expect(m.stun).toBeGreaterThan(0);
    step(KNOCK_TIME + 0.2);
    expect(m.stun).toBe(0);
    const before = money();
    env.vehicles.push(carAt(m.x, m.z, 20));
    step(0.1);
    expect(m.hp).toBeLessThanOrEqual(0);
    expect(money()).toBe(before + 250);
  });

  it('ein fremder Wagen bringt keine Prämie; auch mit der Faust trifft man sie', () => {
    const { run, env, step, money } = setup();
    run.ambush();
    const [m, n] = run.gunmen, before = money();
    n.x += 30;
    env.vehicles.push(carAt(m.x, m.z, 25, false));
    step(0.1);
    expect(m.hp).toBeLessThanOrEqual(0);
    expect(money()).toBe(before);
    env.vehicles.length = 0;
    const foe = run.foes().find((f) => f.x === n.x && f.z === n.z)!;
    expect(foe.hit(200)).toBe('killed');
  });

  it('ein überfahrener Agent zählt wie ein getöteter Beamter', () => {
    const { run, env, log, step } = setup();
    run.officerKilled(0, 0);
    for (let t = 0; t < ARRIVE_DELAY + DRIVE_LIMIT + 4 && run.taskForce.current?.phase !== 'work'; t++) step(1);
    const agent = run.taskForce.current!.crew[0].h.group.position;
    env.vehicles.push(carAt(agent.x, agent.z, 30));
    step(0.1);
    expect(log).toContain('agent tot');
  });
});
