import { describe, expect, it } from 'vitest';
import { CHUNK_SIZE } from '../world/dims';
import { HN, readTile } from './format';
import { bonnDatei } from './testdaten';

/** Höhen (m) aller Decks über einem Punkt und des Geländes darunter, wie sie in den fertigen Kacheln stehen. */
function schichten(x: number, z: number) {
  const cx = Math.floor(x / CHUNK_SIZE), cz = Math.floor(z / CHUNK_SIZE), t = readTile(bonnDatei(`${cx}_${cz}`)), px = (x - cx * CHUNK_SIZE) * 100, pz = (z - cz * CHUNK_SIZE) * 100, decks: number[] = [];
  for (const d of t.decks) for (let i = 3; i < d.pts.length; i += 3) {
    const [ax, ay, az, bx, by, bz] = [...d.pts.slice(i - 3, i + 3)], dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz || 1, k = ((px - ax) * dx + (pz - az) * dz) / l;
    if (k >= 0 && k <= 1 && Math.hypot(ax + dx * k - px, az + dz * k - pz) <= d.w / 2) decks.push((ay + (by - ay) * k) / 100);
  }
  const u = px / 100 / (CHUNK_SIZE / 64) + 1, v = pz / 100 / (CHUNK_SIZE / 64) + 1, i = Math.floor(u), j = Math.floor(v), h = (a: number, b: number) => t.heights[b * HN + a] / 100;
  const boden = (h(i, j) * (1 - u + i) + h(i + 1, j) * (u - i)) * (1 - v + j) + (h(i, j + 1) * (1 - u + i) + h(i + 1, j + 1) * (u - i)) * (v - j);
  return { decks: decks.sort((a, b) => a - b), boden };
}

describe('Bonn: Höhe der Brücken', () => {
  it('der Fußgängersteg an der Rheinaue führt über die A 562, nicht auf ihre Fahrbahn', () => {
    for (const [x, z] of [[-7470, 2417], [-7456, 2429]]) { const { decks } = schichten(x, z); expect(decks.length).toBeGreaterThan(1); expect(decks.at(-1)! - decks[0], `${x},${z}`).toBeGreaterThan(6); }
  });
  it('unter berichtigten Stegen bleibt genug Luft', () => {
    for (const [name, x, z, luft] of [['Stadtbahn in Dransdorf', -13070, -799, 5], ['Kurfürstenallee', -6355, 5753, 4], ['Konrad-Adenauer-Damm', -14665, 2080, 4.4], ['Elsa-Brändström-Straße', -8237, 603, 4.4]] as const) {
      const { decks, boden } = schichten(x, z); expect(decks.length, name).toBeGreaterThan(0); expect(decks.at(-1)! - boden, name).toBeGreaterThan(luft); expect(decks.at(-1)! - boden, name).toBeLessThan(12);
    }
  });
  it('in Unterführungen liegt die Straße frei, nicht auf dem Damm', () => {
    for (const [name, x, z] of [['Im Meisengrund unter der A 59', -6430, 24]] as const) { const { decks, boden } = schichten(x, z); expect(decks.length, name).toBeGreaterThan(0); expect(decks[0] - boden, name).toBeGreaterThan(4); }
  });
});
