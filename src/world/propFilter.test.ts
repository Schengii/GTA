import { describe, expect, it } from 'vitest';
import { filterProps } from './propFilter';
import { generateChunk, type Collider, type Prop } from './city';

const prop = (x: number): Prop => ({ x, y: 0, z: 0, w: 1, h: 1, d: 1, color: 0 });

describe('Props entfernen mit Umrechnung der Möbel-Verweise', () => {
  it('verschiebt Bereiche hinter entfernten Props und lässt davor liegende gleich', () => {
    const data = { props: [0, 1, 2, 3, 4, 5].map(prop), colliders: [{ x: 0, z: 0, r: 1, h: 1, br: [0, 1] }, { x: 4, z: 0, r: 1, h: 1, br: [4, 6] }] as Collider[] };
    filterProps(data, (p) => p.x !== 2 && p.x !== 3);
    expect(data.props.map((p) => p.x)).toEqual([0, 1, 4, 5]);
    expect(data.colliders[0].br).toEqual([0, 1]);
    expect(data.colliders[1].br).toEqual([2, 4]);
  });

  it('ganz entfernter Bereich: kein Verweis mehr', () => {
    const data = { props: [0, 1, 2].map(prop), colliders: [{ x: 1, z: 0, r: 1, h: 1, br: [1, 2] }] as Collider[] };
    filterProps(data, (p) => p.x !== 1);
    expect(data.colliders[0].br).toBeUndefined();
  });

  it('in der Stadt zeigt jeder Verweis auf Props am Ort seines Möbels (auch nach Bahn, Fluss, Brücken, Straßenbahn)', () => {
    for (let cx = -2; cx <= 2; cx++) for (let cz = -2; cz <= 2; cz++) {
      const d = generateChunk(cx, cz);
      for (const c of d.colliders) {
        if (!c.br) continue;
        expect(c.br[1]).toBeLessThanOrEqual(d.props.length);
        // mindestens ein Prop des Bereichs deckt den Ort ab (Zaunseiten teilen sich einen Bereich mit langen Latten)
        const covers = d.props.slice(c.br[0], c.br[1]).some((p) => Math.abs(p.x - c.x) < p.w / 2 + 1.5 && Math.abs(p.z - c.z) < p.d / 2 + 1.5);
        expect(covers, `Chunk ${cx},${cz} bei ${c.x},${c.z}`).toBe(true);
      }
    }
  });
});
