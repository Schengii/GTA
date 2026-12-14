import { describe, expect, it } from 'vitest';
import readme from '../../README.md?raw';
import indexHtml from '../../index.html?raw';
import { KEY_HELP, README_KEYS_END, README_KEYS_START, fillKeys, helpHtml, keysMarkdown, qwertzLabel } from './keyHelp';
import { qwertzLabel as startLabel } from './keymap';
import { REBINDABLE, keyLabel, localizeKeys, setKeyLayout } from './keymap';

describe('Tastenbeschriftung (physische Codes)', () => {
  it('deutsche Tastatur: Y und Z sind gegenüber den Codes vertauscht, sonst Buchstabe des Codes', () => {
    expect([qwertzLabel('KeyY'), qwertzLabel('KeyZ'), qwertzLabel('KeyG')]).toEqual(['Z', 'Y', 'G']);
    expect(fillKeys('im Auto: {KeyZ} links')).toBe('im Auto: Y links');
    expect(helpHtml()).toContain('Y links');
    expect(helpHtml()).toContain('Z gedrückt: Zeitraffer');
  });

  it('echte Tastatur (getLayoutMap) geht vor, unsinnige Einträge fallen auf QWERTZ zurück', () => {
    setKeyLayout(new Map([['KeyY', 'y'], ['KeyZ', 'z'], ['KeyQ', '<b>']]));
    try {
      expect([keyLabel('KeyY'), keyLabel('KeyZ'), keyLabel('KeyQ')]).toEqual(['Y', 'Z', 'Q']);
      expect(helpHtml(KEY_HELP, keyLabel)).toContain('Z links');
    } finally { setKeyLayout(null); }
  });

  it('Hinweise im Spiel nennen die beschriftete Taste, auch ohne eigene Belegung', () => {
    expect(localizeKeys('B: aussteigen · Y: Zeitraffer (halten)', {})).toBe('B: aussteigen · Z: Zeitraffer (halten)');
    expect(localizeKeys('E: Läden', {})).toBe('E: Läden');
  });
});

describe('Tastenliste (eine Quelle)', () => {
  it('hat keine doppelten Einträge', () => {
    const ids = KEY_HELP.map((k) => `${k.group}|${k.keys}|${k.action}`);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('README enthält genau die aus der Tabelle erzeugte Liste (npm run docs:keys)', () => {
    const s = readme.indexOf(README_KEYS_START), e = readme.indexOf(README_KEYS_END);
    expect(s).toBeGreaterThanOrEqual(0);
    expect(e).toBeGreaterThan(s);
    expect(readme.slice(s + README_KEYS_START.length, e).trim()).toBe(keysMarkdown());
  });

  it('Hilfe im Spiel (#help in index.html) entspricht der Tabelle (npm run docs:keys)', () => {
    const start = indexHtml.indexOf('<div id="help"');
    expect(start).toBeGreaterThanOrEqual(0);
    const open = indexHtml.indexOf('>', start) + 1, close = indexHtml.indexOf('</div>', open);
    expect(indexHtml.slice(open, close)).toBe(helpHtml());
  });

  it('jede änderbare Buchstabentaste kommt in der Tabelle vor (als Taste oder in einer Wirkung)', () => {
    const words = new Set(KEY_HELP.flatMap((k) => fillKeys(`${k.keys} ${k.action}`).split(/[^A-Za-zÄÖÜäöüß]+/)));
    const wasd = new Set(['W', 'A', 'S', 'D']);
    for (const r of REBINDABLE) {
      const letter = keyLabel(r.code);
      const ok = words.has(letter) || (wasd.has(letter) && KEY_HELP.some((k) => k.keys === 'WASD'));
      expect(ok, `Taste ${letter} (${r.label})`).toBe(true);
    }
  });

  it('Entwicklungstasten stehen nicht in der Hilfe im Spiel', () => {
    expect(helpHtml()).not.toContain('Entwicklung');
    expect(helpHtml()).not.toContain('F4');
  });
});

describe('Tastenbeschriftung beim Start', () => {
  it('stimmt mit der Hilfe überein', () => {
    for (const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') expect(startLabel(`Key${c}`)).toBe(qwertzLabel(`Key${c}`));
  });
});
