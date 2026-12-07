/** Platz für die Beschriftung eines Kartenziels (rein, ohne DOM). */
export interface LabelBox { x: number; y: number; w: number; h: number }

/**
 * Wählt für einen Text der Breite `w` neben dem Punkt (x, y) die erste Lage, die ganz in der Karte (Kantenlänge `size`)
 * liegt und keine schon gesetzte Beschriftung überdeckt: rechts, links, darunter, darüber. Passt keine überschneidungsfrei,
 * gilt die erste, die in die Karte passt (lieber überlappen als verschwinden). Liefert die linke Kante und die Mitte in y;
 * das Ergebnis wird in `placed` eingetragen.
 */
export function labelSpot(x: number, y: number, w: number, size: number, placed: LabelBox[], h = 14, gap = 12): { x: number; y: number } {
  const cands: LabelBox[] = [
    { x: x + gap, y: y - h / 2, w, h },
    { x: x - gap - w, y: y - h / 2, w, h },
    { x: x - w / 2, y: y + gap - 2, w, h },
    { x: x - w / 2, y: y - gap - h + 2, w, h },
  ];
  const inside = (b: LabelBox) => b.x >= 2 && b.y >= 2 && b.x + b.w <= size - 2 && b.y + b.h <= size - 2;
  const hits = (b: LabelBox) => placed.some((o) => b.x < o.x + o.w && o.x < b.x + b.w && b.y < o.y + o.h && o.y < b.y + b.h);
  const pick = cands.find((b) => inside(b) && !hits(b)) ?? cands.find(inside) ?? cands[0];
  const b = { ...pick, x: Math.max(2, Math.min(size - 2 - pick.w, pick.x)) };
  placed.push(b);
  return { x: b.x, y: b.y + h / 2 };
}
