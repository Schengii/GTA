import { describe, expect, it } from 'vitest';
import { rayAabb, type Ray } from '../combat/hitbox';
import { createHuman } from '../npc/human';
import type { Kaempfer } from '../npc/gelaende';
import { createNpcTaktik } from './npcTaktik';
import type { Umwelt } from './klettern';

type Kasten = [number, number, number, number, number, number];
const welt = (k: Kasten[]): Umwelt => ({
  strahl: (r: Ray, max) => k.reduce<number | null>((b, q) => rayAabb(r, ...q, b ?? max) ?? b, null),
  fest: (x, y, z, r) => k.some((q) => x > q[0] - r && x < q[3] + r && y > q[1] - r && y < q[4] + r && z > q[2] - r && z < q[5] + r), boden: () => 10,
});
const mauer = (h: number): Kasten[] => [[-30, 10, 5, 30, 10 + h, 5.3]];
const figur = () => createHuman({ shirt: 0, pants: 0, skin: 0 } as Parameters<typeof createHuman>[0]);

describe('Klettern der Gegner', () => {
  const lauf = (h: number) => {
    const u = welt(mauer(h)), G = createNpcTaktik(u, u, () => 0.5), k: Kaempfer = { x: 0, z: 0 }, f = figur(); let hoch = 0, t = 0;
    for (; t < 15 && k.z < 11; t += 0.05) { const y = k.taktik?.y ?? 10, a = G.klettern(k, f, y, 0, 12, 0.05); if (a === 'klettert') hoch = Math.max(hoch, (k.taktik?.y ?? 10) - 10); else if (a === 'gerade' || k.z > 5.5) k.z += 4.6 * 0.05; else if (t > 3) break; }
    return { k, hoch, t };
  };
  it('laufen auf die Mauer zu, klettern hinüber und landen am Boden', () => {
    const r = lauf(1.8); expect(r.k.z).toBeGreaterThan(10); expect(r.hoch).toBeGreaterThan(1.7); expect(r.k.taktik!.y).toBeNull(); expect(r.t).toBeLessThan(8);
  });
  it('lassen zu hohe Mauern stehen', () => { const r = lauf(4); expect(r.k.z).toBe(0); expect(r.hoch).toBe(0); });
});

describe('Deckung der Gegner', () => {
  it('suchen einen Platz hinter der Mauer, hocken und tauchen zum Schießen auf', () => {
    const u = welt([[-3, 10, 3, 3, 11, 4]]), G = createNpcTaktik(u, u, () => 0.5), k: Kaempfer = { x: 0, z: 0 }, f = figur(); let hock = 0, auf = 0, da = 0;
    for (let i = 0; i < 240; i++) { const p = G.deckung(k, f, 10, 0, 15, 0.05, true); if (!p) continue; if (!p.da) { const d = Math.hypot(p.x - k.x, p.z - k.z), s = Math.min(1, 0.2 / d); k.x += (p.x - k.x) * s; k.z += (p.z - k.z) * s; } else da++; if (k.taktik!.hockt) hock++; if (p.auf) auf++; }
    expect(da).toBeGreaterThan(100); expect(hock).toBeGreaterThan(30); expect(auf).toBeGreaterThan(30); expect(k.z).toBeGreaterThan(1.4); expect(k.z).toBeLessThan(3);
  });
  it('zwei teilen sich keinen Platz; im Freien gibt es keinen', () => {
    const u = welt([[-3, 10, 3, 3, 11, 4]]), G = createNpcTaktik(u, u), a: Kaempfer = { x: -1, z: 1 }, b: Kaempfer = { x: 1, z: 1 }, f = figur(); let p = null as ReturnType<typeof G.deckung>, q = p;
    for (let i = 0; i < 120 && !(p && q); i++) { p = G.deckung(a, f, 10, 0, 15, 0.05, true); q = G.deckung(b, f, 10, 0, 15, 0.05, true); }
    expect(Math.hypot(p!.x - q!.x, p!.z - q!.z)).toBeGreaterThanOrEqual(1.2);
    const leer = createNpcTaktik(welt([]), welt([])), c: Kaempfer = { x: 0, z: 0 }; for (let i = 0; i < 100; i++) expect(leer.deckung(c, f, 10, 0, 15, 0.05, true)).toBeNull();
  });
});
