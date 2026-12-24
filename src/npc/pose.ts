import type { Human } from './human';

/** Armhaltung des linken Arms (der rechte spiegelbildlich): Oberarm vor/zurück, zur Seite, Ellbogen, Drehung um die Oberarmachse. */
export type Arm = readonly [x: number, z: number, elbow: number, y?: number];

/** Mischt eine Armhaltung über die laufende Animation (nach `animate`, das setzt die Arme jedes Bild neu). */
export function pose(h: Human, a: Arm, k: number, side: 'both' | 'L' | 'R' = 'both') {
  for (const s of side === 'both' ? ['L', 'R'] : [side]) {
    const arm = h.group.getObjectByName(`arm${s}`), el = h.group.getObjectByName(`elbow${s}`), m = s === 'L' ? 1 : -1;
    if (!arm || !el) continue;
    arm.rotation.x += (a[0] - arm.rotation.x) * k; arm.rotation.y += ((a[3] ?? 0) * m - arm.rotation.y) * k; arm.rotation.z += (a[1] * m - arm.rotation.z) * k; el.rotation.x += (a[2] - el.rotation.x) * k;
  }
}
