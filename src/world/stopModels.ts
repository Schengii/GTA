import { loadModels } from '../vehicles/carData';
import url from './stops.bin?url';

let loading: Promise<void> | null = null;
/** Modelle für Haltestellen und Bahnsteige (`scripts/blender/halte.py`), einmal geladen für Bahn und Haltestellen. */
export const loadStops = () => loading ??= loadModels(url).catch((e: unknown) => { loading = null; throw e; });
