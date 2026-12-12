/**
 * Dachabschlüsse der Hochhäuser, damit die Skyline nicht nur aus Flachdächern besteht. Rein und ohne Zufallsstrom: die Form
 * folgt aus einem Positions-Hash. Verwendet nur Türme, Dachkästen, Satteldächer, die auch in der Ferne
 * gezeichnet werden (Gesimse wären nur in der Nähe zu sehen).
 */
import type { ChunkData } from './city';

/** Ab dieser Dachhöhe bekommt ein Gebäude einen Abschluss. */
export const CROWN_MIN_Y = 34;
export const CROWN_KINDS = 6;
const COPPER = 0x5f9080, BRICK_ROOF = 0x8a4a3a, FIN = 0xc8ccd2;

export interface Roof { x: number; z: number; w: number; d: number; y: number; color: number }

/**
 * Setzt den Abschluss `hash % CROWN_KINDS` auf das Dach. 0 lässt das Dach wie es ist (Flachdach), alle anderen ersetzen Dachkasten und Antenne (`roofsBefore`, `antennasBefore`).
 */
export function addCrown(data: ChunkData, r: Roof, hash: number, roofsBefore: number, antennasBefore: number) {
  if (r.y <= CROWN_MIN_Y) return;
  const kind = hash % CROWN_KINDS, { x, z, w, d, y, color } = r;
  if (kind === 0) return;
  data.roofs.length = roofsBefore;
  data.antennas.length = antennasBefore;
  if (kind === 1) { // Spitze: zwei Rücksprünge und langer Mast
    data.towers.push({ x, z, w: w * 0.66, d: d * 0.66, h: 4.5, y, color }, { x, z, w: w * 0.36, d: d * 0.36, h: 4.5, y: y + 4.5, color });
    data.antennas.push({ x, z, y: y + 9, h: 9 });
  } else if (kind === 2) { // Satteldach aus Kupfer oder Ziegel
    data.gables.push({ x, z, w: w + 0.4, d: d + 0.4, y, h: Math.min(w, d) * 0.4, rot: w >= d ? 0 : 1, color: hash & 8 ? COPPER : BRICK_ROOF });
  } else if (kind === 3) { // Schwebendes Dach auf vier Stützen
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) data.roofs.push({ x: x + sx * (w / 2 - 0.5), z: z + sz * (d / 2 - 0.5), w: 0.7, d: 0.7, y, h: 4 });
    data.towers.push({ x, z, w: w + 0.8, d: d + 0.8, h: 0.8, y: y + 4, color: FIN });
  } else if (kind === 4) { // zwei ungleich hohe Aufbauten nebeneinander
    const alongX = w >= d, off = (alongX ? w : d) * 0.25;
    for (const [s, h] of [[-1, 4], [1, 8]] as const) {
      data.towers.push({ x: x + (alongX ? s * off : 0), z: z + (alongX ? 0 : s * off), w: alongX ? w * 0.4 : w * 0.8, d: alongX ? d * 0.8 : d * 0.4, h, y, color });
    }
  } else { // Wasserturm auf Stelzen
    const t = Math.min(w, d) * 0.45;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) data.roofs.push({ x: x + sx * t * 0.4, z: z + sz * t * 0.4, w: 0.3, d: 0.3, y, h: 1.6 });
    data.roofs.push({ x, z, w: t, d: t, y: y + 1.6, h: 2.8 });
    data.gables.push({ x, z, w: t + 0.3, d: t + 0.3, y: y + 4.4, h: t * 0.3, rot: 0, color: BRICK_ROOF });
  }
}
