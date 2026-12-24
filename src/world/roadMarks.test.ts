import { describe, expect, it } from 'vitest';
import { roadMarks, ARROW_AT, leadsIntoCity } from './roadMarks';
import { CELL, CHUNK_CELLS } from './dims';
import { isCityChunk } from './terrain';
import type { ChunkData } from './city';

const RC = 55;
const empty = () => ({ labels: [], props: [] }) as unknown as ChunkData;

/** Alle Pfeile der Chunks um den Stadtrand: (Kreuzung, Fahrtrichtung, Buchstaben). */
function arrowsAtEdge() {
  const out: { i: number; j: number; dx: number; dz: number; text: string }[] = [];
  for (let cx = -12; cx <= 12; cx++) for (let cz = -12; cz <= 12; cz++) {
    if (!isCityChunk(cx, cz)) continue;
    let near = false;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (!isCityChunk(cx + a, cz + b)) near = true;
    if (!near) continue;
    const d = empty(); roadMarks(d, cx, cz);
    for (const l of d.labels) {
      if (!l.text.startsWith('arrow:')) continue;
      const dx = -Math.round(Math.sin(l.ry)), dz = -Math.round(Math.cos(l.ry)); // Bodenschrift weist dem Fahrer entgegen
      const i = Math.round((l.x + dx * ARROW_AT - RC) / CELL), j = Math.round((l.z + dz * ARROW_AT - RC) / CELL);
      out.push({ i, j, dx, dz, text: l.text.slice(6) });
    }
  }
  return out;
}

describe('Fahrbahnpfeile am Stadtrand', () => {
  it('es gibt dort Pfeile, aber keiner zeigt in eine Straße, die im Gelände endet', () => {
    const arrows = arrowsAtEdge();
    expect(arrows.length).toBeGreaterThan(50);
    let bad = 0;
    for (const a of arrows) {
      const dirs: Record<string, [number, number]> = { l: [a.dz, -a.dx], s: [a.dx, a.dz], r: [-a.dz, a.dx] };
      for (const k of a.text) if (!leadsIntoCity(a.i, a.j, ...dirs[k])) bad++;
    }
    expect(bad).toBe(0);
  });
  it('Chunk-Rand: leadsIntoCity prüft den Chunk der Nachbarkreuzung', () => {
    // Mitte der Stadt: alle vier Richtungen führen in die Stadt
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) expect(leadsIntoCity(0, 0, dx, dz)).toBe(true);
    // weit draußen: keine
    const far = 20 * CHUNK_CELLS;
    expect(leadsIntoCity(far, far, 1, 0)).toBe(false);
  });
});
