/** Rechnet die Fernfassung der Hauptstadt außerhalb des Hauptprogramms (`fern.ts`): Blöcke aus `public/bonn/fern/` und das grobe Gelände bis zum Horizont. */
import { fetchBin } from '../binFile';
import { generateChunk } from '../world/city';
import { forgetHeights, terrainColor, terrainHeightExact } from '../world/terrain';
import '../world/wild'; // trägt die Wildnis ein
import { buildFern, buildHorizont, fernTransfers, type Wild } from './buildFern';
import { readFern } from './fernFormat';
import { BONN, Land, bonnLandTeil, isBonnChunk, setBonnBase } from './region';

const wild: Wild = { hoehe: terrainHeightExact, farbe: terrainColor, baeume: (cx, cz) => generateChunk(cx, cz).trees };
/** Am Horizont stehen keine Bäume und Häuser mehr: Waldboden bekommt die Farbe der Kronen, Ortschaften einen Teil Dachfarbe. */
const weit: Wild = { ...wild, farbe: (x, z, h, s) => { const w = bonnLandTeil(x, z, Land.wald) * 0.92, o = bonnLandTeil(x, z, Land.ort) * 0.45; return terrainColor(x, z, h, s).map((c, i) => (c * (1 - w) + [0.06, 0.105, 0.028][i] * w) * (1 - o) + [0.17, 0.14, 0.12][i] * o); } };
/** `basis`: Höhenraster, einmal zu Beginn; `block`: Datei (null = nur Umland) und Lage; `horizont`: Lage und Größe in Kacheln, Farbdatei. */
export type FernAuftrag = ['basis', Uint8Array] | ['block', string | null, number, number] | ['horizont', number, number, number, number, string];
const port = self as unknown as { onmessage: ((e: MessageEvent<FernAuftrag>) => void) | null; postMessage(d: unknown, t?: Transferable[]): void };
port.onmessage = async ({ data: a }) => {
  if (a[0] === 'basis') { setBonnBase(a[1]); forgetHeights(); return; }
  try {
    if (a[0] === 'horizont') { const f = new Uint8Array(await fetchBin(a[5])), g = buildHorizont(a[1], a[2], a[3], a[4], weit, (x, z) => { const k = isBonnChunk(x >> 1, z >> 1) ? (((z >> 1) - BONN.cz0) * (BONN.cx1 - BONN.cx0 + 1) + (x >> 1) - BONN.cx0) * 12 + ((z & 1) * 2 + (x & 1)) * 3 : -1; return k < 0 ? null : [f[k], f[k + 1], f[k + 2]]; }); port.postMessage(['horizont', g], fernTransfers(g)); return; }
    const d = buildFern(a[1] ? readFern(new Uint8Array(await fetchBin(a[1]))) : null, a[2], a[3], wild); port.postMessage(['block', d], fernTransfers(d.netz, d.wald, d.lampen));
  } catch (e) { port.postMessage(['fehler', a[0] === 'block' ? [a[2], a[3]] : null, String(e)]); }
};
