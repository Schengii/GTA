import { loadModels } from '../vehicles/carData';
import { loadDeck } from '../world/deckModels';
import { loadStops } from '../world/stopModels';
import tramUrl from './tram.bin?url';
import trainUrl from './zug.bin?url';
import gateUrl from './gates.bin?url';

/** Modelle der Schienenfahrzeuge, einmal geladen, bevor die erste Bahn gebaut wird (nach einem Fehler erneut). */
const once = (url: string) => { let p: Promise<void> | null = null; return () => p ??= loadModels(url).catch((e: unknown) => { p = null; throw e; }); };
export const loadTramModels = once(tramUrl), loadTrainModels = once(trainUrl);
/** Bahnübergang und Ausfahrsignal (`scripts/blender/ufer.py`); fehlen sie, bleiben die einfachen Teile. */
export const loadGateModels = () => gates().catch(() => {});
const gates = once(gateUrl);
/** Ausstattung der Ringbahnsteige; fehlt sie, bleiben die einfachen Teile. */
export const loadStationModels = () => Promise.all([loadDeck(), loadStops().catch(() => {})]);
