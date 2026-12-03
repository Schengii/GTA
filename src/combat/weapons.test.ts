import { describe, expect, it } from 'vitest';
import { AMMO_PACK, Loadout, MeleeCombo, WEAPONS } from './weapons';

describe('Loadout', () => {
  it('Festnahme: confiscate nimmt alle Waffen außer der Pistole (ein Magazin), Schläger bleibt', () => {
    const l = new Loadout();
    l.give('smg'); l.give('rifle'); l.give('grenade', 3); l.bat = true; l.select('rifle');
    expect(l.confiscate()).toBe(3);
    expect([...l.owned]).toEqual(['pistol']);
    expect(l.current).toBe('pistol');
    expect(l.ammo.pistol).toEqual({ mag: WEAPONS.pistol.mag, reserve: 0 });
    expect(l.total('smg') + l.total('rifle') + l.total('grenade')).toBe(0);
    expect(l.bat).toBe(true);
    expect(new Loadout().confiscate()).toBe(0);
  });

  it('startet mit Pistole (voll geladen) und sonst nichts', () => {
    const l = new Loadout();
    expect([...l.owned]).toEqual(['pistol']);
    expect(l.ammo.pistol).toEqual({ mag: 12, reserve: 36 });
    expect(l.select('rifle')).toBe(false);
  });

  it('Schüsse verbrauchen Magazin, Abklingzeit sperrt den nächsten Schuss', () => {
    const l = new Loadout();
    const s1 = l.trigger();
    expect(s1 && 'id' in s1 && s1.id).toBe('pistol');
    expect(l.ammo.pistol.mag).toBe(11);
    expect(l.trigger()).toBeNull(); // Abklingzeit
    l.update(0.4);
    expect(l.trigger()).not.toBeNull();
    expect(l.ammo.pistol.mag).toBe(10);
  });

  it('Schnellfeuer-Umbau verkürzt nur die Pistolen-Abklingzeit', () => {
    const l = new Loadout();
    l.trigger(true);
    l.update(0.2);
    expect(l.trigger(true)).not.toBeNull();
  });

  it('leeres Magazin lädt automatisch nach und füllt aus der Reserve', () => {
    const l = new Loadout();
    l.ammo.pistol = { mag: 1, reserve: 20 };
    l.trigger();
    expect(l.reloading).toBe(true);
    expect(l.trigger()).toBeNull();
    l.update(WEAPONS.pistol.reload + 0.01);
    expect(l.reloading).toBe(false);
    expect(l.ammo.pistol).toEqual({ mag: 12, reserve: 8 });
  });

  it('ohne Munition: "empty" statt Schuss', () => {
    const l = new Loadout();
    l.ammo.pistol = { mag: 0, reserve: 0 };
    expect(l.trigger()).toEqual({ empty: true });
  });

  it('manuelles Nachladen nur, wenn es etwas bringt', () => {
    const l = new Loadout();
    expect(l.reload()).toBe(false); // Magazin voll
    l.ammo.pistol.mag = 3;
    expect(l.reload()).toBe(true);
    expect(l.reload()).toBe(false); // lädt schon
  });

  it('Kauf: Waffe mit Starterpaket, Munition begrenzt, Mausrad wechselt nur zwischen besessenen', () => {
    const l = new Loadout();
    l.give('shotgun');
    expect(l.ammo.shotgun).toEqual({ mag: 6, reserve: AMMO_PACK.shotgun });
    l.give('rifle');
    l.cycle(1);
    expect(l.current).toBe('shotgun');
    l.cycle(1);
    expect(l.current).toBe('rifle');
    l.cycle(1);
    expect(l.current).toBe('pistol');
    l.cycle(-1);
    expect(l.current).toBe('rifle');
    l.ammo.rifle = { mag: 30, reserve: WEAPONS.rifle.maxTotal - 30 };
    expect(l.addAmmo('rifle', 10)).toBe(false);
    expect(l.addAmmo('smg', 10)).toBe(false); // nicht im Besitz
  });

  it('Granaten: Stückzahl, Obergrenze, Wurf verbraucht eine und wechselt bei leer zurück', () => {
    const l = new Loadout();
    l.give('smg');
    l.give('grenade', 5);
    l.give('grenade', 50);
    expect(l.ammo.grenade.reserve).toBe(WEAPONS.grenade.maxTotal);
    l.ammo.grenade.reserve = 1;
    l.select('grenade');
    l.update(0.3); // Wechselpause
    expect(l.trigger()).toMatchObject({ id: 'grenade' });
    expect(l.ammo.grenade.reserve).toBe(0);
    expect(l.current).toBe('pistol'); // beste vorhandene Schusswaffe (zuerst Pistole)
  });

  it('Speichern: Rundreise, ungültige Daten werden entschärft, Pistole bleibt', () => {
    const l = new Loadout();
    l.give('smg'); l.give('grenade', 3); l.bat = true;
    l.ammo.smg.mag = 7;
    const r = Loadout.fromJSON(JSON.parse(JSON.stringify(l.toJSON())));
    expect(r.owned).toEqual(l.owned);
    expect(r.ammo.smg.mag).toBe(7);
    expect(r.ammo.grenade.reserve).toBe(3);
    expect(r.bat).toBe(true);
    const bad = Loadout.fromJSON({ owned: ['rakete', 'rifle'], ammo: { rifle: [999, -5] }, bat: 'ja' });
    expect(bad.owned.has('pistol')).toBe(true);
    expect(bad.owned.has('rifle')).toBe(true);
    expect(bad.ammo.rifle).toEqual({ mag: WEAPONS.rifle.mag, reserve: 0 });
    expect(bad.bat).toBe(false);
    expect(Loadout.fromJSON(null).total('pistol')).toBe(48);
  });
});

describe('Waffenwerte', () => {
  it('sind in sich stimmig', () => {
    expect(WEAPONS.smg.cooldown).toBeLessThan(WEAPONS.pistol.cooldown);
    expect(WEAPONS.shotgun.pellets).toBeGreaterThan(1);
    expect(WEAPONS.rifle.damage).toBeGreaterThan(WEAPONS.pistol.damage);
    expect(WEAPONS.shotgun.life * WEAPONS.shotgun.speed).toBeLessThan(WEAPONS.pistol.life * WEAPONS.pistol.speed); // kürzere Reichweite
  });
});

describe('MeleeCombo', () => {
  it('Gerade, Gerade, Tritt, dann wieder von vorn', () => {
    const c = new MeleeCombo();
    expect(c.next(0).variant).toBe(0);
    expect(c.next(0.4).variant).toBe(1);
    const kick = c.next(0.8);
    expect(kick.variant).toBe(2);
    expect(kick.stun).toBeGreaterThan(0);
    expect(kick.damage).toBeGreaterThan(c.next(1.2).damage);
  });
  it('Serie reißt bei zu langer Pause ab', () => {
    const c = new MeleeCombo();
    c.next(0); c.next(0.4);
    expect(c.next(5).variant).toBe(0);
  });
  it('Baseballschläger: immer derselbe harte Schlag', () => {
    const c = new MeleeCombo();
    const a = c.next(0, true), b = c.next(0.7, true);
    expect(a).toEqual(b);
    expect(a.damage).toBeGreaterThan(c.next(10).damage * 2);
  });
});

import { pickMeleeTarget } from './weapons';
describe('Nahkampf-Ziel', () => {
  const c = (x: number, z: number, id: string) => ({ x, z, id });
  it('nimmt den nächsten im Halbkreis vor der Figur', () => {
    const t = pickMeleeTarget(0, 0, 0, 2, [c(0, 1.8, 'weit'), c(0.2, 1, 'nah'), c(0, -0.5, 'hinten')]);
    expect(t?.id).toBe('nah');
  });
  it('außerhalb von ±60° oder der Reichweite: kein Ziel', () => {
    expect(pickMeleeTarget(0, 0, 0, 2, [c(1, 0.5, 'seitlich'), c(0, 2.5, 'zu weit')])).toBeNull();
    expect(pickMeleeTarget(0, 0, Math.PI / 2, 2, [c(1, 0.5, 'jetzt vorn')])?.id).toBe('jetzt vorn');
  });
});

import { CAR_WEAPONS, canDriveBy, carWeaponSwap, restoreCarSwap, WEAPONS as W, Loadout as L } from './weapons';
describe('Waffenwechsel im Auto', () => {
  it('nur einhändige Waffen gehen aus dem Fenster', () => {
    expect(CAR_WEAPONS.every(canDriveBy)).toBe(true);
    expect(canDriveBy('rifle') || canDriveBy('sniper') || canDriveBy('shotgun') || canDriveBy('grenade')).toBe(false);
  });
  it('Langwaffe im Auto: beste einhändige mit Munition, zu Fuß zurück zur alten', () => {
    const lo = new L();
    lo.give('rifle'); lo.give('revolver'); lo.give('smg'); lo.ammo.smg = { mag: 0, reserve: 0 }; lo.select('rifle');
    let back = carWeaponSwap(lo, true, null);
    expect(lo.current).toBe('revolver'); // MP leer
    expect(back).toBe('rifle');
    back = carWeaponSwap(lo, true, back); // bleibt
    expect(lo.current).toBe('revolver');
    expect(restoreCarSwap(lo, back)).toBeNull();
    expect(lo.current).toBe('rifle');
  });
  it('ohne Zielwunsch kein Wechsel; Scharfschützengewehr zoomt', () => {
    const lo = new L(); lo.give('sniper'); lo.select('sniper');
    expect(carWeaponSwap(lo, false, null)).toBeNull();
    expect(lo.current).toBe('sniper');
    expect(W.sniper.scope).toBeGreaterThan(0);
    expect(W.revolver.damage).toBeGreaterThan(W.pistol.damage * 2);
  });
});
