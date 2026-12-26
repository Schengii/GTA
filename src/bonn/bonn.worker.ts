/** Lädt und baut Bonner Kacheln außerhalb des Hauptprogramms (`bonnScene.ts`): je Kachel 100 bis 250 ms, das wäre im Spiel ein Ruckler. */
import { fetchBin } from '../binFile';
import { buildTile, transfers } from './build';
import { readOrte, type OrteKachel } from './freizeit';

/** Zusätze aller Kacheln, einmal geladen; ohne die Datei entstehen die Kacheln ohne sie. */
let orte: Promise<ReadonlyMap<string, OrteKachel>> | null = null;
const holeOrte = (url: string) => (orte ??= fetchBin(url.replace(/[^/]+$/, 'orte.bin')).then((b) => readOrte(new Uint8Array(b))).catch((e) => { console.warn('orte.bin', e); return new Map<string, OrteKachel>(); }));

const port = self as unknown as { onmessage: ((e: MessageEvent<[string, number, number]>) => void) | null; postMessage(d: unknown, t?: Transferable[]): void };
port.onmessage = (e) => {
  const [url, cx, cz] = e.data;
  Promise.all([fetchBin(url), holeOrte(url)]).then(([b, o]) => { const d = buildTile(new Uint8Array(b), cx, cz, o.get(`${cx}_${cz}`)); port.postMessage([cx, cz, d], transfers(d)); }).catch((err) => port.postMessage([cx, cz, null, String(err)]));
};
