import { loadModels } from '../vehicles/carData';
import tramUrl from './tram.bin?url';
import trainUrl from './zug.bin?url';

/** Modelle der Schienenfahrzeuge, einmal geladen, bevor die erste Bahn gebaut wird (nach einem Fehler erneut). */
const once = (url: string) => { let p: Promise<void> | null = null; return () => p ??= loadModels(url).catch((e: unknown) => { p = null; throw e; }); };
export const loadTramModels = once(tramUrl), loadTrainModels = once(trainUrl);
