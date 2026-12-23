import { loadModels } from '../vehicles/carData';
import url from './deck.bin?url';

let loading: Promise<void> | null = null;
/** Ausstattung von Parkhaus und Ringbahnhof (`scripts/blender/parkhaus.py`), einmal geladen für beide. Fehlt sie, bleiben die einfachen Teile. */
export const loadDeck = () => loading ??= loadModels(url).catch(() => { loading = null; });
