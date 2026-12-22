import type { ChunkData } from './city';

/** Toleranz (m), ab der zwei Oberseiten als gleich hoch gelten. */
const SAME = 0.004;
/** So weit (m) sinkt ein Gesims unter die Dachfläche: reicht bei 24-Bit-Tiefe bis rund 300 m Abstand. */
export const SEAM_DROP = 0.05;
/** So weit (m) hebt sich ein flaches Bodenstück über ein größeres darunter (Markierungen darüber liegen mindestens 2 cm höher). */
export const SEAM_LIFT = 0.012;
/** Flache Bodenstücke: höchstens so hoch (m). */
const FLAT = 0.12;

interface Top { x: number; z: number; w: number; d: number; top: number }

const overlaps = (a: Top, b: Top) =>
  Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2) > 0.05 &&
  Math.min(a.z + a.d / 2, b.z + b.d / 2) - Math.max(a.z - a.d / 2, b.z - b.d / 2) > 0.05;
const coplanar = (a: Top, b: Top) => Math.abs(a.top - b.top) < SAME && overlaps(a, b);

/**
 * Trennt deckungsgleiche Oberseiten, die sonst flimmern (Z-Fighting): Gesimse und Dachplatten, deren Oberkante auf der
 * Dachfläche eines Gebäudes oder eines anderen Gesimses liegt, sinken um `SEAM_DROP` (das breitere weicht, die Dachfläche
 * bleibt sichtbar); flache Bodenstücke, die gleich hoch auf einem größeren liegen, heben sich um `SEAM_LIFT`.
 * Ersetzt geänderte Einträge durch Kopien, weil manche Anlagen (Militärbasis) ihre Listen zwischen Chunks teilen.
 */
export function separateTops(data: ChunkData, sidewalkH: number) {
  const roofs: Top[] = [];
  for (const b of data.buildings) roofs.push({ x: b.x, z: b.z, w: b.w, d: b.d, top: (b.y ?? sidewalkH) + b.h });
  for (const t of data.towers) roofs.push({ x: t.x, z: t.z, w: t.w, d: t.d, top: t.y + t.h });

  const trims = data.trims;
  const tops = trims.map((t): Top => ({ x: t.x, z: t.z, w: t.w, d: t.d, top: t.y + t.h }));
  const drop = new Set<number>();
  for (let i = 0; i < trims.length; i++) {
    const a = tops[i];
    if (roofs.some((r) => coplanar(a, r))) { drop.add(i); continue; }
    for (let j = i + 1; j < trims.length; j++) {
      const b = tops[j];
      if (!coplanar(a, b) || trims[i].color === trims[j].color) continue;
      drop.add(a.w * a.d >= b.w * b.d ? i : j);
    }
  }
  for (const i of drop) {
    const t = trims[i];
    trims[i] = t.h > SEAM_DROP * 2 ? { ...t, h: t.h - SEAM_DROP } : { ...t, y: t.y - SEAM_DROP };
  }

  const props = data.props, flat: number[] = [];
  props.forEach((p, i) => { if (!p.shape && p.h <= FLAT) flat.push(i); });
  // mehrere Durchgänge: zwei gehobene Stücke können danach wieder gleich hoch liegen (Flicken auf Flicken)
  for (let pass = 0; pass < 4; pass++) {
    const lift = new Set<number>();
    // nach der linken Kante sortiert: nur Nachbarn vergleichen, die sich in x überdecken (jedes Paar kostete bis 50 ms je Chunk)
    const list = flat.map((i) => { const p = props[i]; return { i, color: p.color, x: p.x, z: p.z, w: p.w, d: p.d, top: p.y + p.h, x0: p.x - p.w / 2 }; }).sort((a, b) => a.x0 - b.x0);
    for (let a = 0; a < list.length; a++) {
      const p = list[a], end = p.x + p.w / 2;
      for (let b = a + 1; b < list.length && list[b].x0 < end; b++) {
        const q = list[b];
        if (p.color === q.color || !coplanar(p, q)) continue;
        const pa = p.w * p.d, qa = q.w * q.d;
        lift.add(pa === qa ? Math.min(p.i, q.i) : pa < qa ? p.i : q.i);
      }
    }
    if (!lift.size) break;
    for (const i of lift) props[i] = { ...props[i], h: props[i].h + SEAM_LIFT };
  }
}
