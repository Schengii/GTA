import { describe, expect, it, vi } from 'vitest';
import { createBulletHits, HEAD_MULT, type BulletEnv } from './bulletWiring';
import type { Bullet } from './bullets';
import { groundHeight } from '../world/city';

/** Kleine Attrappen für die Welt: nur, was `createBulletHits` anfasst. */
function setup(over: Partial<Record<string, unknown>> = {}) {
  const calls = { damage: [] as number[], hit: [] as boolean[], kills: [] as string[], earn: [] as number[], offense: [] as number[], crime: [] as number[], vehicleDamage: [] as number[], playerDamage: [] as number[] };
  const ped = { state: 'walk', x: 10, z: 0 };
  const env = {
    bullets: { fire: vi.fn(() => ({})) },
    city: { rayHit: () => null },
    vehicles: [] as unknown[],
    pedestrians: {
      peds: [ped],
      damage: (_p: unknown, d: number) => { calls.damage.push(d); return d >= 40 ? 'killed' : 'hit'; },
      alarm: vi.fn(),
    },
    police: { officers: [] as unknown[], isCop: () => false, damageOfficer: () => 'hit' },
    particles: { sparks: vi.fn(), emit: vi.fn(), smoke: vi.fn(), flash: vi.fn() },
    sfx: { crash: vi.fn(), shot: vi.fn() },
    wanted: { stars: 0, offense: (pts: number) => { calls.offense.push(pts); return 'none'; }, crime: (pts: number) => { calls.crime.push(pts); }, atLeast: vi.fn(), markLethal: vi.fn() },
    stats: { earn: (n: number) => calls.earn.push(n), damage: (n: number) => calls.playerDamage.push(n) },
    player: () => ({ position: { x: 500, y: 0, z: 500 } }),
    driving: () => null,
    indoors: () => false,
    playerHeight: () => 1.8,
    isStoryVehicle: () => false,
    damageVehicle: (_v: unknown, a: number) => calls.vehicleDamage.push(a),
    hitMarker: (k: boolean) => calls.hit.push(k),
    hurtFlash: vi.fn(),
    shake: vi.fn(),
    onKill: (kind: string) => calls.kills.push(kind),
    ...over,
  } as unknown as BulletEnv;
  return { env, calls, ped, hits: createBulletHits(env) };
}
const bullet = (o: Partial<Bullet> = {}): Bullet => ({ x: 0, y: 1, z: 0, vx: 60, vy: 0, vz: 0, life: 2, damage: 20, owner: 'player', ...o });
const feet = groundHeight(10, 0);

describe('Strahltest (trace)', () => {
  it('trifft einen Passanten am Körper, über 1,4 m am Kopf', () => {
    const { hits } = setup();
    const body = hits.trace(bullet(), 0, feet + 1.0, 0, 1, 0, 0, 30);
    expect(body).toMatchObject({ kind: 'ped', zone: 'body' });
    const head = hits.trace(bullet(), 0, feet + 1.6, 0, 1, 0, 0, 30);
    expect(head).toMatchObject({ kind: 'ped', zone: 'head' });
  });
  it('geht über den Passanten hinweg und zu kurze Strahlen erreichen ihn nicht', () => {
    const { hits } = setup();
    expect(hits.trace(bullet(), 0, feet + 3, 0, 1, 0, 0, 30)).toBeNull();
    expect(hits.trace(bullet(), 0, feet + 1, 0, 1, 0, 0, 5)).toBeNull();
  });
  it('eine Wand davor schluckt den Treffer (nächster Treffer gewinnt)', () => {
    const { hits } = setup({ city: { rayHit: () => ({ t: 4 }) } });
    expect(hits.trace(bullet(), 0, feet + 1, 0, 1, 0, 0, 30)).toMatchObject({ kind: 'world', t: 4 });
  });
  it('nach unten gerichtet trifft der Strahl den Boden', () => {
    const { hits } = setup();
    expect(hits.trace(bullet(), 0, 2, 50, 0, -1, 0, 10)).toMatchObject({ kind: 'ground' });
  });
  it('Feindfeuer trifft den Spieler, aber nicht im Auto oder im Gebäude', () => {
    const at = { position: { x: 10, y: feet, z: 0 } };
    const enemy = bullet({ owner: 'enemy' });
    const none = { peds: [], damage: vi.fn(), alarm: vi.fn() };
    expect(setup({ player: () => at, pedestrians: none }).hits.trace(enemy, 0, feet + 1, 0, 1, 0, 0, 30)).toMatchObject({ kind: 'player' });
    expect(setup({ player: () => at, pedestrians: none, indoors: () => true }).hits.trace(enemy, 0, feet + 1, 0, 1, 0, 0, 30)).toBeNull();
    expect(setup({ player: () => at, pedestrians: none, driving: () => ({ x: 999, z: 999, spec: { length: 1 } }) }).hits.trace(enemy, 0, feet + 1, 0, 1, 0, 0, 30)).toBeNull();
  });
  it('Schüsse des Spielers erreichen Zielscheiben, Feindfeuer nicht', () => {
    const mark = { x: 20, z: 0, r: 1, y0: 0, y1: 5, hit: vi.fn() };
    const { hits } = setup({ pedestrians: { peds: [], damage: vi.fn(), alarm: vi.fn() }, marks: () => [mark] });
    expect(hits.trace(bullet(), 0, 1, 0, 1, 0, 0, 40)).toMatchObject({ kind: 'mark' });
    expect(hits.trace(bullet({ owner: 'enemy' }), 0, 1, 0, 1, 0, 0, 40)).toBeNull();
  });
});

describe('Trefferwirkung (onHit)', () => {
  it('Kopftreffer richten dreifachen Schaden an, Körpertreffer einfachen', () => {
    const { hits, calls } = setup();
    hits.onHit(bullet(), { t: 5, kind: 'ped', p: { x: 10, z: 0 } as never, zone: 'body' }, 10, 1, 0);
    hits.onHit(bullet(), { t: 5, kind: 'ped', p: { x: 10, z: 0 } as never, zone: 'head' }, 10, 1.6, 0);
    expect(calls.damage).toEqual([20, 20 * HEAD_MULT]);
  });
  it('Tötung eines Passanten wird als Trefferanzeige gemeldet und zählt für die Fahndung', () => {
    const { hits, calls } = setup();
    hits.onHit(bullet(), { t: 5, kind: 'ped', p: { x: 10, z: 0 } as never, zone: 'head' }, 10, 1.6, 0);
    expect(calls.hit).toEqual([true]);
    expect(calls.offense).toEqual([2]);
  });
  it('Fahrzeug: Spieler richtet 9 an, Feind 5; Story-Fahrzeuge bleiben heil', () => {
    const v = { x: 0, z: 0 } as never;
    const a = setup(); a.hits.onHit(bullet(), { t: 1, kind: 'vehicle', v }, 0, 1, 0); expect(a.calls.vehicleDamage).toEqual([9]);
    const b = setup(); b.hits.onHit(bullet({ owner: 'enemy' }), { t: 1, kind: 'vehicle', v }, 0, 1, 0); expect(b.calls.vehicleDamage).toEqual([5]);
    const c = setup({ isStoryVehicle: () => true }); c.hits.onHit(bullet(), { t: 1, kind: 'vehicle', v }, 0, 1, 0); expect(c.calls.vehicleDamage).toEqual([]);
  });
  it('Spieler getroffen: Kopf 2,2-fach, Deckung mindert, roter Rand', () => {
    const a = setup(); a.hits.onHit(bullet({ owner: 'enemy', damage: 10 }), { t: 1, kind: 'player', zone: 'head' }, 0, 1, 0);
    expect(a.calls.playerDamage).toEqual([22]);
    expect(a.env.hurtFlash).toHaveBeenCalledWith(0.4);
    const b = setup({ cover: () => 0.2 }); b.hits.onHit(bullet({ owner: 'enemy', damage: 10 }), { t: 1, kind: 'player', zone: 'body' }, 0, 1, 0);
    expect(b.calls.playerDamage[0]).toBeCloseTo(2);
  });
  it('Kameratreffer meldet die Kamera, Weltreffer funkt und meldet den Einschlag', () => {
    const onCameraHit = vi.fn(), shotAt = vi.fn();
    const { hits } = setup({ onCameraHit, shotAt });
    hits.onHit(bullet(), { t: 1, kind: 'camera', id: 'c1' }, 1, 2, 3);
    expect(onCameraHit).toHaveBeenCalledWith('c1', 1, 2, 3);
    hits.onHit(bullet(), { t: 1, kind: 'world' }, 1, 2, 3);
    expect(shotAt).toHaveBeenCalledWith(1, 2, 3, true);
  });
  it('Rakete explodiert beim Aufprall statt Einzeltreffer', () => {
    const { hits, env } = setup();
    hits.onHit(bullet({ rocket: true }), { t: 1, kind: 'world' }, 10, 1, 0);
    expect(env.sfx.shot).toHaveBeenCalledWith('boom');
  });
});

describe('Explosion', () => {
  it('verletzt Passanten in der Nähe und belohnt Tötungen des Spielers', () => {
    const { hits, calls } = setup();
    hits.explosion(10, feet, 0, true);
    expect(calls.damage.length).toBe(1);
    expect(calls.damage[0]).toBeGreaterThan(40);
    expect(calls.kills).toEqual(['ped']);
    expect(calls.earn).toEqual([15]);
    expect(calls.offense[0]).toBeGreaterThan(2); // Tote erhöhen die Fahndungshitze
  });
  it('weit entfernt passiert nichts', () => {
    const { hits, calls } = setup();
    hits.explosion(300, 0, 300, true);
    expect(calls.damage).toEqual([]);
  });
  it('fremde Explosion (Armee) bringt weder Belohnung noch Fahndung', () => {
    const { hits, calls } = setup();
    hits.explosion(10, feet, 0, false);
    expect(calls.earn).toEqual([]);
    expect(calls.offense).toEqual([]);
  });
  it('Spieler in der Nähe nimmt Schaden, im Gebäude nicht, im Panzer weniger', () => {
    const near = { position: { x: 12, y: feet, z: 0 } };
    const a = setup({ player: () => near, pedestrians: { peds: [], damage: vi.fn(), alarm: vi.fn() } });
    a.hits.explosion(10, feet, 0, true);
    const open = a.calls.playerDamage[0];
    expect(open).toBeGreaterThan(0);
    const b = setup({ player: () => ({ position: { x: 12, y: feet, z: 0 } }), indoors: () => true, pedestrians: { peds: [], damage: vi.fn(), alarm: vi.fn() } });
    b.hits.explosion(10, feet, 0, true);
    expect(b.calls.playerDamage).toEqual([]);
    const c = setup({ player: () => ({ position: { x: 12, y: feet, z: 0 } }), driving: () => ({ spec: { kind: 'tank' } }), pedestrians: { peds: [], damage: vi.fn(), alarm: vi.fn() } });
    c.hits.explosion(10, feet, 0, true);
    expect(c.calls.playerDamage[0]).toBeCloseTo(open * 0.15);
  });
  it('Einsatzziele des Militärs: keine Fahndung', () => {
    const { hits, calls } = setup({ sanctioned: () => true, pedestrians: { peds: [], damage: vi.fn(), alarm: vi.fn() } });
    hits.explosion(10, feet, 0, true);
    expect(calls.offense).toEqual([]);
  });
});

describe('Hörweite von Schüssen', () => {
  it('in der Stadt hört man immer, im Umland nur mit jemandem in der Nähe', () => {
    const quiet = setup({ pedestrians: { peds: [], damage: vi.fn(), alarm: vi.fn() } });
    expect(quiet.hits.shotHeard(0, 0)).toBe(true);
    const far = 4000;
    expect(quiet.hits.shotHeard(far, far)).toBe(false);
    const near = setup({ pedestrians: { peds: [{ state: 'walk', x: far + 30, z: far }], damage: vi.fn(), alarm: vi.fn() } });
    expect(near.hits.shotHeard(far, far)).toBe(true);
  });
});

describe('Zielhilfe und Fadenkreuz', () => {
  it('Fadenkreuzpunkt: erste Wand oder volle Reichweite', () => {
    const open = setup().hits.crosshairPoint({ x: 0, y: 2, z: 0 }, { x: 1, y: 0, z: 0 });
    expect(open.x).toBe(90);
    const wall = setup({ city: { rayHit: () => ({ t: 7 }) } }).hits.crosshairPoint({ x: 0, y: 2, z: 0 }, { x: 1, y: 0, z: 0 });
    expect(wall.x).toBe(7);
  });
  it('Zielhilfe findet einen Passanten in Blickrichtung und keinen dahinter', () => {
    const { hits } = setup();
    expect(hits.aimAssist(1, 0, 0, 1.4, 0)).toBeTruthy();
    expect(hits.aimAssist(-1, 0, 0, 1.4, 0)).toBeFalsy();
  });
});

describe('Feuer der Gegner', () => {
  it('Beamte schießen ein Feindgeschoss mit Standort des Schützen; Soldaten treffen härter und schneller', () => {
    const fire = vi.fn(() => ({}));
    const { hits } = setup({ bullets: { fire }, player: () => ({ position: { x: 20, y: 0, z: 0 } }) });
    hits.officerFire(0, 0, 20, 0);
    hits.officerFire(0, 0, 20, 0, true);
    const [a, b] = fire.mock.calls as unknown as number[][];
    expect(a[6]).toBe(70); expect(b[6]).toBe(90);
    expect(b[7]).toBe(a[7] * 2);
  });
});

describe('Weitere Treffer und Ziele', () => {
  const none = { peds: [], damage: vi.fn(), alarm: vi.fn() };
  it('Beamte: Treffer, Kopfschuss, Tötung belohnt und meldet; Kollegenfeuer zählt nicht', () => {
    const dmg: number[] = [];
    const officer = { state: 'run', x: 10, z: 0 };
    const police = { officers: [officer], isCop: () => false, damageOfficer: (_o: unknown, d: number, opt: { npc?: boolean }) => { dmg.push(opt.npc ? -d : d); return d > 50 ? 'killed' : 'hit'; } };
    const { hits, calls } = setup({ police, pedestrians: none });
    hits.onHit(bullet({ damage: 20 }), { t: 1, kind: 'officer', o: officer as never, zone: 'head' }, 10, 1.6, 0);
    expect(dmg).toEqual([60]);
    expect(calls.kills).toEqual(['cop']);
    expect(calls.earn).toEqual([75]);
    expect(calls.crime.length).toBe(1);
    hits.onHit(bullet({ owner: 'enemy', damage: 20 }), { t: 1, kind: 'officer', o: officer as never, zone: 'body' }, 10, 1, 0);
    expect(dmg[1]).toBe(-20);
    expect(calls.kills.length).toBe(1);
  });
  it('Gegner ohne Polizeistatus (Foe) sind treffbar und melden die Trefferanzeige', () => {
    const f = { x: 10, z: 0, feetY: feet, hit: vi.fn(() => 'killed' as const) };
    const { hits, calls } = setup({ pedestrians: none, foes: () => [f] });
    const h = hits.trace(bullet(), 0, feet + 1.6, 0, 1, 0, 0, 30);
    expect(h).toMatchObject({ kind: 'foe', zone: 'head' });
    hits.onHit(bullet({ damage: 10 }), h!, 10, feet + 1.6, 0);
    expect(f.hit).toHaveBeenCalledWith(10 * HEAD_MULT);
    expect(calls.hit).toEqual([true]);
  });
  it('Flieger: Treffer schadet, Abschuss eines Polizeihubschraubers ist Beamtenmord-Hitze', () => {
    const mk = (kind: string, res: string) => ({ x: 10, y: 20, z: 0, r: 3, h: 2, down: false, kind, hit: vi.fn(() => res) });
    const heli = mk('police', 'killed'), plane = mk('plane', 'hit');
    const a = setup({ pedestrians: none, air: () => [heli] });
    a.hits.onHit(bullet({ damage: 30 }), { t: 1, kind: 'air', a: heli as never }, 10, 20, 0);
    expect(heli.hit).toHaveBeenCalledWith(30);
    expect(a.calls.crime[0]).toBeGreaterThan(2);
    const b = setup({ pedestrians: none, air: () => [plane] });
    b.hits.onHit(bullet({ damage: 30 }), { t: 1, kind: 'air', a: plane as never }, 10, 20, 0);
    expect(plane.hit).toHaveBeenCalledWith(24); // Flugzeuge nehmen 80 %
    expect(b.calls.offense.length).toBe(1);
    const c = setup({ pedestrians: none, air: () => [{ ...heli, down: true }] });
    expect(c.hits.trace(bullet(), 0, 20, 0, 1, 0, 0, 30)).toBeNull(); // abgestürzte Flieger sind keine Ziele
  });
  it('Explosion trifft Beamte, Einsatzziele und Fahrzeuge in der Nähe', () => {
    const officer = { state: 'run', x: 11, z: 0 };
    const hitMark = vi.fn();
    const v = { x: 12, z: 0, vx: 0, vz: 0, group: { position: { y: 0 } }, aiControlled: true, wrecked: false } as { vx: number; vz: number; [k: string]: unknown };
    const police = { officers: [officer], isCop: () => true, damageOfficer: vi.fn(() => 'killed') };
    const { hits, calls } = setup({ police, pedestrians: none, vehicles: [v], marks: () => [{ x: 10, z: 0, r: 1, y0: 0, y1: 4, hit: hitMark }] });
    hits.explosion(10, feet, 0, true);
    expect(police.damageOfficer).toHaveBeenCalled();
    expect(calls.kills).toEqual(['cop']);
    expect(calls.vehicleDamage.length).toBe(1);
    expect(v.vx).toBeGreaterThan(0); // Druckwelle schiebt den Wagen weg
    expect(hitMark).toHaveBeenCalled();
  });
  it('Fahrzeug im Bild: nur wenn der Strahl die Karosserie trifft; das eigene Auto wird übersprungen', () => {
    const v = { x: 10, z: 0, heading: 0, spec: { width: 2, length: 4, kind: 'car' }, group: { position: { y: 0 } } };
    const a = setup({ pedestrians: none, vehicles: [v] });
    expect(a.hits.trace(bullet(), 0, 0.8, 0, 1, 0, 0, 30)).toMatchObject({ kind: 'vehicle' });
    const b = setup({ pedestrians: none, vehicles: [v], driving: () => v });
    expect(b.hits.trace(bullet(), 0, 0.8, 0, 1, 0, 0, 30)).toBeNull();
  });
  it('Hubschrauberfeuer schießt ein Feindgeschoss, Armee härter', () => {
    const fire = vi.fn(() => ({}));
    const { hits } = setup({ bullets: { fire }, player: () => ({ position: { x: 20, y: 0, z: 0 } }) });
    hits.heliFire(0, 30, 0, 20, 0);
    hits.heliFire(0, 30, 0, 20, 0, true);
    const [a, b] = fire.mock.calls as unknown as number[][];
    expect(a[7]).toBeLessThan(b[7]);
    expect(a[8]).toBe('enemy' as never);
  });
  it('Blut: vier Partikel je Treffer', () => {
    const { hits, env } = setup();
    hits.blood(0, 1, 0);
    expect((env.particles.emit as unknown as { mock: { calls: unknown[] } }).mock.calls.length).toBe(4);
  });
});
