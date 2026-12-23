import { STATIONS } from '../world/rail';
import { describe, expect, it } from 'vitest';
import type * as THREE from 'three';
import { buildRoadblockDecor, roadblockDecorSpecs } from './roadblockDecor';
import { gearGeometry } from '../traffic/gearModels';
import { generateChunk } from '../world/city';
import { isCityChunk } from '../world/terrain';

describe('Straßensperre: Aufbau', () => {
  const spot = { x: 100, z: 200, road: 'z' as const, dx: 0, dz: 1 };
  it('liegt vor den Wagen (aus Sicht des Spielers) und deckt die Straße ab', () => {
    const { boxes, labels } = roadblockDecorSpecs(spot);
    expect(boxes.length).toBeGreaterThan(60);
    expect(boxes.every((b) => b.z < spot.z + 0.01)).toBe(true); // Spieler kommt aus -z
    const gitter = boxes.filter((b) => Math.abs(b.z - (spot.z - 2.7)) < 0.01 && b.h < 0.3);
    const xs = gitter.map((b) => b.x);
    expect(Math.min(...xs)).toBeLessThan(spot.x - 6);
    expect(Math.max(...xs)).toBeGreaterThan(spot.x + 6);
    expect(labels.filter((l) => l.style === 'police').length).toBe(2);
    expect(labels.some((l) => l.style === 'warn')).toBe(true);
  });
  it('stellt Fußplatten, Leuchten, Fackeln, Nagelsperre und Sandsäcke als Modelle auf', () => {
    const meshes = (o: { strip?: boolean; military?: boolean }) => buildRoadblockDecor({ ...spot, ...o } as never).children as THREE.InstancedMesh[];
    const count = (list: THREE.InstancedMesh[], name: string, tint?: number) => list.find((m) => m.geometry === gearGeometry(name, tint))?.count ?? 0;
    const police = meshes({ strip: true }), army = meshes({ military: true });
    expect([count(police, 'Fussplatte'), count(police, 'Warnleuchte'), count(police, 'Fackel'), count(police, 'Nagelsperre')]).toEqual([12, 8, 10, 2]);
    expect(count(army, 'Sandsackpaar', 0x8f8258)).toBe(24);
  });
  it('dreht sich mit der Fahrtrichtung (Straße in x)', () => {
    const { boxes } = roadblockDecorSpecs({ x: 0, z: 0, road: 'x', dx: -1, dz: 0 });
    expect(boxes.every((b) => b.x > -0.01)).toBe(true); // Spieler fährt in -x, kommt also aus +x
  });
});

describe('Stadt: Schilder und Geschäfte', () => {
  it('Geschäfte haben ein Symbol-Schild je Art und Dekoration davor', () => {
    let found = 0;
    for (let cx = -3; cx <= 3; cx++) for (let cz = -3; cz <= 3; cz++) {
      if (!isCityChunk(cx, cz)) continue; // Wildnis-Chunks haben eigene, unbeschilderte Läden (Imbiss)
      const d = generateChunk(cx, cz);
      const shopLabels = d.labels.filter((l) => l.style.startsWith('shop') && l.text !== 'PARKHAUS' && !STATIONS.some((s) => s.name.toUpperCase() === l.text));
      expect(shopLabels.length).toBe(d.shops.filter((s) => !['kiosk', 'hotel', 'jewelry', 'house', 'office', 'school', 'kinder', 'church', 'library', 'cafe', 'gym', 'bank', 'home', 'hospital', 'prison', 'police', 'military', 'airport', 'realtor', 'tower', 'hangar', 'barracks', 'armory', 'infirmary', 'fire', 'rescue', 'station', 'fbi'].includes(s.kind)).length);
      found += shopLabels.length;
    }
    expect(found).toBeGreaterThan(5);
  });
  it('es gibt Tempo- und Baustellenschilder', () => {
    const styles = new Set<string>();
    for (let cx = -4; cx <= 4; cx++) for (let cz = -4; cz <= 4; cz++) for (const l of generateChunk(cx, cz).labels) styles.add(l.style);
    for (const s of ['speed', 'work', 'closed']) expect(styles.has(s)).toBe(true);
  });
});
