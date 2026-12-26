/** Lichtkarte einer Kachel (256 × 256, je Feld zwei Bytes): Schein der Laternen auf dem Boden und Schattierung am Fuß der Häuser. */
import { CHUNK_SIZE } from '../world/dims';
import { type BonnTile, ThingKind } from './format';
import { scan } from './buildGround';
import { LEUCHTEN } from './leuchten';

export const LN = 256;

export function buildLight(t: BonnTile): Uint8Array<ArrayBuffer> {
  const S = CHUNK_SIZE / LN, out = new Uint8Array(LN * LN * 2), sum = new Float32Array(LN * LN);
  for (const o of t.things) {
    if (o.kind !== ThingKind.laterne && o.kind !== ThingKind.lichtrand) continue; const a = (o.ry / 256) * Math.PI * 2, form = o.kind === ThingKind.laterne ? LEUCHTEN[o.n] ?? LEUCHTEN[0] : null;
    /** Hohe Leuchten streuen weiter. */ const weit = form ? form.weit : o.n ? o.n / 60 : 1, hell = form?.hell ?? 1;
    for (const [arm] of form?.licht ?? [[0]]) {
    const x = (o.x / 100 + Math.sin(a) * arm) / S - 0.5, z = (o.z / 100 + Math.cos(a) * arm) / S - 0.5, R = 22 * weit;
    for (let j = Math.max(0, Math.ceil(z - R)); j <= Math.min(LN - 1, z + R); j++) for (let i = Math.max(0, Math.ceil(x - R)); i <= Math.min(LN - 1, x + R); i++) { const r2 = (((i - x) ** 2 + (j - z) ** 2) * S * S) / (weit * weit), e = 1 - Math.sqrt(r2) / (22 * S); if (e > 0) sum[j * LN + i] += (Math.exp(-r2 / 16) + 0.32 * Math.exp(-r2 / 70) + 0.1 * Math.exp(-r2 / 260)) * Math.min(1, e * 4) * hell; }
    }
  }
  // Häuser als Fläche, zweimal verwischt: nah an der Wand dunkler
  const mask = new Float32Array(LN * LN); for (const h of t.houses) if (h.eave - h.base > 180) for (const s of h.solids) scan([s.ring.map((v) => v / 100)], S, LN, (i0, i1, j) => mask.fill(1, j * LN + i0, j * LN + i1 + 1));
  const blur = (src: Float32Array) => { const o = new Float32Array(src.length), at = (i: number, j: number) => src[Math.max(0, Math.min(LN - 1, j)) * LN + Math.max(0, Math.min(LN - 1, i))]; for (let j = 0; j < LN; j++) for (let i = 0; i < LN; i++) { let v = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) v += at(i + a, j + b) * (a && b ? 1 : a || b ? 2 : 4); o[j * LN + i] = v / 16; } return o; };
  const soft = blur(blur(mask));
  for (let k = 0; k < sum.length; k++) { out[k * 2] = Math.min(255, Math.round(sum[k] * 127)); out[k * 2 + 1] = Math.round(255 * Math.min(1, soft[k] * 1.2)); }
  return out;
}
