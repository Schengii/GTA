import { describe, it, expect, afterEach } from 'vitest';
import { CAUGHT_TIME, SAW_TIME, createJail, createBankAlarm, type LockupEnv } from './lockups';
import { seedRandom } from '../testUtil';

function makeEnv(kind: string, pressed: Set<string>) {
  const log: string[] = [];
  let inside = true;
  const guard = { group: { position: { x: 0, z: 0 } }, fall: () => log.push('fall') };
  const env: LockupEnv = {
    interior: () => (inside ? { kind, cx: 0, cz: 0, data: { guard: guard as never } } : null),
    playerPos: () => ({ x: 1, z: 0 }),
    pressed: (c) => pressed.has(c), held: (c) => pressed.has(c),
    banner: (t) => log.push('banner:' + t), hint: () => {}, leaveShop: () => { inside = false; log.push('leave'); },
    wantedAtLeast: (h) => log.push('wanted:' + h),
    sfx: { unlock: () => {}, crash: () => {}, shot: () => log.push('shot') },
    hurtPlayer: (d) => log.push('hurt:' + d),
  };
  return { env, log };
}

let restore = () => {};
afterEach(() => restore());

describe('Gefängnis', () => {
  it('Haftzeit läuft ab, danach Entlassung', () => {
    const { env, log } = makeEnv('prison', new Set());
    const j = createJail(env, () => {});
    j.start(2);
    expect(j.state!.t).toBe(49);
    for (let i = 0; i < 60; i++) j.update(1);
    expect(j.state).toBeNull();
    expect(log).toContain('leave');
  });
  it('Ausbruch: Sägen, während die Wache schaut, wird erwischt; ungestört durchsägen befreit', () => {
    const p = new Set<string>();
    const { env, log } = makeEnv('prison', p);
    restore = seedRandom(1);
    const j = createJail(env, () => {});
    j.start(1);
    const t0 = j.state!.t;
    p.add('KeyF');
    j.update(1);
    expect(j.state!.saw).toBeGreaterThan(0);
    const saw = j.state!.saw;
    j.state!.guard = { phase: 'watch', t: 2 };
    j.update(0.1);
    expect(j.state!.t).toBeGreaterThan(t0 + CAUGHT_TIME - 2);
    expect(j.state!.saw).toBeLessThan(saw);
    expect(log.filter((l) => l === 'shot').length).toBe(3); // Wachen schießen beim Erwischen
    j.state!.guard = { phase: 'away', t: 99 };
    for (let i = 0; i < Math.ceil(SAW_TIME / 0.5) + 1 && j.state; i++) j.update(0.5);
    expect(j.state).toBeNull();
    expect(log).toContain('wanted:8');
    expect(log.filter((l) => l === 'shot').length).toBe(3); // unbemerkt raus: keine weiteren Schüsse
  });
  it('Wache kündigt sich mit Schritten an, ehe sie schaut', () => {
    const { env } = makeEnv('prison', new Set());
    const j = createJail(env, () => {});
    j.start(1);
    j.state!.guard = { phase: 'away', t: 0.05 };
    j.update(0.1);
    expect(j.state!.guard.phase).toBe('coming');
    j.update(2);
    expect(j.state!.guard.phase).toBe('watch');
  });
});

describe('Bankalarm', () => {
  it('Wachmann schießt, V schaltet ihn aus, Türen öffnen nach 12 s', () => {
    const p = new Set<string>();
    const { env, log } = makeEnv('bank', p);
    restore = seedRandom(3);
    const a = createBankAlarm(env);
    a.start();
    a.update(1.5);
    expect(log).toContain('shot');
    p.add('KeyV'); a.update(0.1);
    expect(a.state!.down).toBe(true);
    expect(log).toContain('fall');
    p.delete('KeyV');
    for (let i = 0; i < 20; i++) a.update(1);
    expect(a.state).toBeNull();
  });
});
