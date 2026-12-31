import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { SHOT_LAYERS } from '../audio/shotSounds';
import { FALL_SAFE, fallDamage } from '../gameplay/footWorld';
import { buy } from '../gameplay/shopBuy';
import { SHOPS, type ShopCtx } from '../gameplay/shops';
import { shopMenuHtml } from '../ui/shopMenu';
import { CASING_LIFE, CASINGS, HOLES, createGunFx, wallNormal } from './gunFx';
import { carCover } from './cover';
import { MOD_FIT, MOD_IDS, magWith, modRow, modSpec } from './mods';
import { heldModel, weaponGeometry } from './models';
import { BLOOM_MAX, KICK, Recoil, stance } from './recoil';
import { Loadout, WEAPONS, WEAPON_IDS } from './weapons';

describe('Rückstoß', () => {
  const run = (r: Recoil, t: number, dt = 1 / 60) => { let up = 0, side = 0; for (let k = 0; k < t / dt; k++) { const s = r.step(dt); up += s.up; side += s.side; } return { up, side }; };
  it('schlägt schnell hoch und sinkt danach zu einem Teil zurück, unabhängig von der Bildrate', () => {
    for (const dt of [1 / 30, 1 / 60, 1 / 144]) {
      const r = new Recoil(); r.shot('revolver', 1, 0.5);
      const top = run(r, 0.12, dt).up, rest = top + run(r, 2, dt).up;
      expect(top).toBeGreaterThan(KICK.revolver[0] * 0.8); expect(top).toBeLessThanOrEqual(KICK.revolver[0] + 1e-9);
      expect(rest).toBeCloseTo(KICK.revolver[0] * 0.4, 3);
    }
  });
  it('zieht der Spieler selbst nach unten, sinkt der Blick nicht zusätzlich ab', () => {
    const r = new Recoil(); r.shot('sniper', 1, 0.5);
    const top = run(r, 0.1).up; r.counter(1);
    expect(top + run(r, 2).up).toBeGreaterThan(KICK.sniper[0] * 0.9);
  });
  it('Dauerfeuer macht unruhig bis zur Grenze, eine Pause beruhigt; Seite folgt dem Zufall', () => {
    const r = new Recoil(); for (let i = 0; i < 40; i++) r.shot('lmg', 1, 1);
    expect(r.bloom).toBe(BLOOM_MAX);
    expect(run(r, 2).side).toBeGreaterThan(0); expect(r.bloom).toBe(0);
    r.shot('lmg', 1, 0); expect(run(r, 1).side).toBeLessThan(0);
  });
  it('Haltung: geduckt ruhiger, aus der Hüfte unruhiger, das leichte MG liegt geduckt auf', () => {
    expect(stance('rifle', true, true)).toBeLessThan(1); expect(stance('rifle', false, false)).toBeGreaterThan(1);
    expect(stance('lmg', true, true)).toBeLessThan(stance('rifle', true, true));
    for (const id of WEAPON_IDS) expect(KICK[id]).toHaveLength(2);
  });
});

describe('Aufsätze', () => {
  it('passen nur auf bestimmte Waffen und nur einmal; Revolver ohne Magazin, Gewehre mit Fernrohr ohne Visier', () => {
    const lo = new Loadout();
    expect(lo.addMod('pistol', 'silencer')).toBe(true); expect(lo.addMod('pistol', 'silencer')).toBe(false);
    expect(lo.addMod('revolver', 'mag')).toBe(false); expect(lo.addMod('sniper', 'scope')).toBe(false); expect(lo.addMod('grenade', 'mag')).toBe(false);
    for (const id of WEAPON_IDS) if (WEAPONS[id].scope) expect(MOD_FIT[id]).not.toContain('scope');
  });
  it('großes Magazin: Nachladen füllt es, der Gesamtvorrat bleibt begrenzt', () => {
    const lo = new Loadout(); lo.addMod('pistol', 'mag');
    expect(lo.magSize()).toBe(18); expect(lo.reload()).toBe(true); lo.update(5);
    expect(lo.ammo.pistol).toEqual({ mag: 18, reserve: 30 });
    lo.give('rifle'); expect(lo.ammo.rifle.mag).toBe(30);
    lo.addMod('smg', 'mag'); lo.give('smg'); expect(lo.ammo.smg.mag).toBe(magWith('smg', true));
    expect(lo.total('smg')).toBeLessThanOrEqual(WEAPONS.smg.maxTotal);
  });
  it('überstehen Speichern und Laden (auch volle große Magazine), Unsinn im Spielstand wird verworfen, alte Stände gehen', () => {
    const lo = new Loadout(); lo.give('rifle'); lo.addMod('rifle', 'mag'); lo.addMod('rifle', 'silencer'); lo.ammo.rifle.mag = 45;
    const back = Loadout.fromJSON(JSON.parse(JSON.stringify(lo.toJSON())));
    expect(back.mods.rifle).toEqual(['mag', 'silencer']); expect(back.ammo.rifle.mag).toBe(45);
    const bad = Loadout.fromJSON({ owned: ['pistol'], ammo: { pistol: [99, 5] }, bat: false, mods: { pistol: ['scope', 'x', 'mag', 'mag'], y: ['mag'], smg: 3 } });
    expect(bad.mods).toEqual({ pistol: ['mag'] }); expect(bad.ammo.pistol.mag).toBe(18);
    expect(Loadout.fromJSON({ owned: ['pistol'], ammo: { pistol: [12, 0] }, bat: true }).mods).toEqual({});
  });
  it('bei der Festnahme gehen die Aufsätze der eingezogenen Waffen verloren', () => {
    const lo = new Loadout(); lo.give('smg'); lo.addMod('smg', 'scope'); lo.addMod('pistol', 'silencer'); lo.confiscate();
    expect(lo.mods).toEqual({ pistol: ['silencer'] });
  });
  it('wirken: gedämpfter Ton, Visier streut weniger; ohne Aufsatz bleiben die Werte unverändert', () => {
    const lo = new Loadout();
    expect(modSpec(lo, 'rifle', WEAPONS.rifle)).toBe(WEAPONS.rifle);
    lo.addMod('rifle', 'scope'); expect(modSpec(lo, 'rifle', WEAPONS.rifle)).toMatchObject({ sound: 'rifle', damage: WEAPONS.rifle.damage, spread: WEAPONS.rifle.spread * 0.7 });
    lo.addMod('rifle', 'silencer'); expect(modSpec(lo, 'rifle', WEAPONS.rifle).sound).toBe('silenced');
  });
  it('Kauf: für die Waffe in der Hand, kostet nur bei Erfolg, Waffe lässt sich am Tresen wechseln', () => {
    const lo = new Loadout(); lo.give('revolver');
    const stats = { money: 5000, health: 100, maxHealth: 100, armor: 0 } as unknown as ShopCtx['stats'], ctx = { stats, loadout: lo } as ShopCtx;
    expect(buy('gun', 12, ctx).ok).toBe(true); expect(lo.hasMod('pistol', 'silencer')).toBe(true); expect(stats.money).toBe(4100);
    expect(buy('gun', 12, ctx).ok).toBe(false); expect(buy('gun', 13, ctx).ok).toBe(false); expect(stats.money).toBe(4100);
    expect(buy('gun', 15, ctx).ok).toBe(true); expect(lo.current).toBe('revolver');
    expect(buy('gun', 13, ctx).ok).toBe(true); expect(buy('gun', 14, ctx).ok).toBe(false);
    expect(SHOPS.gun.items.slice(12, 15).map((i) => i.label)).toEqual(['Schalldämpfer', 'Visier', 'Großes Magazin']);
  });
  it('das Menü nennt die Waffe und zeigt, was passt oder schon montiert ist', () => {
    const lo = new Loadout(); lo.addMod('pistol', 'mag');
    const html = shopMenuHtml({ kind: 'gun', priceFactor: 1, fuelDebt: 0, msg: '', mods: MOD_IDS.map((m) => modRow(lo, m)) });
    expect(html).toContain('Schalldämpfer für: Pistole'); expect(html).toContain('passt nicht'); expect(html).toContain('montiert');
  });
  it('sind am Modell zu sehen: Schalldämpfer verlängert, großes Magazin ragt tiefer, je Zusammenstellung ein Objekt', () => {
    const box = (id: 'rifle' | 'pistol', mods?: ('silencer' | 'mag' | 'scope')[]) => { const g = weaponGeometry(id, mods); g.computeBoundingBox(); return g.boundingBox!; };
    for (const id of ['rifle', 'pistol'] as const) {
      expect(box(id, ['silencer']).min.y).toBeLessThan(box(id).min.y - 0.1);
      expect(box(id, ['mag']).min.z).toBeLessThan(box(id).min.z - 0.02);
    }
    expect(heldModel('rifle', ['mag', 'scope'])).toBe(heldModel('rifle', ['scope', 'mag']));
    expect(heldModel('rifle')).not.toBe(heldModel('rifle', ['mag']));
    for (const id of WEAPON_IDS) for (const m of MOD_FIT[id]) expect(weaponGeometry(id, [m]).getAttribute('position').count, `${id} ${m}`).toBeGreaterThan(weaponGeometry(id).getAttribute('position').count);
  });
});

it('jede Waffe hat ihr eigenes Schussgeräusch', () => {
  const guns = WEAPON_IDS.filter((id) => id !== 'grenade').map((id) => WEAPONS[id].sound);
  expect(new Set(guns).size).toBe(guns.length);
  expect(new Set(Object.values(SHOT_LAYERS).map((l) => JSON.stringify(l))).size).toBe(Object.keys(SHOT_LAYERS).length);
  const loud = (k: keyof typeof SHOT_LAYERS) => Math.max(...SHOT_LAYERS[k].map((l) => l[1]));
  expect(loud('silenced')).toBeLessThan(loud('smg') * 0.6);
});

describe('Hülsen und Einschusslöcher', () => {
  const wall = { x: 10, z: 0, w: 4, d: 6, y: 0, h: 12 };
  it('das Loch liegt auf der getroffenen Seite', () => {
    expect(wallNormal(8, 3, 1, wall)).toEqual([-1, 0, 0]); expect(wallNormal(12, 3, 1, wall)).toEqual([1, 0, 0]);
    expect(wallNormal(9, 3, -3, wall)).toEqual([0, 0, -1]); expect(wallNormal(9.5, 12, 0.4, wall)).toEqual([0, 1, 0]);
  });
  it('Hülse fliegt nach rechts, springt auf, bleibt liegen und verschwindet; Revolver wirft keine aus', () => {
    const fx = createGunFx(new THREE.Scene(), () => 0);
    fx.casing('revolver', 0, 1.3, 0, 0, 1); expect(fx.list.every((c) => !c)).toBe(true);
    fx.casing('rifle', 0, 1.3, 0, 0, 1);
    const c = fx.list[0]!; let top = 0;
    for (let i = 0; i < 180; i++) { fx.update(1 / 60); top = Math.max(top, c.y); expect(c.y).toBeGreaterThan(0); }
    expect(c.x).toBeLessThan(-0.3); // Blick +z: rechts ist -x
    expect(top).toBeGreaterThan(1.35); expect(c.rest).toBe(true); expect(c.y).toBeLessThan(0.05);
    for (let i = 0; i < 60 * CASING_LIFE; i++) fx.update(1 / 60);
    expect(fx.list[0]).toBeNull(); expect(fx.meshes[0].visible).toBe(false);
  });
  it('Ringpuffer: höchstens CASINGS Hülsen und HOLES Löcher, keine Löcher an Pfählen und weit über dem Boden', () => {
    const fx = createGunFx(new THREE.Scene(), () => 0);
    for (let i = 0; i < CASINGS + 10; i++) fx.casing('smg', 0, 1.3, 0, 0, 1);
    expect(fx.list.filter(Boolean)).toHaveLength(CASINGS);
    fx.impact(0, 5, 0, undefined, false); fx.impact(0, 5, 0, undefined, true); expect(fx.holeCount).toBe(0);
    for (let i = 0; i < HOLES + 5; i++) fx.impact(8, 3, 1, wall, false);
    fx.impact(3, 0.1, 3, undefined, true);
    expect(fx.holeCount).toBe(HOLES + 6);
    const m = new THREE.Matrix4(), p = new THREE.Vector3(); fx.meshes[1].getMatrixAt(HOLES - 1, m); p.setFromMatrixPosition(m);
    expect(p.x).toBeCloseTo(7.98, 3); expect(new THREE.Vector3(0, 0, 1).transformDirection(m).x).toBeCloseTo(-1, 5);
  });
});

describe('Deckung und Stürze', () => {
  const car = { x: 0, z: 10, heading: Math.PI / 2, spec: { width: 1.9, length: 4.5 } };
  it('hinter einem Wagen geduckt verdeckt, seitlich daneben, aus der Nähe und hinter dem Wagen des Beobachters nicht', () => {
    expect(carCover(0, 30, 0, 8, [car])).toBe(true);
    expect(carCover(0, -10, 0, 8, [car])).toBe(false); // Beobachter auf derselben Seite
    expect(carCover(0, 12.5, 0, 8, [car])).toBe(false);
    expect(carCover(0, 30, 6, 8, [car])).toBe(false);
    expect(carCover(0, 30, 0, 2, [car])).toBe(false); // zu weit weg vom Wagen
    expect(carCover(0, 30, 0, 8, [{ ...car, z: 30 }])).toBe(false);
  });
  it('Sprung und kleine Stufen tun nicht weh, zehn Meter schmerzen, zwanzig sind tödlich', () => {
    const v = (h: number) => Math.sqrt(2 * 25 * h);
    expect(fallDamage(8)).toBe(0); expect(fallDamage(v(3))).toBe(0); expect(FALL_SAFE).toBeGreaterThan(v(3));
    expect(fallDamage(v(5))).toBeLessThan(35); expect(fallDamage(v(10))).toBeGreaterThan(60); expect(fallDamage(v(10))).toBeLessThan(100); expect(fallDamage(v(20))).toBeGreaterThan(165); // leichteste Schwierigkeit: Faktor 0,6
  });
});
