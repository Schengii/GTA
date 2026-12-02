import { describe, expect, it } from 'vitest';
import { BUTTONS, PAD_MAP, STICK_DEAD, createPadDriver, padAnalog, padLocalize, stick, type Button, type PadContext, type PadSnapshot } from './gamepad';
import { Input } from './input';

const pad = (down: Button[] = [], axes: number[] = [0, 0, 0, 0], values: Partial<Record<Button, number>> = {}): PadSnapshot => ({
  axes, buttons: BUTTONS.map((b) => ({ pressed: down.includes(b), value: values[b] ?? (down.includes(b) ? 1 : 0) })),
});
function driver() {
  const log: string[] = [];
  const d = createPadDriver({ key: (t, c) => log.push(`${t === 'keydown' ? '+' : '-'}${c}`), ui: (a, n) => log.push(a === 'cursor' ? `cursor${n}` : a) });
  const run = (s: PadSnapshot, ctx: PadContext) => { log.length = 0; d.update(s, ctx); return [...log]; };
  return { d, run };
}

describe('Controller: Tasten aus Knöpfen', () => {
  it('drückt und löst die Taste der Lage genau einmal', () => {
    const { run } = driver();
    expect(run(pad(['Y']), 'foot')).toEqual(['+KeyF']);
    expect(run(pad(['Y']), 'foot')).toEqual([]);
    expect(run(pad(), 'foot')).toEqual(['-KeyF']);
  });
  it('Trigger zählen erst über der Schwelle', () => {
    const { run } = driver();
    expect(run(pad([], undefined, { RT: 0.2 }), 'foot')).toEqual([]);
    expect(run(pad([], undefined, { RT: 0.6 }), 'foot')).toEqual(['+KeyG']);
    expect(run(pad([], undefined, { RT: 0.6 }), 'car')).toEqual(['-KeyG']); // Lage gewechselt: kein Gas ohne neues Drücken
    expect(run(pad(), 'car')).toEqual([]);
    expect(run(pad([], undefined, { RT: 0.6 }), 'car')).toEqual(['+KeyW']);
  });
  it('nach dem Menü löst ein noch gehaltener Knopf nichts aus', () => {
    const { run } = driver();
    expect(run(pad(['A']), 'menu')).toEqual(['activate']);
    expect(run(pad(['A']), 'foot')).toEqual([]);
    expect(run(pad(), 'foot')).toEqual([]);
    expect(run(pad(['A']), 'foot')).toEqual(['+ShiftLeft']);
  });
  it('linker Stick läuft mit WASD, im Auto lenkt er nur', () => {
    const { run } = driver();
    expect(run(pad([], [0, -1, 0, 0]), 'foot')).toEqual(['+KeyW']);
    expect(run(pad([], [-1, -1, 0, 0]), 'car')).toEqual(['-KeyW', '+KeyA']);
  });
  it('zwei Quellen für dieselbe Taste lassen sie erst mit der letzten los', () => {
    const { run } = driver();
    run(pad(['RT']), 'air'); // RT und A sind in der Luft beide Leertaste
    expect(run(pad(['RT', 'A']), 'air')).toEqual([]);
    expect(run(pad(['A']), 'air')).toEqual([]);
    expect(run(pad(), 'air')).toEqual(['-Space']);
  });
  it('Läden: Zeiger wandert von 1 bis 9 im Kreis, A drückt die Ziffer', () => {
    const { run } = driver();
    run(pad(), 'shop');
    expect(run(pad(['↓']), 'shop')).toEqual(['cursor2']);
    run(pad(), 'shop');
    expect(run(pad(['A']), 'shop')).toEqual(['+Digit2', '-Digit2']);
    run(pad(), 'shop');
    run(pad(['↑']), 'shop'); run(pad(), 'shop');
    expect(run(pad(['↑']), 'shop')).toEqual(['cursor9']);
    expect(run(pad(['B']), 'shop')).toContain('+KeyE');
  });
  it('reset lässt alle Tasten los', () => {
    const { d, run } = driver();
    run(pad(['RT'], [0, -1, 0, 0]), 'foot');
    const before = run(pad(['RT'], [0, -1, 0, 0]), 'foot');
    expect(before).toEqual([]);
    d.reset();
    expect(run(pad(), 'foot')).toEqual([]);
  });
  it('jede Lage hat einen Weg zurück', () => {
    for (const ctx of ['menu', 'map', 'shop', 'phone', 'dialogue', 'foot', 'car', 'air'] as const) expect(PAD_MAP[ctx].Menü, ctx).toBeTruthy();
  });
});

describe('Controller: stufenlose Werte und Hinweise', () => {
  it('Totzone und volle Auslenkung', () => {
    expect(stick(STICK_DEAD * 0.9, 0)).toEqual({ x: 0, y: 0 });
    expect(stick(1, 0).x).toBeCloseTo(1);
    expect(Math.hypot(stick(1, 1).x, stick(1, 1).y)).toBeCloseTo(1);
  });
  it('Gas und Bremse im Auto aus den Triggern, außerhalb des Spiels nichts', () => {
    expect(padAnalog(pad([], [0.6, 0, 0, 0], { RT: 0.8, LT: 0.2 }), 'car').throttle).toBeCloseTo(0.6);
    expect(padAnalog(pad([], [1, 1, 1, 1]), 'menu')).toEqual({ moveX: 0, moveY: 0, lookX: 0, lookY: 0, throttle: 0 });
  });
  it('Hinweise nennen den Knopf der Lage', () => {
    expect(padLocalize('F: aussteigen · J: Taxi', 'car')).toBe('Y: aussteigen · ←: Taxi');
    expect(padLocalize('E: Läden', 'foot')).toBe('RB: Läden');
    expect(padLocalize('Z: unbekannt', 'foot')).toBe('Z: unbekannt');
  });
});

describe('Controller und Tastenbelegung', () => {
  it('logische Tasten werden nicht noch einmal übersetzt', () => {
    const handlers: Record<string, (e: never) => void> = {};
    const input = new Input({ addEventListener: (t: string, f: (e: never) => void) => { handlers[t] = f; } } as never);
    input.setTranslator((c) => (c === 'KeyE' ? null : c)); // E liegt auf einer anderen Taste
    handlers.keydown({ code: 'KeyE', preventDefault() {} } as never);
    expect(input.keys.has('KeyE')).toBe(false);
    handlers.keydown({ code: 'KeyE', logical: true, preventDefault() {} } as never);
    expect(input.keys.has('KeyE')).toBe(true);
    handlers.keyup({ code: 'KeyE', logical: true, preventDefault() {} } as never);
    expect(input.keys.has('KeyE')).toBe(false);
  });
});
