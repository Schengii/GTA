import { describe, expect, it } from 'vitest';
import { CRASH_MAX, CRASH_WINDOW, GPU_WAIT, createFaultGuard, errorText, isOwnError, retryLoad, type FaultEnv, type FaultView } from './faultGuard';

function setup(saveThrows = false) {
  const log: string[] = [];
  let t = 0;
  const timers: { at: number; fn: () => void }[] = [];
  let view: FaultView | null = null;
  const env: FaultEnv = {
    save: () => { log.push('save'); if (saveThrows) throw new Error('voll'); },
    stop: () => log.push('stop'),
    start: () => log.push('start'),
    pause: () => log.push('pause'),
    show: (v) => { view = v; },
    now: () => t,
    later: (ms, fn) => timers.push({ at: t + ms, fn }),
    log: () => log.push('log'),
  };
  const advance = (ms: number) => { t += ms; for (const x of timers.splice(0)) { if (x.at <= t) x.fn(); else timers.push(x); } };
  return { g: createFaultGuard(env), log, view: () => view, advance };
}

describe('Absturz', () => {
  it('hält an, sichert und bietet Weiterspielen an', () => {
    const s = setup();
    s.g.crash(new TypeError('x is undefined'));
    expect(s.log).toEqual(['log', 'stop', 'save']);
    expect(s.view()).toEqual({ kind: 'crash', detail: 'TypeError: x is undefined', canContinue: true });
    s.g.resume();
    expect(s.view()).toBeNull();
    expect(s.log.at(-1)).toBe('start');
  });
  it('stapelt Folgefehler nicht', () => {
    const s = setup();
    s.g.crash('a'); s.g.crash('b');
    expect(s.log.filter((l) => l === 'stop')).toHaveLength(1);
    expect(s.view()?.detail).toBe('a');
  });
  it('bietet nach wiederholten Abstürzen nur noch Neu laden', () => {
    const s = setup();
    for (let i = 0; i < CRASH_MAX; i++) { s.g.crash('boom'); if (i < CRASH_MAX - 1) { expect(s.view()?.canContinue).toBe(true); s.g.resume(); } }
    expect(s.view()?.canContinue).toBe(false);
  });
  it('vergisst alte Abstürze', () => {
    const s = setup();
    for (let i = 0; i < CRASH_MAX; i++) { s.g.crash('boom'); s.g.resume(); s.advance(CRASH_WINDOW); }
    s.g.crash('boom');
    expect(s.view()?.canContinue).toBe(true);
  });
  it('ein Fehler beim Sichern verhindert die Anzeige nicht', () => {
    const s = setup(true);
    s.g.crash('boom');
    expect(s.view()?.kind).toBe('crash');
  });
});

describe('Grafikkontext', () => {
  it('pausiert, sichert und blendet nach der Rückkehr aus', () => {
    const s = setup();
    s.g.contextLost();
    expect(s.log).toEqual(['pause', 'save']);
    expect(s.view()?.kind).toBe('gpu-lost');
    s.g.contextRestored();
    expect(s.view()).toBeNull();
    s.advance(GPU_WAIT);
    expect(s.view()).toBeNull();
  });
  it('bietet Neu laden, wenn er nicht zurückkommt', () => {
    const s = setup();
    s.g.contextLost();
    s.advance(GPU_WAIT);
    expect(s.view()?.kind).toBe('gpu-stuck');
  });
  it('überdeckt keinen Absturz', () => {
    const s = setup();
    s.g.crash('boom'); s.g.contextLost();
    expect(s.view()?.kind).toBe('crash');
  });
});

describe('Hilfen', () => {
  it('errorText kürzt und versteht Nicht-Fehler', () => {
    expect(errorText('x'.repeat(500))).toHaveLength(160);
    expect(errorText({ a: 1 })).toBe('{"a":1}');
    expect(errorText('')).toBe('Unbekannter Fehler');
  });
  it('isOwnError ignoriert Erweiterungen', () => {
    expect(isOwnError('http://localhost:5173/src/main.ts', 'http://localhost:5173')).toBe(true);
    expect(isOwnError('', 'http://localhost:5173')).toBe(true);
    expect(isOwnError('chrome-extension://abc/x.js', 'http://localhost:5173')).toBe(false);
  });
  it('retryLoad versucht erneut und gibt am Ende auf', async () => {
    let n = 0; const waits: number[] = [];
    const wait = (ms: number) => { waits.push(ms); return Promise.resolve(); };
    await expect(retryLoad(() => (++n < 3 ? Promise.reject(new Error('netz')) : Promise.resolve(n)), 4, 100, wait)).resolves.toBe(3);
    expect(waits).toEqual([100, 200]);
    n = 0;
    await expect(retryLoad(() => { n++; return Promise.reject(new Error('weg')); }, 3, 100, wait)).rejects.toThrow('weg');
    expect(n).toBe(3);
  });
});
