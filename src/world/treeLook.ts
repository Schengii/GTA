/** Wuchs und Farbe eines Baums (rein, nur aus der Lage): Linde, Ahorn, Birke, Säulenhainbuche, in der Stadt selten Zierkirsche; Nadelbäume leicht verschieden. */
export type Species = 'linde' | 'ahorn' | 'birke' | 'hainbuche' | 'kirsche' | 'nadel';
/** Blender-Form (`treeData.ts`): Tanne, runde Krone, Birke, Säule. */
export const TREE_FORMS = ['pine', 'round', 'birch', 'column'] as const;
export type TreeForm = (typeof TREE_FORMS)[number];
export interface TreeLook { species: Species; form: TreeForm; /** Faktoren auf Breite und Höhe. */ w: number; h: number; /** Faktor auf die Grundfarbe der Krone (linear). */ crown: [number, number, number] }

const LEAVES: { upTo: number; species: Species; form: TreeForm; w: number; h: number; crown: [number, number, number] }[] = [
  { upTo: 0.36, species: 'linde', form: 'round', w: 1, h: 1, crown: [1, 0.98, 0.9] },
  { upTo: 0.62, species: 'ahorn', form: 'round', w: 1.1, h: 0.94, crown: [0.78, 0.74, 0.8] },
  { upTo: 0.8, species: 'birke', form: 'birch', w: 1, h: 1.1, crown: [1.3, 1.24, 1.05] },
  { upTo: 0.93, species: 'hainbuche', form: 'column', w: 0.95, h: 1.08, crown: [0.95, 0.84, 0.7] },
  { upTo: 1.01, species: 'kirsche', form: 'round', w: 0.86, h: 0.84, crown: [4.7, 1.28, 6.9] },
];

/** `h` in 0..1 (Hash der Lage), `city`: nur dort Zierkirschen. */
export function treeLook(kind: 0 | 1, h: number, city: boolean, cherry = false): TreeLook {
  const v = (h * 37.7) % 1; // Streuung innerhalb der Art
  if (kind === 0) return { species: 'nadel', form: 'pine', w: 0.88 + 0.24 * v, h: 0.94 + 0.18 * h, crown: [0.8 + 0.3 * h, 0.88 + 0.22 * h, 0.8 + 0.2 * (1 - h)] };
  let s = cherry ? LEAVES[4] : LEAVES.find((l) => h < l.upTo) ?? LEAVES[0];
  if (s.species === 'kirsche' && !city && !cherry) s = LEAVES[1];
  const tone = 0.86 + 0.28 * v;
  return { species: s.species, form: s.form, w: s.w, h: s.h, crown: [s.crown[0] * tone, s.crown[1] * tone, s.crown[2] * tone] };
}
