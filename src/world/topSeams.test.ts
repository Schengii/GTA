import { describe, expect, it } from 'vitest';
import { SIDEWALK_H, generateChunk, type ChunkData } from './city';
import { CHUNK_SIZE } from './dims';
import { AIRPORT_CENTER } from './airport';
import { BASE_CORE } from './siteLayout';
import { SEAM_DROP, separateTops } from './topSeams';

interface Top { x: number; z: number; w: number; d: number; top: number; color: number; kind: 'roof' | 'trim' | 'flat' }

/** Paare sich überdeckender Oberseiten gleicher Höhe, die flimmern würden. */
function seams(d: ChunkData) {
  const all: Top[] = [];
  for (const b of d.buildings) all.push({ ...b, top: (b.y ?? SIDEWALK_H) + b.h, kind: 'roof' });
  for (const t of d.towers) all.push({ ...t, top: t.y + t.h, kind: 'roof' });
  for (const t of d.trims) all.push({ ...t, top: t.y + t.h, kind: 'trim' });
  for (const p of d.props) if (!p.shape && p.h <= 0.12) all.push({ ...p, top: p.y + p.h, kind: 'flat' });
  const out: string[] = [];
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const a = all[i], b = all[j];
    if (Math.abs(a.top - b.top) > 0.004) continue;
    if (a.kind === 'roof' && b.kind === 'roof') continue;
    if (a.color === b.color && a.kind !== 'roof' && b.kind !== 'roof') continue;
    if ((a.kind === 'flat') !== (b.kind === 'flat')) continue;
    const ox = Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2);
    const oz = Math.min(a.z + a.d / 2, b.z + b.d / 2) - Math.max(a.z - a.d / 2, b.z - b.d / 2);
    if (ox > 0.05 && oz > 0.05) out.push(`${d.cx},${d.cz} ${a.kind}/${b.kind} bei ${a.x.toFixed(0)},${a.z.toFixed(0)} Höhe ${a.top.toFixed(2)}`);
  }
  return out;
}

const chunkOf = (x: number, z: number): [number, number] => [Math.floor(x / CHUNK_SIZE), Math.floor(z / CHUNK_SIZE)];

describe('deckungsgleiche Oberseiten', () => {
  it('Gesims bündig mit dem Dach sinkt, die Dachfläche bleibt oben', () => {
    const d = generateChunk(0, 0);
    d.buildings = [{ x: 0, z: 0, w: 10, d: 8, h: 12, color: 0x8899aa }];
    d.towers = [];
    d.trims = [{ x: 0, z: 0, w: 10.5, d: 8.5, y: SIDEWALK_H + 11.5, h: 0.5, color: 0x556677 }, { x: 0, z: 0, w: 10.3, d: 8.3, y: SIDEWALK_H, h: 0.7, color: 0x556677 }];
    d.props = [];
    const shared = d.trims[0];
    separateTops(d, SIDEWALK_H);
    expect(d.trims[0].y + d.trims[0].h).toBeCloseTo(SIDEWALK_H + 12 - SEAM_DROP, 6);
    expect(d.trims[1].h).toBe(0.7); // Sockel bleibt
    expect(shared.h).toBe(0.5); // Kopie statt Änderung am geteilten Objekt
  });

  it('Stadt, Flughafen und Militärbasis haben keine flimmernden Dächer oder Bodenstücke', () => {
    const spots: [number, number][] = [];
    for (let cx = -4; cx <= 4; cx++) for (let cz = -4; cz <= 4; cz++) spots.push([cx, cz]);
    spots.push(chunkOf(AIRPORT_CENTER.x, AIRPORT_CENTER.z), chunkOf(2130, -585), chunkOf(BASE_CORE.x1 - 40, BASE_CORE.z1 - 48));
    const found = spots.flatMap(([cx, cz]) => seams(generateChunk(cx, cz)));
    expect(found.slice(0, 8)).toEqual([]);
  });

  it('erneutes Erzeugen liefert dieselben Höhen (geteilte Anlagenlisten bleiben unverändert)', () => {
    for (const [cx, cz] of [chunkOf(2130, -585), chunkOf(BASE_CORE.x1 - 40, BASE_CORE.z1 - 48)]) {
      const a = generateChunk(cx, cz), b = generateChunk(cx, cz);
      expect(b.trims.map((t) => t.h)).toEqual(a.trims.map((t) => t.h));
      expect(b.props.map((p) => p.h)).toEqual(a.props.map((p) => p.h));
    }
  });
});
