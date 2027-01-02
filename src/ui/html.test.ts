import { describe, expect, it } from 'vitest';
import { esc } from './html';

describe('esc', () => {
  it('maskiert Sonderzeichen für Text und Attribute', () => {
    expect(esc('<b>"Hi" & \'du\'</b>')).toBe('&lt;b&gt;&quot;Hi&quot; &amp; &#39;du&#39;&lt;/b&gt;');
  });
  it('lässt normalen Text, Umlaute, Geldbeträge und Sonderzeichen wie · unverändert', () => {
    expect(esc('Burger-Bude · Käufer 1.500 € (3/5) – Stufe 2')).toBe('Burger-Bude · Käufer 1.500 € (3/5) – Stufe 2');
  });
  it('maskiert & nur einmal (kein doppeltes Maskieren innerhalb eines Aufrufs)', () => {
    expect(esc('a&b')).toBe('a&amp;b');
    expect(esc('&lt;')).toBe('&amp;lt;');
  });
  it('verhindert eingeschleuste Tags und Attribute', () => {
    const out = esc('"><img src=x onerror=alert(1)>');
    expect(out).not.toContain('<');
    expect(out).not.toContain('"');
  });
});
