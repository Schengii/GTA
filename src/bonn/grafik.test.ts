import { describe, expect, it } from 'vitest';
import { CHUNK_SIZE } from '../world/dims';
import { buildTile } from './build';
import { deckAt } from './buildParts';
import { bonnSurface, setBonnBase, setBonnGround } from './region';
import { bonnDatei } from './testdaten';

setBonnBase(bonnDatei('basis'));
const kachel = (cx: number, cz: number) => { const b = buildTile(bonnDatei(`${cx}_${cz}`), cx, cz); setBonnGround(cx, cz, { h: b.h, raise: b.raise, cuts: b.cuts, deck: (x, z, y) => deckAt(b.decks, x - cx * CHUNK_SIZE, z - cz * CHUNK_SIZE, y) }); return b; };

describe('Bonn: Wasser und Brückenköpfe', () => {
  it('der Rhein liegt nicht ein zweites Mal in der Kachel, sonst flimmert er grün durch die große Wasserfläche', () => {
    const b = kachel(-37, -4), p = b.geos.parts.attrs.position.array; expect(b.wasser.length + p.length).toBeGreaterThan(0);
    const c = b.geos.parts.attrs.color.array, n = b.geos.parts.attrs.color.size; let flach = 0; for (let i = 0; i < p.length / 3; i++) if (Math.abs(p[i * 3 + 1] + 1.5) < 0.005 && c[i * n] === 60 && c[i * n + 1] === 84) flach++; expect(flach, "Ecken in Wasserfarbe auf Meereshöhe").toBe(0);
  });
  it('auf die Brücke der Ferdinand-Mülhens-Straße fährt man ohne Stufe', () => {
    for (let i = -16; i <= -15; i++) for (let j = 24; j <= 25; j++) kachel(i, j); // Keil von [x, y, z] bis zum Anschluss (`KEILE` in scripts/bonn/anschluss.mjs)
    const a = [-3719.7, 6156.4], z = [-3711.6, 6151.6]; let y = bonnSurface(a[0], a[1], 13.4); for (let k = 1; k <= 30; k++) { const h = bonnSurface(a[0] + ((z[0] - a[0]) * k) / 30, a[1] + ((z[1] - a[1]) * k) / 30, y + 0.4); expect(Math.abs(h - y), `bei ${k}`).toBeLessThan(0.13); y = h; }
  });
});
