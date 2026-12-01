import { describe, expect, it } from 'vitest';
import { REBINDABLE, bindingRows, keyLabel, parseBindings, physicalOf, rebind, translate, type KeyBindings } from './keymap';
import { Input, type InputTarget, type KeyEventLike } from './input';

const must = (r: ReturnType<typeof rebind>): KeyBindings => { if (!r.ok) throw new Error(r.reason); return r.bindings; };

describe('Tastenbelegung', () => {
  it('Standard: jede Taste bedeutet sich selbst, feste Tasten bleiben unberührt', () => {
    expect(translate({}, 'KeyP')).toBe('KeyP');
    expect(translate({}, 'Space')).toBe('Space');
    expect(translate({}, 'Digit3')).toBe('Digit3');
    expect(physicalOf({}, 'KeyP')).toBe('KeyP');
  });

  it('umbelegen: die neue Taste löst die Aktion aus, die alte Taste nichts mehr', () => {
    const b = must(rebind({}, 'KeyP', 'KeyO'));
    expect(translate(b, 'KeyO')).toBe('KeyP');
    expect(translate(b, 'KeyP')).toBeNull();
    expect(bindingRows(b).find((r) => r.code === 'KeyP')).toMatchObject({ key: 'O', changed: true });
  });

  it('lehnt eine schon belegte Taste ab (auch eine Standardtaste einer anderen Aktion)', () => {
    const r = rebind({}, 'KeyP', 'KeyM'); // M = Karte
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toContain('Karte');
    const b = must(rebind({}, 'KeyP', 'KeyO'));
    expect(rebind(b, 'KeyM', 'KeyO').ok).toBe(false); // O gehört jetzt dem Handy
    expect(rebind(b, 'KeyM', 'KeyP').ok).toBe(true);  // P ist frei geworden
  });

  it('lehnt feste und ungültige Tasten ab', () => {
    expect(rebind({}, 'KeyP', 'Space').ok).toBe(false);
    expect(rebind({}, 'KeyP', 'Digit1').ok).toBe(false);
    expect(rebind({}, 'Space', 'KeyO').ok).toBe(false);
    expect(rebind({}, 'KeyP', 'KeyÖ').ok).toBe(false);
  });

  it('zurück auf die Standardtaste entfernt den Eintrag', () => {
    const b = must(rebind(must(rebind({}, 'KeyP', 'KeyO')), 'KeyP', 'KeyP'));
    expect(b).toEqual({});
  });

  it('Tauschen über eine freie Zwischentaste ist möglich', () => {
    let b = must(rebind({}, 'KeyP', 'KeyO'));
    b = must(rebind(b, 'KeyM', 'KeyP'));
    expect(translate(b, 'KeyP')).toBe('KeyM');
    expect(translate(b, 'KeyO')).toBe('KeyP');
    expect(translate(b, 'KeyM')).toBeNull();
  });

  it('liest nur gültige Belegungen: kaputt, unbekannt, doppelt', () => {
    expect(parseBindings(null)).toEqual({});
    expect(parseBindings('{kaputt')).toEqual({});
    expect(parseBindings('{"KeyP":"KeyO","Quatsch":"KeyA","KeyM":"Space","KeyE":"KeyE"}')).toEqual({ KeyP: 'KeyO' });
    expect(parseBindings('{"KeyP":"KeyO","KeyM":"KeyO"}')).toEqual({}); // Doppelbelegung: verwerfen
    expect(parseBindings('{"KeyP":"KeyM"}')).toEqual({});               // M gehört der Karte
    expect(parseBindings(JSON.stringify(must(rebind({}, 'KeyP', 'KeyO'))))).toEqual({ KeyP: 'KeyO' }); // Rundlauf
  });

  it('Standardtasten sind eindeutig und haben Namen', () => {
    expect(new Set(REBINDABLE.map((r) => r.code)).size).toBe(REBINDABLE.length);
    for (const r of REBINDABLE) { expect(r.code).toMatch(/^Key[A-Z]$/); expect(r.label.length).toBeGreaterThan(2); }
    expect(keyLabel('KeyP')).toBe('P');
  });
});

describe('Input mit Tastenbelegung', () => {
  function fake() {
    const l: Record<string, ((e: KeyEventLike) => void)[]> = {};
    const target: InputTarget = { addEventListener: (t, fn) => { (l[t] ??= []).push(fn); } };
    const fire = (t: string, code: string) => { const e: KeyEventLike = { code, preventDefault() {} }; for (const f of l[t] ?? []) f(e); };
    return { target, fire };
  }

  it('Handler und Zustand sehen die logische Taste', () => {
    const f = fake(), inp = new Input(f.target), seen: string[] = [];
    inp.onKeyDown((e) => seen.push(e.code));
    inp.setTranslator((c) => translate({ KeyP: 'KeyO' }, c));
    f.fire('keydown', 'KeyO');
    expect(seen).toEqual(['KeyP']);
    expect(inp.keys.has('KeyP')).toBe(true);
    expect(inp.pressed.has('KeyP')).toBe(true);
    f.fire('keyup', 'KeyO');
    expect(inp.keys.has('KeyP')).toBe(false);
  });

  it('die alte Taste löst nichts mehr aus', () => {
    const f = fake(), inp = new Input(f.target), seen: string[] = [];
    inp.onKeyDown((e) => seen.push(e.code));
    inp.setTranslator((c) => translate({ KeyP: 'KeyO' }, c));
    f.fire('keydown', 'KeyP');
    expect(seen).toEqual([]);
    expect(inp.keys.size).toBe(0);
    f.fire('keydown', 'Space'); // feste Taste geht weiter
    expect(seen).toEqual(['Space']);
  });
});

import { localizeKeys } from './keymap';
describe('Hinweistexte folgen der Belegung', () => {
  const b: KeyBindings = { KeyE: 'KeyU', KeyF: 'KeyL' };
  it('ersetzt Tastenkürzel vor dem Doppelpunkt', () => {
    expect(localizeKeys('E: Marktstand (Obst und Gemüse)', b)).toBe('U: Marktstand (Obst und Gemüse)');
    expect(localizeKeys('F: Geldtransporter einsteigen', b)).toBe('L: Geldtransporter einsteigen');
    expect(localizeKeys('Im Bus · B: aussteigen', b)).toBe('Im Bus · B: aussteigen'); // B ist nicht umgelegt
    expect(localizeKeys('Taxi (E: annehmen · F: ablehnen)', b)).toBe('Taxi (U: annehmen · L: ablehnen)');
  });
  it('lässt Text ohne Kürzel und die Standardbelegung unverändert', () => {
    expect(localizeKeys('Händler: Hände hoch …', b)).toBe('Händler: Hände hoch …'); // „r:“ ist kein Großbuchstabe allein
    expect(localizeKeys('E: Geldautomat', {})).toBe('E: Geldautomat');
    expect(localizeKeys('Stufe 2/3 · E: kaufen $50', b)).toBe('Stufe 2/3 · U: kaufen $50');
  });
  it('ändert nur Kürzel, keine Wörter mit Großbuchstaben am Anfang', () => {
    expect(localizeKeys('Esc: zurück', b)).toBe('Esc: zurück');
    expect(localizeKeys('A:', b)).toBe('A:'); // A ist änderbar, aber nicht umgelegt: bleibt A
  });
});
