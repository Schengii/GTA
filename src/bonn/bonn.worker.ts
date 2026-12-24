/** Lädt und baut Bonner Kacheln außerhalb des Hauptprogramms (`bonnScene.ts`): je Kachel 100 bis 250 ms, das wäre im Spiel ein Ruckler. */
import { fetchBin } from '../binFile';
import { buildTile, transfers } from './build';

const port = self as unknown as { onmessage: ((e: MessageEvent<[string, number, number]>) => void) | null; postMessage(d: unknown, t?: Transferable[]): void };
port.onmessage = (e) => {
  const [url, cx, cz] = e.data;
  fetchBin(url).then((b) => { const d = buildTile(new Uint8Array(b), cx, cz); port.postMessage([cx, cz, d], transfers(d)); }).catch((err) => port.postMessage([cx, cz, null, String(err)]));
};
