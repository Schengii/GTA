import { describe, expect, it } from 'vitest';
import { createHuman } from './human';

const inner = (h: ReturnType<typeof createHuman>) => h.group.children[0];

describe('Schwimmhaltung', () => {
  it('liegt beim Schwimmen waagerecht, tritt im Stand aufrecht Wasser und steht danach wieder normal', () => {
    const h = createHuman({ shirt: 0xff0000, pants: 0x0000ff, skin: 0xe0b090 });
    h.swim(true);
    for (let i = 0; i < 60; i++) h.animate(2, 0.05);
    expect(inner(h).rotation.x).toBeGreaterThan(1.2); // fast waagerecht, Gesicht nach unten
    for (let i = 0; i < 80; i++) h.animate(0, 0.05);
    expect(inner(h).rotation.x).toBeLessThan(0.2); // Wassertreten: aufrecht
    expect(inner(h).position.y).toBeLessThan(-0.3); // bis zur Brust im Wasser
    h.swim(false);
    for (let i = 0; i < 80; i++) h.animate(0, 0.05);
    expect(inner(h).rotation.x).toBe(0);
    expect(inner(h).position.y).toBeCloseTo(0, 3);
  });

  it('steht beim Einsteigen sofort auf', () => {
    const h = createHuman({ shirt: 0xff0000, pants: 0x0000ff, skin: 0xe0b090 });
    h.swim(true);
    for (let i = 0; i < 60; i++) h.animate(2, 0.05);
    h.swim(false, true);
    expect(inner(h).rotation.x).toBe(0);
    expect(inner(h).position.z).toBe(0);
  });
});
