/** Wuchs und Farbe eines Baums (rein, nur aus der Lage): Linde, Ahorn, Birke, Säulenhainbuche, in der Stadt selten Zierkirsche; Nadelbäume leicht verschieden. */
export type Species = 'linde' | 'ahorn' | 'birke' | 'hainbuche' | 'kirsche' | 'nadel' | 'eiche' | 'platane' | 'pappel';
/** Blender-Form (`treeData.ts`): Tanne, runde Krone, Birke, Säule; ab `GROSS` eigene Formen mit Astgabeln und kleinen Blättern (Eiche, Platane, Pappel, Birke, Fichte). Reihenfolge wie `KRONE` in `bonn/fernMat.ts`. */
export const TREE_FORMS = ['pine', 'round', 'birch', 'column', 'oak', 'plane', 'poplar', 'birchbig', 'pinebig'] as const;
/** Maßstab, ab dem ein Baum als großer Baum gilt (1 = 5,6 m hoch). */
export const GROSS = 1.75;
export type TreeForm = (typeof TREE_FORMS)[number];
export interface TreeLook { species: Species; form: TreeForm; /** Faktoren auf Breite und Höhe. */ w: number; h: number; /** Faktor auf die Grundfarbe der Krone (linear). */ crown: [number, number, number] }

const LEAVES: { upTo: number; species: Species; form: TreeForm; w: number; h: number; crown: [number, number, number] }[] = [
  { upTo: 0.36, species: 'linde', form: 'round', w: 1, h: 1, crown: [1, 0.98, 0.9] },
  { upTo: 0.62, species: 'ahorn', form: 'round', w: 1.1, h: 0.94, crown: [0.78, 0.74, 0.8] },
  { upTo: 0.8, species: 'birke', form: 'birch', w: 1, h: 1.1, crown: [1.3, 1.24, 1.05] },
  { upTo: 0.93, species: 'hainbuche', form: 'column', w: 0.95, h: 1.08, crown: [0.95, 0.84, 0.7] },
  { upTo: 1.01, species: 'kirsche', form: 'round', w: 0.86, h: 0.84, crown: [4.7, 1.28, 6.9] },
];

const HOCH: typeof LEAVES = [
  { upTo: 0.27, species: 'linde', form: 'oak', w: 0.94, h: 1.06, crown: [1.04, 1, 0.8] },
  { upTo: 0.48, species: 'eiche', form: 'oak', w: 1.08, h: 0.95, crown: [0.86, 0.8, 0.72] },
  { upTo: 0.6, species: 'ahorn', form: 'oak', w: 1, h: 1, crown: [0.72, 0.78, 0.82] },
  { upTo: 0.76, species: 'platane', form: 'plane', w: 1.05, h: 1.04, crown: [1.22, 1.1, 0.8] },
  { upTo: 0.9, species: 'birke', form: 'birchbig', w: 1, h: 1.02, crown: [1.34, 1.24, 0.95] },
  { upTo: 1.01, species: 'pappel', form: 'poplar', w: 1, h: 1.12, crown: [1.06, 1.08, 0.95] },
];

/** `h` in 0..1 (Hash der Lage), `city`: nur dort Zierkirschen, `s`: Maßstab (große Bäume haben eigene Formen). */
export function treeLook(kind: 0 | 1, h: number, city: boolean, cherry = false, s = 1): TreeLook {
  const v = (h * 37.7) % 1; // Streuung innerhalb der Art
  if (kind === 0) return { species: 'nadel', form: s >= GROSS ? 'pinebig' : 'pine', w: 0.88 + 0.24 * v, h: 0.94 + 0.18 * h, crown: [0.8 + 0.3 * h, 0.88 + 0.22 * h, 0.8 + 0.2 * (1 - h)] };
  const gross = s >= GROSS && !cherry;
  let l = cherry ? LEAVES[4] : (gross ? HOCH : LEAVES).find((e) => h < e.upTo) ?? LEAVES[0];
  if (l.species === 'kirsche' && !city && !cherry) l = LEAVES[1];
  const tone = 0.86 + 0.28 * v;
  const warm = gross ? 0.9 + 0.22 * ((h * 91.3) % 1) : 1; // große Bäume schwanken auch zwischen gelb- und blaugrün
  return { species: l.species, form: l.form, w: l.w, h: l.h, crown: [l.crown[0] * tone * warm, l.crown[1] * tone, l.crown[2] * tone / warm] };
}
