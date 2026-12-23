import type { ChunkData, Prop } from './city';

/**
 * Entfernt Props eines Chunks und rechnet die Verweise zerbrechlicher Möbel (`Collider.br`, Bereich in `props`) auf die neuen
 * Indizes um. Ein direktes `data.props = data.props.filter(...)` würde die Bereiche verschieben: ein Aufprall schleuderte dann
 * fremde Props weg. Bleibt von einem Bereich nichts übrig, verliert der Collider seinen Verweis.
 */
export function filterProps(data: Pick<ChunkData, 'props' | 'colliders' | 'furniture'>, keep: (p: Prop, index: number) => boolean) {
  const n = data.props.length, before = new Int32Array(n + 1), out: Prop[] = [];
  for (let i = 0; i < n; i++) { before[i] = out.length; if (keep(data.props[i], i)) out.push(data.props[i]); }
  before[n] = out.length;
  if (out.length === n) return;
  data.props = out;
  // feines Modell nur, solange alle seine Teile stehen: sonst zeigen auch nah die übrigen Teile
  if (data.furniture) data.furniture = data.furniture.filter((f) => {
    const a = before[f.br[0]], b = before[f.br[1]], whole = b - a === f.br[1] - f.br[0];
    f.br = [a, b];
    return whole;
  });
  for (const c of data.colliders) {
    if (!c.br) continue;
    const a = before[Math.min(c.br[0], n)], b = before[Math.min(c.br[1], n)];
    if (b > a) c.br = [a, b]; else delete c.br;
  }
}
