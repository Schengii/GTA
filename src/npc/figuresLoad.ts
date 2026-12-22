// Modul mit top-level await: main.ts läuft erst weiter, wenn die Figurenmodelle da sind.
import { loadFigures } from './figureData';

await loadFigures();
