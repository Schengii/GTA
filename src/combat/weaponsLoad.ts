// Modul mit top-level await: main.ts läuft erst weiter, wenn die Waffenmodelle da sind.
import { loadWeapons } from './weaponData';

await loadWeapons();
