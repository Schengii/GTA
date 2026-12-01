import { describe, expect, it } from 'vitest';
import { Input, KEY_HELP, type InputTarget, type KeyEventLike } from './input';

function fake() {
  const l: Record<string, ((e: KeyEventLike) => void)[]> = {};
  const target: InputTarget = { addEventListener: (t, fn) => { (l[t] ??= []).push(fn); } };
  const fire = (t: string, code = '') => { const e: KeyEventLike = { code, preventDefault() {} }; for (const f of l[t] ?? []) f(e); };
  return { target, fire, count: (t: string) => (l[t] ?? []).length };
}

describe('Input', () => {
  it('meldet nur einen Listener je Ereignisart an', () => {
    const f = fake(); const inp = new Input(f.target);
    inp.onKeyDown(() => {}); inp.onKeyDown(() => {});
    expect([f.count('keydown'), f.count('keyup'), f.count('blur')]).toEqual([1, 1, 1]);
  });

  it('führt Zustand: gedrückt einmal, gehalten bis keyup, blur leert alles', () => {
    const f = fake(); const inp = new Input(f.target);
    f.fire('keydown', 'KeyW'); f.fire('keydown', 'KeyW');
    expect(inp.keys.has('KeyW')).toBe(true);
    expect([...inp.pressed]).toEqual(['KeyW']);
    inp.pressed.clear();
    f.fire('keydown', 'KeyW'); // gehalten: kein neues „gedrückt“
    expect(inp.pressed.size).toBe(0);
    f.fire('keyup', 'KeyW');
    expect(inp.keys.has('KeyW')).toBe(false);
    f.fire('keydown', 'KeyA'); f.fire('blur');
    expect(inp.keys.size).toBe(0);
  });

  it('Handler laufen in Anmeldereihenfolge und sehen den Zustand schon', () => {
    const f = fake(); const inp = new Input(f.target); const log: string[] = [];
    inp.onKeyDown((e) => log.push(`a:${e.code}:${inp.keys.has(e.code)}`));
    inp.onKeyDown((e) => { log.push('b'); inp.consume(e.code); });
    f.fire('keydown', 'KeyE');
    expect(log).toEqual(['a:KeyE:true', 'b']);
    expect(inp.keys.has('KeyE')).toBe(false);
    expect(inp.pressed.has('KeyE')).toBe(false);
  });
});

describe('KEY_HELP', () => {
  it('hat keine doppelten Einträge', () => {
    const ids = KEY_HELP.map((k) => `${k.group}|${k.keys}|${k.action}`);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
