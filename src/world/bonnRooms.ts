/** Einrichtung der Bonner Läden aufstellen (nachgeladen mit `interior.ts`); Plätze in `bonnShopLayout.ts`, Modelle aus `scripts/blender/bonn_raeume.py`. */
import type * as THREE from 'three';
import type { BonnKind } from '../gameplay/bonnShops';
import { furnish } from './furnishing';
import { EINRICHTUNG } from './bonnShopLayout';
import { glassBox, glowBox, rug } from './interiorKit';
import { CLERK_Z, ROOM } from './interiorLayout';

const { hx, hz } = ROOM, R = Math.PI / 2;
/** Läufer vor dem Tresen: Farbe und Kante; ohne Eintrag blanker Boden. */
const LAEUFER: Partial<Record<BonnKind, readonly [number, number]>> = { clothes: [0x5a2a34, 0xcfa95a], books: [0x3a4a3c, 0xc9ac7a], gifts: [0x6a7f78, 0xe4dccb], optician: [0x35505c, 0xc8d4d6], tavern: [0x4a241c, 0xb08a4a] };

export function addBonnRoom(group: THREE.Group, kind: BonnKind) {
  const f = furnish(), l = LAEUFER[kind];
  for (const [m, x, z, ry, farbe, y] of EINRICHTUNG[kind]) f.put(m, x, z, ry, farbe, undefined, y);
  if (l) group.add(rug(2.4, hz * 2 - 5.4, 0, 1.9, l[0], l[1], true));
  if (kind === 'bakery') group.add(glassBox(4.0, 0.48, 0.02, 0, 1.19, CLERK_Z + 1.5 + 0.44, 0xcfe8f0, 0.2));
  if (kind === 'newsstand' || kind === 'grocery') { // Kühlwand mit Licht und Glastüren
    const z = kind === 'grocery' ? 1.6 : 1.75; group.add(glowBox(0.04, 1.85, 5.6, 0xd8f4ff, -hx + 0.12, 1.2, z), glassBox(0.04, 1.95, 5.7, -hx + 0.88, 1.2, z, 0xcfe8f0, 0.25));
  }
  if (kind === 'optician') f.put('Sehtafel', -4.5, hz - 0.03, Math.PI, undefined, 1, 1.35);
  if (kind === 'doctor') f.put('Sehtafel', hx - 0.02, 4.0, -R, undefined, 0.8, 1.4).put('Vitalmonitor', hx - 0.02, 1.2, -R, undefined, 1, 1.5);
  if (kind === 'bikes') f.put('Werkzeugwand', 5.0, hz - 0.02, Math.PI, undefined, [0.7, 1, 1], 1.95);
  f.into(group);
}
