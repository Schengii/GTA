import type { ChunkData } from './city';
import { CHUNK_SIZE } from './dims';
import { siteById, SITE_BOARDS, SITE_PADS } from './sites';
import { WARM, kit, type Kit } from './siteKit';
import { siteY } from './terrain';

/** Kieswerk am Ende der Güterbahn (rein): Verladesilo über dem Gleis, Förderbänder, Brecher, Halden, Radlader und Waage. Lage: `sites.ts`. */
export const SILO = { x0: 1628, x1: 1644, z: 822 } as const;
const STEEL = 0x8d949a, YELLOW = 0xd9a52a, GRAVEL = [0xa39c8e, 0xb9ab8c, 0x8f8a80, 0xc4b48f];

/** Radlader, Schaufel nach −z. */
function loader(k: Kit, x: number, z: number) {
  const { P, C } = k;
  for (const s of [-1, 1]) for (const d of [-1.5, 1.6]) { P(x + s * 1.05, 0, z + d, 0.55, 1.5, 1.5, 0x1c1c1e, 'round'); P(x + s * 1.14, 0.42, z + d, 0.5, 0.66, 0.66, YELLOW, 'round'); }
  P(x, 0.8, z + 1.6, 1.7, 1.2, 2.5, YELLOW, 'round'); P(x, 0.8, z - 1.2, 1.3, 0.8, 2, YELLOW); P(x, 1.7, z + 0.2, 1.5, 1.5, 1.5, 0x9fc0d0, 'glass'); P(x, 3.2, z + 0.2, 1.7, 0.12, 1.7, YELLOW);
  for (const s of [-0.65, 0.65]) { P(x + s, 1.7, z - 0.5, 0.08, 1.5, 0.08, 0x2e3338); P(x + s, 0.9, z - 2.7, 0.2, 0.3, 2.2, 0x3a3f46); }
  P(x, 0.35, z - 4, 2.7, 0.95, 1.1, 0x4a4f55, 'round'); C(x, z + 1, 1.6, 3); C(x, z - 1.4, 1.4, 2.2); C(x, z - 3.6, 1.1, 1.2);
}
/** Förderband von (x0, z0, y0) nach (x1, z1, y1), in Stufen aus kurzen Kästen, mit Stützen. */
function belt(k: Kit, x0: number, z0: number, y0: number, x1: number, z1: number, y1: number, load: number) {
  const { P, C } = k, ax = Math.abs(x1 - x0) > Math.abs(z1 - z0), n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(z1 - z0)) / 0.9);
  for (let i = 0; i < n; i++) {
    const f = (i + 0.5) / n, x = x0 + (x1 - x0) * f, z = z0 + (z1 - z0) * f, y = y0 + (y1 - y0) * f, l = 1.05;
    P(x, y, z, ax ? l : 1.3, 0.3, ax ? 1.3 : l, STEEL); P(x, y + 0.3, z, ax ? l : 0.95, 0.12, ax ? 0.95 : l, load); for (const s of [-1, 1]) P(x + (ax ? 0 : s * 0.62), y + 0.25, z + (ax ? s * 0.62 : 0), ax ? l : 0.08, 0.3, ax ? 0.08 : l, YELLOW);
    if (i % 7 === 3 && y > 1.6) { for (const s of [-0.5, 0.5]) P(x + (ax ? 0 : s), 0, z + (ax ? s : 0), 0.16, y, 0.16, STEEL); C(x, z, 0.6, y); }
  }
}

export function addQuarry(data: ChunkData, cx: number, cz: number) {
  const s = siteById('kies');
  if (Math.floor(s.x0 / CHUNK_SIZE) !== cx || Math.floor(s.z0 / CHUNK_SIZE) !== cz) return;
  const k = kit(data, siteY('kies'), SITE_BOARDS.kies), { P, C, S, G, L, fence, lamp, door, board } = k;
  for (const p of SITE_PADS) if (p.id === 'kies') P((p.x0 + p.x1) / 2, 0, (p.z0 + p.z1) / 2, p.x1 - p.x0, 0.05, p.z1 - p.z0, 0x9a9282);
  // Verladesilo: vier Stützen, zwei Trichter über dem Gleis
  const mx = (SILO.x0 + SILO.x1) / 2, W = SILO.x1 - SILO.x0;
  for (const x of [SILO.x0 + 0.4, mx, SILO.x1 - 0.4]) for (const dz of [-3.6, 3.6]) { P(x, 0, SILO.z + dz, 0.5, 6.4, 0.5, STEEL); C(x, SILO.z + dz, 0.4, 6.4); }
  P(mx, 6.4, SILO.z, W, 5.4, 8, 0xa9b0b5); for (let x = SILO.x0 + 1; x < SILO.x1; x += 2) for (const dz of [-4.03, 4.03]) P(x, 6.4, SILO.z + dz, 0.14, 5.4, 0.1, 0x7d858b);
  for (const x of [mx - 3.8, mx + 3.8]) { P(x, 5.6, SILO.z, 3, 0.85, 3, 0x7d858b); P(x, 5, SILO.z, 1.5, 0.65, 1.5, 0x5c646a); }
  P(mx, 11.8, SILO.z, W + 0.8, 0.25, 8.8, 0x5c646a); for (const dz of [-4.2, 4.2]) P(mx, 12.6, SILO.z + dz, W, 0.08, 0.08, YELLOW);
  L(mx, 9.4, SILO.z - 4.16, Math.PI, 11, 1.7, 'KIESWERK OST'); L(mx, 9.4, SILO.z + 4.16, 0, 11, 1.7, 'KIESWERK OST');
  for (const x of [SILO.x0 + 1, SILO.x1 - 1]) G(x, 6.1, SILO.z + 4.1, 0.6, 0.25, 0.2, WARM);
  // Brecher mit Aufgabetrichter und Bändern
  S(1650, 862, 7, 6, 7); P(1650, 0, 862, 6.4, 1.2, 5.4, 0x7d7a72); P(1650, 1.2, 862, 5.6, 4, 4.8, YELLOW); P(1650, 5.2, 862, 7, 1.8, 6, STEEL); P(1650, 6.7, 862, 6, 0.4, 5, GRAVEL[0]); P(1653.02, 2.2, 862, 0.3, 1.6, 2.4, 0x2e3338);
  belt(k, 1650, 858.4, 1.4, 1650, 827, 12.2, GRAVEL[1]); P(1647, 12, 826.4, 7, 0.5, 1.4, STEEL); // hinauf und quer auf das Silo
  belt(k, 1646, 862, 2, 1624, 862, 7.4, GRAVEL[0]); belt(k, 1654, 864, 2, 1678, 864, 7, GRAVEL[2]);
  // Halden
  for (const [x, z, w, h, c] of [[1621, 863, 21, 7.4, 0], [1682, 866, 20, 7, 2], [1602, 878, 17, 5, 1], [1642, 881, 16, 4.4, 3], [1702, 879, 15, 4.6, 1], [1598, 851, 14, 4, 3]] as const) { P(x, -0.1, z, w, h, w * 0.94, GRAVEL[c], 'dune'); C(x, z, w * 0.3, h * 0.7); C(x, z, w * 0.4, h * 0.3); }
  loader(k, 1664, 853); loader(k, 1612, 850);
  // Waage und Büro an der Zufahrt
  P(1700, 0.02, 842, 16, 0.12, 3.6, 0x5c646a); for (const dz of [-1.7, 1.7]) P(1700, 0.14, 842 + dz, 16, 0.1, 0.16, YELLOW);
  S(1700, 850.5, 9, 4.4, 3); P(1700, 0.15, 850.5, 9, 2.75, 4.4, 0xe6e2d6); P(1700, 0, 850.5, 8.6, 0.2, 4, 0x55595e); P(1700, 2.9, 850.5, 9.5, 0.16, 4.9, 0x3a5a7a);
  const b = { x: 1700, z: 850.5, w: 9, d: 4.4 }; k.windowAt(b, 'n', -2.8, 1.05, 1.7, 1.1); k.windowAt(b, 'n', 2.8, 1.05, 1.7, 1.1); k.W(b, 'n', 0, 0.2, 1, 2.1, 0.1, 0x3a5a7a); L(1700, 2.62, 848.2, Math.PI, 4, 0.4, 'WAAGE · BÜRO'); door(1700, 847.2, 'n', 'office');
  // Zaun um den Betriebshof, Gleisseite offen
  fence(1585, 890, 1721, 890, STEEL); fence(1585, 834, 1585, 890, STEEL); fence(1721.6, 836, 1721.6, 890, STEEL);
  lamp(1694, 836, 6); lamp(1656, 844, 6); lamp(1618, 838, 6); lamp(1592, 866, 6);
  for (const n of [0, 1]) data.parking.push({ x: 1689 - n * 3.4, z: 850.5, heading: Math.PI, id: `kies-${n}`, seed: 9541 + n * 9, y: k.Y });
  board();
}
