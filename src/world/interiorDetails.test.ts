import { describe, expect, it } from 'vitest';
import { ROOM } from './interiorLayout';
import { DETAILED_ROOMS, detailGeometry } from './interiorDetails';

describe('Zusatzausstattung der Diensträume', () => {
  it('bleibt im Raum und lässt den Gang von der Tür zur Theke frei', () => {
    for (const kind of DETAILED_ROOMS) {
      const g = detailGeometry(kind)!;
      g.computeBoundingBox();
      const b = g.boundingBox!;
      expect(Math.max(-b.min.x, b.max.x), kind).toBeLessThanOrEqual(ROOM.hx + 0.01);
      expect(Math.max(-b.min.z, b.max.z), kind).toBeLessThanOrEqual(ROOM.hz + 0.01);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const inAisle = Math.abs(p.getX(i)) < 1.5 && p.getZ(i) > -1.5 && p.getY(i) > 0.2 && p.getY(i) < 3;
        expect(inAisle, kind).toBe(false);
      }
    }
  });

  it('liefert für Räume ohne Zusätze nichts', () => expect(detailGeometry('bank')).toBeNull());
});
