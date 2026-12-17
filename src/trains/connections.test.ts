import { describe, expect, it } from 'vitest';
import { baseName, connectionText } from './connections';
import type { RingLike } from './ringTrain';

const train = (label: string, names: string[], eta: number, at: string | null = null): RingLike => ({
  cars: [], label, speed: 0, path: null as never, nextStop: { name: '', dist: 0 },
  stations: names.map((name) => ({ name, ex: 0, ez: 0, s: 0 })),
  atStation: at ? { name: at, ex: 0, ez: 0 } : null,
  waitingAt: () => null, eta: () => eta,
} as unknown as RingLike);

describe('Anschlussansage', () => {
  it('entfernt den Linienzusatz', () => expect(baseName('Ring Ost (R1)')).toBe('ring ost'));
  it('nennt Regionallinie am gemeinsamen Bahnhof mit Wartezeit', () => {
    const ring = train('Ringbahn', ['Ring Süd'], 0, 'Ring Süd'), r3 = train('R3 → Strand', ['Hauptbahnhof', 'Ring Süd (R3)'], 130);
    expect(connectionText(ring, 'Ring Süd', [ring, r3])).toBe(' · ANSCHLUSS: R3 → Strand in 2 min');
  });
  it('wartender Zug steht bereit, ferne Linien fehlen', () => {
    const ring = train('Ringbahn', ['Ring Nord'], 0), r5 = train('R5 → Nordberge', ['Ring Nord (R5)'], 5, 'Ring Nord (R5)'), r1 = train('R1 → Flughafen', ['Ring Nord (R1)'], 2000);
    expect(connectionText(ring, 'Ring Nord', [ring, r5, r1])).toBe(' · ANSCHLUSS: R5 → Nordberge steht bereit');
  });
  it('ohne gemeinsamen Halt leer', () => {
    const ring = train('Ringbahn', ['Ring Süd'], 0), r4 = train('R4', ['Ring West (R4)'], 10);
    expect(connectionText(ring, 'Ring Süd', [ring, r4])).toBe('');
  });
});
