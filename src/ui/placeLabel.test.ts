import { describe, it, expect, vi, afterEach } from 'vitest';
import { createPlaceLabel } from './placeLabel';
import { CITY_NAME } from '../world/names';

afterEach(() => { vi.restoreAllMocks(); });

/** Ersatz für das DOM-Element: die Anzeige setzt nur innerHTML und style.opacity. */
const fakeEl = () => ({ innerHTML: '', style: { opacity: '' } }) as unknown as HTMLElement;

describe('Ortsanzeige', () => {
  it('zeigt Straße und Bezirk mit Stadtnamen, blendet nach 4 s aus', () => {
    let now = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    const el = fakeEl(), update = createPlaceLabel(el);
    update(55, 55, false);
    expect(el.style.opacity).toBe('1');
    expect(el.innerHTML).toContain(CITY_NAME);
    now += 3000; update(55, 55, false);
    expect(el.style.opacity).toBe('1');
    now += 1500; update(55, 55, false);
    expect(el.style.opacity).toBe('0');
  });
  it('Wildnis: Gebietsname statt Stadt, im Innenraum ausgeblendet', () => {
    const el = fakeEl(), update = createPlaceLabel(el);
    update(2700, 2000, false);
    expect(el.innerHTML).not.toContain(CITY_NAME);
    expect(el.innerHTML).toMatch(/Wüste|Landstraße|Autobahn/);
    update(2700, 2000, true);
    expect(el.style.opacity).toBe('0');
    update(2700, 2000, false); // nach dem Innenraum erscheint die Anzeige wieder
    expect(el.style.opacity).toBe('1');
  });
});
