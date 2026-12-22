import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { createPlayerFire, type PlayerFireEnv } from './playerFire';
import { WEAPONS, Loadout } from './weapons';
import { TANK_RELOAD } from './tankGun';

type Shot = { x: number; y: number; z: number; dx: number; dy: number; dz: number; speed: number; damage: number; owner: string; life?: number };

function setup(over: Partial<Record<string, unknown>> = {}) {
  const shots: Shot[] = [];
  const log = { onShot: [] as number[], crime: [] as number[], noteShot: 0, recoil: [] as number[], shell: [] as unknown[], throws: [] as number[][] };
  const camera = new THREE.PerspectiveCamera(); camera.position.set(0, 3, -6); camera.lookAt(0, 1.5, 10); camera.updateMatrixWorld();
  const player = new THREE.Object3D(); player.position.set(0, 0, 0); player.rotation.y = 0; // blickt nach +z
  const loadout = new Loadout();
  const env = {
    camera, scene: new THREE.Scene(),
    bullets: { fire: (x: number, y: number, z: number, dx: number, dy: number, dz: number, speed: number, damage: number, owner: string, life?: number) => { const b = { x, y, z, dx, dy, dz, speed, damage, owner, life } as Shot & { rocket?: boolean }; shots.push(b); return b; } },
    grenades: { throw: (...a: number[]) => log.throws.push(a) },
    particles: { flash: vi.fn(), smoke: vi.fn(), sparks: vi.fn(), emit: vi.fn() },
    sfx: { shot: vi.fn() },
    pedestrians: { alarm: vi.fn() },
    loadout,
    city: { rayHit: () => null },
    vehicles: [] as unknown[],
    player: () => player,
    driving: () => null,
    indoors: () => false,
    gunDown: () => true,
    triggerDown: () => true,
    carAim: () => false,
    yaw: () => 0,
    aimAssist: () => null,
    crosshairAssist: () => null,
    crosshairPoint: (_c: unknown, d: { x: number; y: number; z: number }, far = 90) => ({ x: d.x * far, y: 3 + d.y * far, z: -6 + d.z * far }),
    shotHeard: () => true,
    onShot: (c: number) => log.onShot.push(c),
    noteShot: () => { log.noteShot++; },
    crime: (n: number) => log.crime.push(n),
    crouched: () => false, aimed: () => true, sleeve: () => ({ shirt: 0x112233, skin: 0xf0c8a0, short: false }), kick: vi.fn(), casing: vi.fn(),
    recoil: (t: number) => log.recoil.push(t),
    shake: vi.fn(),
    shell: (s: unknown) => log.shell.push(s),
    ...over,
  } as unknown as PlayerFireEnv;
  return { env, fire: createPlayerFire(env), shots, log, loadout, player, camera };
}

describe('Schuss zu Fuß', () => {
  it('feuert eine Kugel mit Waffenwerten und meldet Lärm, Rückstoß und Schuss', () => {
    const { fire, shots, log, env } = setup();
    fire.fireWeapon('pistol', WEAPONS.pistol);
    expect(shots.length).toBe(1);
    expect(shots[0]).toMatchObject({ speed: WEAPONS.pistol.speed, damage: WEAPONS.pistol.damage, owner: 'player' });
    expect(Math.hypot(shots[0].dx, shots[0].dy, shots[0].dz)).toBeCloseTo(1, 1);
    expect(shots[0].dz).toBeGreaterThan(0.9); // nach vorn
    expect(log.onShot).toEqual([0.15]); // leichte Waffe in der Stadt
    expect(log.noteShot).toBe(1);
    expect(log.recoil).toEqual([0.03]);
    expect(env.casing).toHaveBeenCalledTimes(1);
    expect(env.kick).toHaveBeenCalledWith(0.45);
    expect(env.pedestrians.alarm).toHaveBeenCalled();
    expect(env.sfx.shot).toHaveBeenCalledWith('pistol');
  });
  it('Schrot: acht Kugeln mit Streuung, schwere Waffe lauter', () => {
    const { fire, shots, log } = setup();
    fire.fireWeapon('shotgun', WEAPONS.shotgun);
    expect(shots.length).toBe(8);
    expect(new Set(shots.map((s) => s.dx.toFixed(4))).size).toBeGreaterThan(1);
    expect(log.onShot).toEqual([0.4]);
    expect(log.recoil).toEqual([0.08]);
  });
  it('Schalldämpfer: eigener Ton, kein Mündungsfeuer, Marktstände und ferne Passanten merken nichts', () => {
    const heard: unknown[] = [], { fire, log, env, loadout, shots } = setup({ shotHeard: (_x: number, _z: number, m?: boolean) => { heard.push(m); return !m; } });
    expect(loadout.addMod('pistol', 'silencer')).toBe(true);
    fire.fireWeapon('pistol', WEAPONS.pistol);
    expect(env.sfx.shot).toHaveBeenCalledWith('silenced');
    expect(env.particles.flash).not.toHaveBeenCalled();
    expect(log.noteShot).toBe(0); expect(log.onShot).toEqual([0]); expect(heard).toEqual([true]);
    expect((env.pedestrians.alarm as ReturnType<typeof vi.fn>).mock.calls[0][2]).toBeLessThan(15);
    expect(shots[0].damage).toBeCloseTo(WEAPONS.pistol.damage * 0.9);
  });
  it('Rückstoß zieht hoch, Dauerfeuer streut mehr, geduckt weniger; im Gebäude bleibt das Ziel ruhig', () => {
    const wide = (over: Record<string, unknown>, warm: number) => {
      const { fire, shots } = setup(over);
      for (let i = 0; i < warm; i++) fire.recoil.shot('rifle', 1, 0.5);
      for (let i = 0; i < 300; i++) fire.fireWeapon('lmg', WEAPONS.lmg);
      return { w: Math.max(...shots.map((s) => Math.abs(s.dx))), up: fire.recoil.step(1).up };
    };
    const stand = wide({}, 0), duck = wide({ crouched: () => true }, 0);
    expect(stand.up).toBeGreaterThan(0.1);
    expect(duck.w).toBeLessThan(stand.w * 0.7);
    expect(duck.up).toBeLessThan(stand.up * 0.6);
    expect(wide({ indoors: () => true }, 0).up).toBe(0);
  });
  it('Schüsse ohne Zeugen im Umland: keine Fahndungshitze', () => {
    const { fire, log } = setup({ shotHeard: () => false });
    fire.fireWeapon('pistol', WEAPONS.pistol);
    expect(log.onShot).toEqual([0]);
  });
  it('Zielhilfe lenkt den Schuss auf das erfasste Ziel', () => {
    const { fire, shots } = setup({ crosshairAssist: () => ({ dx: 1, dy: 0, dz: 0, x: 0, y: 0, z: 0 }) });
    fire.fireWeapon('rifle', WEAPONS.rifle);
    expect(shots[0].dx).toBeCloseTo(1, 1);
  });
  it('Zielen streut weniger als Hüftschuss', () => {
    const spread = (aim: boolean) => {
      const { fire, shots } = setup({ gunDown: () => aim });
      for (let i = 0; i < 300; i++) fire.fireWeapon('smg', WEAPONS.smg);
      const xs = shots.map((s) => s.dx);
      const m = xs.reduce((a, b) => a + b, 0) / xs.length;
      return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length);
    };
    expect(spread(true)).toBeLessThan(spread(false));
  });
  it('Raketenwerfer: Geschoss ist Rakete, stärkster Rückstoß, Rauchwolke', () => {
    const { fire, shots, log, env } = setup();
    fire.fireWeapon('rpg', WEAPONS.rpg);
    expect((shots[0] as unknown as { rocket?: boolean }).rocket).toBe(true);
    expect(log.recoil).toEqual([0.3]);
    expect((env.particles.smoke as unknown as { mock: { calls: unknown[] } }).mock.calls.length).toBe(6);
  });
  it('im Gebäude geht der Schuss einfach geradeaus', () => {
    const { fire, shots } = setup({ indoors: () => true });
    fire.fireWeapon('pistol', WEAPONS.pistol);
    expect(shots[0].dz).toBeGreaterThan(0.95);
  });
});

describe('Granate', () => {
  it('wird vor die Figur geworfen und erhöht die Fahndung', () => {
    const { fire, log } = setup();
    fire.throwGrenade();
    expect(log.throws.length).toBe(1);
    expect(log.throws[0][2]).toBeCloseTo(0.6); // z vor der Figur
    expect(log.crime).toEqual([0.5]);
  });
});

describe('Schuss aus dem Auto', () => {
  const car = () => ({ x: 0, z: 0, heading: 0, spec: { width: 2, length: 4.5, kind: 'car' }, group: new THREE.Group(), wrecked: false });
  it('nach vorn aus der Fahrtrichtung, Arm erscheint am Fenster und verschwindet wieder', () => {
    const v = car();
    const { fire, shots } = setup({ driving: () => v });
    fire.update(0.016, 0, null, false);
    fire.fireWeapon('pistol', WEAPONS.pistol);
    expect(shots[0].dz).toBeGreaterThan(0.9);
    expect(shots[0].z).toBeCloseTo(v.spec.length / 2 + 0.5, 0);
    const arm = v.group.children[0];
    expect(arm.visible).toBe(true);
    for (let i = 0; i < 20; i++) fire.update(0.05, 0, null, false);
    expect(arm.visible).toBe(false);
  });
  it('seitlich über C (rechts) schießt quer zur Fahrtrichtung', () => {
    const { fire, shots } = setup({ driving: () => car() });
    fire.update(0.016, 1, null, false);
    expect(fire.carFireSide).toBe(1);
    fire.fireWeapon('pistol', WEAPONS.pistol);
    expect(Math.abs(shots[0].dx)).toBeGreaterThan(0.9);
  });
  it('freies Zielen: Arm sofort sichtbar, Fadenkreuz meldet erfasstes Ziel', () => {
    const v = car();
    const reticle = document_like();
    const { fire } = setup({ driving: () => v, carAim: () => true, crosshairAssist: () => ({ dx: 0, dy: 0, dz: 1, x: 0, y: 0, z: 0 }) });
    fire.update(0.016, 0, reticle.el, false);
    expect(v.group.children[0].visible).toBe(true);
    expect(reticle.classes.has('lock')).toBe(true);
  });
  it('Fadenkreuz zu Fuß: rot nur bei erfasstem Ziel, nie mit Granate', () => {
    const r = document_like();
    const a = setup({ crosshairAssist: () => ({ dx: 0, dy: 0, dz: 1, x: 0, y: 0, z: 0 }) });
    a.fire.update(0.016, 0, r.el, true);
    expect(r.classes.has('lock')).toBe(true);
    a.loadout.current = 'grenade';
    a.fire.update(0.016, 0, r.el, true);
    expect(r.classes.has('lock')).toBe(false);
  });
});

describe('Panzerkanone', () => {
  const tank = () => ({ x: 0, z: 0, heading: 0, vx: 0, vz: 0, wrecked: false, spec: { width: 3, length: 7, kind: 'tank' }, group: new THREE.Group(), turret: new THREE.Group(), muzzle: new THREE.Object3D() });
  it('feuert mit Nachladezeit: zweiter Schuss erst nach TANK_RELOAD, Rückstoß schiebt den Panzer', () => {
    const v = tank(); v.group.add(v.muzzle); v.muzzle.position.set(0, 2, 3); v.group.updateMatrixWorld(true);
    const { fire, shots, log } = setup({ vehicles: [v] });
    fire.updateTankGun(0.016, v as never);
    expect(shots.length).toBe(1);
    expect(shots[0].damage).toBe(0); // Schaden macht die Explosion, nicht die Kugel
    expect(log.shell.length).toBe(1);
    expect(v.vz).toBeLessThan(0); // Rückstoß entgegen der Schussrichtung (+z)
    expect(fire.tankCd).toBeCloseTo(TANK_RELOAD, 1);
    fire.updateTankGun(0.5, v as never);
    expect(shots.length).toBe(1);
    fire.updateTankGun(TANK_RELOAD, v as never);
    expect(shots.length).toBe(2);
  });
  it('ohne Abzug oder als Wrack bleibt die Kanone still', () => {
    const v = tank(); v.group.add(v.muzzle); v.muzzle.position.set(0, 2, 3); v.group.updateMatrixWorld(true);
    const a = setup({ triggerDown: () => false }); a.fire.updateTankGun(0.016, v as never); expect(a.shots.length).toBe(0);
    v.wrecked = true;
    const b = setup(); b.fire.updateTankGun(0.016, v as never); expect(b.shots.length).toBe(0);
  });
});

/** Minimaler Ersatz für ein DOM-Element (die Tests laufen ohne DOM). */
function document_like() {
  const classes = new Set<string>();
  const el = { classList: { toggle: (c: string, on?: boolean) => { if (on) classes.add(c); else classes.delete(c); }, remove: (c: string) => classes.delete(c) } } as unknown as HTMLElement;
  return { el, classes };
}
