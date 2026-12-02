import { describe, it, expect, afterEach } from 'vitest';
import { createJail, createBankAlarm, type LockupEnv } from './lockups';
import { seedRandom } from '../testUtil';

function makeEnv(kind: string, pressed: Set<string>) {
  const log: string[] = [];
  let inside = true;
  const guard = { group: { position: { x: 0, z: 0 } }, fall: () => log.push('fall') };
  const env: LockupEnv = {
    interior: () => (inside ? { kind, cx: 0, cz: 0, data: { guard: guard as never } } : null),
    playerPos: () => ({ x: 1, z: 0 }),
    pressed: (c) => pressed.has(c),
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
  it('Ausbruch: Fehlschlag verlängert, Erfolg gibt Fahndung', () => {
    const p = new Set(['KeyF']);
    const { env, log } = makeEnv('prison', p);
    restore = seedRandom(1);
    const j = createJail(env, () => {});
    j.start(1);
    const t0 = j.state!.t;
    Math.random = () => 0.9; j.update(0.1);
    expect(j.state!.t).toBeGreaterThan(t0);
    Math.random = () => 0.1; j.state!.fcd = 0; j.update(0.1);
    expect(j.state).toBeNull();
    expect(log).toContain('wanted:8');
  });
  it('Wachen schießen bei Fluchtversuch (Fehlschlag und Erfolg)', () => {
    const p = new Set(['KeyF']);
    const { env, log } = makeEnv('prison', p);
    const j = createJail(env, () => {});
    j.start(1);
    Math.random = () => 0.9; j.update(0.1);
    expect(log.filter((l) => l === 'shot').length).toBe(3);
    Math.random = () => 0.1; j.state!.fcd = 0; j.update(0.1);
    expect(log.filter((l) => l === 'shot').length).toBe(6);
    expect(log.filter((l) => l.startsWith('hurt:')).length).toBe(3); // beim Fehlschlag (0,9) kein Treffer, bei Erfolg (0,1) alle drei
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
